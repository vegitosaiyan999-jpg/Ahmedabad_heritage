// Bilingual audio player: play / pause / replay, progress bar, duration and a
// Gujarati/English narration language selector. Plays from local (cached)
// media once a trail has been downloaded — never depends on online streaming.
import { useEffect, useRef, useState } from "react";

import type { Language } from "../api/types";
import { resolveCachedAssetUrl } from "../offline/downloadManager";
import { useLanguage } from "../i18n";
import { formatTime } from "./labels";

export interface NarrationTrack {
  url: string | null;
  duration_sec: number | null;
  source: string;
}

interface AudioPlayerProps {
  en: NarrationTrack;
  gu: NarrationTrack;
  initialLang?: Language;
  onLangChange?: (lang: Language) => void;
}

export default function AudioPlayer({ en, gu, initialLang, onLangChange }: AudioPlayerProps) {
  const { t, lang } = useLanguage();
  const [narrationLang, setNarrationLang] = useState<Language>(initialLang ?? lang);

  const changeLang = (next: Language) => {
    setNarrationLang(next);
    onLangChange?.(next);
  };
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  const track = narrationLang === "gu" ? gu : en;
  const src = track.url;
  const source = track.source;

  // Resolve the narration to a local blob URL when it is cached (offline-safe).
  useEffect(() => {
    let cancelled = false;
    setBlobUrl(null);
    setCurrentTime(0);
    setPlaying(false);
    if (src) {
      resolveCachedAssetUrl(src).then((resolved) => {
        if (!cancelled) setBlobUrl(resolved);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [src]);

  // Reset playback position when the narration language changes.
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.currentTime = 0;
    }
  }, [narrationLang]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !src) return;
    if (playing) {
      audio.pause();
    } else {
      audio.play().catch(() => undefined);
    }
  };

  const replay = () => {
    const audio = audioRef.current;
    if (!audio || !src) return;
    audio.currentTime = 0;
    audio.play().catch(() => undefined);
  };

  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const fraction = (e.clientX - rect.left) / rect.width;
    audio.currentTime = Math.max(0, Math.min(1, fraction)) * duration;
  };

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;
  const displayDuration = duration || track.duration_sec || 0;

  return (
    <div className="audio-player" aria-label={t("audioNarration")}>
      <audio
        ref={audioRef}
        src={blobUrl ?? src ?? undefined}
        preload="metadata"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      <button
        type="button"
        className="audio-btn primary"
        onClick={togglePlay}
        disabled={!src}
        aria-label={playing ? t("pauseNarration") : t("playNarration")}
      >
        {playing ? "❚❚" : "▶"}
      </button>
      <button
        type="button"
        className="audio-btn"
        onClick={replay}
        disabled={!src}
        aria-label={t("replayAudio")}
      >
        ↺
      </button>
      <div className="audio-track">
        <div
          className="progress-track"
          onClick={seek}
          role="slider"
          aria-label="Audio progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
          tabIndex={0}
        >
          <div className="progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <div className="audio-time">
          {formatTime(currentTime)} / {formatTime(displayDuration)}
        </div>
      </div>
      <div className="audio-lang" role="group" aria-label={t("narrationLanguage")}>
        <button
          type="button"
          className={narrationLang === "en" ? "active" : ""}
          onClick={() => changeLang("en")}
          aria-pressed={narrationLang === "en"}
        >
          EN
        </button>
        <button
          type="button"
          className={narrationLang === "gu" ? "active" : ""}
          onClick={() => changeLang("gu")}
          aria-pressed={narrationLang === "gu"}
        >
          ગુ
        </button>
      </div>
      <div className="text-small text-soft" style={{ width: "100%" }}>
        {!src && t("audioMissing")}
        {src && source === "synthetic_placeholder" && t("audioSyntheticNote")}
      </div>
    </div>
  );
}