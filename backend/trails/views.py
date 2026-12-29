"""API views for Amdavad Heritage Trails.

Public (visitor) endpoints need no authentication. Authoring endpoints under
/api/admin/ require an authenticated author (volunteer or admin).
"""
import hashlib
import os
import uuid

from django.conf import settings
from django.db.models import Q, Count
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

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
from .serializers import (
    AuthorSerializer,
    FeedbackReportSerializer,
    LandmarkListSerializer,
    LandmarkSerializer,
    NarrationSerializer,
    StopSerializer,
    SubmissionReadinessItemSerializer,
    TrailDetailSerializer,
    TrailListSerializer,
    TrailVersionSerializer,
)


# ---------------------------------------------------------------------------
# Permissions
# ---------------------------------------------------------------------------


class IsAuthor(IsAuthenticated):
    """Authenticated users with an author profile (volunteers/admins)."""

    def has_permission(self, request, view):
        return super().has_permission(request, view) and hasattr(
            request.user, "author_profile"
        )


class IsAdmin(IsAuthor):
    """Authoring users holding the admin role — restricted administrative functions."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return getattr(request.user.author_profile, "role", "") == "admin"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _asset_entry(field, kind, used_by):
    """Build a manifest asset entry {path, sha256, size, kind, used_by}."""
    if not field:
        return None
    name = field.name
    path = field.url  # same-origin URL, e.g. /media/stops/webp/x.webp
    abs_path = os.path.join(settings.MEDIA_ROOT, name)
    sha = None
    size = None
    if os.path.exists(abs_path):
        h = hashlib.sha256()
        with open(abs_path, "rb") as fh:
            for chunk in iter(lambda: fh.read(65536), b""):
                h.update(chunk)
        sha = h.hexdigest()
        size = os.path.getsize(abs_path)
    else:  # pragma: no cover — defensive
        size = field.size if hasattr(field, "size") else None
    return {
        "path": path,
        "sha256": sha,
        "size": size,
        "kind": kind,
        "used_by": used_by,
    }


def _stop_image_field(stop):
    return stop.photo_webp or stop.photo


def _build_manifest(trail, version_number=None):
    """Build the full offline manifest for a trail (latest or given version)."""
    stops = list(trail.stops.all().order_by("sequence"))
    assets = []
    stop_entries = []

    cover_field = None
    if trail.cover_landmark:
        cover_field = _stop_image_field(trail.cover_landmark)
    cover_entry = _asset_entry(cover_field, "image", ["trail:cover"]) if cover_field else None
    if cover_entry:
        assets.append(cover_entry)

    for stop in stops:
        img_field = _stop_image_field(stop)
        img_entry = _asset_entry(img_field, "image", [f"stop:{stop.sequence}"]) if img_field else None
        if img_entry:
            assets.append(img_entry)

        narrations = {}
        for narration in stop.narrations.all():
            audio_entry = None
            if narration.audio:
                audio_entry = _asset_entry(
                    narration.audio, "audio", [f"narration:{stop.sequence}:{narration.language}"]
                )
                if audio_entry:
                    assets.append(audio_entry)
            narrations[narration.language] = {
                "url": narration.audio.url if narration.audio else None,
                "sha256": audio_entry["sha256"] if audio_entry else None,
                "size": audio_entry["size"] if audio_entry else None,
                "duration_sec": narration.duration_sec,
                "transcript": narration.transcript,
                "source": narration.source,
                "recording_status": narration.recording_status,
            }

        stop_entries.append(
            {
                "id": stop.id,
                "sequence": stop.sequence,
                "landmark_slug": stop.landmark.slug if stop.landmark else None,
                "name_en": stop.name_en,
                "name_gu": stop.name_gu,
                "description_en": stop.description_en,
                "description_gu": stop.description_gu,
                "directions_text_en": stop.directions_text_en,
                "directions_text_gu": stop.directions_text_gu,
                "transfer_note_en": stop.transfer_note_en,
                "transfer_note_gu": stop.transfer_note_gu,
                "verification_status": stop.verification_status,
                "duration_min": stop.duration_min,
                "image": {
                    "url": img_entry["path"] if img_entry else None,
                    "sha256": img_entry["sha256"] if img_entry else None,
                    "size": img_entry["size"] if img_entry else None,
                    "caption_en": stop.image_caption_en,
                    "caption_gu": stop.image_caption_gu,
                },
                "narrations": narrations,
            }
        )

    # Navigation aid: attach each stop's "next" photograph (next stop's image).
    for i, entry in enumerate(stop_entries):
        if i + 1 < len(stop_entries):
            nxt = stop_entries[i + 1]
            entry["next_image"] = {
                "url": nxt["image"]["url"],
                "caption_en": nxt["image"]["caption_en"],
                "caption_gu": nxt["image"]["caption_gu"],
                "name_en": nxt["name_en"],
                "name_gu": nxt["name_gu"],
            }
        else:
            entry["next_image"] = None

    total_bytes = sum(a["size"] or 0 for a in assets)
    return {
        "trail": {
            "id": trail.id,
            "slug": trail.slug,
            "title_en": trail.title_en,
            "title_gu": trail.title_gu,
            "description_en": trail.description_en,
            "description_gu": trail.description_gu,
            "category": trail.category,
            "difficulty": trail.difficulty,
            "distance_km": float(trail.distance_km) if trail.distance_km is not None else None,
            "duration_min": trail.duration_min,
            "start_location_en": trail.start_location_en,
            "start_location_gu": trail.start_location_gu,
            "end_location_en": trail.end_location_en,
            "end_location_gu": trail.end_location_gu,
            "cover_image_url": cover_entry["path"] if cover_entry else None,
        },
        "version": version_number if version_number is not None else trail.current_version,
        "published_at": trail.updated_at.isoformat() if trail.updated_at else None,
        "stops": stop_entries,
        "assets": assets,
        "total_bytes": total_bytes,
    }


# ---------------------------------------------------------------------------
# Public visitor endpoints
# ---------------------------------------------------------------------------


class LandmarkListView(APIView):
    """GET /api/landmarks/ — all profiled landmarks."""

    permission_classes = [AllowAny]

    def get(self, request):
        landmarks = Landmark.objects.all()
        return Response(LandmarkListSerializer(landmarks, many=True).data)


class LandmarkDetailView(APIView):
    """GET /api/landmarks/<slug>/ — full landmark profile."""

    permission_classes = [AllowAny]

    def get(self, request, slug):
        landmark = Landmark.objects.filter(slug=slug).first()
        if not landmark:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(LandmarkSerializer(landmark).data)


class TrailListView(APIView):
    """GET /api/trails/ — published trails (optionally filter by category/difficulty)."""

    permission_classes = [AllowAny]

    def get(self, request):
        trails = Trail.objects.filter(status="published")
        category = request.query_params.get("category")
        difficulty = request.query_params.get("difficulty")
        if category:
            trails = trails.filter(category=category)
        if difficulty:
            trails = trails.filter(difficulty=difficulty)
        return Response(TrailListSerializer(trails, many=True).data)


class TrailDetailView(APIView):
    """GET /api/trails/<slug>/ — trail detail with stops and narrations."""

    permission_classes = [AllowAny]

    def get(self, request, slug):
        trail = Trail.objects.filter(slug=slug, status="published").first()
        if not trail:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(TrailDetailSerializer(trail).data)


class TrailManifestView(APIView):
    """GET /api/trails/<slug>/manifest/?version=N — offline download manifest.

    Defaults to the latest published version. The manifest contains every
    asset (photos, audio) with sha256 + size so offline clients can verify.
    """

    permission_classes = [AllowAny]

    def get(self, request, slug):
        trail = Trail.objects.filter(slug=slug, status="published").first()
        if not trail:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        version_param = request.query_params.get("version")
        version = None
        if version_param:
            try:
                version = int(version_param)
            except ValueError:
                return Response(
                    {"detail": "version must be an integer."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if not TrailVersion.objects.filter(trail=trail, version_number=version).exists():
                return Response(
                    {"detail": f"Version {version} does not exist for this trail."},
                    status=status.HTTP_404_NOT_FOUND,
                )
        manifest = _build_manifest(trail, version)
        return Response(manifest)


class TrailVersionListView(APIView):
    """GET /api/trails/<slug>/versions/ — version history for a trail."""

    permission_classes = [AllowAny]

    def get(self, request, slug):
        trail = Trail.objects.filter(slug=slug).first()
        if not trail:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        versions = trail.versions.all()
        return Response(TrailVersionSerializer(versions, many=True).data)


class SearchView(APIView):
    """GET /api/search/?q= — search landmarks and published-trail stops (EN + gu)."""

    permission_classes = [AllowAny]

    def get(self, request):
        q = (request.query_params.get("q") or "").strip()
        if not q:
            return Response({"landmarks": [], "stops": []})
        landmarks = Landmark.objects.filter(
            Q(name_en__icontains=q)
            | Q(name_gu__icontains=q)
            | Q(short_intro_en__icontains=q)
            | Q(short_intro_gu__icontains=q)
        )[:20]
        stops = Stop.objects.filter(trail__status="published").filter(
            Q(name_en__icontains=q) | Q(name_gu__icontains=q) | Q(description_en__icontains=q)
        ).select_related("trail")[:20]
        return Response(
            {
                "landmarks": LandmarkListSerializer(landmarks, many=True).data,
                "stops": StopSerializer(stops, many=True).data,
            }
        )


class FeedbackCreateView(APIView):
    """POST /api/feedback/ — visitor content feedback (submitted when online)."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = FeedbackReportSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(status="submitted")
        return Response(serializer.data, status=status.HTTP_201_CREATED)


# ---------------------------------------------------------------------------
# Admin / authoring endpoints (require authenticated author)
# ---------------------------------------------------------------------------


class LandmarkViewSet(viewsets.ModelViewSet):
    queryset = Landmark.objects.all()
    serializer_class = LandmarkSerializer
    permission_classes = [IsAuthor]
    lookup_field = "slug"

    def get_permissions(self):
        if self.action == "destroy":
            return [IsAdmin()]
        return [IsAuthor()]


class TrailViewSet(viewsets.ModelViewSet):
    queryset = Trail.objects.prefetch_related("stops")
    permission_classes = [IsAuthor]
    lookup_field = "slug"

    def get_permissions(self):
        if self.action == "destroy":
            return [IsAdmin()]
        return [IsAuthor()]

    def get_serializer_class(self):
        if self.action in ("list", "retrieve"):
            return TrailDetailSerializer
        return TrailDetailSerializer

    def get_queryset(self):
        return Trail.objects.prefetch_related("stops__narrations").order_by("-updated_at")

    @action(detail=True, methods=["post"])
    def publish(self, request, slug=None):
        """Create a new immutable TrailVersion and mark the trail published.

        Existing published versions and their asset files are never modified.
        """
        trail = self.get_object()
        stops = list(trail.stops.all().order_by("sequence"))
        if not stops:
            return Response(
                {"detail": "Cannot publish a trail with no stops."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        # Basic completeness checks before publishing.
        problems = []
        for i, stop in enumerate(stops, start=1):
            if stop.sequence != i:
                problems.append(f"Stop #{i} has sequence {stop.sequence}.")
            if not stop.name_en or not stop.name_gu:
                problems.append(f"Stop #{i} missing bilingual name.")
            if not stop.description_en or not stop.description_gu:
                problems.append(f"Stop #{i} missing bilingual description.")
            langs = {n.language for n in stop.narrations.all()}
            if "en" not in langs or "gu" not in langs:
                problems.append(f"Stop #{i} missing English or Gujarati narration.")
        if problems:
            return Response({"detail": "Publishing blocked.", "problems": problems},
                            status=status.HTTP_400_BAD_REQUEST)

        manifest = _build_manifest(trail)
        version_number = trail.current_version + 1
        author = getattr(request.user, "author_profile", None)
        TrailVersion.objects.create(
            trail=trail,
            version_number=version_number,
            asset_manifest=manifest,
            created_by=author,
            note=request.data.get("note", "") if isinstance(request.data, dict) else "",
        )
        trail.current_version = version_number
        trail.status = "published"
        trail.save(update_fields=["current_version", "status", "updated_at"])
        return Response(
            {
                "detail": f"Published {trail.slug} version {version_number}.",
                "version": version_number,
                "asset_count": len(manifest["assets"]),
                "total_bytes": manifest["total_bytes"],
            }
        )

    @action(detail=True, methods=["get"])
    def preview(self, request, slug=None):
        """Preview the trail as visitors will see it (works for drafts too)."""
        trail = self.get_object()
        return Response(_build_manifest(trail))


class StopViewSet(viewsets.ModelViewSet):
    queryset = Stop.objects.prefetch_related("narrations")
    serializer_class = StopSerializer
    permission_classes = [IsAuthor]

    @action(detail=False, methods=["post"], url_path="reorder")
    def reorder(self, request):
        """POST /api/admin/stops/reorder/  {trail, stop_ids:[ordered ids]}."""
        trail_id = request.data.get("trail")
        stop_ids = request.data.get("stop_ids") or []
        if not trail_id or not isinstance(stop_ids, list):
            return Response(
                {"detail": "Provide 'trail' and 'stop_ids' (array)."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        stops = {s.id: s for s in Stop.objects.filter(trail_id=trail_id)}
        if set(stop_ids) != set(stops.keys()):
            return Response(
                {"detail": "stop_ids must contain exactly the trail's stop ids."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        from django.db import transaction
        from django.db.models import F

        # Renumber in two phases so the (trail, sequence) unique constraint is
        # never violated by an intermediate state: first shift every stop into
        # a temporary range, then assign the final sequence numbers.
        with transaction.atomic():
            Stop.objects.filter(trail_id=trail_id).update(
                sequence=F("sequence") + 1000
            )
            for sequence, sid in enumerate(stop_ids, start=1):
                Stop.objects.filter(pk=sid).update(sequence=sequence)
        return Response({"detail": "Reordered.", "count": len(stop_ids)})


class NarrationViewSet(viewsets.ModelViewSet):
    queryset = Narration.objects.select_related("stop")
    serializer_class = NarrationSerializer
    permission_classes = [IsAuthor]

    def create(self, request, *args, **kwargs):
        """Upsert a (stop, language) narration: create once, then update.

        The admin audio workflow re-saves a narration when a volunteer
        re-records or re-uploads, so a plain create would violate the
        (stop, language) uniqueness constraint on the second save.
        """
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        stop = data.pop("stop", None)
        language = data.pop("language", None)
        narration, created = Narration.objects.update_or_create(
            stop=stop, language=language, defaults=data
        )
        out = self.get_serializer(narration)
        return Response(
            out.data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class AuthorViewSet(viewsets.ModelViewSet):
    """Manage volunteer/admin author profiles and roles (admin only)."""

    queryset = Author.objects.select_related("user").all().order_by("name")
    serializer_class = AuthorSerializer
    permission_classes = [IsAdmin]


class SubmissionReadinessViewSet(viewsets.ModelViewSet):
    """Track real-world submission-readiness tasks (both author roles may update)."""

    queryset = SubmissionReadinessItem.objects.all()
    serializer_class = SubmissionReadinessItemSerializer
    permission_classes = [IsAuthor]


class ImageUploadView(APIView):
    """POST /api/admin/uploads/image/ — multipart upload, validated.

    Accepts JPEG/PNG/WebP up to MAX_IMAGE_UPLOAD_BYTES. Also produces an
    optimized WebP derivative (max 1600px wide) when Pillow is available.
    """

    permission_classes = [IsAuthor]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        file = request.FILES.get("file") or request.FILES.get("image")
        if not file:
            return Response({"detail": "No file provided (field 'file')."},
                            status=status.HTTP_400_BAD_REQUEST)
        allowed = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}
        if file.content_type not in allowed:
            return Response(
                {"detail": f"Unsupported image type '{file.content_type}'. "
                           f"Allowed: JPEG, PNG, WebP."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if file.size > settings.MAX_IMAGE_UPLOAD_BYTES:
            return Response(
                {"detail": f"Image exceeds {settings.MAX_IMAGE_UPLOAD_BYTES // (1024*1024)} MB limit."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        ext = allowed[file.content_type]
        unique_name = f"{uuid.uuid4().hex}{ext}"
        from django.core.files.storage import default_storage

        saved_path = default_storage.save(f"uploads/images/{unique_name}", file)
        result = {
            "url": default_storage.url(saved_path),
            "webp_url": None,
            "width": None,
            "height": None,
            "size": file.size,
            "original_name": file.name,
        }
        # Generate optimized WebP derivative.
        try:
            from PIL import Image

            abs_path = default_storage.path(saved_path)
            with Image.open(abs_path) as im:
                im.load()
                result["width"], result["height"] = im.size
                webp_name = f"{uuid.uuid4().hex}.webp"
                webp_path = os.path.join(settings.MEDIA_ROOT, "uploads", "images", webp_name)
                os.makedirs(os.path.dirname(webp_path), exist_ok=True)
                webp_im = im.convert("RGB") if im.mode in ("RGBA", "P", "LA") else im.copy()
                if webp_im.width > 1600:
                    ratio = 1600 / webp_im.width
                    webp_im = webp_im.resize((1600, int(webp_im.height * ratio)))
                webp_im.save(webp_path, "WEBP", quality=82, method=6)
                result["webp_url"] = default_storage.url(f"uploads/images/{webp_name}")
                result["webp_size"] = os.path.getsize(webp_path)
        except ImportError:
            pass  # Pillow unavailable — original image still served.
        except Exception as exc:  # pragma: no cover
            result["webp_error"] = str(exc)
        return Response(result, status=status.HTTP_201_CREATED)


class AudioUploadView(APIView):
    """POST /api/admin/uploads/audio/ — multipart audio upload, validated.

    Accepts common audio containers (wav, mp3, m4a/aac, webm, ogg) up to
    MAX_AUDIO_UPLOAD_BYTES. Duration detection is left to the client/player;
    duration_sec can be set explicitly on the Narration record.
    """

    permission_classes = [IsAuthor]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        file = request.FILES.get("file") or request.FILES.get("audio")
        if not file:
            return Response({"detail": "No file provided (field 'file')."},
                            status=status.HTTP_400_BAD_REQUEST)
        allowed_ext = {".wav", ".mp3", ".m4a", ".aac", ".webm", ".ogg", ".oga", ".opus"}
        ext = os.path.splitext(file.name)[1].lower()
        if ext not in allowed_ext:
            return Response(
                {"detail": f"Unsupported audio extension '{ext}'. "
                           f"Allowed: {', '.join(sorted(allowed_ext))}."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if file.size > settings.MAX_AUDIO_UPLOAD_BYTES:
            return Response(
                {"detail": f"Audio exceeds {settings.MAX_AUDIO_UPLOAD_BYTES // (1024*1024)} MB limit."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        unique_name = f"{uuid.uuid4().hex}{ext}"
        from django.core.files.storage import default_storage

        saved_path = default_storage.save(f"uploads/audio/{unique_name}", file)
        return Response(
            {
                "url": default_storage.url(saved_path),
                "size": file.size,
                "original_name": file.name,
            },
            status=status.HTTP_201_CREATED,
        )


class DashboardView(APIView):
    """GET /api/admin/dashboard/ — authoring dashboard statistics."""

    permission_classes = [IsAuthor]

    def get(self, request):
        trails = Trail.objects.all()
        published = trails.filter(status="published")
        drafts = trails.exclude(status="published")
        stops = Stop.objects.all()
        narrations = Narration.objects.all()
        recorded = narrations.exclude(audio="").exclude(audio=None)
        unverified_stops = stops.filter(verification_status="draft")
        pending_reviews = narrations.filter(review_status="pending")
        recent = trails.order_by("-updated_at")[:5]
        verification_breakdown = {
            key: stops.filter(verification_status=key).count()
            for key, _label in Stop.VERIFICATION_CHOICES
        }
        audio_by_language = {}
        for lang_code, _label in settings.LANGUAGES:
            lang_narrations = narrations.filter(language=lang_code)
            audio_by_language[lang_code] = {
                "total": lang_narrations.count(),
                "recorded": lang_narrations.exclude(audio="").exclude(audio=None).count(),
                "synthetic_placeholder": lang_narrations.filter(source="synthetic_placeholder").count(),
            }
        readiness_items = SubmissionReadinessItem.objects.all()
        submission_readiness = {
            "total": readiness_items.count(),
            "by_status": {
                s: readiness_items.filter(status=s).count()
                for s in ("pending", "in_progress", "complete")
            },
            "by_category": list(
                readiness_items.values("category").annotate(count=Count("id")).order_by("category")
            ),
        }
        return Response(
            {
                "total_trails": trails.count(),
                "published_trails": published.count(),
                "draft_trails": drafts.count(),
                "total_stops": stops.count(),
                "total_landmarks": Landmark.objects.count(),
                "audio_recorded": recorded.count(),
                "audio_pending": narrations.count() - recorded.count(),
                "unverified_stops": unverified_stops.count(),
                "pending_narration_reviews": pending_reviews.count(),
                "verification_breakdown": verification_breakdown,
                "audio_by_language": audio_by_language,
                "submission_readiness": submission_readiness,
                "recently_updated": [
                    {
                        "slug": t.slug,
                        "title_en": t.title_en,
                        "status": t.status,
                        "current_version": t.current_version,
                        "updated_at": t.updated_at.isoformat(),
                    }
                    for t in recent
                ],
            }
        )