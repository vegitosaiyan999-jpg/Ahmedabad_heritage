// Submission readiness dashboard — real-world tasks tracked with evidence.
//
// Each item is a real-world submission-readiness task (physical-device testing,
// native-speaker review, field route verification, filmed demo, human audio
// recording, etc.). Items are marked complete only once an author records
// verification evidence, so automated tests and physical-device testing stay
// clearly distinguished.
import { useEffect, useState } from "react";

import { api } from "../../api/client";
import type { SubmissionReadinessItem } from "../../api/types";
import { useLanguage } from "../../i18n";
import { evidenceTypeLabel, readinessStatusLabel } from "../../components/labels";

const STATUS_OPTIONS = ["pending", "in_progress", "complete"] as const;
const EVIDENCE_TYPES = [
  "",
  "automated_test",
  "physical_device",
  "human_review",
  "field_visit",
  "video",
] as const;

export default function Readiness() {
  const { t } = useLanguage();
  const [items, setItems] = useState<SubmissionReadinessItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .adminListReadiness()
      .then((data) => {
        if (!cancelled) setItems(data);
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
  if (!items) return null;

  const counts = {
    pending: items.filter((i) => i.status === "pending").length,
    in_progress: items.filter((i) => i.status === "in_progress").length,
    complete: items.filter((i) => i.status === "complete").length,
  };

  const saveItem = async (item: SubmissionReadinessItem, changes: Partial<SubmissionReadinessItem>) => {
    setSavingId(item.id);
    setMessage(null);
    try {
      const updated = await api.adminUpdateReadiness(item.id, changes as Record<string, unknown>);
      setItems((prev) => (prev ? prev.map((i) => (i.id === item.id ? updated : i)) : [updated]));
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
          <h1 style={{ marginBottom: "0.2rem" }}>{t("adminReadiness")}</h1>
          <p className="text-small text-soft">{t("adminReadinessSubtitle")}</p>
        </div>
      </div>

      {message && (
        <div className="card mb-2">
          <div className="card-body">
            <p className="text-soft" role="status">✓ {message}</p>
          </div>
        </div>
      )}

      <div className="stat-grid mb-2">
        <div className="stat-card">
          <div className="stat-value">{counts.pending}</div>
          <div className="stat-label">{t("adminReadinessPending")}</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{counts.in_progress}</div>
          <div className="stat-label">{t("adminReadinessInProgress")}</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{counts.complete}</div>
          <div className="stat-label">{t("adminReadinessComplete")}</div>
        </div>
      </div>

      {items.length === 0 && <p className="text-soft">{t("noResults")}</p>}

      {items.map((item) => (
        <ReadinessCard
          key={item.id}
          item={item}
          saving={savingId === item.id}
          onSave={(changes) => saveItem(item, changes)}
        />
      ))}
    </div>
  );
}

interface ReadinessCardProps {
  item: SubmissionReadinessItem;
  saving: boolean;
  onSave: (changes: Partial<SubmissionReadinessItem>) => void;
}

function ReadinessCard({ item, saving, onSave }: ReadinessCardProps) {
  const { t } = useLanguage();
  const [draft, setDraft] = useState<Partial<SubmissionReadinessItem>>(item);

  useEffect(() => {
    setDraft((d) => ({ ...item, ...d }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id]);

  const set = (key: keyof SubmissionReadinessItem, value: string) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const save = () => {
    onSave({
      status: draft.status,
      evidence_type: draft.evidence_type,
      evidence: draft.evidence,
      reviewer: draft.reviewer,
    });
  };

  return (
    <div className="card mb-2">
      <div className="card-body">
        <div className="flex items-center gap-1 mb-2" style={{ flexWrap: "wrap" }}>
          <strong style={{ flex: 1 }}>{draft.title || item.title}</strong>
          <span
            className={`badge ${
              draft.status === "complete"
                ? "badge-success"
                : draft.status === "in_progress"
                  ? "badge-warn"
                  : ""
            }`}
          >
            {readinessStatusLabel(t, draft.status ?? item.status)}
          </span>
        </div>
        {draft.description && <p className="text-small text-soft mb-2">{draft.description}</p>}

        <div className="form-grid">
          <div className="form-field">
            <label htmlFor={`rd-status-${item.id}`}>{t("adminReadinessStatus")}</label>
            <select
              id={`rd-status-${item.id}`}
              value={draft.status ?? "pending"}
              onChange={(e) => set("status", e.target.value)}
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {readinessStatusLabel(t, s)}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor={`rd-evtype-${item.id}`}>{t("adminReadinessEvidenceType")}</label>
            <select
              id={`rd-evtype-${item.id}`}
              value={draft.evidence_type ?? ""}
              onChange={(e) => set("evidence_type", e.target.value)}
            >
              {EVIDENCE_TYPES.map((et) => (
                <option key={et || "none"} value={et}>
                  {et ? evidenceTypeLabel(t, et) : "—"}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor={`rd-reviewer-${item.id}`}>{t("adminReadinessReviewer")}</label>
            <input
              id={`rd-reviewer-${item.id}`}
              value={draft.reviewer ?? ""}
              onChange={(e) => set("reviewer", e.target.value)}
            />
          </div>
          <div className="form-field" style={{ gridColumn: "1 / -1" }}>
            <label htmlFor={`rd-evidence-${item.id}`}>{t("adminReadinessEvidence")}</label>
            <textarea
              id={`rd-evidence-${item.id}`}
              value={draft.evidence ?? ""}
              onChange={(e) => set("evidence", e.target.value)}
              placeholder={t("adminReadinessEvidence")}
            />
          </div>
        </div>

        <div className="flex gap-1 mt-2">
          <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
            {saving ? t("adminSaving") : `💾 ${t("save")}`}
          </button>
        </div>
      </div>
    </div>
  );
}