// Trail discovery — filter by category and difficulty, browse trail cards.
import { useState } from "react";

import { api } from "../api/client";
import TrailCard from "../components/TrailCard";
import { useFetch } from "../hooks/useFetch";
import { useLanguage } from "../i18n";

const CATEGORY_FILTERS = ["all", "architecture", "religious", "freedom-movement", "urban-heritage", "mixed"] as const;
const DIFFICULTY_FILTERS = ["all", "easy", "moderate"] as const;

export default function Trails() {
  const { t } = useLanguage();
  const { data: trails, loading, error } = useFetch(() => api.getTrails(), []);
  const [category, setCategory] = useState<string>("all");
  const [difficulty, setDifficulty] = useState<string>("all");

  const filtered = (trails ?? []).filter((trail) => {
    if (category !== "all" && trail.category !== category) return false;
    if (difficulty !== "all" && trail.difficulty !== difficulty) return false;
    return true;
  });

  return (
    <div>
      <div className="page-header">
        <h1>{t("trailsTitle")}</h1>
        <p>{t("trailsSubtitle")}</p>
      </div>

      <div className="filter-bar" role="group" aria-label={t("filterCategory")}>
        <span className="filter-label">{t("filterCategory")}:</span>
        {CATEGORY_FILTERS.map((c) => (
          <button
            key={c}
            type="button"
            className={`filter-chip ${category === c ? "active" : ""}`}
            onClick={() => setCategory(c)}
            aria-pressed={category === c}
          >
            {c === "all" ? t("filterAll") : categoryLabelFor(t, c)}
          </button>
        ))}
      </div>
      <div className="filter-bar" role="group" aria-label={t("filterDifficulty")}>
        <span className="filter-label">{t("filterDifficulty")}:</span>
        {DIFFICULTY_FILTERS.map((d) => (
          <button
            key={d}
            type="button"
            className={`filter-chip ${difficulty === d ? "active" : ""}`}
            onClick={() => setDifficulty(d)}
            aria-pressed={difficulty === d}
          >
            {d === "all" ? t("filterAll") : d === "easy" ? t("difficultyEasy") : t("difficultyModerate")}
          </button>
        ))}
      </div>

      {loading && <p className="text-soft">{t("loading")}</p>}
      {error && <p className="text-soft">{t("error")}</p>}
      {filtered.length === 0 && !loading && <p className="text-soft">{t("noResults")}</p>}
      <div className="grid grid-2">
        {filtered.map((trail) => (
          <TrailCard key={trail.slug} trail={trail} />
        ))}
      </div>
    </div>
  );
}

function categoryLabelFor(t: (key: never) => string, category: string): string {
  // Reuse the same mapping as the shared label helper.
  const map: Record<string, string> = {
    architecture: t("categoryArchitecture" as never),
    religious: t("categoryReligious" as never),
    "freedom-movement": t("categoryFreedomMovement" as never),
    "urban-heritage": t("categoryUrbanHeritage" as never),
    mixed: t("categoryMixed" as never),
  };
  return map[category] ?? category;
}