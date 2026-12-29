// Amdavad Heritage Trails — routes and layouts.
import { useEffect, useState } from "react";
import { Link, NavLink, Navigate, Outlet, Route, Routes } from "react-router-dom";

import { useLanguage } from "./i18n";
import About from "./pages/About";
import AdminLandmarks from "./pages/admin/AdminLandmarks";
import AdminLogin from "./pages/admin/AdminLogin";
import AdminShell from "./pages/admin/AdminShell";
import AdminTrails from "./pages/admin/AdminTrails";
import Authors from "./pages/admin/Authors";
import Dashboard from "./pages/admin/Dashboard";
import Readiness from "./pages/admin/Readiness";
import TrailEditor from "./pages/admin/TrailEditor";
import Downloads from "./pages/Downloads";
import Home from "./pages/Home";
import LandmarkDetail from "./pages/LandmarkDetail";
import Landmarks from "./pages/Landmarks";
import Search from "./pages/Search";
import TrailDetail from "./pages/TrailDetail";
import Trails from "./pages/Trails";
import Walk from "./pages/Walk";

const CONTRAST_KEY = "aheritage-contrast";

function VisitorLayout() {
  const { t, lang, setLang } = useLanguage();
  const [highContrast, setHighContrast] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CONTRAST_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle("high-contrast", highContrast);
    try {
      localStorage.setItem(CONTRAST_KEY, highContrast ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [highContrast]);

  return (
    <div className="app-container">
      <header className="site-header">
        <div className="header-inner">
          <Link to="/" className="brand" style={{ textDecoration: "none" }}>
            <span className="brand-mark" aria-hidden="true">
              अ
            </span>
            <span>
              <span className="brand-name">{t("appName")}</span>
              <span className="brand-sub gu">{t("appNameGu")}</span>
            </span>
          </Link>
          <nav className="main-nav" aria-label="Primary">
            <NavLink to="/" end>
              {t("navHome")}
            </NavLink>
            <NavLink to="/trails">{t("navTrails")} </NavLink>
            <NavLink to="/landmarks">{t("navLandmarks")}</NavLink>
            <NavLink to="/downloads">{t("navDownloads")}</NavLink>
            <NavLink to="/about">{t("navAbout")}</NavLink>
            <NavLink to="/search">{t("navSearch")}</NavLink>
          </nav>
          <div className="flex items-center gap-1">
            <div className="lang-switcher" role="group" aria-label={t("changeLanguage")}>
              <button
                type="button"
                className={lang === "en" ? "active" : ""}
                onClick={() => setLang("en")}
                aria-pressed={lang === "en"}
              >
                EN
              </button>
              <button
                type="button"
                className={lang === "gu" ? "active" : ""}
                onClick={() => setLang("gu")}
                aria-pressed={lang === "gu"}
              >
                ગુ
              </button>
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: 36, padding: "0.35rem 0.7rem", fontSize: "0.8rem" }}
              onClick={() => setHighContrast((v) => !v)}
              aria-pressed={highContrast}
              title={highContrast ? t("standardContrast") : t("highContrast")}
            >
              {highContrast ? "◐" : "◑"}
            </button>
          </div>
        </div>
      </header>
      <main className="page">
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="footer-inner">
          <div className="footer-cols">
            <div>
              <h4>{t("appName")}</h4>
              <p className="gu" style={{ color: "var(--sandstone-light)" }}>
                {t("appNameGu")}
              </p>
              <p className="text-small" style={{ color: "var(--sandstone-light)" }}>
                {t("tagline")}
              </p>
            </div>
            <div>
              <h4>{t("navTrails")}</h4>
              <p>
                <Link to="/trails">{t("exploreTrails")}</Link>
              </p>
              <p>
                <Link to="/landmarks">{t("exploreAllLocations")}</Link>
              </p>
              <p>
                <Link to="/downloads">{t("downloadOffline")}</Link>
              </p>
            </div>
            <div>
              <h4>{t("navAbout")}</h4>
              <p>
                <Link to="/about">{t("aboutAhmedabad")}</Link>
              </p>
              <p>
                <Link to="/admin/login">{t("navAdmin")}</Link>
              </p>
            </div>
          </div>
          <div className="footer-bottom">
            {t("unescoRecognition")} · © {new Date().getFullYear()} {t("appName")}
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<VisitorLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/trails" element={<Trails />} />
        <Route path="/trails/:slug" element={<TrailDetail />} />
        <Route path="/landmarks" element={<Landmarks />} />
        <Route path="/landmarks/:slug" element={<LandmarkDetail />} />
        <Route path="/downloads" element={<Downloads />} />
        <Route path="/about" element={<About />} />
        <Route path="/search" element={<Search />} />
      </Route>

      {/* Full-screen, distraction-free walking experience. */}
      <Route path="/trails/:slug/walk" element={<Walk />} />

      {/* Volunteer / admin panel. */}
      <Route path="/admin/login" element={<AdminLogin />} />
      <Route path="/admin" element={<AdminShell />}>
        <Route index element={<Navigate to="/admin/dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="trails" element={<AdminTrails />} />
        <Route path="trails/:slug" element={<TrailEditor />} />
        <Route path="landmarks" element={<AdminLandmarks />} />
        <Route path="readiness" element={<Readiness />} />
        <Route path="authors" element={<Authors />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}