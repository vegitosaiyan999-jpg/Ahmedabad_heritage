// Trail editor — edit trail fields, add/edit/reorder/delete stops, upload
// photographs, record or upload bilingual narration, and publish a new version.
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { api } from "../../api/client";
import type { Stop } from "../../api/types";
import { useFetch } from "../../hooks/useFetch";
import { useLanguage } from "../../i18n";
import { statusLabel } from "../../components/labels";
import AudioRecorder from "./AudioRecorder";

const CATEGORIES = ["architecture", "religious", "freedom-movement", "urban-heritage", "mixed"];
const STATUSES = [
  "draft",
  "needs_content_review",
  "needs_gujarati_review",
  "needs_audio_recording",
  "needs_route_verification",
  "published",
];

interface TrailForm {
  title_en: string;
  title_gu: string;
  description_en: string;
  description_gu: string;
  category: string;
  difficulty: string;
  distance_km: string;
  duration_min: string;
  start_location_en: string;
  start_location_gu: string;
  end_location_en: string;
  end_location_gu: string;
  status: string;
}

export default function TrailEditor() {
  const { slug } = useParams<{ slug: string }>();
  const { t } = useLanguage();
  const { data: trail, loading, error } = useFetch(() => api.adminGetTrail(slug!), [slug]);

  const [form, setForm] = useState<TrailForm | null>(null);
  const [stops, setStops] = useState<Stop[]>([]);
  const [savingTrail, setSavingTrail] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  useEffect(() => {
    if (trail) {
      setForm({
        title_en: trail.title_en,
        title_gu: trail.title_gu,
        description_en: trail.description_en,
        description_gu: trail.description_gu,
        category: trail.category,
        difficulty: trail.difficulty,
        distance_km: trail.distance_km != null ? String(trail.distance_km) : "",
        duration_min: trail.duration_min != null ? String(trail.duration_min) : "",
        start_location_en: trail.start_location_en,
        start_location_gu: trail.start_location_gu,
        end_location_en: trail.end_location_en,
        end_location_gu: trail.end_location_gu,
        status: trail.status,
      });
      setStops(trail.stops);
    }
  }, [trail]);

  if (loading) return <p className="text-soft">{t("loading")}</p>;
  if (error || !trail || !form) return <p className="text-soft">{t("error")}</p>;

  const setField = (key: keyof TrailForm, value: string) =>
    setForm((f) => (f ? { ...f, [key]: value } : f));

  const saveTrail = async () => {
    setSavingTrail(true);
    setMessage(null);
    try {
      await api.adminUpdateTrail(trail.slug, {
        title_en: form.title_en,
        title_gu: form.title_gu,
        description_en: form.description_en,
        description_gu: form.description_gu,
        category: form.category,
        difficulty: form.difficulty,
        distance_km: form.distance_km ? Number(form.distance_km) : null,
        duration_min: form.duration_min ? Number(form.duration_min) : null,
        start_location_en: form.start_location_en,
        start_location_gu: form.start_location_gu,
        end_location_en: form.end_location_en,
        end_location_gu: form.end_location_gu,
        status: form.status,
      });
      setMessage(t("adminSaved"));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSavingTrail(false);
    }
  };

  const addStop = async () => {
    try {
      const created = (await api.adminCreateStop(trail.id, {
        sequence: stops.length + 1,
        name_en: "New Stop",
        name_gu: "નવો મુકામ",
        description_en: "",
        description_gu: "",
        directions_text_en: "",
        directions_text_gu: "",
        verification_status: "draft",
      })) as Stop;
      setStops((prev) => [...prev, created]);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Add stop failed");
    }
  };

  const updateStopLocal = (stopId: number, changes: Partial<Stop>) => {
    setStops((prev) => prev.map((s) => (s.id === stopId ? { ...s, ...changes } : s)));
  };

  const saveStop = async (stopId: number, changes: Partial<Stop>) => {
    try {
      await api.adminUpdateStop(stopId, changes);
      updateStopLocal(stopId, changes);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Stop save failed");
    }
  };

  const deleteStop = async (stopId: number) => {
    try {
      await api.adminDeleteStop(stopId);
      setStops((prev) => prev.filter((s) => s.id !== stopId));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Stop delete failed");
    }
  };

  const reorder = async (from: number, to: number) => {
    if (from === to) return;
    const next = [...stops];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setStops(next);
    try {
      await api.adminReorderStops(trail.id, next.map((s) => s.id));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Reorder failed");
    }
  };

  const uploadStopImage = async (stopId: number, file: File) => {
    try {
      const uploaded = await api.adminUploadImage(file);
      const url = uploaded.webp_url || uploaded.url;
      await api.adminUpdateStop(stopId, { photo_webp: url });
      updateStopLocal(stopId, { image_url: url });
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Image upload failed");
    }
  };

  const publish = async () => {
    setPublishing(true);
    setMessage(null);
    try {
      const res = (await api.adminPublishTrail(trail.slug)) as { version: number };
      setMessage(`${t("adminPublishSuccess")} (v${res.version})`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Publish failed");
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div>
      <div className="admin-header">
        <div>
          <h1 style={{ marginBottom: "0.2rem" }}>{t("adminEditTrail")}</h1>
          <div className="flex items-center gap-1">
            <span className={`badge ${form.status === "published" ? "badge-success" : "badge-warn"}`}>
              {statusLabel(t, form.status)}
            </span>
            <span className="text-small text-soft">v{trail.current_version}</span>
          </div>
        </div>
        <div className="flex gap-1">
          <Link to={`/trails/${trail.slug}`} className="btn btn-secondary" target="_blank">
            {t("adminPreview")}
          </Link>
          <button type="button" className="btn btn-primary" onClick={publish} disabled={publishing}>
            {publishing ? t("adminSaving") : `🚀 ${t("adminPublish")}`}
          </button>
        </div>
      </div>

      {message && (
        <div className="card mb-2">
          <div className="card-body">
            <p className="text-soft" role="status">✓ {message}</p>
          </div>
        </div>
      )}
      <p className="text-small text-soft mb-2">{t("adminPublishNote")}</p>

      {/* Trail fields */}
      <div className="card mb-2">
        <div className="card-body">
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="te-title-en">{t("adminTrailTitleEn")}</label>
              <input id="te-title-en" value={form.title_en} onChange={(e) => setField("title_en", e.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="te-title-gu">{t("adminTrailTitleGu")}</label>
              <input id="te-title-gu" className="gu" value={form.title_gu} onChange={(e) => setField("title_gu", e.target.value)} />
            </div>
            <div className="form-field" style={{ gridColumn: "1 / -1" }}>
              <label htmlFor="te-desc-en">{t("adminTrailDescriptionEn")}</label>
              <textarea id="te-desc-en" value={form.description_en} onChange={(e) => setField("description_en", e.target.value)} />
            </div>
            <div className="form-field" style={{ gridColumn: "1 / -1" }}>
              <label htmlFor="te-desc-gu">{t("adminTrailDescriptionGu")}</label>
              <textarea id="te-desc-gu" className="gu" value={form.description_gu} onChange={(e) => setField("description_gu", e.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="te-cat">{t("adminCategory")}</label>
              <select id="te-cat" value={form.category} onChange={(e) => setField("category", e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="te-diff">{t("adminDifficulty")}</label>
              <select id="te-diff" value={form.difficulty} onChange={(e) => setField("difficulty", e.target.value)}>
                <option value="easy">{t("difficultyEasy")}</option>
                <option value="moderate">{t("difficultyModerate")}</option>
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="te-dist">{t("adminDistanceKm")}</label>
              <input id="te-dist" type="number" step="0.1" value={form.distance_km} onChange={(e) => setField("distance_km", e.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="te-dur">{t("adminDurationMin")}</label>
              <input id="te-dur" type="number" value={form.duration_min} onChange={(e) => setField("duration_min", e.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="te-start-en">{t("adminStartLocation")} (EN)</label>
              <input id="te-start-en" value={form.start_location_en} onChange={(e) => setField("start_location_en", e.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="te-start-gu">{t("adminStartLocation")} (GU)</label>
              <input id="te-start-gu" className="gu" value={form.start_location_gu} onChange={(e) => setField("start_location_gu", e.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="te-end-en">{t("adminEndLocation")} (EN)</label>
              <input id="te-end-en" value={form.end_location_en} onChange={(e) => setField("end_location_en", e.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="te-end-gu">{t("adminEndLocation")} (GU)</label>
              <input id="te-end-gu" className="gu" value={form.end_location_gu} onChange={(e) => setField("end_location_gu", e.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="te-status">{t("adminStatus")}</label>
              <select id="te-status" value={form.status} onChange={(e) => setField("status", e.target.value)}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>{statusLabel(t, s)}</option>
                ))}
              </select>
            </div>
          </div>
          <button type="button" className="btn btn-primary mt-2" onClick={saveTrail} disabled={savingTrail}>
            {savingTrail ? t("adminSaving") : `💾 ${t("save")}`}
          </button>
        </div>
      </div>

      {/* Stops */}
      <div className="section-head">
        <h2>{t("adminStops")} ({stops.length})</h2>
        <button type="button" className="btn btn-secondary" onClick={addStop}>
          + {t("adminAddStop")}
        </button>
      </div>
      <p className="text-small text-soft mb-2">☰ {t("adminReorderStops")}</p>

      {stops.map((stop, index) => (
        <StopCard
          key={stop.id}
          stop={stop}
          index={index}
          isDragging={dragIndex === index}
          isOver={overIndex === index}
          onDragStart={() => setDragIndex(index)}
          onDragEnter={() => setOverIndex(index)}
          onDragEnd={() => {
            if (dragIndex !== null && overIndex !== null) reorder(dragIndex, overIndex);
            setDragIndex(null);
            setOverIndex(null);
          }}
          onMoveUp={index > 0 ? () => reorder(index, index - 1) : undefined}
          onMoveDown={index < stops.length - 1 ? () => reorder(index, index + 1) : undefined}
          onDelete={() => deleteStop(stop.id)}
          onSave={(changes) => saveStop(stop.id, changes)}
          onImageUpload={(file) => uploadStopImage(stop.id, file)}
        />
      ))}
    </div>
  );
}

// ---- Individual stop card ----

interface StopCardProps {
  stop: Stop;
  index: number;
  isDragging: boolean;
  isOver: boolean;
  onDragStart: () => void;
  onDragEnter: () => void;
  onDragEnd: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onDelete: () => void;
  onSave: (changes: Partial<Stop>) => void;
  onImageUpload: (file: File) => void;
}

function StopCard({
  stop,
  index,
  isDragging,
  isOver,
  onDragStart,
  onDragEnter,
  onDragEnd,
  onMoveUp,
  onMoveDown,
  onDelete,
  onSave,
  onImageUpload,
}: StopCardProps) {
  const { t } = useLanguage();
  const [draft, setDraft] = useState<Partial<Stop>>(stop);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Keep the draft in sync when the stop changes externally (e.g. after save).
  useEffect(() => {
    setDraft((d) => ({ ...stop, ...d }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stop.id]);

  const set = (key: keyof Stop, value: string | number | null) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const save = () => {
    setSaving(true);
    onSave({
      name_en: draft.name_en,
      name_gu: draft.name_gu,
      description_en: draft.description_en,
      description_gu: draft.description_gu,
      directions_text_en: draft.directions_text_en,
      directions_text_gu: draft.directions_text_gu,
      transfer_note_en: draft.transfer_note_en || null,
      transfer_note_gu: draft.transfer_note_gu || null,
      image_caption_en: draft.image_caption_en,
      image_caption_gu: draft.image_caption_gu,
      duration_min: draft.duration_min || null,
      verification_status: draft.verification_status,
      verified_by: draft.verified_by ?? "",
      verified_at: draft.verified_at || null,
      verification_notes: draft.verification_notes ?? "",
    });
    setSaving(false);
  };

  return (
    <div
      className={`stop-card ${isDragging ? "dragging" : ""} ${isOver ? "drag-over" : ""}`}
      draggable
      onDragStart={onDragStart}
      onDragEnter={onDragEnter}
      onDragOver={(e) => e.preventDefault()}
      onDragEnd={onDragEnd}
      onDrop={(e) => e.preventDefault()}
    >
      <div className="stop-head">
        <span className="stop-handle" aria-hidden="true">☰</span>
        <span className="walk-stop-num" style={{ width: 30, height: 30, fontSize: "0.9rem" }}>
          {index + 1}
        </span>
        <strong style={{ flex: 1 }}>{draft.name_en || `Stop ${index + 1}`}</strong>
        <div className="flex gap-1">
          {onMoveUp && (
            <button type="button" className="btn btn-ghost" style={{ minHeight: 36, padding: "0.2rem 0.5rem" }} onClick={onMoveUp} aria-label="Move up">
              ↑
            </button>
          )}
          {onMoveDown && (
            <button type="button" className="btn btn-ghost" style={{ minHeight: 36, padding: "0.2rem 0.5rem" }} onClick={onMoveDown} aria-label="Move down">
              ↓
            </button>
          )}
          <button type="button" className="btn btn-ghost" style={{ minHeight: 36, padding: "0.2rem 0.5rem" }} onClick={onDelete} aria-label={t("deleteDownload")}>
            🗑
          </button>
        </div>
      </div>

      <div className="form-grid">
        <div className="form-field">
          <label>{t("adminStopNameEn")}</label>
          <input value={draft.name_en ?? ""} onChange={(e) => set("name_en", e.target.value)} />
        </div>
        <div className="form-field">
          <label>{t("adminStopNameGu")}</label>
          <input className="gu" value={draft.name_gu ?? ""} onChange={(e) => set("name_gu", e.target.value)} />
        </div>
        <div className="form-field" style={{ gridColumn: "1 / -1" }}>
          <label>{t("adminStopDescriptionEn")}</label>
          <textarea value={draft.description_en ?? ""} onChange={(e) => set("description_en", e.target.value)} />
        </div>
        <div className="form-field" style={{ gridColumn: "1 / -1" }}>
          <label>{t("adminStopDescriptionGu")}</label>
          <textarea className="gu" value={draft.description_gu ?? ""} onChange={(e) => set("description_gu", e.target.value)} />
        </div>
        <div className="form-field" style={{ gridColumn: "1 / -1" }}>
          <label>{t("adminDirectionsEn")}</label>
          <textarea value={draft.directions_text_en ?? ""} onChange={(e) => set("directions_text_en", e.target.value)} />
        </div>
        <div className="form-field" style={{ gridColumn: "1 / -1" }}>
          <label>{t("adminDirectionsGu")}</label>
          <textarea className="gu" value={draft.directions_text_gu ?? ""} onChange={(e) => set("directions_text_gu", e.target.value)} />
        </div>
        <div className="form-field" style={{ gridColumn: "1 / -1" }}>
          <label>{t("adminTransferNoteEn")}</label>
          <textarea value={draft.transfer_note_en ?? ""} onChange={(e) => set("transfer_note_en", e.target.value)} />
        </div>
        <div className="form-field" style={{ gridColumn: "1 / -1" }}>
          <label>{t("adminTransferNoteGu")}</label>
          <textarea className="gu" value={draft.transfer_note_gu ?? ""} onChange={(e) => set("transfer_note_gu", e.target.value)} />
        </div>
        <div className="form-field">
          <label>{t("adminStopCaptionEn")}</label>
          <input value={draft.image_caption_en ?? ""} onChange={(e) => set("image_caption_en", e.target.value)} />
        </div>
        <div className="form-field">
          <label>{t("adminStopCaptionGu")}</label>
          <input className="gu" value={draft.image_caption_gu ?? ""} onChange={(e) => set("image_caption_gu", e.target.value)} />
        </div>
        <div className="form-field">
          <label>{t("adminVerificationStatus")}</label>
          <select value={draft.verification_status ?? "draft"} onChange={(e) => set("verification_status", e.target.value)}>
            <option value="draft">{t("adminVerificationDraft")}</option>
            <option value="ready_for_field_testing">{t("adminVerificationReady")}</option>
            <option value="field_verified">{t("adminVerificationFieldVerified")}</option>
            <option value="needs_correction">{t("adminVerificationNeedsCorrection")}</option>
          </select>
        </div>
        <div className="form-field">
          <label>{t("adminVerifiedBy")}</label>
          <input value={draft.verified_by ?? ""} onChange={(e) => set("verified_by", e.target.value)} />
        </div>
        <div className="form-field">
          <label>{t("adminVerifiedAt")}</label>
          <input
            type="date"
            value={draft.verified_at ? draft.verified_at.slice(0, 10) : ""}
            onChange={(e) =>
              set("verified_at", e.target.value ? new Date(e.target.value).toISOString() : null)
            }
          />
        </div>
        <div className="form-field" style={{ gridColumn: "1 / -1" }}>
          <label>{t("adminVerificationNotes")}</label>
          <textarea value={draft.verification_notes ?? ""} onChange={(e) => set("verification_notes", e.target.value)} />
        </div>
        <div className="form-field">
          <label>{t("adminDurationMin")}</label>
          <input type="number" value={draft.duration_min ?? ""} onChange={(e) => set("duration_min", e.target.value ? Number(e.target.value) : null)} />
        </div>
      </div>

      {/* Photograph */}
      <div className="flex items-center gap-2 mt-2 flex-wrap">
        {draft.image_url ? (
          <img src={draft.image_url} alt={draft.image_caption_en || ""} style={{ width: 120, height: 80, objectFit: "cover", borderRadius: 8 }} />
        ) : (
          <div style={{ width: 120, height: 80, display: "grid", placeItems: "center", background: "var(--surface-2)", borderRadius: 8 }} className="text-small text-soft">
            {t("adminStopPhoto")}
          </div>
        )}
        <div>
          <button type="button" className="btn btn-secondary" onClick={() => fileRef.current?.click()}>
            ⬆ {t("adminUploadImage")}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImageUpload(file);
            }}
            aria-label={t("adminUploadImage")}
          />
        </div>
      </div>

      {/* Bilingual narration recorders */}
      <div className="form-grid mt-2">
        <AudioRecorder
          stopId={stop.id}
          language="en"
          initialAudioUrl={stop.narrations.find((n) => n.language === "en")?.audio_url ?? null}
          initialSource={stop.narrations.find((n) => n.language === "en")?.source}
          initialAudioSize={stop.narrations.find((n) => n.language === "en")?.audio_size ?? null}
        />
        <AudioRecorder
          stopId={stop.id}
          language="gu"
          initialAudioUrl={stop.narrations.find((n) => n.language === "gu")?.audio_url ?? null}
          initialSource={stop.narrations.find((n) => n.language === "gu")?.source}
          initialAudioSize={stop.narrations.find((n) => n.language === "gu")?.audio_size ?? null}
        />
      </div>

      <div className="flex gap-1 mt-2">
        <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
          {saving ? t("adminSaving") : `💾 ${t("save")}`}
        </button>
      </div>
    </div>
  );
}