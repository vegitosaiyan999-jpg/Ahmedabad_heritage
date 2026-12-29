"""API tests for Amdavad Heritage Trails.

Run with:  python manage.py test
Covers the public visitor endpoints, JWT auth, and the JWT-protected authoring
endpoints (dashboard, publish, reorder, preview).
"""
from django.contrib.auth.models import User
from django.core.files.base import ContentFile
from django.test import TestCase
from rest_framework.test import APIClient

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


# ---------------------------------------------------------------------------
# Factories
# ---------------------------------------------------------------------------


def make_author(username="tester", role="admin", password="TestPass123!"):
    """Create a Django user with an Author profile (satisfies IsAuthor)."""
    user = User.objects.create_user(username=username, password=password)
    Author.objects.create(user=user, name=username.title(), role=role)
    return user


def make_landmark(slug="test-landmark", name_en="Test Landmark", name_gu="ચારણ સ્થળ"):
    return Landmark.objects.create(
        slug=slug,
        name_en=name_en,
        name_gu=name_gu,
        category="architecture",
        short_intro_en="A short intro.",
        short_intro_gu="ટૂંકો પરિચય.",
    )


def make_publishable_trail(slug="test-trail", with_stop_count=2):
    """A trail that passes the publish-completeness checks (bilingual stops +
    English and Gujarati narrations on every stop)."""
    trail = Trail.objects.create(
        slug=slug,
        title_en="Test Trail",
        title_gu="ચારણ ટ્રેલ",
        description_en="A test trail.",
        description_gu="એક ચારણ ટ્રેલ.",
        category="architecture",
        difficulty="easy",
        status="published",
        current_version=0,
    )
    names = [
        ("Stop One", "મુકામ એક"),
        ("Stop Two", "મુકામ બે"),
        ("Stop Three", "મુકામ ત્રણ"),
    ]
    for i in range(1, with_stop_count + 1):
        name_en, name_gu = names[i - 1]
        stop = Stop.objects.create(
            trail=trail,
            sequence=i,
            name_en=name_en,
            name_gu=name_gu,
            description_en=f"Description {i}.",
            description_gu=f"વર્ણન {i}.",
            directions_text_en=f"Walk {i}.",
            directions_text_gu=f"ચાલો {i}.",
        )
        Narration.objects.create(stop=stop, language="en", transcript="English script.")
        Narration.objects.create(stop=stop, language="gu", transcript="ગુજરાતી સ્ક્રિપ્ટ.")
    return trail


# ---------------------------------------------------------------------------
# Public visitor endpoints
# ---------------------------------------------------------------------------


class PublicAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.landmark = make_landmark()
        self.trail = make_publishable_trail()

    def test_landmark_list_returns_all(self):
        res = self.client.get("/api/landmarks/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.data), 1)
        self.assertEqual(res.data[0]["slug"], "test-landmark")
        self.assertEqual(res.data[0]["name_gu"], "ચારણ સ્થળ")

    def test_landmark_detail(self):
        res = self.client.get("/api/landmarks/test-landmark/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["name_en"], "Test Landmark")
        self.assertIn("narration_audio_en_url", res.data)
        self.assertIn("trails", res.data)

    def test_landmark_detail_404(self):
        res = self.client.get("/api/landmarks/does-not-exist/")
        self.assertEqual(res.status_code, 404)

    def test_trail_list_only_published(self):
        Trail.objects.create(slug="draft-trail", title_en="Draft", title_gu="ડ્રાફ્ટ")
        res = self.client.get("/api/trails/")
        self.assertEqual(res.status_code, 200)
        slugs = {t["slug"] for t in res.data}
        self.assertIn("test-trail", slugs)
        self.assertNotIn("draft-trail", slugs)

    def test_trail_detail_includes_stops_and_narrations(self):
        res = self.client.get("/api/trails/test-trail/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.data["stops"]), 2)
        stop = res.data["stops"][0]
        self.assertEqual(stop["landmark_slug"], None)  # no landmark attached
        langs = {n["language"] for n in stop["narrations"]}
        self.assertEqual(langs, {"en", "gu"})

    def test_trail_detail_404(self):
        res = self.client.get("/api/trails/nope/")
        self.assertEqual(res.status_code, 404)

    def test_manifest_default_version(self):
        res = self.client.get("/api/trails/test-trail/manifest/")
        self.assertEqual(res.status_code, 200)
        for key in ("trail", "version", "stops", "assets", "total_bytes"):
            self.assertIn(key, res.data)
        self.assertEqual(res.data["version"], 0)  # never published yet
        self.assertEqual(len(res.data["stops"]), 2)

    def test_manifest_assets_have_checksum_and_size(self):
        # Attach a photo so an image asset entry is produced.
        self.trail.stops.first().photo_webp.save(
            "test.webp", ContentFile(b"fake-webp-bytes"), save=True
        )
        res = self.client.get("/api/trails/test-trail/manifest/")
        self.assertEqual(res.status_code, 200)
        image_assets = [a for a in res.data["assets"] if a["kind"] == "image"]
        self.assertGreaterEqual(len(image_assets), 1)
        asset = image_assets[0]
        self.assertTrue(asset["sha256"])
        self.assertGreater(asset["size"], 0)
        self.assertIn("used_by", asset)

    def test_manifest_specific_version(self):
        TrailVersion.objects.create(
            trail=self.trail, version_number=3, asset_manifest={"assets": []}
        )
        res = self.client.get("/api/trails/test-trail/manifest/?version=3")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["version"], 3)

    def test_manifest_bad_version_returns_404(self):
        res = self.client.get("/api/trails/test-trail/manifest/?version=99")
        self.assertEqual(res.status_code, 404)

    def test_manifest_non_integer_version_returns_400(self):
        res = self.client.get("/api/trails/test-trail/manifest/?version=abc")
        self.assertEqual(res.status_code, 400)

    def test_versions_history(self):
        TrailVersion.objects.create(trail=self.trail, version_number=1, asset_manifest={})
        TrailVersion.objects.create(trail=self.trail, version_number=2, asset_manifest={})
        res = self.client.get("/api/trails/test-trail/versions/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.data), 2)

    def test_search_finds_landmark_and_stop(self):
        # Landmark search matches the landmark name ("Test Landmark").
        res_lm = self.client.get("/api/search/?q=Test")
        self.assertEqual(res_lm.status_code, 200)
        self.assertGreaterEqual(len(res_lm.data["landmarks"]), 1)
        # Stop search matches stop names ("Stop One", "Stop Two").
        res_stop = self.client.get("/api/search/?q=Stop")
        self.assertEqual(res_stop.status_code, 200)
        self.assertGreaterEqual(len(res_stop.data["stops"]), 1)

    def test_search_gujarati(self):
        res = self.client.get("/api/search/?q=ચારણ")
        self.assertEqual(res.status_code, 200)
        self.assertGreaterEqual(len(res.data["landmarks"]), 1)

    def test_search_empty_query(self):
        res = self.client.get("/api/search/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data, {"landmarks": [], "stops": []})

    def test_feedback_create(self):
        res = self.client.post(
            "/api/feedback/",
            {"issue_type": "directions", "message": "The sign points the wrong way."},
            format="json",
        )
        self.assertEqual(res.status_code, 201)
        self.assertEqual(FeedbackReport.objects.count(), 1)
        self.assertEqual(FeedbackReport.objects.first().status, "submitted")

    def test_feedback_invalid_issue_type(self):
        res = self.client.post(
            "/api/feedback/", {"issue_type": "bogus", "message": "x"}, format="json"
        )
        self.assertEqual(res.status_code, 400)


# ---------------------------------------------------------------------------
# Authentication
# ---------------------------------------------------------------------------


class AuthTests(TestCase):
    def test_login_returns_jwt_pair(self):
        make_author()
        res = self.client.post(
            "/api/auth/login/",
            {"username": "tester", "password": "TestPass123!"},
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        self.assertIn("access", res.data)
        self.assertIn("refresh", res.data)

    def test_login_bad_credentials(self):
        make_author()
        res = self.client.post(
            "/api/auth/login/",
            {"username": "tester", "password": "wrong"},
            format="json",
        )
        self.assertEqual(res.status_code, 401)


# ---------------------------------------------------------------------------
# Authoring (JWT-protected) endpoints
# ---------------------------------------------------------------------------


class AdminAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = make_author()
        self.landmark = make_landmark()
        self.trail = make_publishable_trail()

    def test_admin_endpoints_require_auth(self):
        res = self.client.get("/api/admin/dashboard/")
        self.assertEqual(res.status_code, 401)
        res = self.client.get("/api/admin/trails/")
        self.assertEqual(res.status_code, 401)

    def test_dashboard_with_auth(self):
        self.client.force_authenticate(user=self.user)
        res = self.client.get("/api/admin/dashboard/")
        self.assertEqual(res.status_code, 200)
        for key in ("total_trails", "published_trails", "total_stops", "total_landmarks"):
            self.assertIn(key, res.data)
        self.assertEqual(res.data["total_landmarks"], 1)

    def test_jwt_token_grants_admin_access(self):
        login = self.client.post(
            "/api/auth/login/",
            {"username": "tester", "password": "TestPass123!"},
            format="json",
        )
        token = login.data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        res = self.client.get("/api/admin/dashboard/")
        self.assertEqual(res.status_code, 200)

    def test_publish_creates_new_version(self):
        self.client.force_authenticate(user=self.user)
        res = self.client.post("/api/admin/trails/test-trail/publish/", {}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["version"], 1)
        self.trail.refresh_from_db()
        self.assertEqual(self.trail.current_version, 1)
        self.assertEqual(self.trail.status, "published")
        self.assertTrue(
            TrailVersion.objects.filter(trail=self.trail, version_number=1).exists()
        )

    def test_publish_blocked_without_stops(self):
        self.client.force_authenticate(user=self.user)
        empty = Trail.objects.create(slug="empty", title_en="E", title_gu="ઈ")
        res = self.client.post("/api/admin/trails/empty/publish/", {}, format="json")
        self.assertEqual(res.status_code, 400)
        empty.refresh_from_db()
        self.assertEqual(empty.current_version, 0)

    def test_preview_works_for_draft(self):
        self.client.force_authenticate(user=self.user)
        draft = Trail.objects.create(slug="draft-preview", title_en="D", title_gu="ડી")
        Stop.objects.create(
            trail=draft, sequence=1, name_en="S", name_gu="સી",
            description_en="d", description_gu="ડી",
        )
        res = self.client.get("/api/admin/trails/draft-preview/preview/")
        self.assertEqual(res.status_code, 200)
        self.assertIn("assets", res.data)

    def test_reorder_stops(self):
        self.client.force_authenticate(user=self.user)
        stops = list(self.trail.stops.order_by("sequence"))
        # Reverse the order.
        ordered_ids = [s.id for s in reversed(stops)]
        res = self.client.post(
            "/api/admin/stops/reorder/",
            {"trail": self.trail.id, "stop_ids": ordered_ids},
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        sequences = list(
            self.trail.stops.order_by("sequence").values_list("sequence", flat=True)
        )
        self.assertEqual(sequences, [1, 2])
        # The stop that was second is now first.
        first = self.trail.stops.order_by("sequence").first()
        self.assertEqual(first.id, ordered_ids[0])

    def test_reorder_rejects_partial_list(self):
        self.client.force_authenticate(user=self.user)
        stops = list(self.trail.stops.order_by("sequence"))
        res = self.client.post(
            "/api/admin/stops/reorder/",
            {"trail": self.trail.id, "stop_ids": [stops[0].id]},  # missing one
            format="json",
        )
        self.assertEqual(res.status_code, 400)

    def test_create_landmark_via_admin(self):
        self.client.force_authenticate(user=self.user)
        res = self.client.post(
            "/api/admin/landmarks/",
            {
                "slug": "new-landmark",
                "name_en": "New Landmark",
                "name_gu": "નવું સ્થળ",
                "category": "religious",
            },
            format="json",
        )
        self.assertEqual(res.status_code, 201)
        self.assertTrue(Landmark.objects.filter(slug="new-landmark").exists())

    def test_image_upload_is_validated(self):
        from django.core.files.uploadedfile import SimpleUploadedFile

        self.client.force_authenticate(user=self.user)
        # A JPEG image is accepted.
        ok = SimpleUploadedFile(
            "photo.jpg", b"\xff\xd8\xff\xe0" + b"0" * 200, content_type="image/jpeg"
        )
        res = self.client.post("/api/admin/uploads/image/", {"file": ok}, format="multipart")
        self.assertEqual(res.status_code, 201)
        # A non-image content type is rejected.
        bad = SimpleUploadedFile("doc.txt", b"hello", content_type="text/plain")
        res = self.client.post("/api/admin/uploads/image/", {"file": bad}, format="multipart")
        self.assertEqual(res.status_code, 400)

    def test_audio_upload_is_validated(self):
        from django.core.files.uploadedfile import SimpleUploadedFile

        self.client.force_authenticate(user=self.user)
        # A .wav audio file is accepted.
        ok = SimpleUploadedFile("narration.wav", b"RIFF" + b"0" * 200)
        res = self.client.post("/api/admin/uploads/audio/", {"file": ok}, format="multipart")
        self.assertEqual(res.status_code, 201)
        # An unsupported extension is rejected.
        bad = SimpleUploadedFile("narration.txt", b"hello")
        res = self.client.post("/api/admin/uploads/audio/", {"file": bad}, format="multipart")
        self.assertEqual(res.status_code, 400)

    def test_narration_upsert_creates_then_updates(self):
        self.client.force_authenticate(user=self.user)
        fresh_stop = Stop.objects.create(
            trail=self.trail, sequence=99, name_en="Fresh Stop", name_gu="તાજો મુકામ",
            description_en="d", description_gu="ડી",
        )
        # First save creates the narration (201).
        first = self.client.post(
            "/api/admin/narrations/",
            {"stop": fresh_stop.id, "language": "en", "transcript": "First.", "source": "human_recorded"},
            format="json",
        )
        self.assertEqual(first.status_code, 201)
        # Re-saving the same (stop, language) updates instead of duplicating (200).
        second = self.client.post(
            "/api/admin/narrations/",
            {"stop": fresh_stop.id, "language": "en", "transcript": "Second.", "source": "human_recorded"},
            format="json",
        )
        self.assertEqual(second.status_code, 200)
        self.assertEqual(Narration.objects.filter(stop=fresh_stop, language="en").count(), 1)
        self.assertEqual(Narration.objects.get(stop=fresh_stop, language="en").transcript, "Second.")


# ---------------------------------------------------------------------------
# Role-based permissions
# ---------------------------------------------------------------------------


class RoleBasedPermissionTests(TestCase):
    """Volunteers vs admins: authoring is shared, destructive/admin-only is admin."""

    def setUp(self):
        self.client = APIClient()
        self.admin = make_author(username="adminuser", role="admin")
        self.volunteer = make_author(username="volunteeruser", role="volunteer")
        self.trail = make_publishable_trail()

    def test_volunteer_can_access_authoring_endpoints(self):
        self.client.force_authenticate(user=self.volunteer)
        self.assertEqual(self.client.get("/api/admin/trails/").status_code, 200)
        self.assertEqual(self.client.get("/api/admin/dashboard/").status_code, 200)

    def test_volunteer_cannot_access_author_management(self):
        self.client.force_authenticate(user=self.volunteer)
        self.assertEqual(self.client.get("/api/admin/authors/").status_code, 403)

    def test_admin_can_access_author_management(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.get("/api/admin/authors/")
        self.assertEqual(res.status_code, 200)

    def test_volunteer_cannot_delete_trail(self):
        self.client.force_authenticate(user=self.volunteer)
        res = self.client.delete(f"/api/admin/trails/{self.trail.slug}/")
        self.assertEqual(res.status_code, 403)
        self.assertTrue(Trail.objects.filter(slug=self.trail.slug).exists())

    def test_admin_can_delete_trail(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.delete(f"/api/admin/trails/{self.trail.slug}/")
        self.assertEqual(res.status_code, 204)
        self.assertFalse(Trail.objects.filter(slug=self.trail.slug).exists())

    def test_volunteer_cannot_delete_landmark(self):
        self.client.force_authenticate(user=self.volunteer)
        landmark = make_landmark(slug="to-delete", name_en="To Delete", name_gu="કાઢી નાખો")
        res = self.client.delete(f"/api/admin/landmarks/{landmark.slug}/")
        self.assertEqual(res.status_code, 403)
        self.assertTrue(Landmark.objects.filter(slug="to-delete").exists())

    def test_unauthenticated_cannot_access_admin_endpoints(self):
        res = self.client.get("/api/admin/authors/")
        self.assertEqual(res.status_code, 401)


# ---------------------------------------------------------------------------
# Submission readiness tracking
# ---------------------------------------------------------------------------


class SubmissionReadinessTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.admin = make_author(username="adminuser", role="admin")
        self.volunteer = make_author(username="volunteeruser", role="volunteer")

    def test_author_can_list_readiness_items(self):
        self.client.force_authenticate(user=self.volunteer)
        SubmissionReadinessItem.objects.create(
            item_key="offline-download",
            title="Verify offline download",
            category="offline",
            status="pending",
        )
        res = self.client.get("/api/admin/readiness/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["count"], 1)
        self.assertEqual(res.data["results"][0]["item_key"], "offline-download")

    def test_volunteer_can_update_readiness_item(self):
        self.client.force_authenticate(user=self.volunteer)
        item = SubmissionReadinessItem.objects.create(
            item_key="physical-device",
            title="Test on physical device",
            category="testing",
            status="pending",
        )
        res = self.client.patch(
            f"/api/admin/readiness/{item.id}/",
            {"status": "complete", "evidence": "Tested on Pixel 7, Android 15."},
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        item.refresh_from_db()
        self.assertEqual(item.status, "complete")
        self.assertEqual(item.evidence, "Tested on Pixel 7, Android 15.")

    def test_complete_without_evidence_is_rejected(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.post(
            "/api/admin/readiness/",
            {
                "item_key": "no-evidence",
                "title": "Needs evidence",
                "status": "complete",
            },
            format="json",
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn("evidence", res.data)

    def test_dashboard_includes_readiness_summary(self):
        self.client.force_authenticate(user=self.admin)
        SubmissionReadinessItem.objects.create(
            item_key="a", title="A", category="offline", status="pending"
        )
        SubmissionReadinessItem.objects.create(
            item_key="b", title="B", category="offline", status="complete"
        )
        res = self.client.get("/api/admin/dashboard/")
        self.assertEqual(res.status_code, 200)
        self.assertIn("submission_readiness", res.data)
        self.assertEqual(res.data["submission_readiness"]["total"], 2)
        self.assertIn("verification_breakdown", res.data)
        self.assertIn("audio_by_language", res.data)


# ---------------------------------------------------------------------------
# Audio compression (compressed audio workflow)
# ---------------------------------------------------------------------------


class CompressAudioTests(TestCase):
    def test_compress_audio_downsamples_wav_and_records_size(self):
        import io
        import wave

        from django.core.management import call_command

        trail = Trail.objects.create(slug="compress-trail", title_en="C", title_gu="સી")
        stop = Stop.objects.create(trail=trail, sequence=1, name_en="C", name_gu="સી")
        narration = Narration.objects.create(stop=stop, language="en", source="human_recorded")

        # A 16-bit / 16 kHz mono WAV narration (one second).
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(16000)
            w.writeframes(b"\x00\x01" * 16000)
        data = buf.getvalue()
        narration.audio.save("compress-test.wav", ContentFile(data), save=True)
        narration.audio_size = len(data)
        narration.save()

        call_command("compress_audio", "--target-rate", "8000")

        narration.refresh_from_db()
        self.assertIsNotNone(narration.audio_size)
        self.assertLess(narration.audio_size, len(data))
        with wave.open(narration.audio.path, "rb") as w:
            self.assertEqual(w.getframerate(), 8000)