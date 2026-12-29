// Shared label helpers mapping enum values to bilingual UI strings.
import type { TranslationKey } from "../i18n/en";
import type { Language } from "../api/types";

type TFn = (key: TranslationKey) => string;

export function categoryLabel(t: TFn, category: string): string {
  switch (category) {
    case "architecture":
      return t("categoryArchitecture");
    case "religious":
      return t("categoryReligious");
    case "freedom-movement":
      return t("categoryFreedomMovement");
    case "urban-heritage":
      return t("categoryUrbanHeritage");
    case "mixed":
      return t("categoryMixed");
    default:
      return category;
  }
}

export function difficultyLabel(t: TFn, difficulty: string): string {
  return difficulty === "moderate" ? t("difficultyModerate") : t("difficultyEasy");
}

export function statusLabel(t: TFn, status: string): string {
  switch (status) {
    case "draft":
      return t("adminStatusDraft");
    case "needs_content_review":
      return t("adminStatusContentReview");
    case "needs_gujarati_review":
      return t("adminStatusGujaratiReview");
    case "needs_audio_recording":
      return t("adminStatusAudioRecording");
    case "needs_route_verification":
      return t("adminStatusRouteVerification");
    case "published":
      return t("adminStatusPublished");
    default:
      return status;
  }
}

/** Map a stop's route-verification status to a bilingual UI label. */
export function verificationStatusLabel(t: TFn, status: string): string {
  switch (status) {
    case "draft":
      return t("adminVerificationDraft");
    case "ready_for_field_testing":
      return t("adminVerificationReady");
    case "field_verified":
      return t("adminVerificationFieldVerified");
    case "needs_correction":
      return t("adminVerificationNeedsCorrection");
    default:
      return status;
  }
}

/** Map a readiness item's status to a bilingual UI label. */
export function readinessStatusLabel(t: TFn, status: string): string {
  switch (status) {
    case "pending":
      return t("adminReadinessPending");
    case "in_progress":
      return t("adminReadinessInProgress");
    case "complete":
      return t("adminReadinessComplete");
    default:
      return status;
  }
}

/** Map an evidence type to a bilingual UI label. */
export function evidenceTypeLabel(t: TFn, evidenceType: string): string {
  switch (evidenceType) {
    case "automated_test":
      return t("adminEvidenceAutomated");
    case "physical_device":
      return t("adminEvidencePhysical");
    case "human_review":
      return t("adminEvidenceHumanReview");
    case "field_visit":
      return t("adminEvidenceFieldVisit");
    case "video":
      return t("adminEvidenceVideo");
    default:
      return evidenceType;
  }
}

/** Pick the language-appropriate field from a bilingual pair. */
export function pick<T>(lang: Language, en: T, gu: T): T {
  return lang === "gu" ? gu : en;
}

/** Format minutes as "1 h 30 min" / "45 min" (bilingual-aware via caller). */
export function formatDuration(min: number | null, minutesWord: string): string {
  if (min == null) return "";
  if (min < 60) return `${min} ${minutesWord}`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} ${minutesWord}` : `${h} h`;
}

/** Format bytes as a human-readable size. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Format seconds as m:ss. */
export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}