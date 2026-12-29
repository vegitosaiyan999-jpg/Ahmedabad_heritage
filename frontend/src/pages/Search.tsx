// Search across landmarks and published-trail stops (English + Gujarati).
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { api } from "../api/client";
import type { SearchResults } from "../api/types";
import { categoryLabel, pick } from "../components/labels";
import { useLanguage } from "../i18n";

export default function Search() {
  const { t, lang } = useLanguage();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);

  // Debounced search.
  useEffect(() => {
    if (!query.trim()) {
      setResults(null);
      return;
    }
    const handle = setTimeout(() => {
      setLoading(true);
      api
        .search(query.trim())
        .then(setResults)
        .catch(() => setResults(null))
        .finally(() => setLoading(false));
    }, 300);
    return () => clearTimeout(handle);
  }, [query]);

  return (
    <div>
      <div className="page-header">
        <h1>{t("navSearch")}</h1>
      </div>
      <div className="search-bar">
        <input
          type="search"
          className="search-input"
          placeholder={t("searchPlaceholder")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={t("searchPlaceholder")}
          autoFocus
        />
      </div>

      {loading && <p className="text-soft">{t("loading")}</p>}
      {results && results.landmarks.length === 0 && results.stops.length === 0 && (
        <p className="text-soft">{t("noResults")}</p>
      )}

      {results && results.landmarks.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>{t("searchResultsLandmarks")}</h2>
          </div>
          <div className="grid grid-3">
            {results.landmarks.map((l) => (
              <Link key={l.slug} to={`/landmarks/${l.slug}`} className="card" style={{ textDecoration: "none", color: "inherit" }}>
                <div className="card-media">
                  {l.photo_url && <img src={l.photo_url} alt={pick(lang, l.name_en, l.name_gu)} loading="lazy" />}
                </div>
                <div className="card-body">
                  <div className="card-title">{pick(lang, l.name_en, l.name_gu)}</div>
                  <div className="card-subtitle">{categoryLabel(t, l.category)}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {results && results.stops.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>{t("searchResultsStops")}</h2>
          </div>
          <div className="grid grid-2">
            {results.stops.map((s) => (
              <div key={s.id} className="card">
                <div className="card-body">
                  <div className="card-title">{pick(lang, s.name_en, s.name_gu)}</div>
                  <p className="card-desc">{pick(lang, s.description_en, s.description_gu)}</p>
                  {s.trail_slug && (
                    <Link to={`/trails/${s.trail_slug}`} className="text-small">
                      {t("viewTrail")} →
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}