// Browser audio recorder + uploader for a stop's narration in one language.
// Supports: record via microphone (MediaRecorder), upload an existing file,
// play, delete and re-record. English and Gujarati recordings are independent.
import { useRef, useState } from "react";

import { api } from "../../api/client";
import { useLanguage } from "../../i18n";
import { formatBytes } from "../../components/labels";

interface AudioRecorderProps {
  stopId: number;
  language: "en" | "gu";
  initialAudioUrl?: string | null;
  initialSource?: string;
  initialAudioSize?: number | null;
  onSaved?: () => void;
}

function pickMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c)) return c;
  }
  return "";
}

function extForType(type: string): string {
  if (type.includes("webm")) return "webm";
  if (type.includes("mp4")) return "m4a";
  if (type.includes("ogg")) return "ogg";
  if (type.includes("wav")) return "wav";
  if (type.includes("mpeg")) return "mp3";
  return "webm";
}

export default function AudioRecorder({
  stopId,
  language,
  initialAudioUrl,
  initialSource,
  initialAudioSize,
  onSaved,
}: AudioRecorderProps) {
  const { t } = useLanguage();
  const [audioUrl, setAudioUrl] = useState<string | null>(initialAudioUrl ?? null);
  const [source, setSource] = useState<string>(initialSource ?? "human_recorded");
  const [audioSize, setAudioSize] = useState<number | null>(initialAudioSize ?? null);
  const [recording, setRecording] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioRef = useRef<HTMLAudioElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploadAndSave = async (blob: Blob, recordingStatus: string) => {
    setSaving(true);
    setError(null);
    try {
      const file = new File([blob], `narration-${language}.${extForType(blob.type)}`, {
        type: blob.type || "audio/webm",
      });
      const uploaded = await api.adminUploadAudio(file);
      await api.adminUpsertNarration(stopId, language, {
        audio: uploaded.url,
        recording_status: recordingStatus,
        source: "human_recorded",
        review_status: "pending",
        audio_size: blob.size,
      });
      setAudioUrl(uploaded.url);
      setSource("human_recorded");
      setAudioSize(blob.size);
      onSaved?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const startRecording = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = pickMime();
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mime || "audio/webm" });
        // Preview locally, then persist.
        setAudioUrl(URL.createObjectURL(blob));
        uploadAndSave(blob, "recorded");
        stream.getTracks().forEach((tr) => tr.stop());
      };
      mediaRecorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Microphone access failed");
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) uploadAndSave(file, "uploaded");
  };

  const handleDelete = async () => {
    setAudioUrl(null);
    setSource("human_recorded");
    try {
      await api.adminUpsertNarration(stopId, language, {
        audio: null,
        recording_status: "pending",
        source: "human_recorded",
      });
      onSaved?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed");
    }
  };

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    if (playing) audio.pause();
    else audio.play().catch(() => undefined);
  };

  const label = language === "en" ? t("adminNarrationEn") : t("adminNarrationGu");

  return (
    <div className="recorder-box">
      <div className="flex items-center justify-between mb-1">
        <strong className="text-small">{label}</strong>
        <span className={`badge ${source === "human_recorded" ? "badge-success" : "badge-warn"}`}>
          {source === "human_recorded" ? t("adminHumanLabel") : t("adminSyntheticLabel")}
        </span>
      </div>
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          controls
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          style={{ width: "100%", marginBottom: "0.5rem" }}
        />
      )}
      {audioSize != null && (
        <div className="text-small text-soft" style={{ marginBottom: "0.5rem" }}>
          {formatBytes(audioSize)}
        </div>
      )}
      {!audioUrl && !recording && <p className="text-small text-soft">{t("audioMissing")}</p>}
      <div className="recorder-controls">
        {!recording ? (
          <button type="button" className="btn btn-primary" onClick={startRecording} disabled={saving}>
            ⏺ {t("adminStartRecording")}
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={stopRecording}>
            ⏹ {t("adminStopRecording")} <span className="rec-dot" aria-hidden="true" />
          </button>
        )}
        <button type="button" className="btn btn-secondary" onClick={() => fileInputRef.current?.click()} disabled={saving || recording}>
          ⬆ {t("adminUploadAudio")}
        </button>
        {audioUrl && (
          <button type="button" className="btn btn-secondary" onClick={togglePlay}>
            {playing ? "❚❚" : "▶"} {t("adminPlayRecording")}
          </button>
        )}
        {audioUrl && (
          <button type="button" className="btn btn-ghost" onClick={handleDelete} disabled={saving}>
            🗑 {t("adminDeleteRecording")}
          </button>
        )}
        {audioUrl && (
          <button type="button" className="btn btn-ghost" onClick={startRecording} disabled={saving || recording}>
            ↺ {t("adminRerecording")}
          </button>
        )}
        <input ref={fileInputRef} type="file" accept="audio/*" onChange={handleFile} className="hidden" aria-label={t("adminUploadAudio")} />
      </div>
      {saving && <p className="text-small text-soft mt-1">{t("adminSaving")}</p>}
      {error && <p className="text-small mt-1" style={{ color: "#c0392b" }}>{error}</p>}
    </div>
  );
}