import crypto from "node:crypto";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { Pool } from "pg";
import { attachDatabasePool } from "@neon/functions";
import { createRealtime, rawSql } from "@neon/realtime/server";
import {
  S3Client,
  PutObjectCommand,
  ListObjectsV2Command,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
});
attachDatabasePool(pool);

const s3 = new S3Client({
  region: process.env.AWS_REGION || "ap-southeast-1",
  endpoint: process.env.AWS_ENDPOINT_URL_S3,
  forcePathStyle: true,
});
const BUCKET = "uploads";

const realtime = process.env.NEON_REALTIME_SECRET
  ? createRealtime({
      secret: process.env.NEON_REALTIME_SECRET,
      db: "neondb",
    })
  : null;

const JWT_SECRET =
  process.env.NEON_REALTIME_SECRET ||
  process.env.DJANGO_SECRET_KEY ||
  "aheritage-neon-jwt-secret";

function mediaUrl(path: string | null): string | null {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("/")) {
    return path;
  }
  return `/media/${path}`;
}

function verifyDjangoPassword(password: string, encoded: string): boolean {
  const parts = encoded.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2_sha256") return false;
  const iterations = Number(parts[1]);
  const salt = parts[2];
  const expected = parts[3];
  const derived = crypto.pbkdf2Sync(password, salt, iterations, 32, "sha256").toString("base64");
  return crypto.timingSafeEqual(Buffer.from(derived), Buffer.from(expected));
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function signJwt(payload: Record<string, unknown>, ttlSec: number): string {
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const now = Math.floor(Date.now() / 1000);
  const body = b64url(JSON.stringify({ ...payload, iat: now, exp: now + ttlSec }));
  const sig = b64url(crypto.createHmac("sha256", JWT_SECRET).update(`${header}.${body}`).digest());
  return `${header}.${body}.${sig}`;
}

function verifyJwt(token: string): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = b64url(crypto.createHmac("sha256", JWT_SECRET).update(`${header}.${body}`).digest());
  if (sig !== expected) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Record<string, unknown>;
    if (typeof parsed.exp === "number" && parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function requireAuth(authHeader: string | undefined) {
  if (!authHeader?.startsWith("Bearer ")) return null;
  const payload = verifyJwt(authHeader.slice(7));
  if (!payload || typeof payload.user_id !== "number") return null;
  const { rows } = await pool.query(
    `SELECT u.id, u.username, u.is_superuser, a.id AS author_id, a.role, a.name
     FROM auth_user u
     LEFT JOIN trails_author a ON a.user_id = u.id
     WHERE u.id = $1 AND u.is_active = true LIMIT 1`,
    [payload.user_id],
  );
  return rows[0] || null;
}

const app = new Hono();
app.use("*", cors());

app.get("/", (c) =>
  c.json({
    service: "Amdavad Heritage Trails API (Neon Functions)",
    endpoints: [
      "/api/health",
      "/api/landmarks/",
      "/api/trails/",
      "/api/search/?q=",
      "/media/*",
      "/api/storage/list",
      "/api/ai/models",
      "/api/realtime/trails",
    ],
  }),
);

// ---- Media streaming from Neon Object Storage (/media/*) ----
app.get("/media/*", async (c) => {
  const reqPath = new URL(c.req.url).pathname.replace(/^\/+/, "");
  try {
    const obj = await s3.send(new GetObjectCommand({ Bucket: BUCKET, Key: reqPath }));
    if (!obj.Body) return c.json({ detail: "Not found" }, 404);
    const bytes = await obj.Body.transformToByteArray();
    return new Response(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": obj.ContentType || "application/octet-stream",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return c.json({ detail: "Media not found" }, 404);
  }
});

// ---- 1. Health check across all wired Neon services ----
app.get("/api/health", async (c) => {
  const dbRes = await pool.query(
    `SELECT
       (SELECT count(*)::int FROM trails_landmark) AS landmarks,
       (SELECT count(*)::int FROM trails_trail) AS trails,
       (SELECT count(*)::int FROM trails_stop) AS stops`,
  );
  return c.json({
    ok: true,
    branch: process.env.NEON_BRANCH || "production",
    postgres: dbRes.rows[0],
    services: {
      postgres: Boolean(process.env.DATABASE_URL),
      object_storage: Boolean(process.env.AWS_ENDPOINT_URL_S3),
      ai_gateway: Boolean(process.env.NEON_AI_GATEWAY_BASE_URL),
      realtime: Boolean(process.env.NEON_REALTIME_SECRET && process.env.NEON_REALTIME_URL),
      functions: true,
    },
  });
});

// ---- 2. Landmarks ----
app.get("/api/landmarks/", async (c) => {
  const category = c.req.query("category");
  const q = c.req.query("q");
  const params: unknown[] = [];
  const where: string[] = [];

  if (category) {
    params.push(category);
    where.push(`category = $${params.length}`);
  }
  if (q) {
    params.push(`%${q}%`);
    where.push(
      `(name_en ILIKE $${params.length} OR name_gu ILIKE $${params.length} OR short_intro_en ILIKE $${params.length})`,
    );
  }

  const sql = `SELECT * FROM trails_landmark ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY name_en`;
  const { rows } = await pool.query(sql, params);
  return c.json(
    rows.map((r) => ({
      ...r,
      id: Number(r.id),
      photo_url: mediaUrl(r.photo_webp || r.photo),
      narration_audio_en_url: mediaUrl(r.narration_audio_en),
      narration_audio_gu_url: mediaUrl(r.narration_audio_gu),
      trails: [],
    })),
  );
});

app.get("/api/landmarks/:slug/", async (c) => {
  const slug = c.req.param("slug");
  const { rows } = await pool.query(`SELECT * FROM trails_landmark WHERE slug = $1 LIMIT 1`, [slug]);
  if (!rows.length) return c.json({ detail: "Not found." }, 404);
  const r = rows[0];
  const trailsRes = await pool.query(
    `SELECT DISTINCT t.slug, t.title_en, t.title_gu
     FROM trails_trail t
     JOIN trails_stop s ON s.trail_id = t.id
     WHERE s.landmark_id = $1 AND t.status = 'published'
     ORDER BY t.title_en`,
    [r.id],
  );
  return c.json({
    ...r,
    id: Number(r.id),
    photo_url: mediaUrl(r.photo_webp || r.photo),
    narration_audio_en_url: mediaUrl(r.narration_audio_en),
    narration_audio_gu_url: mediaUrl(r.narration_audio_gu),
    trails: trailsRes.rows,
  });
});

// ---- 3. Trails ----
app.get("/api/trails/", async (c) => {
  const category = c.req.query("category");
  const difficulty = c.req.query("difficulty");
  const params: unknown[] = ["published"];
  const where: string[] = [`t.status = $1`];

  if (category) {
    params.push(category);
    where.push(`t.category = $${params.length}`);
  }
  if (difficulty) {
    params.push(difficulty);
    where.push(`t.difficulty = $${params.length}`);
  }

  const { rows } = await pool.query(
    `SELECT t.*,
       l.name_en AS cover_landmark_name,
       COALESCE(l.photo_webp, l.photo) AS cover_photo,
       (SELECT count(*)::int FROM trails_stop s WHERE s.trail_id = t.id) AS stops_count
     FROM trails_trail t
     LEFT JOIN trails_landmark l ON l.id = t.cover_landmark_id
     WHERE ${where.join(" AND ")}
     ORDER BY t.title_en`,
    params,
  );
  return c.json(
    rows.map((r) => ({
      ...r,
      id: Number(r.id),
      distance_km: r.distance_km !== null ? Number(r.distance_km) : null,
      cover_image_url: mediaUrl(r.cover_photo),
    })),
  );
});

async function buildTrailDetail(trailRow: Record<string, unknown>) {
  const stopsRes = await pool.query(
    `SELECT s.*, l.slug AS landmark_slug,
       COALESCE(s.photo_webp, s.photo, l.photo_webp, l.photo) AS resolved_photo
     FROM trails_stop s
     LEFT JOIN trails_landmark l ON l.id = s.landmark_id
     WHERE s.trail_id = $1
     ORDER BY s.sequence`,
    [trailRow.id],
  );
  const stopIds = stopsRes.rows.map((s) => s.id);
  const narrMap = new Map<number, unknown[]>();
  if (stopIds.length) {
    const narrRes = await pool.query(
      `SELECT * FROM trails_narration WHERE stop_id = ANY($1::int[]) ORDER BY language`,
      [stopIds],
    );
    for (const n of narrRes.rows) {
      const list = narrMap.get(Number(n.stop_id)) || [];
      list.push({ ...n, id: Number(n.id), audio_url: mediaUrl(n.audio) });
      narrMap.set(Number(n.stop_id), list);
    }
  }
  return {
    ...trailRow,
    id: Number(trailRow.id),
    distance_km: trailRow.distance_km !== null ? Number(trailRow.distance_km) : null,
    cover_image_url: mediaUrl((trailRow.cover_photo as string | null) ?? null),
    stops: stopsRes.rows.map((s) => ({
      ...s,
      id: Number(s.id),
      trail_slug: trailRow.slug,
      image_url: mediaUrl(s.resolved_photo),
      narrations: narrMap.get(Number(s.id)) || [],
    })),
  };
}

app.get("/api/trails/:slug/", async (c) => {
  const slug = c.req.param("slug");
  const trailRes = await pool.query(
    `SELECT t.*, l.name_en AS cover_landmark_name, COALESCE(l.photo_webp, l.photo) AS cover_photo
     FROM trails_trail t
     LEFT JOIN trails_landmark l ON l.id = t.cover_landmark_id
     WHERE t.slug = $1 LIMIT 1`,
    [slug],
  );
  if (!trailRes.rows.length) return c.json({ detail: "Not found." }, 404);
  return c.json(await buildTrailDetail(trailRes.rows[0]));
});

app.get("/api/trails/:slug/manifest/", async (c) => {
  const slug = c.req.param("slug");
  const res = await pool.query(
    `SELECT tv.version_number, tv.published_at, tv.asset_manifest
     FROM trails_trailversion tv
     JOIN trails_trail t ON t.id = tv.trail_id
     WHERE t.slug = $1
     ORDER BY tv.version_number DESC
     LIMIT 1`,
    [slug],
  );
  if (!res.rows.length) return c.json({ detail: "No published manifest." }, 404);
  const row = res.rows[0];
  return c.json({
    ...row.asset_manifest,
    version: row.version_number,
    published_at: row.published_at,
  });
});

// ---- 4. Search & Feedback ----
app.get("/api/search/", async (c) => {
  const q = (c.req.query("q") || "").trim();
  if (!q) return c.json({ landmarks: [], stops: [] });
  const like = `%${q}%`;
  const [landmarks, stops] = await Promise.all([
    pool.query(
      `SELECT *, COALESCE(photo_webp, photo) AS photo_path
       FROM trails_landmark
       WHERE name_en ILIKE $1 OR name_gu ILIKE $1 OR short_intro_en ILIKE $1 OR short_intro_gu ILIKE $1
       ORDER BY name_en LIMIT 20`,
      [like],
    ),
    pool.query(
      `SELECT s.*, t.slug AS trail_slug, l.slug AS landmark_slug,
              COALESCE(s.photo_webp, s.photo, l.photo_webp, l.photo) AS resolved_photo
       FROM trails_stop s
       JOIN trails_trail t ON t.id = s.trail_id
       LEFT JOIN trails_landmark l ON l.id = s.landmark_id
       WHERE t.status = 'published'
         AND (s.name_en ILIKE $1 OR s.name_gu ILIKE $1 OR s.description_en ILIKE $1 OR s.description_gu ILIKE $1)
       ORDER BY s.name_en LIMIT 20`,
      [like],
    ),
  ]);
  return c.json({
    landmarks: landmarks.rows.map((r) => ({
      ...r,
      id: Number(r.id),
      photo_url: mediaUrl(r.photo_path),
      trails: [],
    })),
    stops: stops.rows.map((s) => ({
      ...s,
      id: Number(s.id),
      image_url: mediaUrl(s.resolved_photo),
      narrations: [],
    })),
  });
});

app.post("/api/feedback/", async (c) => {
  const body = await c.req.json<{
    trail_slug?: string;
    stop_id?: number;
    category?: string;
    message: string;
    language?: string;
  }>();
  if (!body.message?.trim()) return c.json({ detail: "message is required" }, 400);
  const { rows } = await pool.query(
    `INSERT INTO trails_feedbackreport (trail_slug, stop_id, category, message, language, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
     RETURNING id, trail_slug, category, language, created_at`,
    [
      body.trail_slug || "",
      body.stop_id ?? null,
      body.category || "content",
      body.message.trim(),
      body.language || "en",
    ],
  );
  return c.json(rows[0], 201);
});

// ---- 5. Auth (JWT compatible with Django SimpleJWT login shape) ----
app.post("/api/auth/login/", async (c) => {
  const { username, password } = await c.req.json<{ username: string; password: string }>();
  if (!username || !password) return c.json({ detail: "Username and password required." }, 400);
  const { rows } = await pool.query(
    `SELECT id, username, password, is_active FROM auth_user WHERE username = $1 LIMIT 1`,
    [username],
  );
  const user = rows[0];
  if (!user || !user.is_active || !verifyDjangoPassword(password, user.password)) {
    return c.json({ detail: "No active account found with the given credentials" }, 401);
  }
  const userId = Number(user.id);
  return c.json({
    access: signJwt({ user_id: userId, type: "access" }, 60 * 60 * 24),
    refresh: signJwt({ user_id: userId, type: "refresh" }, 60 * 60 * 24 * 7),
  });
});

app.post("/api/auth/token/refresh/", async (c) => {
  const { refresh } = await c.req.json<{ refresh: string }>();
  const payload = refresh ? verifyJwt(refresh) : null;
  if (!payload || payload.type !== "refresh" || typeof payload.user_id !== "number") {
    return c.json({ detail: "Token is invalid or expired" }, 401);
  }
  return c.json({ access: signJwt({ user_id: payload.user_id, type: "access" }, 60 * 60 * 24) });
});

// ---- 6. Admin endpoints (JWT-protected) ----
app.get("/api/admin/dashboard/", async (c) => {
  const user = await requireAuth(c.req.header("Authorization"));
  if (!user) return c.json({ detail: "Authentication credentials were not provided." }, 401);

  const [trailsCount, stopsCount, landmarksCount, narrStats, verStats, readyRows, recent] =
    await Promise.all([
      pool.query(
        `SELECT count(*)::int AS total,
                count(*) FILTER (WHERE status='published')::int AS published,
                count(*) FILTER (WHERE status='draft')::int AS draft
         FROM trails_trail`,
      ),
      pool.query(`SELECT count(*)::int AS total, count(*) FILTER (WHERE verification_status!='field_verified')::int AS unverified FROM trails_stop`),
      pool.query(`SELECT count(*)::int AS total FROM trails_landmark`),
      pool.query(
        `SELECT language,
                count(*)::int AS total,
                count(*) FILTER (WHERE recording_status IN ('recorded','uploaded'))::int AS recorded,
                count(*) FILTER (WHERE source='synthetic_placeholder')::int AS synthetic_placeholder,
                count(*) FILTER (WHERE review_status='pending')::int AS pending_reviews
         FROM trails_narration GROUP BY language`,
      ),
      pool.query(`SELECT verification_status, count(*)::int AS c FROM trails_stop GROUP BY verification_status`),
      pool.query(`SELECT status, category FROM trails_submissionreadinessitem`),
      pool.query(`SELECT slug, title_en, status, current_version, updated_at FROM trails_trail ORDER BY updated_at DESC LIMIT 5`),
    ]);

  const audioByLang: Record<string, { total: number; recorded: number; synthetic_placeholder: number }> = {
    en: { total: 0, recorded: 0, synthetic_placeholder: 0 },
    gu: { total: 0, recorded: 0, synthetic_placeholder: 0 },
  };
  let audioRecorded = 0;
  let audioPending = 0;
  let pendingReviews = 0;
  for (const r of narrStats.rows) {
    audioByLang[r.language] = {
      total: r.total,
      recorded: r.recorded,
      synthetic_placeholder: r.synthetic_placeholder,
    };
    audioRecorded += r.recorded;
    audioPending += r.total - r.recorded;
    pendingReviews += r.pending_reviews;
  }

  const verBreakdown: Record<string, number> = {};
  for (const r of verStats.rows) verBreakdown[r.verification_status] = r.c;

  const readyByStatus: Record<string, number> = {};
  const readyByCatMap = new Map<string, number>();
  for (const r of readyRows.rows) {
    readyByStatus[r.status] = (readyByStatus[r.status] || 0) + 1;
    readyByCatMap.set(r.category, (readyByCatMap.get(r.category) || 0) + 1);
  }

  return c.json({
    total_trails: trailsCount.rows[0].total,
    published_trails: trailsCount.rows[0].published,
    draft_trails: trailsCount.rows[0].draft,
    total_stops: stopsCount.rows[0].total,
    total_landmarks: landmarksCount.rows[0].total,
    audio_recorded: audioRecorded,
    audio_pending: audioPending,
    unverified_stops: stopsCount.rows[0].unverified,
    pending_narration_reviews: pendingReviews,
    verification_breakdown: verBreakdown,
    audio_by_language: audioByLang,
    submission_readiness: {
      total: readyRows.rows.length,
      by_status: readyByStatus,
      by_category: Array.from(readyByCatMap.entries()).map(([category, count]) => ({ category, count })),
    },
    recently_updated: recent.rows,
  });
});

app.get("/api/admin/trails/", async (c) => {
  const user = await requireAuth(c.req.header("Authorization"));
  if (!user) return c.json({ detail: "Unauthorized" }, 401);
  const { rows } = await pool.query(
    `SELECT t.*, l.name_en AS cover_landmark_name, COALESCE(l.photo_webp, l.photo) AS cover_photo,
       (SELECT count(*)::int FROM trails_stop s WHERE s.trail_id = t.id) AS stops_count
     FROM trails_trail t
     LEFT JOIN trails_landmark l ON l.id = t.cover_landmark_id
     ORDER BY t.title_en`,
  );
  return c.json(
    rows.map((r) => ({
      ...r,
      id: Number(r.id),
      distance_km: r.distance_km !== null ? Number(r.distance_km) : null,
      cover_image_url: mediaUrl(r.cover_photo),
    })),
  );
});

app.get("/api/admin/trails/:id/", async (c) => {
  const user = await requireAuth(c.req.header("Authorization"));
  if (!user) return c.json({ detail: "Unauthorized" }, 401);
  const idOrSlug = c.req.param("id");
  const isNum = /^\d+$/.test(idOrSlug);
  const { rows } = await pool.query(
    `SELECT t.*, l.name_en AS cover_landmark_name, COALESCE(l.photo_webp, l.photo) AS cover_photo
     FROM trails_trail t
     LEFT JOIN trails_landmark l ON l.id = t.cover_landmark_id
     WHERE ${isNum ? "t.id = $1" : "t.slug = $1"} LIMIT 1`,
    [isNum ? Number(idOrSlug) : idOrSlug],
  );
  if (!rows.length) return c.json({ detail: "Not found." }, 404);
  return c.json(await buildTrailDetail(rows[0]));
});

app.get("/api/admin/readiness/", async (c) => {
  const user = await requireAuth(c.req.header("Authorization"));
  if (!user) return c.json({ detail: "Unauthorized" }, 401);
  const { rows } = await pool.query(`SELECT * FROM trails_submissionreadinessitem ORDER BY id`);
  return c.json(rows.map((r) => ({ ...r, id: Number(r.id) })));
});

app.patch("/api/admin/readiness/:id/", async (c) => {
  const user = await requireAuth(c.req.header("Authorization"));
  if (!user) return c.json({ detail: "Unauthorized" }, 401);
  const id = Number(c.req.param("id"));
  const body = await c.req.json<Record<string, unknown>>();
  const { rows } = await pool.query(
    `UPDATE trails_submissionreadinessitem
     SET status = COALESCE($1, status),
         evidence_type = COALESCE($2, evidence_type),
         evidence = COALESCE($3, evidence),
         reviewer = COALESCE($4, reviewer),
         updated_at = NOW()
     WHERE id = $5 RETURNING *`,
    [body.status ?? null, body.evidence_type ?? null, body.evidence ?? null, body.reviewer ?? null, id],
  );
  if (!rows.length) return c.json({ detail: "Not found" }, 404);
  return c.json({ ...rows[0], id: Number(rows[0].id) });
});

app.get("/api/admin/authors/", async (c) => {
  const user = await requireAuth(c.req.header("Authorization"));
  if (!user) return c.json({ detail: "Unauthorized" }, 401);
  const { rows } = await pool.query(`SELECT id, user_id AS user, name, organisation, email, role FROM trails_author ORDER BY id`);
  return c.json(rows.map((r) => ({ ...r, id: Number(r.id), user: Number(r.user) })));
});

// ---- 7. Neon Object Storage (S3-compatible) ----
app.get("/api/storage/list", async (c) => {
  const out = await s3.send(new ListObjectsV2Command({ Bucket: BUCKET, MaxKeys: 100 }));
  return c.json({
    bucket: BUCKET,
    objects: (out.Contents || []).map((o) => ({
      key: o.Key,
      size: o.Size,
      lastModified: o.LastModified,
    })),
  });
});

app.post("/api/storage/upload", async (c) => {
  const body = await c.req.json<{ key: string; content: string; contentType?: string }>();
  if (!body.key || body.content === undefined) {
    return c.json({ detail: "key and content are required" }, 400);
  }
  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: body.key,
      Body: body.content,
      ContentType: body.contentType || "text/plain; charset=utf-8",
    }),
  );
  const url = await getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: BUCKET, Key: body.key }),
    { expiresIn: 3600 },
  );
  return c.json({ bucket: BUCKET, key: body.key, presignedUrl: url }, 201);
});

app.get("/api/storage/presign", async (c) => {
  const key = c.req.query("key");
  if (!key) return c.json({ detail: "key is required" }, 400);
  const url = await getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: BUCKET, Key: key }),
    { expiresIn: 3600 },
  );
  return c.json({ bucket: BUCKET, key, presignedUrl: url });
});

// ---- 8. Neon AI Gateway ----
app.get("/api/ai/models", async (c) => {
  const base = process.env.NEON_AI_GATEWAY_BASE_URL;
  const token = process.env.NEON_AI_GATEWAY_TOKEN;
  if (!base || !token) return c.json({ detail: "AI Gateway not configured" }, 500);
  const res = await fetch(`${base}/v1/models`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  return c.json(data, res.status as 200);
});

app.post("/api/ai/ask", async (c) => {
  const base = process.env.NEON_AI_GATEWAY_BASE_URL;
  const token = process.env.NEON_AI_GATEWAY_TOKEN;
  if (!base || !token) return c.json({ detail: "AI Gateway not configured" }, 500);
  const { question, model } = await c.req.json<{ question: string; model?: string }>();
  if (!question) return c.json({ detail: "question is required" }, 400);

  const res = await fetch(`${base}/v1/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: model || "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: "You are a concise bilingual (English/Gujarati) heritage guide for Ahmedabad, India.",
        },
        { role: "user", content: question },
      ],
    }),
  });
  const data = await res.json();
  return c.json(data, res.status as 200);
});

// ---- 9. Neon Realtime (sealed live SQL query) ----
app.post("/api/realtime/trails", async (c) => {
  if (!realtime) return c.json({ detail: "Realtime not configured" }, 500);
  const sealed = await realtime.seal({
    query: rawSql<{
      id: number;
      slug: string;
      title_en: string;
      title_gu: string;
      status: string;
      current_version: number;
    }>(
      `SELECT id, slug, title_en, title_gu, status, current_version
       FROM trails_trail
       WHERE status = $1
       ORDER BY title_en`,
      ["published"],
    ),
  });
  return c.json({
    realtimeUrl: process.env.NEON_REALTIME_URL,
    sealed,
  });
});

export default app;
