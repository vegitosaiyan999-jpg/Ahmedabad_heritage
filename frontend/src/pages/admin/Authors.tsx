// Author management — volunteer/admin profiles and roles.
//
// Only administrators can reach this page's mutating actions (enforced by the
// IsAdmin permission on the backend authors endpoint). Volunteers can view the
// list but the role change is an admin-only operation.
import { useEffect, useState } from "react";

import { api } from "../../api/client";
import type { Author } from "../../api/types";
import { useLanguage } from "../../i18n";

const ROLES = ["volunteer", "admin"] as const;

export default function Authors() {
  const { t } = useLanguage();
  const [authors, setAuthors] = useState<Author[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .adminListAuthors()
      .then((data) => {
        if (!cancelled) setAuthors(data);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <p className="text-soft">{t("loading")}</p>;
  if (error) return <p className="text-soft">{t("error")}</p>;
  if (!authors) return null;

  const changeRole = async (author: Author, role: string) => {
    setSavingId(author.id);
    setMessage(null);
    try {
      const updated = await api.adminUpdateAuthor(author.id, { role });
      setAuthors((prev) => (prev ? prev.map((a) => (a.id === author.id ? updated : a)) : [updated]));
      setMessage(t("adminSaved"));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div>
      <div className="admin-header">
        <div>
          <h1 style={{ marginBottom: "0.2rem" }}>{t("adminAuthors")}</h1>
          <p className="text-small text-soft">{t("adminAuthorsSubtitle")}</p>
        </div>
      </div>

      {message && (
        <div className="card mb-2">
          <div className="card-body">
            <p className="text-soft" role="status">✓ {message}</p>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-body">
          {authors.length === 0 && <p className="text-soft">{t("noResults")}</p>}
          {authors.map((author) => (
            <div key={author.id} className="download-row">
              <div className="download-info">
                <div className="card-title">{author.name}</div>
                <div className="download-meta">
                  {author.email || "—"}
                  {author.organisation ? ` · ${author.organisation}` : ""}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <label htmlFor={`author-role-${author.id}`} className="text-small text-soft">
                  {t("adminAuthorRole")}
                </label>
                <select
                  id={`author-role-${author.id}`}
                  value={author.role}
                  disabled={savingId === author.id}
                  onChange={(e) => changeRole(author, e.target.value)}
                  style={{ minHeight: 36 }}
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r === "admin" ? t("adminAuthorAdmin") : t("adminAuthorVolunteer")}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}