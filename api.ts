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

function mediaUrl(path: string | null): string | null {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("/")) {
    return path;
  }
  return `/media/${path}`;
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
      "/api/storage/list",
      "/api/ai/models",
      "/api/realtime/trails",
    ],
  }),
);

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
      distance_km: r.distance_km !== null ? Number(r.distance_km) : null,
      cover_image_url: mediaUrl(r.cover_photo),
    })),
  );
});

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
  const t = trailRes.rows[0];

  const stopsRes = await pool.query(
    `SELECT s.*, l.slug AS landmark_slug,
       COALESCE(s.photo_webp, s.photo, l.photo_webp, l.photo) AS resolved_photo
     FROM trails_stop s
     LEFT JOIN trails_landmark l ON l.id = s.landmark_id
     WHERE s.trail_id = $1
     ORDER BY s.sequence`,
    [t.id],
  );
  const stopIds = stopsRes.rows.map((s) => s.id);
  const narrMap = new Map<number, unknown[]>();
  if (stopIds.length) {
    const narrRes = await pool.query(
      `SELECT * FROM trails_narration WHERE stop_id = ANY($1::int[]) ORDER BY language`,
      [stopIds],
    );
    for (const n of narrRes.rows) {
      const list = narrMap.get(n.stop_id) || [];
      list.push({ ...n, audio_url: mediaUrl(n.audio) });
      narrMap.set(n.stop_id, list);
    }
  }

  return c.json({
    ...t,
    distance_km: t.distance_km !== null ? Number(t.distance_km) : null,
    cover_image_url: mediaUrl(t.cover_photo),
    stops: stopsRes.rows.map((s) => ({
      ...s,
      trail_slug: t.slug,
      image_url: mediaUrl(s.resolved_photo),
      narrations: narrMap.get(s.id) || [],
    })),
  });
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
  if (!q) return c.json({ landmarks: [], trails: [] });
  const like = `%${q}%`;
  const [landmarks, trails] = await Promise.all([
    pool.query(
      `SELECT id, slug, name_en, name_gu, category, period_en, period_gu, short_intro_en, short_intro_gu,
              COALESCE(photo_webp, photo) AS photo_path
       FROM trails_landmark
       WHERE name_en ILIKE $1 OR name_gu ILIKE $1 OR short_intro_en ILIKE $1
       ORDER BY name_en LIMIT 20`,
      [like],
    ),
    pool.query(
      `SELECT id, slug, title_en, title_gu, category, difficulty, description_en, description_gu
       FROM trails_trail
       WHERE status = 'published' AND (title_en ILIKE $1 OR title_gu ILIKE $1 OR description_en ILIKE $1)
       ORDER BY title_en LIMIT 20`,
      [like],
    ),
  ]);
  return c.json({
    landmarks: landmarks.rows.map((r) => ({ ...r, photo_url: mediaUrl(r.photo_path) })),
    trails: trails.rows,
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

// ---- 5. Neon Object Storage (S3-compatible) ----
app.get("/api/storage/list", async (c) => {
  const out = await s3.send(new ListObjectsV2Command({ Bucket: BUCKET, MaxKeys: 50 }));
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

// ---- 6. Neon AI Gateway ----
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

// ---- 7. Neon Realtime (sealed live SQL query) ----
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
