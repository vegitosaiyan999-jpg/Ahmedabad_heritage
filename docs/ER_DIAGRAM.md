# Database Entity-Relationship Diagram

The schema below mirrors `backend/trails/models.py`. `VisitorPosition` (trail
progress) is deliberately **not** a server entity — it lives device-local in
IndexedDB (`frontend/src/offline/db.ts`) so the walking experience works in
airplane mode and never requires a round-trip.

Rendered with [Mermaid](https://mermaid.js.org/) (supported by GitHub, GitLab
and most Markdown viewers).

```mermaid
erDiagram
    USER ||--|| AUTHOR : "has one author profile"
    AUTHOR ||--o{ TRAIL : "creates (created_by)"
    AUTHOR ||--o{ TRAIL_VERSION : "publishes (created_by)"
    LANDMARK ||--o{ TRAIL : "covers (cover_landmark)"
    LANDMARK ||--o{ STOP : "situated at (landmark)"
    TRAIL ||--o{ STOP : "contains"
    TRAIL ||--o{ TRAIL_VERSION : "snapshotted by"
    TRAIL ||--o{ FEEDBACK_REPORT : "receives"
    STOP ||--o{ NARRATION : "narrated in (en / gu)"
    STOP ||--o{ FEEDBACK_REPORT : "receives"

    USER {
        int id PK
        string username
        string password
    }
    AUTHOR {
        int id PK
        int user_id FK "OneToOne → USER (author_profile)"
        string name
        string organisation
        string email
        string role "volunteer | admin"
    }
    LANDMARK {
        int id PK
        string slug UK
        string name_en
        string name_gu
        string category "architecture | religious | freedom-movement | urban-heritage"
        json alt_names_en
        json alt_names_gu
        string period_en
        string period_gu
        text short_intro_en
        text short_intro_gu
        text long_description_en
        text long_description_gu
        json architectural_highlights_en
        json architectural_highlights_gu
        json facts_en
        json facts_gu
        json timeline
        text cultural_significance_en
        text cultural_significance_gu
        text etiquette_en
        text etiquette_gu
        int visit_duration_min "null = unverified"
        text narration_script_en
        text narration_script_gu
        json sources
        string image_caption_en
        string image_caption_gu
        image photo "originals/"
        image photo_webp "webp/"
        file narration_audio_en
        file narration_audio_gu
    }
    TRAIL {
        int id PK
        string slug UK
        string title_en
        string title_gu
        text description_en
        text description_gu
        string category
        string difficulty "easy | moderate"
        decimal distance_km "null = unverified"
        int duration_min "null = unverified"
        string start_location_en
        string start_location_gu
        string end_location_en
        string end_location_gu
        int cover_landmark_id FK "→ LANDMARK"
        string status "draft | needs_* | published"
        int current_version "0 = never published"
        int created_by_id FK "→ AUTHOR"
    }
    TRAIL_VERSION {
        int id PK
        int trail_id FK "→ TRAIL"
        int version_number
        json asset_manifest "pins every asset path + sha256 + size"
        datetime published_at
        int created_by_id FK "→ AUTHOR"
        string note
    }
    STOP {
        int id PK
        int trail_id FK "→ TRAIL"
        int landmark_id FK "→ LANDMARK (nullable)"
        int sequence "unique per (trail, sequence)"
        string name_en
        string name_gu
        text description_en
        text description_gu
        text directions_text_en
        text directions_text_gu
        text transfer_note_en "non-walking legs"
        text transfer_note_gu
        image photo
        image photo_webp
        string image_caption_en
        string image_caption_gu
        int duration_min
        string verification_status "draft | ready_for_field_testing | field_verified | needs_correction"
        string verified_by "filled after a real site visit"
        datetime verified_at "null until verified"
        text verification_notes
    }
    NARRATION {
        int id PK
        int stop_id FK "→ STOP"
        string language "en | gu (unique per stop)"
        file audio
        text transcript
        int duration_sec
        int audio_size "bytes — set on record/upload"
        string recording_status "pending | recorded | uploaded"
        string review_status "pending | reviewed"
        string source "human_recorded | human_uploaded | synthetic_placeholder"
    }
    FEEDBACK_REPORT {
        int id PK
        int trail_id FK "→ TRAIL (nullable)"
        int stop_id FK "→ STOP (nullable)"
        string issue_type "directions | audio | information | image | other"
        text message
        string email contact
        string status "new | submitted | resolved"
        datetime created_at
    }
    SUBMISSION_READINESS_ITEM {
        int id PK
        string item_key UK
        string title
        text description
        string category
        string status "pending | in_progress | complete"
        string evidence_type "automated_test | physical_device | human_review | field_visit | video"
        text evidence "required when status = complete"
        string reviewer
        datetime completed_at
    }
```

## Relationship notes

| Relationship | Cardinality | Meaning |
|--------------|-------------|---------|
| `USER` → `AUTHOR` | 1 : 1 | Each authoring account has exactly one profile (`author_profile`). |
| `AUTHOR` → `TRAIL` | 1 : N | An author can create many trails (`created_by`). |
| `AUTHOR` → `TRAIL_VERSION` | 1 : N | An author publishes many immutable versions. |
| `LANDMARK` → `TRAIL` | 1 : N | A landmark can be the cover of many trails. |
| `LANDMARK` → `STOP` | 1 : N | A stop may reference a landmark (nullable). |
| `TRAIL` → `STOP` | 1 : N | A trail contains an ordered list of stops. |
| `TRAIL` → `TRAIL_VERSION` | 1 : N | Each publish snapshots a new immutable version. |
| `STOP` → `NARRATION` | 1 : N | One English + one Gujarati narration per stop. |
| `TRAIL`/`STOP` → `FEEDBACK_REPORT` | 1 : N | Visitor feedback attaches to a trail and/or stop. |
| `SUBMISSION_READINESS_ITEM` | standalone | Real-world submission-readiness tasks; no foreign key — each is an independent, evidence-backed task tracked on the admin dashboard. |

## Versioning & immutability

`TRAIL_VERSION.asset_manifest` is a JSON snapshot that pins **every** asset
path, its `sha256` and `size`. Assets are never overwritten in place (each
upload gets a unique filename), so a previously published version keeps
resolving correctly even after a newer version is published. Offline clients
verify each downloaded file against the manifest checksum before marking a
trail "complete".