// Landmark card — photograph, bilingual name, intro, category, explore action.
import { Link } from "react-router-dom";

import type { Landmark } from "../api/types";
import { useLanguage } from "../i18n";
import { categoryLabel, pick } from "./labels";

export default function LandmarkCard({ landmark }: { landmark: Landmark }) {
  const { t, lang } = useLanguage();
  const name = pick(lang, landmark.name_en, landmark.name_gu);
  const otherName = pick(lang, landmark.name_gu, landmark.name_en);
  const intro = pick(lang, landmark.short_intro_en, landmark.short_intro_gu);
  const caption = pick(lang, landmark.image_caption_en, landmark.image_caption_gu);

  return (
    <article className="card">
      <Link to={`/landmarks/${landmark.slug}`} aria-label={name} style={{ textDecoration: "none", color: "inherit" }}>
        <div className="card-media">
          {landmark.photo_url ? (
            <img src={landmark.photo_url} alt={caption || name} loading="lazy" />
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
              {name}
            </div>
          )}
        </div>
        <div className="card-body">
          <div className="card-title">{name}</div>
          <div className={`card-subtitle ${lang === "gu" ? "gu" : ""}`}>{otherName}</div>
          <span className="badge badge-accent mb-1">{categoryLabel(t, landmark.category)}</span>
          <p className="card-desc">{intro}</p>
          {landmark.visit_duration_min != null && (
            <div className="text-small text-soft mb-1">
              {t("visitDuration")}: {landmark.visit_duration_min} {t("minutes")}
            </div>
          )}
          <div className="card-actions">
            <span className="btn btn-primary">{t("navLandmarks")} →</span>
          </div>
        </div>
      </Link>
    </article>
  );
}