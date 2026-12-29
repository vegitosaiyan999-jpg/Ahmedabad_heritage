// Trail card — cover photo, bilingual title, stops/distance/duration, actions.
import { Link } from "react-router-dom";

import type { Trail } from "../api/types";
import { useLanguage } from "../i18n";
import DownloadButton from "./DownloadButton";
import { categoryLabel, difficultyLabel, formatDuration, pick } from "./labels";

export default function TrailCard({ trail }: { trail: Trail }) {
  const { t, lang } = useLanguage();
  const title = pick(lang, trail.title_en, trail.title_gu);
  const desc = pick(lang, trail.description_en, trail.description_gu);

  return (
    <article className="card">
      <Link to={`/trails/${trail.slug}`} style={{ textDecoration: "none", color: "inherit" }}>
        <div className="card-media">
          {trail.cover_image_url ? (
            <img src={trail.cover_image_url} alt={title} loading="lazy" />
          ) : (
            <div
              style={{
                width: "100%",
                height: "100%",
                display: "grid",
                placeItems: "center",
                background: "var(--surface-2)",
                color: "var(--text-soft)",
              }}
            >
              {title}
            </div>
          )}
        </div>
        <div className="card-body">
          <div className="card-title">{title}</div>
          <div className="flex items-center gap-1 mb-1 flex-wrap">
            <span className="badge badge-accent">{categoryLabel(t, trail.category)}</span>
            <span className="badge">{difficultyLabel(t, trail.difficulty)}</span>
            {trail.stops_count != null && (
              <span className="badge">
                {trail.stops_count} {t("stopsCount")}
              </span>
            )}
          </div>
          <p className="card-desc">{desc}</p>
          <div className="text-small text-soft mb-2">
            {trail.distance_km != null ? `${trail.distance_km} km` : t("notVerified")} ·{" "}
            {trail.duration_min != null
              ? formatDuration(trail.duration_min, t("minutes"))
              : t("notVerified")}
          </div>
          <div className="card-actions" onClick={(e) => e.stopPropagation()}>
            <Link to={`/trails/${trail.slug}`} className="btn btn-secondary">
              {t("viewTrail")}
            </Link>
            <DownloadButton trailSlug={trail.slug} compact />
          </div>
        </div>
      </Link>
    </article>
  );
}