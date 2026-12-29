// API client for the Amdavad Heritage Trails backend.
//
// In development, Vite proxies /api and /media to the Django server, so
// relative URLs work. In production set VITE_API_URL to the backend origin.

import type {
  AuthTokens,
  Author,
  Dashboard,
  Landmark,
  SearchResults,
  SubmissionReadinessItem,
  Trail,
  TrailDetail,
  TrailManifest,
  UploadedAsset,
} from "./types";

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "";

const TOKEN_KEY = "aheritage-admin-token";

export function getStoredTokens(): AuthTokens | null {
  try {
    const raw = localStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthTokens;
  } catch {
    return null;
  }
}

export function storeTokens(tokens: AuthTokens): void {
  localStorage.setItem(TOKEN_KEY, JSON.stringify(tokens));
}

export function clearTokens(): void {
  localStorage.removeItem(TOKEN_KEY);
}

async function parseError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
    if (data && typeof data === "object") {
      const first = Object.entries(data as Record<string, unknown>)[0];
      if (first) return `${first[0]}: ${JSON.stringify(first[1])}`;
    }
    return JSON.stringify(data);
  } catch {
    return `Request failed (${res.status})`;
  }
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { Accept: "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as T;
}

// ---- Public (visitor) API ----

export const api = {
  getLandmarks: (): Promise<Landmark[]> => fetchJson("/api/landmarks/"),
  getLandmark: (slug: string): Promise<Landmark> => fetchJson(`/api/landmarks/${slug}/`),
  getTrails: (): Promise<Trail[]> => fetchJson("/api/trails/"),
  getTrail: (slug: string): Promise<TrailDetail> => fetchJson(`/api/trails/${slug}/`),
  getManifest: (slug: string, version?: number): Promise<TrailManifest> =>
    fetchJson(`/api/trails/${slug}/manifest/${version ? `?version=${version}` : ""}`),
  search: (q: string): Promise<SearchResults> =>
    fetchJson(`/api/search/?q=${encodeURIComponent(q)}`),
  submitFeedback: (payload: Record<string, unknown>): Promise<unknown> =>
    fetchJson("/api/feedback/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  // ---- Admin (JWT-protected) API ----
  adminLogin: (username: string, password: string): Promise<AuthTokens> =>
    fetchJson("/api/auth/login/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    }),
  adminRefresh: (refresh: string): Promise<{ access: string }> =>
    fetchJson("/api/auth/token/refresh/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh }),
    }),
  adminDashboard: (): Promise<Dashboard> => authFetch<Dashboard>("/api/admin/dashboard/"),
  adminListTrails: (): Promise<Trail[]> => authFetch<Trail[]>("/api/admin/trails/"),
  adminGetTrail: (id: string | number): Promise<TrailDetail> => authFetch<TrailDetail>(`/api/admin/trails/${id}/`),
  adminCreateTrail: (payload: Record<string, unknown>): Promise<TrailDetail> =>
    authFetch<TrailDetail>("/api/admin/trails/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  adminUpdateTrail: (id: string | number, payload: Record<string, unknown>): Promise<TrailDetail> =>
    authFetch<TrailDetail>(`/api/admin/trails/${id}/`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  adminPublishTrail: (id: string | number, note?: string): Promise<unknown> =>
    authFetch(`/api/admin/trails/${id}/publish/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note: note ?? "" }),
    }),
  adminPreviewTrail: (id: string | number): Promise<TrailManifest> =>
    authFetch<TrailManifest>(`/api/admin/trails/${id}/preview/`),
  adminCreateStop: (trailId: number, payload: Record<string, unknown>): Promise<unknown> =>
    authFetch("/api/admin/stops/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trail: trailId, ...payload }),
    }),
  adminUpdateStop: (id: number, payload: Record<string, unknown>): Promise<unknown> =>
    authFetch(`/api/admin/stops/${id}/`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  adminDeleteStop: (id: number): Promise<unknown> =>
    authFetch(`/api/admin/stops/${id}/`, { method: "DELETE" }),
  adminReorderStops: (trailId: number, stopIds: number[]): Promise<unknown> =>
    authFetch("/api/admin/stops/reorder/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trail: trailId, stop_ids: stopIds }),
    }),
  adminUpsertNarration: (
    stopId: number,
    language: "en" | "gu",
    payload: Record<string, unknown>,
  ): Promise<unknown> =>
    authFetch("/api/admin/narrations/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stop: stopId, language, ...payload }),
    }),
  adminUploadImage: (file: File): Promise<UploadedAsset> =>
    uploadFile("/api/admin/uploads/image/", file),
  adminUploadAudio: (file: File): Promise<UploadedAsset> =>
    uploadFile("/api/admin/uploads/audio/", file),

  // ---- Submission readiness (real-world testing dashboard) ----
  adminListReadiness: (): Promise<SubmissionReadinessItem[]> =>
    authList<SubmissionReadinessItem>("/api/admin/readiness/"),
  adminCreateReadiness: (payload: Record<string, unknown>): Promise<SubmissionReadinessItem> =>
    authFetch<SubmissionReadinessItem>("/api/admin/readiness/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  adminUpdateReadiness: (id: number, payload: Record<string, unknown>): Promise<SubmissionReadinessItem> =>
    authFetch<SubmissionReadinessItem>(`/api/admin/readiness/${id}/`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  // ---- Author management (role-based permissions) ----
  adminListAuthors: (): Promise<Author[]> => authList<Author>("/api/admin/authors/"),
  adminCreateAuthor: (payload: Record<string, unknown>): Promise<Author> =>
    authFetch<Author>("/api/admin/authors/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  adminUpdateAuthor: (id: number, payload: Record<string, unknown>): Promise<Author> =>
    authFetch<Author>(`/api/admin/authors/${id}/`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  adminDeleteAuthor: (id: number): Promise<unknown> =>
    authFetch(`/api/admin/authors/${id}/`, { method: "DELETE" }),
};

/** A DRF paginated list response. */
interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/** Fetch a (possibly paginated) list endpoint and return the plain array. */
async function authList<T>(path: string): Promise<T[]> {
  const data = await authFetch<T[] | Paginated<T>>(path);
  return Array.isArray(data) ? data : data.results;
}

async function authFetch<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  const tokens = getStoredTokens();
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(init?.headers as Record<string, string>),
  };
  if (tokens?.access) headers.Authorization = `Bearer ${tokens.access}`;
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (res.status === 401) {
    // Attempt a single refresh, then retry.
    if (tokens?.refresh) {
      try {
        const refreshed = await api.adminRefresh(tokens.refresh);
        storeTokens({ access: refreshed.access, refresh: tokens.refresh });
        headers.Authorization = `Bearer ${refreshed.access}`;
        const retry = await fetch(`${API_BASE}${path}`, { ...init, headers });
        if (!retry.ok) throw new Error(await parseError(retry));
        return (await retry.json()) as Promise<T>;
      } catch {
        clearTokens();
      }
    }
    throw new Error("unauthorized");
  }
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as Promise<T>;
}

async function uploadFile(path: string, file: File): Promise<UploadedAsset> {
  const tokens = getStoredTokens();
  const form = new FormData();
  form.append("file", file);
  const headers: Record<string, string> = {};
  if (tokens?.access) headers.Authorization = `Bearer ${tokens.access}`;
  const res = await fetch(`${API_BASE}${path}`, { method: "POST", headers, body: form });
  if (!res.ok) throw new Error(await parseError(res));
  return (await res.json()) as UploadedAsset;
}