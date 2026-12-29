// Trail detail — overview, stops, download status and start action.
import { Link, useParams } from "react-router-dom";

import { api } from "../api/client";
import DownloadButton from "../components/DownloadButton";
import { categoryLabel, difficultyLabel, formatDuration, pick, statusLabel, verificationStatusLabel } from "../components/labels";
import { getDownload } from "../offline/db";
import { useFetch } from "../hooks/useFetch";
import { useLanguage } from "../i18n";
import { useEffect, useState } from "react";

export default function TrailDetail() {
  const { slug } = useParams<{ slug: string }>();
  const { t, lang } = useLanguage();
  const { data: trail, loading, error } = useFetch(() => api.getTrail(slug!), [slug]);
  const [downloaded, setDownloaded] = useState(false);

  useEffect(() => {
    if (slug) {
      getDownload(slug).then((record) => setDownloaded(record?.status === "complete"));
    }
  }, [slug]);

  if (loading) return <p className="text-soft">{t("loading")}</p>;
  if (error || !trail) return <p className="text-soft">{t("error")}</p>;

  const title = pick(lang, trail.title_en, trail.title_gu);

  return (
    <div>
      <div className="page-header">
        <div className="flex items-center gap-1 mb-1 flex-wrap">
          <span className="badge badge-accent">{categoryLabel(t, trail.category)}</span>
          <span className="badge">{difficultyLabel(t, trail.difficulty)}</span>
          <span className={`badge ${downloaded ? "badge-success" : ""}`}>
            {downloaded ? t("downloaded") : t("notDownloaded")}
          </span>
          {trail.status !== "published" && (
            <span className="badge badge-warn">{statusLabel(t, trail.status)}</span>
          )}
        </div>
        <h1>{title}</h1>
        {lang === "en" && (
          <p className="gu text-soft" style={{ marginBottom: "0.5rem" }}>
            {trail.title_gu}
          </p>
        )}
        <p>{pick(lang, trail.description_en, trail.description_gu)}</p>
      </div>

      {/* Overview stats */}
      <div className="card mb-2">
        <div className="card-body">
          <h3>{t("trailOverview")}</h3>
          <div className="grid grid-3 mt-1">
            <div>
              <div className="stat-label">{t("totalStops")}</div>
              <div className="stat-value">{trail.stops.length}</div>
            </div>
            <div>
              <div className="stat-label">{t("distance")}</div>
              <div className="stat-value" style={{ fontSize: "1.2rem" }}>
                {trail.distance_km != null ? `${trail.distance_km} km` : t("notVerified")}
              </div>
            </div>
            <div>
              <div className="stat-label">{t("estimatedDuration")}</div>
              <div className="stat-value" style={{ fontSize: "1.2rem" }}>
                {trail.duration_min != null
                  ? formatDuration(trail.duration_min, t("minutes"))
                  : t("notVerified")}
              </div>
            </div>
          </div>
          <div className="text-small text-soft mt-2">
            {t("startTrail")}: {pick(lang, trail.start_location_en, trail.start_location_gu)} →{" "}
            {pick(lang, trail.end_location_en, trail.end_location_gu)}
          </div>
          <div className="flex gap-1 mt-2 flex-wrap">
            <Link to={`/trails/${trail.slug}/walk`} className="btn btn-primary btn-large">
              {t("startWalking")} →
            </Link>
            <DownloadButton trailSlug={trail.slug} />
          </div>
        </div>
      </div>

      {/* Stops */}
      <div className="section-head">
        <h2>{t("stopsLabel")} ({trail.stops.length})</h2>
      </div>
      <div className="grid grid-2">
        {trail.stops.map((stop) => (
          <div key={stop.id} className="card">
            <div className="card-body">
              <div className="flex items-center gap-1 mb-1">
                <span className="walk-stop-num" style={{ width: 28, height: 28, fontSize: "0.85rem" }}>
                  {stop.sequence}
                </span>
                <div className="card-title" style={{ margin: 0 }}>
                  {pick(lang, stop.name_en, stop.name_gu)}
                </div>
              </div>
              {stop.landmark_slug != null && (
                <Link to={`/landmarks/${stop.landmark_slug}`} className="text-small mb-1" style={{ display: "inline-block" }}>
                  {t("navLandmarks")} →
                </Link>
              )}
              <p className="card-desc">{pick(lang, stop.description_en, stop.description_gu)}</p>
              <div className="text-small text-soft">
                {verificationStatusLabel(t, stop.verification_status)} ·{" "}
                {stop.narrations.length} {t("audioNarration")}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}