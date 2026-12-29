"""DRF serializers for the heritage trails API."""
from rest_framework import serializers

from .models import (
    Author,
    FeedbackReport,
    Landmark,
    Narration,
    Stop,
    SubmissionReadinessItem,
    Trail,
    TrailVersion,
)


class AuthorSerializer(serializers.ModelSerializer):
    class Meta:
        model = Author
        fields = ["id", "user", "name", "organisation", "email", "role"]


class LandmarkListSerializer(serializers.ModelSerializer):
    """Compact landmark representation for cards and lists."""

    photo_url = serializers.SerializerMethodField()

    class Meta:
        model = Landmark
        fields = [
            "id", "slug", "name_en", "name_gu", "alt_names_en", "alt_names_gu",
            "category", "period_en", "period_gu", "short_intro_en", "short_intro_gu",
            "visit_duration_min", "photo_url",
        ]

    def get_photo_url(self, obj):
        if obj.photo_webp:
            return obj.photo_webp.url
        if obj.photo:
            return obj.photo.url
        return None


class LandmarkSerializer(serializers.ModelSerializer):
    """Full landmark profile."""

    photo_url = serializers.SerializerMethodField()
    narration_audio_en_url = serializers.SerializerMethodField()
    narration_audio_gu_url = serializers.SerializerMethodField()
    trails = serializers.SerializerMethodField()

    class Meta:
        model = Landmark
        fields = [
            "id", "slug", "name_en", "name_gu", "alt_names_en", "alt_names_gu",
            "category", "period_en", "period_gu",
            "short_intro_en", "short_intro_gu",
            "long_description_en", "long_description_gu",
            "architectural_highlights_en", "architectural_highlights_gu",
            "facts_en", "facts_gu", "timeline",
            "cultural_significance_en", "cultural_significance_gu",
            "etiquette_en", "etiquette_gu", "visit_duration_min",
            "narration_script_en", "narration_script_gu",
            "sources", "image_caption_en", "image_caption_gu",
            "photo_url", "narration_audio_en_url", "narration_audio_gu_url",
            "trails", "created_at", "updated_at",
        ]

    def get_photo_url(self, obj):
        if obj.photo_webp:
            return obj.photo_webp.url
        if obj.photo:
            return obj.photo.url
        return None

    def get_narration_audio_en_url(self, obj):
        return obj.narration_audio_en.url if obj.narration_audio_en else None

    def get_narration_audio_gu_url(self, obj):
        return obj.narration_audio_gu.url if obj.narration_audio_gu else None

    def get_trails(self, obj):
        """Published trails that feature this landmark (as a stop or cover)."""
        trail_ids = {s.trail_id for s in Stop.objects.filter(landmark=obj).select_related("trail")}
        trail_ids.update(Trail.objects.filter(cover_landmark=obj).values_list("id", flat=True))
        trails = Trail.objects.filter(id__in=trail_ids, status="published").order_by("title_en")
        return [
            {"slug": t.slug, "title_en": t.title_en, "title_gu": t.title_gu}
            for t in trails
        ]


class NarrationSerializer(serializers.ModelSerializer):
    audio_url = serializers.SerializerMethodField()

    class Meta:
        model = Narration
        fields = [
            "id", "stop", "language", "audio_url", "transcript", "duration_sec",
            "audio_size", "recording_status", "review_status", "source",
        ]
        # Uniqueness of (stop, language) is enforced by NarrationViewSet.create's
        # update_or_create (an upsert), so the default UniqueTogetherValidator —
        # which would reject a re-save — is removed here. The DB-level
        # unique_together constraint still guards against duplicates.
        validators = []

    def get_audio_url(self, obj):
        return obj.audio.url if obj.audio else None


class StopSerializer(serializers.ModelSerializer):
    """Stop with its narrations nested (used in trail detail responses)."""

    narrations = NarrationSerializer(many=True, read_only=True)
    image_url = serializers.SerializerMethodField()
    landmark_slug = serializers.SerializerMethodField()
    trail_slug = serializers.SerializerMethodField()

    class Meta:
        model = Stop
        fields = [
            "id", "sequence", "landmark", "landmark_slug", "trail", "trail_slug",
            "name_en", "name_gu",
            "description_en", "description_gu",
            "directions_text_en", "directions_text_gu",
            "transfer_note_en", "transfer_note_gu",
            "image_url", "image_caption_en", "image_caption_gu",
            "duration_min", "verification_status", "narrations",
            "verified_by", "verified_at", "verification_notes",
        ]

    def get_image_url(self, obj):
        if obj.photo_webp:
            return obj.photo_webp.url
        if obj.photo:
            return obj.photo.url
        return None

    def get_landmark_slug(self, obj):
        return obj.landmark.slug if obj.landmark else None

    def get_trail_slug(self, obj):
        return obj.trail.slug if obj.trail else None


class TrailListSerializer(serializers.ModelSerializer):
    """Trail representation for discovery lists."""

    stops_count = serializers.IntegerField(source="stops.count", read_only=True)
    cover_image_url = serializers.SerializerMethodField()
    cover_landmark_name = serializers.CharField(source="cover_landmark.name_en", read_only=True, default=None)

    class Meta:
        model = Trail
        fields = [
            "id", "slug", "title_en", "title_gu", "description_en", "description_gu",
            "category", "difficulty", "distance_km", "duration_min",
            "start_location_en", "start_location_gu", "end_location_en", "end_location_gu",
            "status", "current_version", "stops_count", "cover_image_url",
            "cover_landmark_name", "updated_at",
        ]

    def get_cover_image_url(self, obj):
        if obj.cover_landmark:
            lm = obj.cover_landmark
            if lm.photo_webp:
                return lm.photo_webp.url
            if lm.photo:
                return lm.photo.url
        return None


class TrailDetailSerializer(serializers.ModelSerializer):
    """Trail detail with full stop list."""

    stops = StopSerializer(many=True, read_only=True)
    cover_image_url = serializers.SerializerMethodField()

    class Meta:
        model = Trail
        fields = [
            "id", "slug", "title_en", "title_gu", "description_en", "description_gu",
            "category", "difficulty", "distance_km", "duration_min",
            "start_location_en", "start_location_gu", "end_location_en", "end_location_gu",
            "status", "current_version", "cover_image_url", "stops",
            "created_at", "updated_at",
        ]

    def get_cover_image_url(self, obj):
        if obj.cover_landmark:
            lm = obj.cover_landmark
            if lm.photo_webp:
                return lm.photo_webp.url
            if lm.photo:
                return lm.photo.url
        return None


class TrailVersionSerializer(serializers.ModelSerializer):
    class Meta:
        model = TrailVersion
        fields = [
            "id", "trail", "version_number", "asset_manifest",
            "published_at", "note",
        ]


class FeedbackReportSerializer(serializers.ModelSerializer):
    class Meta:
        model = FeedbackReport
        fields = [
            "id", "trail", "stop", "issue_type", "message", "contact",
            "status", "created_at",
        ]
        read_only_fields = ["status", "created_at"]


class SubmissionReadinessItemSerializer(serializers.ModelSerializer):
    """Real-world submission-readiness task tracker (evidence-backed)."""

    class Meta:
        model = SubmissionReadinessItem
        fields = [
            "id", "item_key", "title", "description", "category", "status",
            "evidence_type", "evidence", "reviewer", "completed_at",
            "created_at", "updated_at",
        ]
        read_only_fields = ["completed_at", "created_at", "updated_at"]

    def validate(self, attrs):
        status_value = attrs.get("status") or getattr(self.instance, "status", None)
        evidence = attrs.get("evidence") or getattr(self.instance, "evidence", "")
        if status_value == "complete" and not (evidence or "").strip():
            raise serializers.ValidationError(
                {"evidence": "Evidence is required when an item is marked complete."}
            )
        return attrs


class UploadedAssetSerializer(serializers.Serializer):
    """Response shape for upload endpoints."""

    url = serializers.CharField()
    webp_url = serializers.CharField(allow_null=True, required=False)
    width = serializers.IntegerField(allow_null=True, required=False)
    height = serializers.IntegerField(allow_null=True, required=False)
    size = serializers.IntegerField()
    original_name = serializers.CharField()