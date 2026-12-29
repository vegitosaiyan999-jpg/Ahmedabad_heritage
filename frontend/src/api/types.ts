// TypeScript types mirroring the Django REST API responses.

export type Language = "en" | "gu";

export interface Landmark {
  id: number;
  slug: string;
  name_en: string;
  name_gu: string;
  alt_names_en: string[];
  alt_names_gu: string[];
  category: "architecture" | "religious" | "freedom-movement" | "urban-heritage";
  period_en: string;
  period_gu: string;
  short_intro_en: string;
  short_intro_gu: string;
  long_description_en: string;
  long_description_gu: string;
  architectural_highlights_en: string[];
  architectural_highlights_gu: string[];
  facts_en: string[];
  facts_gu: string[];
  timeline: TimelineEntry[];
  cultural_significance_en: string;
  cultural_significance_gu: string;
  etiquette_en: string;
  etiquette_gu: string;
  visit_duration_min: number | null;
  narration_script_en: string;
  narration_script_gu: string;
  sources: string[];
  image_caption_en: string;
  image_caption_gu: string;
  photo_url: string | null;
  narration_audio_en_url: string | null;
  narration_audio_gu_url: string | null;
  trails: { slug: string; title_en: string; title_gu: string }[];
}

export interface TimelineEntry {
  year_en: string;
  year_gu: string;
  event_en: string;
  event_gu: string;
}

export interface NarrationMeta {
  id: number;
  language: Language;
  audio_url: string | null;
  transcript: string;
  duration_sec: number | null;
  audio_size: number | null;
  recording_status: string;
  review_status: string;
  source: string;
}

export interface Stop {
  id: number;
  sequence: number;
  landmark: number | null;
  landmark_slug: string | null;
  trail: number | null;
  trail_slug: string | null;
  name_en: string;
  name_gu: string;
  description_en: string;
  description_gu: string;
  directions_text_en: string;
  directions_text_gu: string;
  transfer_note_en: string | null;
  transfer_note_gu: string | null;
  image_url: string | null;
  image_caption_en: string;
  image_caption_gu: string;
  duration_min: number | null;
  verification_status:
    | "draft"
    | "ready_for_field_testing"
    | "field_verified"
    | "needs_correction";
  verified_by: string;
  verified_at: string | null;
  verification_notes: string;
  narrations: NarrationMeta[];
}

export interface Trail {
  id: number;
  slug: string;
  title_en: string;
  title_gu: string;
  description_en: string;
  description_gu: string;
  category: string;
  difficulty: "easy" | "moderate";
  distance_km: number | null;
  duration_min: number | null;
  start_location_en: string;
  start_location_gu: string;
  end_location_en: string;
  end_location_gu: string;
  status: string;
  current_version: number;
  stops_count?: number;
  cover_image_url: string | null;
  cover_landmark_name?: string | null;
  updated_at?: string;
}

export interface TrailDetail extends Trail {
  stops: Stop[];
}

// ---- Offline manifest shapes (GET /api/trails/<slug>/manifest/) ----

export interface ManifestAsset {
  path: string;
  sha256: string | null;
  size: number | null;
  kind: "image" | "audio";
  used_by: string[];
}

export interface ManifestNarration {
  url: string | null;
  sha256: string | null;
  size: number | null;
  duration_sec: number | null;
  transcript: string;
  source: string;
  recording_status: string;
}

export interface ManifestImage {
  url: string | null;
  sha256: string | null;
  size: number | null;
  caption_en: string;
  caption_gu: string;
}

export interface ManifestNextImage {
  url: string | null;
  caption_en: string;
  caption_gu: string;
  name_en: string;
  name_gu: string;
}

export interface ManifestStop {
  id: number;
  sequence: number;
  landmark_slug: string | null;
  name_en: string;
  name_gu: string;
  description_en: string;
  description_gu: string;
  directions_text_en: string;
  directions_text_gu: string;
  transfer_note_en: string | null;
  transfer_note_gu: string | null;
  verification_status: string;
  duration_min: number | null;
  image: ManifestImage;
  next_image: ManifestNextImage | null;
  narrations: Record<Language, ManifestNarration>;
}

export interface TrailManifest {
  trail: {
    id: number;
    slug: string;
    title_en: string;
    title_gu: string;
    description_en: string;
    description_gu: string;
    category: string;
    difficulty: string;
    distance_km: number | null;
    duration_min: number | null;
    start_location_en: string;
    start_location_gu: string;
    end_location_en: string;
    end_location_gu: string;
    cover_image_url: string | null;
  };
  version: number;
  published_at: string | null;
  stops: ManifestStop[];
  assets: ManifestAsset[];
  total_bytes: number;
}

// ---- Admin ----

export interface Dashboard {
  total_trails: number;
  published_trails: number;
  draft_trails: number;
  total_stops: number;
  total_landmarks: number;
  audio_recorded: number;
  audio_pending: number;
  unverified_stops: number;
  pending_narration_reviews: number;
  verification_breakdown: Record<string, number>;
  audio_by_language: Record<string, { total: number; recorded: number; synthetic_placeholder: number }>;
  submission_readiness: {
    total: number;
    by_status: Record<string, number>;
    by_category: { category: string; count: number }[];
  };
  recently_updated: {
    slug: string;
    title_en: string;
    status: string;
    current_version: number;
    updated_at: string;
  }[];
}

export interface AuthTokens {
  access: string;
  refresh: string;
}

export interface UploadedAsset {
  url: string;
  webp_url?: string | null;
  width?: number | null;
  height?: number | null;
  size: number;
  original_name: string;
}

export interface SearchResults {
  landmarks: Landmark[];
  stops: Stop[];
}

// ---- Author management (role-based permissions) ----

export interface Author {
  id: number;
  user: number;
  name: string;
  organisation: string;
  email: string;
  role: "volunteer" | "admin";
}

// ---- Submission readiness (real-world testing dashboard) ----

export interface SubmissionReadinessItem {
  id: number;
  item_key: string;
  title: string;
  description: string;
  category: string;
  status: "pending" | "in_progress" | "complete";
  evidence_type:
    | ""
    | "automated_test"
    | "physical_device"
    | "human_review"
    | "field_visit"
    | "video";
  evidence: string;
  reviewer: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}