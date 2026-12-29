// Admin dashboard — content statistics and recently updated trails.
import { Link } from "react-router-dom";

import { api } from "../../api/client";
import { useFetch } from "../../hooks/useFetch";
import { useLanguage } from "../../i18n";
import { statusLabel, verificationStatusLabel } from "../../components/labels";

export default function Dashboard() {
  const { t } = useLanguage();
  const { data: dash, loading, error } = useFetch(() => api.adminDashboard(), []);

  if (loading) return <p className="text-soft">{t("loading")}</p>;
  if (error) return <p className="text-soft">{t("error")}</p>;
  if (!dash) return null;

  const stats = [
    { label: t("adminTotalTrails"), value: dash.total_trails },
    { label: t("adminPublished"), value: dash.published_trails },
    { label: t("adminDrafts"), value: dash.draft_trails },
    { label: t("adminTotalStops"), value: dash.total_stops },
    { label: t("adminLandmarks"), value: dash.total_landmarks },
    { label: t("adminAudioCompletion"), value: dash.audio_recorded },
    { label: t("adminUnverified"), value: dash.unverified_stops },
  ];

  return (
    <div>
      <div className="admin-header">
        <h1>{t("adminDashboard")}</h1>
        <Link to="/admin/trails" className="btn btn-primary">+ {t("adminNewTrail")}</Link>
      </div>

      <div className="stat-grid">
        {stats.map((s) => (
          <div key={s.label} className="stat-card">
            <div className="stat-value">{s.value}</div>
            <div className="stat-label">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="card mt-2">
        <div className="card-body">
          <h3>{t("adminVerificationBreakdown")}</h3>
          <div className="stat-grid">
            {Object.entries(dash.verification_breakdown).map(([key, count]) => (
              <div key={key} className="stat-card">
                <div className="stat-value">{count}</div>
                <div className="stat-label">{verificationStatusLabel(t, key)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card mt-2">
        <div className="card-body">
          <h3>{t("adminAudioByLanguage")}</h3>
          {Object.entries(dash.audio_by_language).map(([code, info]) => (
            <div key={code} className="download-row">
              <div className="download-info">
                <div className="card-title">{code === "en" ? t("english") : t("gujarati")}</div>
                <div className="download-meta">
                  {info.recorded} / {info.total} · {info.synthetic_placeholder} {t("adminSyntheticLabel")}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="card mt-2">
        <div className="card-body">
          <div className="flex items-center gap-1" style={{ flexWrap: "wrap" }}>
            <h3 style={{ flex: 1 }}>{t("adminReadinessSummary")}</h3>
            <Link to="/admin/readiness" className="btn btn-secondary">
              {t("adminReadiness")} →
            </Link>
          </div>
          <div className="stat-grid mt-2">
            <div className="stat-card">
              <div className="stat-value">{dash.submission_readiness.by_status.pending ?? 0}</div>
              <div className="stat-label">{t("adminReadinessPending")}</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">{dash.submission_readiness.by_status.in_progress ?? 0}</div>
              <div className="stat-label">{t("adminReadinessInProgress")}</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">{dash.submission_readiness.by_status.complete ?? 0}</div>
              <div className="stat-label">{t("adminReadinessComplete")}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          <h3>{t("adminRecentUpdates")}</h3>
          {dash.recently_updated.length === 0 && <p className="text-soft">{t("noResults")}</p>}
          {dash.recently_updated.map((tr) => (
            <div key={tr.slug} className="download-row">
              <div className="download-info">
                <div className="card-title">{tr.title_en}</div>
                <div className="download-meta">
                  {statusLabel(t, tr.status)} · v{tr.current_version} · {new Date(tr.updated_at).toLocaleDateString()}
                </div>
              </div>
              <Link to={`/admin/trails/${tr.slug}`} className="btn btn-secondary">
                {t("adminEditTrail")}
              </Link>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}