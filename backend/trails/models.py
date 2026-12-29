"""Database models for Amdavad Heritage Trails.

Entities (per the project specification):
  Landmark        — the nine (or more) heritage locations profiled on the site.
  Trail           — a collection of stops forming a self-guided experience.
  TrailVersion    — immutable published snapshot of a trail + asset manifest.
  Stop            — one location/point of interest within a trail.
  Narration       — audio narration for a stop, per language (en / gu).
  Author          — volunteer/admin profile linked to a Django auth user.
  FeedbackReport  — visitor content feedback (queued offline, synced when online).

VisitorPosition is intentionally NOT a server entity: it lives device-local in
IndexedDB (see frontend/src/offline/db.ts).
"""
from django.contrib.auth.models import User
from django.db import models


class TimeStampedModel(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class Author(TimeStampedModel):
    """Volunteer / administrator profile linked to a Django auth user."""

    ROLE_CHOICES = [
        ("volunteer", "Volunteer"),
        ("admin", "Admin"),
    ]

    user = models.OneToOneField(
        User, on_delete=models.CASCADE, related_name="author_profile"
    )
    name = models.CharField(max_length=120)
    organisation = models.CharField(max_length=160, blank=True)
    email = models.EmailField(blank=True)
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default="volunteer")

    def __str__(self):
        return f"{self.name} ({self.get_role_display()})"


class Landmark(TimeStampedModel):
    """A heritage location profiled on the site (bilingual EN / gu)."""

    CATEGORY_CHOICES = [
        ("architecture", "Architecture"),
        ("religious", "Religious & Cultural Heritage"),
        ("freedom-movement", "Freedom Movement History"),
        ("urban-heritage", "Urban Heritage"),
    ]

    slug = models.SlugField(max_length=80, unique=True)
    name_en = models.CharField(max_length=160)
    name_gu = models.CharField(max_length=160)
    alt_names_en = models.JSONField(default=list, blank=True)
    alt_names_gu = models.JSONField(default=list, blank=True)
    category = models.CharField(max_length=30, choices=CATEGORY_CHOICES)
    period_en = models.CharField(max_length=120, blank=True)
    period_gu = models.CharField(max_length=120, blank=True)
    short_intro_en = models.TextField(blank=True)
    short_intro_gu = models.TextField(blank=True)
    long_description_en = models.TextField(blank=True)
    long_description_gu = models.TextField(blank=True)
    architectural_highlights_en = models.JSONField(default=list, blank=True)
    architectural_highlights_gu = models.JSONField(default=list, blank=True)
    facts_en = models.JSONField(default=list, blank=True)
    facts_gu = models.JSONField(default=list, blank=True)
    # [{year_en, year_gu, event_en, event_gu}, ...]
    timeline = models.JSONField(default=list, blank=True)
    cultural_significance_en = models.TextField(blank=True)
    cultural_significance_gu = models.TextField(blank=True)
    etiquette_en = models.TextField(blank=True)
    etiquette_gu = models.TextField(blank=True)
    # Only set when a reliable source verifies it; otherwise null.
    visit_duration_min = models.PositiveIntegerField(null=True, blank=True)
    # Editable narration scripts (recorded audio is attached via Narration).
    narration_script_en = models.TextField(blank=True)
    narration_script_gu = models.TextField(blank=True)
    sources = models.JSONField(default=list, blank=True)
    image_caption_en = models.CharField(max_length=240, blank=True)
    image_caption_gu = models.CharField(max_length=240, blank=True)
    photo = models.ImageField(upload_to="landmarks/originals/", null=True, blank=True)
    photo_webp = models.ImageField(upload_to="landmarks/webp/", null=True, blank=True)
    # Bilingual narration audio for the landmark detail page (synthetic
    # placeholders until a human narrator records genuine audio).
    narration_audio_en = models.FileField(
        upload_to="landmarks/narration/", null=True, blank=True
    )
    narration_audio_gu = models.FileField(
        upload_to="landmarks/narration/", null=True, blank=True
    )

    class Meta:
        ordering = ["name_en"]

    def __str__(self):
        return f"{self.name_en} / {self.name_gu}"


class Trail(TimeStampedModel):
    """A self-guided heritage walking experience built from stops."""

    STATUS_CHOICES = [
        ("draft", "Draft"),
        ("needs_content_review", "Needs Content Review"),
        ("needs_gujarati_review", "Needs Gujarati Review"),
        ("needs_audio_recording", "Needs Audio Recording"),
        ("needs_route_verification", "Needs Route Verification"),
        ("published", "Published"),
    ]
    CATEGORY_CHOICES = [
        ("architecture", "Architecture"),
        ("religious", "Religious & Cultural Heritage"),
        ("freedom-movement", "Freedom Movement History"),
        ("urban-heritage", "Urban Heritage"),
        ("mixed", "Mixed Heritage"),
    ]
    DIFFICULTY_CHOICES = [
        ("easy", "Easy — suitable for most visitors"),
        ("moderate", "Moderate — longer walk / uneven surfaces"),
    ]

    slug = models.SlugField(max_length=80, unique=True)
    title_en = models.CharField(max_length=200)
    title_gu = models.CharField(max_length=200)
    description_en = models.TextField(blank=True)
    description_gu = models.TextField(blank=True)
    category = models.CharField(max_length=30, choices=CATEGORY_CHOICES, default="mixed")
    difficulty = models.CharField(max_length=20, choices=DIFFICULTY_CHOICES, default="easy")
    # Distances/durations are only stored when verified; null = unverified.
    distance_km = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    duration_min = models.PositiveIntegerField(null=True, blank=True)
    start_location_en = models.CharField(max_length=200, blank=True)
    start_location_gu = models.CharField(max_length=200, blank=True)
    end_location_en = models.CharField(max_length=200, blank=True)
    end_location_gu = models.CharField(max_length=200, blank=True)
    cover_landmark = models.ForeignKey(
        Landmark, on_delete=models.SET_NULL, null=True, blank=True, related_name="trails"
    )
    status = models.CharField(max_length=30, choices=STATUS_CHOICES, default="draft")
    # Latest published version number (0 = never published).
    current_version = models.PositiveIntegerField(default=0)
    created_by = models.ForeignKey(
        Author, on_delete=models.SET_NULL, null=True, blank=True, related_name="trails_created"
    )

    class Meta:
        ordering = ["title_en"]

    def __str__(self):
        return f"{self.title_en} / {self.title_gu}"


class TrailVersion(models.Model):
    """Immutable published snapshot of a trail with its asset manifest.

    The manifest pins every asset path + sha256 + size so offline clients can
    verify downloads. Assets are never overwritten in place: each upload gets a
    unique filename, so previously published versions keep working.
    """

    trail = models.ForeignKey(Trail, on_delete=models.CASCADE, related_name="versions")
    version_number = models.PositiveIntegerField()
    # { "assets": [ {path, sha256, size, kind, used_by[]} ], "total_bytes": int }
    asset_manifest = models.JSONField(default=dict)
    published_at = models.DateTimeField(auto_now_add=True)
    created_by = models.ForeignKey(
        Author, on_delete=models.SET_NULL, null=True, blank=True, related_name="versions_published"
    )
    note = models.CharField(max_length=240, blank=True)

    class Meta:
        unique_together = [("trail", "version_number")]
        ordering = ["-version_number"]

    def __str__(self):
        return f"{self.trail.slug} v{self.version_number}"


class Stop(TimeStampedModel):
    """One location within a trail, with bilingual content and directions."""

    VERIFICATION_CHOICES = [
        ("draft", "Draft"),
        ("ready_for_field_testing", "Ready for Field Testing"),
        ("field_verified", "Field Verified"),
        ("needs_correction", "Needs Correction"),
    ]

    trail = models.ForeignKey(Trail, on_delete=models.CASCADE, related_name="stops")
    landmark = models.ForeignKey(
        Landmark, on_delete=models.SET_NULL, null=True, blank=True, related_name="stops"
    )
    sequence = models.PositiveIntegerField(default=1)
    name_en = models.CharField(max_length=200)
    name_gu = models.CharField(max_length=200)
    description_en = models.TextField(blank=True)
    description_gu = models.TextField(blank=True)
    directions_text_en = models.TextField(blank=True)
    directions_text_gu = models.TextField(blank=True)
    # Non-walking transport legs (e.g. auto-rickshaw between distant sites).
    transfer_note_en = models.TextField(null=True, blank=True)
    transfer_note_gu = models.TextField(null=True, blank=True)
    photo = models.ImageField(upload_to="stops/originals/", null=True, blank=True)
    photo_webp = models.ImageField(upload_to="stops/webp/", null=True, blank=True)
    image_caption_en = models.CharField(max_length=240, blank=True)
    image_caption_gu = models.CharField(max_length=240, blank=True)
    duration_min = models.PositiveIntegerField(null=True, blank=True)
    verification_status = models.CharField(
        max_length=30, choices=VERIFICATION_CHOICES, default="draft"
    )
    # Route-verification management — filled in after an actual site visit.
    verified_by = models.CharField(max_length=120, blank=True)
    verified_at = models.DateTimeField(null=True, blank=True)
    verification_notes = models.TextField(blank=True)

    class Meta:
        ordering = ["trail", "sequence"]
        unique_together = [("trail", "sequence")]

    def __str__(self):
        return f"{self.trail.slug} #{self.sequence} {self.name_en}"


class Narration(TimeStampedModel):
    """Audio narration for one stop in one language (en or gu)."""

    LANGUAGE_CHOICES = [
        ("en", "English"),
        ("gu", "Gujarati"),
    ]
    RECORDING_STATUS_CHOICES = [
        ("pending", "Pending"),
        ("recorded", "Recorded in browser"),
        ("uploaded", "Uploaded file"),
    ]
    REVIEW_STATUS_CHOICES = [
        ("pending", "Pending review"),
        ("reviewed", "Reviewed"),
    ]
    SOURCE_CHOICES = [
        ("human_recorded", "Human recorded"),
        ("human_uploaded", "Human uploaded"),
        ("synthetic_placeholder", "Synthetic placeholder (labelled, not a real recording)"),
    ]

    stop = models.ForeignKey(Stop, on_delete=models.CASCADE, related_name="narrations")
    language = models.CharField(max_length=2, choices=LANGUAGE_CHOICES)
    audio = models.FileField(upload_to="narrations/", null=True, blank=True)
    transcript = models.TextField(blank=True)
    duration_sec = models.PositiveIntegerField(null=True, blank=True)
    # Audio file size in bytes (set when audio is recorded/uploaded) so authors
    # can see the offline-download impact of each narration.
    audio_size = models.PositiveIntegerField(null=True, blank=True)
    recording_status = models.CharField(
        max_length=20, choices=RECORDING_STATUS_CHOICES, default="pending"
    )
    review_status = models.CharField(
        max_length=20, choices=REVIEW_STATUS_CHOICES, default="pending"
    )
    source = models.CharField(max_length=30, choices=SOURCE_CHOICES, default="human_recorded")

    class Meta:
        unique_together = [("stop", "language")]
        ordering = ["stop", "language"]

    def __str__(self):
        return f"{self.stop} — {self.get_language_display()}"


class FeedbackReport(models.Model):
    """Visitor content feedback. Stored locally when offline, synced when online."""

    ISSUE_CHOICES = [
        ("directions", "Incorrect directions"),
        ("audio", "Missing or broken audio"),
        ("information", "Incorrect information"),
        ("image", "Missing or wrong photograph"),
        ("other", "Other"),
    ]
    STATUS_CHOICES = [
        ("new", "New"),
        ("submitted", "Submitted to server"),
        ("resolved", "Resolved"),
    ]

    trail = models.ForeignKey(
        Trail, on_delete=models.SET_NULL, null=True, blank=True, related_name="feedback"
    )
    stop = models.ForeignKey(
        Stop, on_delete=models.SET_NULL, null=True, blank=True, related_name="feedback"
    )
    issue_type = models.CharField(max_length=20, choices=ISSUE_CHOICES, default="other")
    message = models.TextField()
    contact = models.EmailField(blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="new")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.get_issue_type()} feedback ({self.status})"


class SubmissionReadinessItem(TimeStampedModel):
    """A real-world submission-readiness task tracked on the admin dashboard.

    Items are marked complete only after an administrator records verification
    evidence (reviewer / test info). Automated-test evidence and physical-device
    testing are distinguished via ``evidence_type``.
    """

    EVIDENCE_TYPES = [
        ("automated_test", "Automated test"),
        ("physical_device", "Physical device test"),
        ("human_review", "Human review"),
        ("field_visit", "Field visit"),
        ("video", "Recorded video"),
    ]
    STATUS_CHOICES = [
        ("pending", "Pending"),
        ("in_progress", "In progress"),
        ("complete", "Complete"),
    ]

    item_key = models.SlugField(max_length=60, unique=True)
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    category = models.CharField(max_length=40, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="pending")
    evidence_type = models.CharField(max_length=20, choices=EVIDENCE_TYPES, blank=True)
    evidence = models.TextField(blank=True)  # reviewer / test info entered on completion
    reviewer = models.CharField(max_length=120, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["category", "item_key"]

    def __str__(self):
        return f"{self.title} ({self.status})"