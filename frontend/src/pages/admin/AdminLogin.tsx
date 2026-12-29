// Volunteer/admin sign-in page (JWT authentication).
import { FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { api, getStoredTokens, storeTokens } from "../../api/client";
import { useLanguage } from "../../i18n";

export default function AdminLogin() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Redirect if already signed in.
  useEffect(() => {
    if (getStoredTokens()) navigate("/admin/dashboard", { replace: true });
  }, [navigate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const tokens = await api.adminLogin(username, password);
      storeTokens(tokens);
      navigate("/admin/dashboard", { replace: true });
    } catch {
      setError(t("adminLoginFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="app-container" style={{ justifyContent: "center", alignItems: "center" }}>
      <div className="card" style={{ maxWidth: 400, width: "100%", margin: "2rem 1rem" }}>
        <div className="card-body">
          <h1 style={{ fontSize: "1.4rem" }}>{t("adminTitle")}</h1>
          <p className="text-soft text-small mb-2">{t("adminUnauthorized")}</p>
          <form onSubmit={handleSubmit}>
            <div className="form-field mb-2">
              <label htmlFor="admin-user">{t("adminUsername")}</label>
              <input
                id="admin-user"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                required
              />
            </div>
            <div className="form-field mb-2">
              <label htmlFor="admin-pass">{t("adminPassword")}</label>
              <input
                id="admin-pass"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
            {error && (
              <p className="text-small mb-2" style={{ color: "#c0392b" }} role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? t("loading") : t("adminLoginButton")}
            </button>
          </form>
          <p className="text-small text-soft mt-3">
            Demo accounts — admin / Admin@Heritage2026! · volunteer / Volunteer@Heritage2026!
          </p>
        </div>
      </div>
    </div>
  );
}