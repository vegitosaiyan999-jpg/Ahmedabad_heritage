// Admin trail list + create-new-trail form.
import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { api } from "../../api/client";
import { useFetch } from "../../hooks/useFetch";
import { useLanguage } from "../../i18n";
import { statusLabel } from "../../components/labels";

const CATEGORIES = ["architecture", "religious", "freedom-movement", "urban-heritage", "mixed"];

export default function AdminTrails() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { data: trails, loading, error } = useFetch(() => api.adminListTrails(), []);
  const [showForm, setShowForm] = useState(false);

  // New-trail form state.
  const [titleEn, setTitleEn] = useState("");
  const [titleGu, setTitleGu] = useState("");
  const [descEn, setDescEn] = useState("");
  const [descGu, setDescGu] = useState("");
  const [category, setCategory] = useState("mixed");
  const [difficulty, setDifficulty] = useState("easy");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setCreateError(null);
    try {
      const slug = titleEn
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const trail = await api.adminCreateTrail({
        slug: slug || `trail-${Date.now()}`,
        title_en: titleEn,
        title_gu: titleGu || titleEn,
        description_en: descEn,
        description_gu: descGu || descEn,
        category,
        difficulty,
        status: "draft",
      });
      navigate(`/admin/trails/${trail.slug}`);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Create failed");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div>
      <div className="admin-header">
        <h1>{t("adminTrails")}</h1>
        <button type="button" className="btn btn-primary" onClick={() => setShowForm((v) => !v)}>
          + {t("adminNewTrail")}
        </button>
      </div>

      {showForm && (
        <div className="card mb-2">
          <div className="card-body">
            <h3>{t("adminNewTrail")}</h3>
            <form onSubmit={handleCreate}>
              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="nt-title-en">{t("adminTrailTitleEn")}</label>
                  <input id="nt-title-en" value={titleEn} onChange={(e) => setTitleEn(e.target.value)} required />
                </div>
                <div className="form-field">
                  <label htmlFor="nt-title-gu">{t("adminTrailTitleGu")}</label>
                  <input id="nt-title-gu" value={titleGu} onChange={(e) => setTitleGu(e.target.value)} className="gu" />
                </div>
                <div className="form-field">
                  <label htmlFor="nt-cat">{t("adminCategory")}</label>
                  <select id="nt-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="nt-diff">{t("adminDifficulty")}</label>
                  <select id="nt-diff" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                    <option value="easy">{t("difficultyEasy")}</option>
                    <option value="moderate">{t("difficultyModerate")}</option>
                  </select>
                </div>
                <div className="form-field" style={{ gridColumn: "1 / -1" }}>
                  <label htmlFor="nt-desc-en">{t("adminTrailDescriptionEn")}</label>
                  <textarea id="nt-desc-en" value={descEn} onChange={(e) => setDescEn(e.target.value)} />
                </div>
                <div className="form-field" style={{ gridColumn: "1 / -1" }}>
                  <label htmlFor="nt-desc-gu">{t("adminTrailDescriptionGu")}</label>
                  <textarea id="nt-desc-gu" value={descGu} onChange={(e) => setDescGu(e.target.value)} className="gu" />
                </div>
              </div>
              {createError && (
                <p className="text-small mt-1" style={{ color: "#c0392b" }} role="alert">{createError}</p>
              )}
              <div className="flex gap-1 mt-2">
                <button type="submit" className="btn btn-primary" disabled={creating}>
                  {creating ? t("adminSaving") : t("save")}
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}>
                  {t("cancel")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {loading && <p className="text-soft">{t("loading")}</p>}
      {error && <p className="text-soft">{t("error")}</p>}

      <div className="card">
        <div className="card-body">
          {trails?.map((trail) => (
            <div key={trail.slug} className="download-row">
              <div className="download-info">
                <div className="card-title">{trail.title_en}</div>
                <div className="gu text-soft text-small">{trail.title_gu}</div>
                <div className="download-meta">
                  {statusLabel(t, trail.status)} · v{trail.current_version} · {trail.stops_count ?? 0} {t("stopsCount")}
                </div>
              </div>
              <div className="flex gap-1">
                <Link to={`/admin/trails/${trail.slug}`} className="btn btn-secondary">
                  {t("adminEditTrail")}
                </Link>
                <Link to={`/trails/${trail.slug}`} className="btn btn-ghost">
                  {t("adminPreview")}
                </Link>
              </div>
            </div>
          ))}
          {trails?.length === 0 && !loading && <p className="text-soft">{t("noResults")}</p>}
        </div>
      </div>
    </div>
  );
}