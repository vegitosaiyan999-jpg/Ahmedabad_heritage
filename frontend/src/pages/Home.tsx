// Home page — hero, explore trails, featured locations, recommended
// experiences, offline download, about the project and visitor preparation.
import { Link } from "react-router-dom";

import { api } from "../api/client";
import type { Trail } from "../api/types";
import { useFetch } from "../hooks/useFetch";
import { useLanguage } from "../i18n";
import type { TranslationKey } from "../i18n/en";
import LandmarkCard from "../components/LandmarkCard";
import TrailCard from "../components/TrailCard";
import { categoryLabel, difficultyLabel, pick } from "../components/labels";

export default function Home() {
  const { t, lang } = useLanguage();
  const { data: trails, loading: trailsLoading } = useFetch(() => api.getTrails(), []);
  const { data: landmarks, loading: landmarksLoading } = useFetch(() => api.getLandmarks(), []);

  const heroLandmark = landmarks?.[0];
  const heroImage = heroLandmark?.photo_url;

  // Recommendations derived from actual trail information (not fabricated).
  const recommendations = buildRecommendations(trails ?? [], t);

  return (
    <div>
      {/* Hero */}
      <section className="hero mb-2">
        {heroImage && (
          <div className="hero-media">
            <img src={heroImage} alt="" aria-hidden="true" />
          </div>
        )}
        <div className="hero-content">
          <h1>{t("tagline")}</h1>
          <p className="gu" style={{ fontSize: "1.15rem" }}>
            {t("taglineGu")}
          </p>
          <p>{t("homeIntro")}</p>
          <div className="hero-actions">
            <Link to="/trails" className="btn btn-primary btn-large">
              {t("exploreTrails")}
            </Link>
            <Link to="/landmarks" className="btn btn-secondary btn-large">
              {t("exploreAllLocations")}
            </Link>
            <Link to="/downloads" className="btn btn-ghost btn-large" style={{ color: "#fff" }}>
              {t("downloadOffline")}
            </Link>
          </div>
        </div>
      </section>

      {/* Explore Trails */}
      <section className="section">
        <div className="section-head">
          <h2>{t("navTrails")}</h2>
          <Link to="/trails">{t("exploreTrails")} →</Link>
        </div>
        {trailsLoading && <p className="text-soft">{t("loading")}</p>}
        {trails && (
          <div className="grid grid-2">
            {trails.slice(0, 4).map((trail) => (
              <TrailCard key={trail.slug} trail={trail} />
            ))}
          </div>
        )}
      </section>

      {/* Nine Featured Heritage Locations */}
      <section className="section">
        <div className="section-head">
          <h2>{t("featuredLocations")}</h2>
          <Link to="/landmarks">{t("exploreAllLocations")} →</Link>
        </div>
        {landmarksLoading && <p className="text-soft">{t("loading")}</p>}
        {landmarks && (
          <div className="grid grid-3">
            {landmarks.slice(0, 6).map((landmark) => (
              <LandmarkCard key={landmark.slug} landmark={landmark} />
            ))}
          </div>
        )}
      </section>

      {/* Recommended Experiences */}
      <section className="section">
        <div className="section-head">
          <h2>{t("recommendedExperiences")}</h2>
        </div>
        {trails && (
          <div className="grid grid-2">
            {recommendations.map((rec) => (
              <div key={rec.label} className="card">
                <div className="card-body">
                  <span className="badge badge-success mb-1">{rec.label}</span>
                  <div className="card-title">{pick(lang, rec.trail.title_en, rec.trail.title_gu)}</div>
                  <p className="card-desc">{pick(lang, rec.trail.description_en, rec.trail.description_gu)}</p>
                  <div className="flex items-center gap-1 mb-2 flex-wrap">
                    <span className="badge">{categoryLabel(t, rec.trail.category)}</span>
                    <span className="badge">{difficultyLabel(t, rec.trail.difficulty)}</span>
                    {rec.trail.stops_count != null && (
                      <span className="badge">
                        {rec.trail.stops_count} {t("stopsCount")}
                      </span>
                    )}
                  </div>
                  <Link to={`/trails/${rec.trail.slug}`} className="btn btn-primary">
                    {t("viewTrail")}
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Download for Offline Use */}
      <section className="section">
        <div className="card">
          <div className="card-body">
            <h2>{t("downloadOffline")}</h2>
            <p className="text-soft">{t("downloadsSubtitle")}</p>
            <div className="flex gap-1 flex-wrap">
              <Link to="/downloads" className="btn btn-primary">
                {t("navDownloads")}
              </Link>
              <Link to="/trails" className="btn btn-secondary">
                {t("exploreTrails")}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* About the heritage project + visitor preparation */}
      <section className="section grid grid-2">
        <div className="card">
          <div className="card-body">
            <h3>{t("aboutProject")}</h3>
            <p className="text-soft">{t("aboutProjectBody")}</p>
            <Link to="/about" className="btn btn-ghost">
              {t("aboutAhmedabad")} →
            </Link>
          </div>
        </div>
        <div className="card">
          <div className="card-body">
            <h3>{t("visitorPreparation")}</h3>
            <ul className="text-soft" style={{ margin: 0, paddingLeft: "1.2rem" }}>
              <li>{t("prepChargePhone")}</li>
              <li>{t("prepDownloadWifi")}</li>
              <li>{t("prepWater")}</li>
              <li>{t("prepShoes")}</li>
              <li>{t("prepRespect")}</li>
              <li>{t("prepRestrictions")}</li>
              <li>{t("prepKeepPhotos")}</li>
              <li>{t("prepTestOffline")}</li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}

// Build recommendation cards from real trail data.
function buildRecommendations(
  trails: Trail[],
  t: (key: TranslationKey) => string,
): { label: string; trail: Trail }[] {
  if (trails.length === 0) return [];
  const byStops = [...trails].sort(
    (a, b) => (a.stops_count ?? 0) - (b.stops_count ?? 0),
  );
  const recs: { label: string; trail: Trail }[] = [];
  const push = (label: string, trail?: Trail) => {
    if (trail && !recs.find((r) => r.trail.slug === trail.slug)) {
      recs.push({ label, trail });
    }
  };
  // Shortest experience (fewest stops) = best short heritage experience.
  push(t("bestShort") , byStops[0]);
  // Most stops = best historical / most comprehensive experience.
  push(t("bestHistorical") , byStops[byStops.length - 1]);
  // Old-city architecture: prefer an architecture/mixed category trail.
  const arch = trails.find((tr) => tr.category === "architecture" || tr.category === "mixed");
  push(t("bestOldCity") , arch ?? byStops[byStops.length - 1]);
  // Students: a moderate, content-rich walk.
  const student = trails.find((tr) => tr.difficulty === "moderate") ?? byStops[byStops.length - 1];
  push(t("bestStudents") , student);
  // First-time visitors: an easy experience.
  const firstTime = trails.find((tr) => tr.difficulty === "easy") ?? byStops[0];
  push(t("bestFirstTime") , firstTime);
  return recs.slice(0, 5);
}