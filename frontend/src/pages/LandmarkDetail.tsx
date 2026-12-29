// Landmark detail — full bilingual profile with photo, timeline, facts,
// highlights, significance, etiquette, audio narration and related locations.
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { api } from "../api/client";
import AudioPlayer from "../components/AudioPlayer";
import { categoryLabel, pick } from "../components/labels";
import { isBookmarked, toggleBookmark } from "../offline/db";
import { useFetch } from "../hooks/useFetch";
import { useLanguage } from "../i18n";

export default function LandmarkDetail() {
  const { slug } = useParams<{ slug: string }>();
  const { t, lang } = useLanguage();
  const { data: landmark, loading, error } = useFetch(() => api.getLandmark(slug!), [slug]);
  const { data: allLandmarks } = useFetch(() => api.getLandmarks(), []);
  const [bookmarked, setBookmarked] = useState(false);

  useEffect(() => {
    if (slug) isBookmarked(slug).then(setBookmarked);
  }, [slug]);

  if (loading) return <p className="text-soft">{t("loading")}</p>;
  if (error || !landmark) return <p className="text-soft">{t("error")}</p>;

  const name = pick(lang, landmark.name_en, landmark.name_gu);
  const otherName = pick(lang, landmark.name_gu, landmark.name_en);
  const caption = pick(lang, landmark.image_caption_en, landmark.image_caption_gu);

  // Related locations: same category, excluding the current landmark.
  const related = (allLandmarks ?? [])
    .filter((l) => l.category === landmark.category && l.slug !== landmark.slug)
    .slice(0, 3);

  const handleBookmark = async () => {
    const now = await toggleBookmark(landmark.slug);
    setBookmarked(now);
  };

  return (
    <div>
      {/* Hero photo */}
      <div className="walk-photo mb-2">
        {landmark.photo_url ? (
          <img src={landmark.photo_url} alt={caption || name} style={{ aspectRatio: "16 / 9" }} />
        ) : (
          <div style={{ aspectRatio: "16 / 9", display: "grid", placeItems: "center", background: "var(--surface-2)" }}>
            {name}
          </div>
        )}
      </div>

      <div className="page-header">
        <div className="flex items-center gap-1 mb-1 flex-wrap">
          <span className="badge badge-accent">{categoryLabel(t, landmark.category)}</span>
          {landmark.period_en && <span className="badge">{pick(lang, landmark.period_en, landmark.period_gu)}</span>}
        </div>
        <h1>{name}</h1>
        <p className={`text-soft ${lang === "gu" ? "" : "gu"}`} style={{ marginBottom: "0.5rem" }}>
          {otherName}
        </p>
        {caption && <p className="text-small text-soft">{caption}</p>}
        <div className="flex gap-1 mt-2 flex-wrap">
          {landmark.trails.length > 0 && (
            <Link to={`/trails/${landmark.trails[0].slug}`} className="btn btn-primary">
              {t("addToTrail")} →
            </Link>
          )}
          <button type="button" className="btn btn-secondary" onClick={handleBookmark} aria-pressed={bookmarked}>
            {bookmarked ? "★" : "☆"} {t("navLandmarks")}
          </button>
        </div>
      </div>

      {/* Historical introduction */}
      <section className="walk-section">
        <h3>{t("aboutProject")}</h3>
        <p>{pick(lang, landmark.long_description_en, landmark.long_description_gu)}</p>
      </section>

      {/* Audio narration */}
      <section className="walk-section">
        <h3>{t("audioNarration")}</h3>
        <AudioPlayer
          en={{ url: landmark.narration_audio_en_url, duration_sec: null, source: "synthetic_placeholder" }}
          gu={{ url: landmark.narration_audio_gu_url, duration_sec: null, source: "synthetic_placeholder" }}
        />
        <details className="mt-2">
          <summary className="text-soft">{t("narrationLanguage")}</summary>
          <p className="text-small text-soft mt-1">
            <strong>EN:</strong> {landmark.narration_script_en}
          </p>
          <p className="text-small text-soft gu mt-1">
            <strong>ગુ:</strong> {landmark.narration_script_gu}
          </p>
        </details>
      </section>

      {/* Architectural highlights */}
      {landmark.architectural_highlights_en.length > 0 && (
        <section className="walk-section">
          <h3>{t("architecturalHighlights")}</h3>
          <ul style={{ margin: 0, paddingLeft: "1.2rem" }}>
            {pick(lang, landmark.architectural_highlights_en, landmark.architectural_highlights_gu).map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Interesting facts */}
      {landmark.facts_en.length > 0 && (
        <section className="walk-section">
          <h3>{t("interestingFacts")}</h3>
          <ul style={{ margin: 0, paddingLeft: "1.2rem" }}>
            {pick(lang, landmark.facts_en, landmark.facts_gu).map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Historical timeline */}
      {landmark.timeline.length > 0 && (
        <section className="walk-section">
          <h3>{t("historicalTimeline")}</h3>
          <ol style={{ margin: 0, paddingLeft: "1.2rem" }}>
            {landmark.timeline.map((entry, i) => (
              <li key={i} className="mb-1">
                <strong>{pick(lang, entry.year_en, entry.year_gu)}</strong> —{" "}
                {pick(lang, entry.event_en, entry.event_gu)}
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Cultural significance */}
      {landmark.cultural_significance_en && (
        <section className="walk-section">
          <h3>{t("culturalSignificance")}</h3>
          <p>{pick(lang, landmark.cultural_significance_en, landmark.cultural_significance_gu)}</p>
        </section>
      )}

      {/* Visitor etiquette */}
      {landmark.etiquette_en && (
        <section className="walk-section">
          <h3>{t("visitorEtiquette")}</h3>
          <p>{pick(lang, landmark.etiquette_en, landmark.etiquette_gu)}</p>
        </section>
      )}

      {/* Sources */}
      {landmark.sources.length > 0 && (
        <section className="walk-section">
          <h3>{t("sources")}</h3>
          <ul className="text-small text-soft" style={{ margin: 0, paddingLeft: "1.2rem" }}>
            {landmark.sources.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Related heritage locations */}
      {related.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>{t("relatedLocations")}</h2>
          </div>
          <div className="grid grid-3">
            {related.map((r) => (
              <Link key={r.slug} to={`/landmarks/${r.slug}`} className="card" style={{ textDecoration: "none", color: "inherit" }}>
                <div className="card-media">
                  {r.photo_url && <img src={r.photo_url} alt={pick(lang, r.name_en, r.name_gu)} loading="lazy" />}
                </div>
                <div className="card-body">
                  <div className="card-title">{pick(lang, r.name_en, r.name_gu)}</div>
                  <div className="card-subtitle">{categoryLabel(t, r.category)}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}