// IndexedDB (via Dexie) — device-local visitor data.
//
// VisitorPosition is intentionally device-local (never sent to the server):
// trail progress, downloads, bookmarks, recently-visited and an offline
// feedback queue all live here so the walking experience works in airplane
// mode and survives browser/PWA/phone restarts.

import Dexie, { type Table } from "dexie";

import type { Language, TrailManifest } from "../api/types";

export interface VisitorProgress {
  id?: number;
  trailSlug: string; // unique: one progress record per trail
  version: number; // downloaded trail version this progress belongs to
  currentStopId: number;
  currentSequence: number;
  language: Language;
  completed: boolean;
  updatedAt: string;
}

export interface DownloadedTrail {
  id?: number;
  trailSlug: string; // unique: one active download per trail
  version: number;
  manifest: TrailManifest;
  downloadedAt: string;
  totalBytes: number;
  assetCount: number;
  status: "downloading" | "complete" | "failed";
}

export interface Bookmark {
  id?: number;
  landmarkSlug: string;
  createdAt: string;
}

export interface RecentlyVisited {
  id?: number;
  slug: string;
  kind: "landmark" | "trail";
  visitedAt: string;
}

export interface QueuedFeedback {
  id?: number;
  payload: Record<string, unknown>;
  queuedAt: string;
  synced: boolean;
}

export class HeritageDB extends Dexie {
  progress!: Table<VisitorProgress, number>;
  downloads!: Table<DownloadedTrail, number>;
  bookmarks!: Table<Bookmark, number>;
  recent!: Table<RecentlyVisited, number>;
  feedbackQueue!: Table<QueuedFeedback, number>;

  constructor() {
    super("aheritage");
    this.version(1).stores({
      progress: "++id, &trailSlug, version, updatedAt",
      downloads: "++id, &trailSlug, version, status, downloadedAt",
      bookmarks: "++id, &landmarkSlug, createdAt",
      recent: "++id, &slug, kind, visitedAt",
      feedbackQueue: "++id, synced, queuedAt",
    });
  }
}

export const db = new HeritageDB();

// ---- Visitor progress ----

export async function saveProgress(
  trailSlug: string,
  version: number,
  currentStopId: number,
  currentSequence: number,
  language: Language,
  completed = false,
): Promise<void> {
  const existing = await db.progress.where("trailSlug").equals(trailSlug).first();
  const record: VisitorProgress = {
    trailSlug,
    version,
    currentStopId,
    currentSequence,
    language,
    completed,
    updatedAt: new Date().toISOString(),
  };
  if (existing?.id != null) {
    await db.progress.update(existing.id, record);
  } else {
    await db.progress.add(record);
  }
}

export async function getProgress(trailSlug: string): Promise<VisitorProgress | undefined> {
  return db.progress.where("trailSlug").equals(trailSlug).first();
}

// ---- Downloads ----

export async function setDownload(record: DownloadedTrail): Promise<void> {
  const existing = await db.downloads.where("trailSlug").equals(record.trailSlug).first();
  if (existing?.id != null) {
    await db.downloads.put({ ...record, id: existing.id });
  } else {
    await db.downloads.add(record);
  }
}

export async function getDownload(trailSlug: string): Promise<DownloadedTrail | undefined> {
  return db.downloads.where("trailSlug").equals(trailSlug).first();
}

export async function listDownloads(): Promise<DownloadedTrail[]> {
  return db.downloads.orderBy("downloadedAt").reverse().toArray();
}

export async function deleteDownload(trailSlug: string): Promise<void> {
  await db.downloads.where("trailSlug").equals(trailSlug).delete();
  await db.progress.where("trailSlug").equals(trailSlug).delete();
}

// ---- Bookmarks / recently visited ----

export async function toggleBookmark(landmarkSlug: string): Promise<boolean> {
  const existing = await db.bookmarks.where("landmarkSlug").equals(landmarkSlug).first();
  if (existing) {
    await db.bookmarks.delete(existing.id!);
    return false;
  }
  await db.bookmarks.add({ landmarkSlug, createdAt: new Date().toISOString() });
  return true;
}

export async function listBookmarks(): Promise<Bookmark[]> {
  return db.bookmarks.orderBy("createdAt").reverse().toArray();
}

export async function isBookmarked(landmarkSlug: string): Promise<boolean> {
  return (await db.bookmarks.where("landmarkSlug").equals(landmarkSlug).count()) > 0;
}

export async function addRecent(slug: string, kind: "landmark" | "trail"): Promise<void> {
  const existing = await db.recent.where("slug").equals(slug).first();
  const record: RecentlyVisited = { slug, kind, visitedAt: new Date().toISOString() };
  if (existing?.id != null) {
    await db.recent.update(existing.id, record);
  } else {
    await db.recent.add(record);
    // Keep the list bounded.
    const all = await db.recent.orderBy("visitedAt").toArray();
    const excess = all.slice(0, Math.max(0, all.length - 20));
    if (excess.length) await db.recent.bulkDelete(excess.map((r) => r.id!));
  }
}

export async function listRecent(): Promise<RecentlyVisited[]> {
  return db.recent.orderBy("visitedAt").reverse().limit(10).toArray();
}

// ---- Offline feedback queue ----

export async function queueFeedback(payload: Record<string, unknown>): Promise<void> {
  await db.feedbackQueue.add({
    payload,
    queuedAt: new Date().toISOString(),
    synced: false,
  });
}

export async function listPendingFeedback(): Promise<QueuedFeedback[]> {
  return db.feedbackQueue.where("synced").equals(0).toArray().catch(() =>
    db.feedbackQueue.toArray().then((all) => all.filter((f) => !f.synced)),
  );
}

export async function markFeedbackSynced(id: number): Promise<void> {
  await db.feedbackQueue.update(id, { synced: true });
}