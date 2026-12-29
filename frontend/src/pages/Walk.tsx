// The self-guided walking experience — the central feature.
//
// Full-screen, distraction-free, mobile-first. Works fully offline once the
// trail has been downloaded: the manifest is read from IndexedDB and every
// photograph and narration is resolved from Cache Storage. No GPS, no geofencing,
// no live maps — the visitor moves forward and backward manually.
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { api } from "../api/client";
import type { Language, TrailManifest } from "../api/types";
import AudioPlayer from "../components/AudioPlayer";
import OfflineStatus from "../components/OfflineStatus";
import { pick } from "../components/labels";
import { getDownload, getProgress, saveProgress } from "../offline/db";
import { resolveCachedAssetUrl } from "../offline/downloadManager";
import { useLanguage } from "../i18n";

export default function Walk() {
  const { slug } = useParams<{ slug: string }>();
  const { t, lang } = useLanguage();

  const [manifest, setManifest] = useState<TrailManifest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [narrationLang, setNarrationLang] = useState<Language>(lang);
  const [completed, setCompleted] = useState(false);
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [nextImageSrc, setNextImageSrc] = useState<string | null>(null);
  const [usedOffline, setUsedOffline] = useState(false);

  // Load the trail: prefer the downloaded (IndexedDB) copy, else fetch it.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        let m: TrailManifest;
        const record = await getDownload(slug!);
        if (record && record.status === "complete") {
          m = record.manifest;
          if (!cancelled) setUsedOffline(true);
        } else {
          m = await api.getManifest(slug!);
          if (!cancelled) setUsedOffline(false);
        }
        if (cancelled) return;
        setManifest(m);

        // Restore the visitor's previous position (device-local).
        const progress = await getProgress(slug!);
        let idx = 0;
        if (progress && progress.currentStopId != null) {
          const found = m.stops.findIndex((s) => s.id === progress.currentStopId);
          if (found >= 0) idx = found;
        }
        setCurrentIndex(idx);
        setCompleted(progress?.completed ?? false);
        setNarrationLang(progress?.language ?? lang);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const stop = manifest?.stops[currentIndex];
  const nextStop = manifest?.stops[currentIndex + 1];

  // Resolve the current and next photographs to local blob URLs (offline-safe).
  useEffect(() => {
    if (!stop) return;
    let cancelled = false;
    if (stop.image.url) {
      resolveCachedAssetUrl(stop.image.url).then((url) => {
        if (!cancelled) setImageSrc(url);
      });
    }
    const nextUrl = stop.next_image?.url ?? nextStop?.image.url ?? null;
    if (nextUrl) {
      resolveCachedAssetUrl(nextUrl).then((url) => {
        if (!cancelled) setNextImageSrc(url);
      });
    } else {
      setNextImageSrc(null);
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stop?.id]);

  const persist = (idx: number, isCompleted: boolean, language: Language) => {
    if (!manifest) return;
    const s = manifest.stops[idx];
    saveProgress(manifest.trail.slug, manifest.version, s.id, s.sequence, language, isCompleted);
  };

  const goTo = (idx: number) => {
    if (!manifest) return;
    const clamped = Math.max(0, Math.min(manifest.stops.length - 1, idx));
    setCurrentIndex(clamped);
    const isLast = clamped === manifest.stops.length - 1;
    setCompleted(false);
    persist(clamped, isLast, narrationLang);
  };

  const next = () => {
    if (!manifest) return;
    if (currentIndex < manifest.stops.length - 1) {
      goTo(currentIndex + 1);
    } else {
      // Final stop → completion screen.
      setCompleted(true);
      persist(currentIndex, true, narrationLang);
    }
  };

  const prev = () => goTo(currentIndex - 1);

  const handleLangChange = (l: Language) => {
    setNarrationLang(l);
    if (manifest && stop) {
      persist(currentIndex, completed, l);
    }
  };

  if (loading) {
    return (
      <div className="walk-screen">
        <div className="walk-main" style={{ paddingTop: "3rem", textAlign: "center" }}>
          <p className="text-soft">{t("loading")}</p>
        </div>
      </div>
    );
  }

  if (error || !manifest || !stop) {
    return (
      <div className="walk-screen">
        <div className="walk-main" style={{ paddingTop: "3rem", textAlign: "center" }}>
          <p className="text-soft">{t("error")}</p>
          <Link to="/trails" className="btn btn-secondary mt-2">
            {t("back")}
          </Link>
        </div>
      </div>
    );
  }

  // Trail completed screen.
  if (completed) {
    return (
      <div className="walk-screen">
        <div className="walk-main" style={{ paddingTop: "3rem", textAlign: "center" }}>
          <div style={{ fontSize: "3rem", marginBottom: "1rem" }}>🎉</div>
          <h1>{t("trailCompleted")}</h1>
          <p className="text-soft">{t("trailCompletedBody")}</p>
          <div className="flex gap-1 mt-3" style={{ justifyContent: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-primary btn-large"
              onClick={() => {
                setCompleted(false);
                goTo(0);
              }}
            >
              ↺ {t("replayTrail")}
            </button>
            <Link to={`/trails/${manifest.trail.slug}`} className="btn btn-secondary btn-large">
              {t("backToTrail")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const total = manifest.stops.length;
  const progressPct = ((currentIndex + 1) / total) * 100;

  return (
    <div className="walk-screen">
      {/* Top section */}
      <div className="walk-header">
        <Link to={`/trails/${manifest.trail.slug}`} className="btn btn-ghost" style={{ minHeight: 40, padding: "0.4rem 0.7rem" }}>
          ← {t("backToTrail")}
        </Link>
        <div className="walk-title">{pick(lang, manifest.trail.title_en, manifest.trail.title_gu)}</div>
        <OfflineStatus />
      </div>
      <div className="walk-progress">
        <div className="progress-track" role="progressbar" aria-valuenow={currentIndex + 1} aria-valuemin={1} aria-valuemax={total}>
          <div className="progress-fill" style={{ width: `${progressPct}%` }} />
        </div>
        <div className="progress-meta">
          <span>{t("stopOf", { current: currentIndex + 1, total })}</span>
          <span className="text-small text-soft">
            {usedOffline ? t("walkOfflineReady") : ""} · {currentIndex + 1} / {total}
          </span>
        </div>
      </div>

      {/* Main section */}
      <div className="walk-main">
        <div className="walk-stop-label">
          <span className="walk-stop-num">{stop.sequence}</span>
          <span className="text-small text-soft">
            {t("stopOf", { current: stop.sequence, total })}
          </span>
        </div>

        <div className="walk-photo">
          {imageSrc ? (
            <img src={imageSrc} alt={pick(lang, stop.image.caption_en, stop.image.caption_gu) || pick(lang, stop.name_en, stop.name_gu)} />
          ) : (
            <div style={{ aspectRatio: "4 / 3", display: "grid", placeItems: "center", background: "var(--surface-2)" }}>
              {pick(lang, stop.name_en, stop.name_gu)}
            </div>
          )}
        </div>

        <div className="walk-name">{pick(lang, stop.name_en, stop.name_gu)}</div>
        <div className={`walk-name-gu ${lang === "gu" ? "" : "gu"}`}>
          {pick(lang, stop.name_gu, stop.name_en)}
        </div>
        <div className="walk-desc">{pick(lang, stop.description_en, stop.description_gu)}</div>

        {/* Audio playback controls */}
        <div className="walk-section">
          <h3>{t("audioNarration")}</h3>
          <AudioPlayer
            en={{
              url: stop.narrations.en?.url ?? null,
              duration_sec: stop.narrations.en?.duration_sec ?? null,
              source: stop.narrations.en?.source ?? "",
            }}
            gu={{
              url: stop.narrations.gu?.url ?? null,
              duration_sec: stop.narrations.gu?.duration_sec ?? null,
              source: stop.narrations.gu?.source ?? "",
            }}
            initialLang={narrationLang}
            onLangChange={handleLangChange}
          />
        </div>

        {/* Directions section — Next Stop */}
        <div className="walk-section">
          <h3>
            {t("nextStop")} – <span className="gu">{t("nextStopGu")}</span>
          </h3>

          {nextStop ? (
            <>
              {(nextStop.transfer_note_en || nextStop.transfer_note_gu) && (
                <div className="directions-box" style={{ marginBottom: "0.5rem" }}>
                  <div className="dir-label">{t("transferNote")}</div>
                  <p>{pick(lang, nextStop.transfer_note_en ?? "", nextStop.transfer_note_gu ?? "")}</p>
                </div>
              )}
              <div className="directions-box">
                <div className="dir-label">
                  {t("nextStop")}: {pick(lang, nextStop.name_en, nextStop.name_gu)}
                </div>
                <p>
                  <strong>EN:</strong> {nextStop.directions_text_en}
                </p>
                <p className="gu">
                  <strong>ગુ:</strong> {nextStop.directions_text_gu}
                </p>
              </div>
              {/* Next landmark photograph as a visual navigation aid. */}
              <div className="next-photo">
                {nextImageSrc ? (
                  <img
                    src={nextImageSrc}
                    alt={pick(lang, nextStop.image.caption_en, nextStop.image.caption_gu) || pick(lang, nextStop.name_en, nextStop.name_gu)}
                  />
                ) : (
                  <div style={{ aspectRatio: "16 / 9", display: "grid", placeItems: "center", background: "var(--surface-2)" }}>
                    {pick(lang, nextStop.name_en, nextStop.name_gu)}
                  </div>
                )}
                <div className="hint">
                  {t("visualHint")} — <strong>{pick(lang, nextStop.name_en, nextStop.name_gu)}</strong>
                </div>
              </div>
            </>
          ) : (
            <p className="text-soft">{t("trailCompletedBody")}</p>
          )}
        </div>
      </div>

      {/* Navigation buttons — large, one-handed use */}
      <div className="walk-nav">
        <button type="button" className="nav-btn" onClick={prev} disabled={currentIndex === 0}>
          ← {t("previousStop")}
        </button>
        <button type="button" className="nav-btn primary" onClick={next}>
          {currentIndex === total - 1 ? `✓ ${t("trailCompleted")}` : `${t("nextStop")} →`}
        </button>
      </div>
    </div>
  );
}