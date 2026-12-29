// One-click "Download for Offline" button with live progress and retry.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { downloadTrail, type DownloadProgress } from "../offline/downloadManager";
import { getDownload } from "../offline/db";
import { useLanguage } from "../i18n";
import { formatBytes } from "./labels";

interface DownloadButtonProps {
  trailSlug: string;
  compact?: boolean;
}

export default function DownloadButton({ trailSlug, compact = false }: DownloadButtonProps) {
  const { t } = useLanguage();
  const [state, setState] = useState<"idle" | "downloading" | "done" | "failed">("idle");
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [alreadyDownloaded, setAlreadyDownloaded] = useState(false);

  useEffect(() => {
    getDownload(trailSlug).then((record) => {
      setAlreadyDownloaded(record?.status === "complete");
    });
  }, [trailSlug]);

  const start = async () => {
    setState("downloading");
    setProgress(null);
    try {
      await downloadTrail(trailSlug, setProgress);
      setState("done");
      setAlreadyDownloaded(true);
    } catch {
      setState("failed");
    }
  };

  if (alreadyDownloaded && state === "idle") {
    return (
      <Link to="/downloads" className="btn btn-secondary" style={compact ? { minHeight: 40, padding: "0.4rem 0.8rem" } : undefined}>
        ✓ {t("downloaded")}
      </Link>
    );
  }

  const pct =
    progress && progress.total > 0
      ? Math.round((progress.downloaded / progress.total) * 100)
      : 0;

  return (
    <div style={{ minWidth: compact ? 150 : undefined }}>
      <button
        type="button"
        className={`btn ${state === "failed" ? "btn-secondary" : "btn-primary"}`}
        style={compact ? { minHeight: 40, padding: "0.4rem 0.8rem", fontSize: "0.85rem" } : undefined}
        onClick={start}
        disabled={state === "downloading"}
      >
        {state === "downloading"
          ? `${t("downloadProgress")} ${pct}%`
          : state === "failed"
            ? `${t("retry")} — ${t("downloadFailed")}`
            : state === "done"
              ? t("downloadComplete")
              : t("downloadTrail")}
      </button>
      {state === "downloading" && progress && (
        <div className="mt-1">
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${pct}%` }} />
          </div>
          <div className="progress-meta">
            <span>
              {progress.downloaded}/{progress.total} {t("assetsDownloaded")}
            </span>
            <span>{formatBytes(progress.bytes)} / {formatBytes(progress.totalBytes)}</span>
          </div>
        </div>
      )}
      {state === "failed" && (
        <div className="text-small text-soft mt-1">{t("downloadFailed")} — {t("retry")}</div>
      )}
    </div>
  );
}