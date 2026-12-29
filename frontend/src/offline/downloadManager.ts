// One-click offline download + asset cache + versioning.
//
// A trail download fetches the manifest, downloads every photograph and
// narration into Cache Storage, verifies each file's sha256 against the
// manifest, and only then marks the trail "complete". The manifest itself is
// stored in IndexedDB so the walking screen needs no network. Older downloaded
// versions keep working because every upload uses a unique URL (the backend
// never overwrites an asset in place), and a new version is only activated
// after all of its assets verify.

import { api } from "../api/client";
import {
  deleteDownload,
  getDownload,
  listDownloads,
  setDownload,
  type DownloadedTrail,
} from "./db";

export const ASSET_CACHE = "aheritage-assets";

async function getAssetCache(): Promise<Cache> {
  return caches.open(ASSET_CACHE);
}

export async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function contentTypeFor(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  switch (ext) {
    case "webp":
      return "image/webp";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "wav":
      return "audio/wav";
    case "mp3":
      return "audio/mpeg";
    case "m4a":
    case "aac":
      return "audio/mp4";
    case "ogg":
    case "oga":
      return "audio/ogg";
    case "webm":
      return "audio/webm";
    default:
      return "application/octet-stream";
  }
}

export interface DownloadProgress {
  phase: "manifest" | "assets" | "done" | "failed";
  downloaded: number;
  total: number;
  bytes: number;
  totalBytes: number;
  message?: string;
}

/**
 * Download a trail for offline use. Resolves with the completed record.
 * Throws on failure (the caller can offer a Retry).
 */
export async function downloadTrail(
  slug: string,
  onProgress: (p: DownloadProgress) => void,
): Promise<DownloadedTrail> {
  onProgress({ phase: "manifest", downloaded: 0, total: 0, bytes: 0, totalBytes: 0 });
  const manifest = await api.getManifest(slug);

  const record: DownloadedTrail = {
    trailSlug: slug,
    version: manifest.version,
    manifest,
    downloadedAt: new Date().toISOString(),
    totalBytes: manifest.total_bytes,
    assetCount: manifest.assets.length,
    status: "downloading",
  };
  await setDownload(record);

  const cache = await getAssetCache();
  let downloaded = 0;
  let bytes = 0;

  for (const asset of manifest.assets) {
    const res = await fetch(asset.path);
    if (!res.ok) {
      throw new Error(`Failed to fetch ${asset.path} (${res.status})`);
    }
    const buf = await res.arrayBuffer();

    // Verify integrity against the manifest checksum when present.
    if (asset.sha256) {
      const hash = await sha256Hex(buf);
      if (hash !== asset.sha256) {
        throw new Error(`Checksum mismatch for ${asset.path}`);
      }
    }

    await cache.put(
      asset.path,
      new Response(buf, {
        headers: {
          "Content-Type": contentTypeFor(asset.path),
          "X-Aheritage-Sha256": asset.sha256 ?? "",
        },
      }),
    );

    downloaded += 1;
    bytes += asset.size ?? buf.byteLength;
    onProgress({
      phase: "assets",
      downloaded,
      total: manifest.assets.length,
      bytes,
      totalBytes: manifest.total_bytes,
    });
  }

  record.status = "complete";
  record.downloadedAt = new Date().toISOString();
  await setDownload(record);
  onProgress({
    phase: "done",
    downloaded,
    total: manifest.assets.length,
    bytes,
    totalBytes: manifest.total_bytes,
  });
  return record;
}

/** Resolve an asset URL to a local blob URL when it is cached, else the raw URL. */
export async function resolveCachedAssetUrl(url: string): Promise<string> {
  try {
    const cache = await getAssetCache();
    const cached = await cache.match(url);
    if (cached) {
      const blob = await cached.blob();
      return URL.createObjectURL(blob);
    }
  } catch {
    /* Cache API unavailable — fall through to the network URL. */
  }
  return url;
}

/** Check whether every asset of a downloaded trail is present in Cache Storage. */
export async function checkReadiness(slug: string): Promise<{ ok: boolean; missing: string[] }> {
  const record = await getDownload(slug);
  if (!record) return { ok: false, missing: ["trail-not-downloaded"] };
  const cache = await getAssetCache();
  const missing: string[] = [];
  for (const asset of record.manifest.assets) {
    const hit = await cache.match(asset.path);
    if (!hit) missing.push(asset.path);
  }
  return { ok: missing.length === 0, missing };
}

/** Compare a downloaded trail with the latest published version. */
export async function checkForUpdate(
  slug: string,
): Promise<{ updateAvailable: boolean; downloadedVersion: number; latestVersion: number }> {
  const record = await getDownload(slug);
  if (!record) {
    const manifest = await api.getManifest(slug);
    return { updateAvailable: false, downloadedVersion: 0, latestVersion: manifest.version };
  }
  const manifest = await api.getManifest(slug);
  return {
    updateAvailable: manifest.version > record.version,
    downloadedVersion: record.version,
    latestVersion: manifest.version,
  };
}

export { getDownload, listDownloads, deleteDownload };

/** Sync any offline-queued feedback once connectivity returns. */
export async function syncFeedbackQueue(): Promise<number> {
  const { listPendingFeedback, markFeedbackSynced } = await import("./db");
  const pending = await listPendingFeedback();
  let synced = 0;
  for (const item of pending) {
    try {
      await api.submitFeedback(item.payload);
      await markFeedbackSynced(item.id!);
      synced += 1;
    } catch {
      // Still offline or server error — keep it queued for next time.
      break;
    }
  }
  return synced;
}