// Offline download manager — downloaded trails, storage, versions, updates,
// readiness check and delete. Also syncs any offline-queued feedback.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { checkForUpdate, checkReadiness, syncFeedbackQueue } from "../offline/downloadManager";
import { deleteDownload, listDownloads, type DownloadedTrail } from "../offline/db";
import { useLanguage } from "../i18n";
import { formatBytes } from "../components/labels";

interface UpdateInfo {
  updateAvailable: boolean;
  downloadedVersion: number;
  latestVersion: number;
}

export default function Downloads() {
  const { t } = useLanguage();
  const [downloads, setDownloads] = useState<DownloadedTrail[]>([]);
  const [loading, setLoading] = useState(true);
  const [updates, setUpdates] = useState<Record<string, UpdateInfo>>({});
  const [readiness, setUpdates2] = useState<Record<string, { ok: boolean; missing: string[] }>>({});
  const [syncedCount, setSyncedCount] = useState<number | null>(null);

  const refresh = async () => {
    setLoading(true);
    const list = await listDownloads();
    setDownloads(list);
    // Check for newer published versions.
    const updateMap: Record<string, UpdateInfo> = {};
    for (const d of list) {
      try {
        updateMap[d.trailSlug] = await checkForUpdate(d.trailSlug);
      } catch {
        /* offline — skip update check */
      }
    }
    setUpdates(updateMap);
    setLoading(false);
  };

  useEffect(() => {
    refresh();
    // Sync any feedback queued while offline (when connectivity returns).
    syncFeedbackQueue()
      .then((n) => setSyncedCount(n))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totalBytes = downloads.reduce((sum, d) => sum + d.totalBytes, 0);

  const handleDelete = async (slug: string) => {
    if (!window.confirm(t("deleteConfirm"))) return;
    await deleteDownload(slug);
    refresh();
  };

  const handleReadiness = async (slug: string) => {
    const result = await checkReadiness(slug);
    setUpdates2((prev) => ({ ...prev, [slug]: result }));
  };

  return (
    <div>
      <div className="page-header">
        <h1>{t("downloadsTitle")}</h1>
        <p>{t("downloadsSubtitle")}</p>
      </div>

      {syncedCount != null && syncedCount > 0 && (
        <div className="card mb-2">
          <div className="card-body">
            <p className="text-soft">✓ {t("feedbackThanks")} ({syncedCount})</p>
          </div>
        </div>
      )}

      <div className="card mb-2">
        <div className="card-body">
          <div className="flex items-center justify-between flex-wrap gap-1">
            <div>
              <div className="stat-label">{t("storageUsage")}</div>
              <div className="stat-value" style={{ fontSize: "1.4rem" }}>{formatBytes(totalBytes)}</div>
            </div>
            <div>
              <div className="stat-label">{t("downloadedTrails")}</div>
              <div className="stat-value" style={{ fontSize: "1.4rem" }}>{downloads.length}</div>
            </div>
            <Link to="/trails" className="btn btn-primary">{t("exploreTrails")}</Link>
          </div>
        </div>
      </div>

      <div className="section-head">
        <h2>{t("downloadedTrails")}</h2>
      </div>

      {loading && <p className="text-soft">{t("loading")}</p>}
      {!loading && downloads.length === 0 && <p className="text-soft">{t("noDownloads")}</p>}

      {downloads.map((d) => {
        const info = updates[d.trailSlug];
        const ready = readiness[d.trailSlug];
        return (
          <div key={d.trailSlug} className="card mb-2">
            <div className="card-body">
              <div className="download-row">
                <div className="download-info">
                  <div className="card-title">{d.manifest.trail.title_en}</div>
                  <div className="gu text-soft text-small">{d.manifest.trail.title_gu}</div>
                  <div className="download-meta">
                    {t("downloadedVersion")}: v{d.version} · {d.assetCount} {t("assetsDownloaded")} ·{" "}
                    {formatBytes(d.totalBytes)}
                    {info?.updateAvailable && (
                      <span className="badge badge-warn" style={{ marginLeft: "0.5rem" }}>
                        {t("updateAvailable")} (v{info.latestVersion})
                      </span>
                    )}
                  </div>
                  {ready && (
                    <div className={`text-small ${ready.ok ? "text-soft" : "text-soft"}`} style={{ marginTop: "0.3rem" }}>
                      {ready.ok ? `✓ ${t("readinessOk")}` : `⚠ ${t("readinessMissing")} (${ready.missing.length})`}
                    </div>
                  )}
                </div>
                <div className="flex gap-1 flex-wrap">
                  <Link to={`/trails/${d.trailSlug}`} className="btn btn-secondary">{t("viewTrail")}</Link>
                  <Link to={`/trails/${d.trailSlug}/walk`} className="btn btn-primary">{t("startWalking")}</Link>
                  <button type="button" className="btn btn-ghost" onClick={() => handleReadiness(d.trailSlug)}>
                    {t("offlineReadinessCheck")}
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => handleDelete(d.trailSlug)}>
                    🗑 {t("deleteDownload")}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}