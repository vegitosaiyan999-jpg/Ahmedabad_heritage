// Admin landmark overview — the nine profiled heritage locations.
import { Link } from "react-router-dom";

import { api } from "../../api/client";
import { useFetch } from "../../hooks/useFetch";
import { useLanguage } from "../../i18n";
import { categoryLabel } from "../../components/labels";

export default function AdminLandmarks() {
  const { t, lang } = useLanguage();
  const { data: landmarks, loading, error } = useFetch(() => api.getLandmarks(), []);

  return (
    <div>
      <div className="admin-header">
        <h1>{t("adminLandmarks")}</h1>
        <Link to="/landmarks" className="btn btn-secondary" target="_blank">
          {t("adminPreview")}
        </Link>
      </div>

      {loading && <p className="text-soft">{t("loading")}</p>}
      {error && <p className="text-soft">{t("error")}</p>}

      <div className="card">
        <div className="card-body">
          {landmarks?.map((l) => (
            <div key={l.slug} className="download-row">
              {l.photo_url && (
                <img
                  src={l.photo_url}
                  alt=""
                  style={{ width: 72, height: 48, objectFit: "cover", borderRadius: 8 }}
                />
              )}
              <div className="download-info">
                <div className="card-title">{lang === "gu" ? l.name_gu : l.name_en}</div>
                <div className="gu text-soft text-small">{lang === "gu" ? l.name_en : l.name_gu}</div>
                <div className="download-meta">{categoryLabel(t, l.category)}</div>
              </div>
              <Link to={`/landmarks/${l.slug}`} className="btn btn-ghost" target="_blank">
                {t("viewTrail")}
              </Link>
            </div>
          ))}
          {landmarks?.length === 0 && !loading && <p className="text-soft">{t("noResults")}</p>}
        </div>
      </div>
    </div>
  );
}