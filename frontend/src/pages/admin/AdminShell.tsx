// Admin shell — sidebar layout protecting the authoring routes.
import { useEffect } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";

import { clearTokens, getStoredTokens } from "../../api/client";
import { useLanguage } from "../../i18n";

export default function AdminShell() {
  const { t } = useLanguage();
  const navigate = useNavigate();

  // Redirect to login when no token is present.
  useEffect(() => {
    if (!getStoredTokens()) navigate("/admin/login", { replace: true });
  }, [navigate]);

  const handleLogout = () => {
    clearTokens();
    navigate("/admin/login", { replace: true });
  };

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <Link to="/" className="brand" style={{ textDecoration: "none" }}>
          <span className="brand-mark" aria-hidden="true">અ</span>
          <span>
            <span className="brand-name" style={{ color: "var(--ivory)" }}>{t("appName")}</span>
            <span className="brand-sub" style={{ color: "var(--sandstone-light)" }}>{t("adminTitle")}</span>
          </span>
        </Link>
        <nav className="admin-nav" aria-label="Admin">
          <NavLink to="/admin/dashboard">{t("adminDashboard")}</NavLink>
          <NavLink to="/admin/trails">{t("adminTrails")}</NavLink>
          <NavLink to="/admin/landmarks">{t("adminLandmarks")}</NavLink>
          <NavLink to="/admin/readiness">{t("adminReadiness")}</NavLink>
          <NavLink to="/admin/authors">{t("adminAuthors")}</NavLink>
          <NavLink to="/">{t("navHome")}</NavLink>
        </nav>
        <button type="button" className="btn btn-secondary mt-3" onClick={handleLogout} style={{ width: "100%" }}>
          {t("adminLogout")}
        </button>
      </aside>
      <main className="admin-main">
        <Outlet />
      </main>
    </div>
  );
}