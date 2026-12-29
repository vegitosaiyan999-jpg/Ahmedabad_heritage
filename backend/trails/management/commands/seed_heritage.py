"""Seed command for Amdavad Heritage Trails.

Creates demo authors, the nine landmark profiles, four trails with their stops
and bilingual narrations, generates placeholder photographs (WebP) and
synthetic placeholder narration audio (clearly labelled), and publishes
version 1 of every trail.

Idempotent: safe to re-run (uses get_or_create / update_or_create).

Usage:  python manage.py seed_heritage
"""
import json
import math
import os
import wave
from decimal import Decimal

from django.conf import settings
from django.contrib.auth.models import User
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand

from trails.models import (
    Author,
    Landmark,
    Narration,
    Stop,
    SubmissionReadinessItem,
    Trail,
    TrailVersion,
)
from trails.views import _build_manifest

SEED_DIR = os.path.join(settings.BASE_DIR, "trails", "seed_data")

# Supplied heritage photographs (project-root images/), matched to landmarks by slug.
IMAGES_DIR = settings.BASE_DIR.parent / "images"

# Heritage palette (warm sandstone / ivory / deep brown / terracotta / dark green).
PALETTE = {
    "sandstone": (200, 155, 108),
    "ivory": (245, 239, 224),
    "brown": (62, 43, 31),
    "terracotta": (139, 94, 60),
    "green": (45, 74, 58),
}


def _load_json(name):
    with open(os.path.join(SEED_DIR, name), encoding="utf-8") as fh:
        return json.load(fh)


def _find_font(candidates, size):
    from PIL import ImageFont

    for path in candidates:
        if path and os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                continue
    try:
        return ImageFont.load_default()
    except Exception:
        return None


def generate_placeholder_image(name_en, name_gu, out_path, size=(1200, 800)):
    """Draw a clean designed placeholder photograph (not a stock/AI photo).

    Warm sandstone gradient, a three-arch jali motif and the landmark name.
    """
    from PIL import Image, ImageDraw

    width, height = size
    img = Image.new("RGB", size, PALETTE["sandstone"])
    draw = ImageDraw.Draw(img)

    # Vertical gradient sandstone -> terracotta.
    top, bottom = PALETTE["sandstone"], PALETTE["terracotta"]
    for y in range(height):
        t = y / max(height - 1, 1)
        r = int(top[0] + (bottom[0] - top[0]) * t)
        g = int(top[1] + (bottom[1] - top[1]) * t)
        b = int(top[2] + (bottom[2] - top[2]) * t)
        draw.line([(0, y), (width, y)], fill=(r, g, b))

    # Three-arch jali motif (ivory) across the middle.
    ivory = PALETTE["ivory"]
    arch_w = width // 5
    gap = width // 20
    start_x = (width - (3 * arch_w + 2 * gap)) // 2
    arch_top = int(height * 0.30)
    arch_bottom = int(height * 0.72)
    for i in range(3):
        x0 = start_x + i * (arch_w + gap)
        x1 = x0 + arch_w
        # Arch: rectangle body + semicircular top.
        draw.rectangle([x0, arch_top + arch_w // 2, x1, arch_bottom], fill=ivory)
        draw.pieslice([x0, arch_top, x1, arch_top + arch_w], 180, 360, fill=ivory)
        # Inner cut-out to suggest an opening.
        ix0, ix1 = x0 + arch_w // 6, x1 - arch_w // 6
        itop = arch_top + arch_w // 3
        draw.rectangle([ix0, itop + arch_w // 3, ix1, arch_bottom - arch_w // 6],
                       fill=(top[0], top[1], top[2]))
        draw.pieslice([ix0, itop, ix1, itop + (ix1 - ix0)], 180, 360,
                      fill=(top[0], top[1], top[2]))

    # Text.
    font_big = _find_font(
        [
            "C:/Windows/Fonts/ariblk.ttf",
            "C:/Windows/Fonts/arialbd.ttf",
            "C:/Windows/Fonts/arial.ttf",
        ],
        64,
    )
    font_small = _find_font(
        [
            "C:/Windows/Fonts/ariblk.ttf",
            "C:/Windows/Fonts/arialbd.ttf",
            "C:/Windows/Fonts/arial.ttf",
        ],
        34,
    )
    brown = PALETTE["brown"]
    # Centre the English name near the top.
    try:
        bbox = draw.textbbox((0, 0), name_en, font=font_big)
        tw = bbox[2] - bbox[0]
    except Exception:
        tw = len(name_en) * 30
    draw.text(((width - tw) // 2, int(height * 0.06)), name_en, fill=brown, font=font_big)
    # Gujarati name (renders if a Gujarati-capable font is found; otherwise skip).
    if name_gu:
        gu_font = _find_font(
            [
                "C:/Windows/Fonts/nirmala.ttf",
                "C:/Windows/Fonts/shruti.ttf",
                "C:/Windows/Fonts/mangal.ttf",
                "C:/Windows/Fonts/ariblk.ttf",
            ],
            40,
        )
        try:
            gbbox = draw.textbbox((0, 0), name_gu, font=gu_font)
            gw = gbbox[2] - gbbox[0]
        except Exception:
            gw = len(name_gu) * 24
        draw.text(((width - gw) // 2, int(height * 0.16)), name_gu, fill=brown, font=gu_font)
    # Placeholder note.
    note = "Placeholder — upload the actual photograph in the admin panel"
    try:
        nbbox = draw.textbbox((0, 0), note, font=font_small)
        nw = nbbox[2] - nbbox[0]
    except Exception:
        nw = len(note) * 18
    draw.text(((width - nw) // 2, int(height * 0.86)), note, fill=PALETTE["ivory"], font=font_small)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    img.save(out_path, "WEBP", quality=82, method=6)
    return out_path


def generate_placeholder_audio(out_path, seconds=24, sample_rate=16000, base_freq=220.0):
    """Generate a gentle synthetic chime placeholder (clearly NOT a real recording).

    A short sequence of soft sine tones with fade envelopes, mono 16-bit PCM.
    """
    notes = [0.0, 4.0, 7.0, 4.0, 9.0, 7.0, 4.0, 2.0, 0.0]  # semitone-ish steps
    total_samples = int(seconds * sample_rate)
    samples = bytearray()
    note_dur = seconds / len(notes)
    for n, semitone in enumerate(notes):
        freq = base_freq * (2 ** (semitone / 12.0))
        n_samples = int(note_dur * sample_rate)
        for i in range(n_samples):
            t = i / sample_rate
            # Soft attack/release envelope.
            env = min(1.0, i / (0.05 * sample_rate)) * min(1.0, (n_samples - i) / (0.08 * sample_rate))
            # Fundamental + gentle second harmonic.
            val = (0.6 * math.sin(2 * math.pi * freq * t) + 0.25 * math.sin(2 * math.pi * freq * 2 * t))
            val = int(val * env * 12000)
            val = max(-32768, min(32767, val))
            samples += val.to_bytes(2, byteorder="little", signed=True)
    # Trim/pad to exact requested length.
    target = total_samples * 2
    if len(samples) > target:
        samples = samples[:target]
    elif len(samples) < target:
        samples += bytearray(target - len(samples))

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with wave.open(out_path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(bytes(samples))
    return out_path, int(seconds)


def _norm(text):
    """Lowercase alphanumerics only, so 'Rani no Hajiro' matches 'rani-no-hajiro'."""
    return "".join(c for c in text.lower() if c.isalnum())


def _find_real_photo(slug):
    """Locate the supplied heritage photograph for a landmark slug, or None."""
    if not IMAGES_DIR.exists():
        return None
    target = _norm(slug)
    for name in sorted(os.listdir(IMAGES_DIR)):
        if name.lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
            if _norm(os.path.splitext(name)[0]) == target:
                return str(IMAGES_DIR / name)
    return None


def _import_landmark_photo(obj, src_path, max_width=1600, quality=82):
    """Store a supplied photograph as the landmark's original + WebP derivative."""
    from io import BytesIO

    from PIL import Image

    with open(src_path, "rb") as fh:
        original = fh.read()
    ext = os.path.splitext(src_path)[1].lower()
    obj.photo.save(f"{obj.slug}{ext}", ContentFile(original), save=False)
    with Image.open(src_path) as im:
        im.load()
        webp = im.convert("RGB")
        if webp.width > max_width:
            ratio = max_width / webp.width
            webp = webp.resize((max_width, int(webp.height * ratio)))
        buf = BytesIO()
        webp.save(buf, "WEBP", quality=quality, method=6)
        webp_bytes = buf.getvalue()
    obj.photo_webp.save(f"{obj.slug}.webp", ContentFile(webp_bytes), save=False)
    obj.save(update_fields=["photo", "photo_webp", "updated_at"])
    return webp_bytes


class Command(BaseCommand):
    help = "Seed nine landmarks, four trails, stops, narrations, demo authors and publish v1."

    def add_arguments(self, parser):
        parser.add_argument("--admin-password", default="Admin@Heritage2026!")
        parser.add_argument("--volunteer-password", default="Volunteer@Heritage2026!")

    def handle(self, *args, **options):
        self.stdout.write("Seeding Amdavad Heritage Trails…")
        self.create_authors(options)
        landmarks = self.seed_landmarks()
        self.seed_trails(landmarks)
        self.publish_all()
        self.seed_readiness()
        self.stdout.write(self.style.SUCCESS(
            "Seed complete. Landmarks: %d, Trails: %d." % (
                Landmark.objects.count(), Trail.objects.count())
        ))
        self.stdout.write("Admin login:  admin / %s" % options["admin_password"])
        self.stdout.write("Volunteer login:  volunteer / %s" % options["volunteer_password"])

    # -- authors -----------------------------------------------------------
    def create_authors(self, options):
        admin_user, created = User.objects.get_or_create(
            username="admin",
            defaults={"email": "admin@ahmedabadheritage.example", "is_staff": True, "is_superuser": True},
        )
        if created:
            admin_user.set_password(options["admin_password"])
            admin_user.save()
        Author.objects.update_or_create(
            user=admin_user,
            defaults={"name": "Heritage Admin", "organisation": "Amdavad Heritage Trails",
                      "email": admin_user.email, "role": "admin"},
        )
        vol_user, created = User.objects.get_or_create(
            username="volunteer",
            defaults={"email": "volunteer@ahmedabadheritage.example"},
        )
        if created:
            vol_user.set_password(options["volunteer_password"])
            vol_user.save()
        Author.objects.update_or_create(
            user=vol_user,
            defaults={"name": "Heritage Volunteer", "organisation": "Amdavad Heritage Trails",
                      "email": vol_user.email, "role": "volunteer"},
        )
        self.stdout.write("Authors ready (admin, volunteer).")

    # -- landmarks ---------------------------------------------------------
    def seed_landmarks(self):
        data = _load_json("landmarks.json")
        cache = {}
        for lm in data["landmarks"]:
            obj, created = Landmark.objects.get_or_create(
                slug=lm["slug"],
                defaults={
                    "name_en": lm["name_en"], "name_gu": lm["name_gu"],
                    "alt_names_en": lm.get("alt_names_en", []), "alt_names_gu": lm.get("alt_names_gu", []),
                    "category": lm["category"], "period_en": lm.get("period_en", ""), "period_gu": lm.get("period_gu", ""),
                    "short_intro_en": lm.get("short_intro_en", ""), "short_intro_gu": lm.get("short_intro_gu", ""),
                    "long_description_en": lm.get("long_description_en", ""), "long_description_gu": lm.get("long_description_gu", ""),
                    "architectural_highlights_en": lm.get("architectural_highlights_en", []),
                    "architectural_highlights_gu": lm.get("architectural_highlights_gu", []),
                    "facts_en": lm.get("facts_en", []), "facts_gu": lm.get("facts_gu", []),
                    "timeline": lm.get("timeline", []),
                    "cultural_significance_en": lm.get("cultural_significance_en", ""),
                    "cultural_significance_gu": lm.get("cultural_significance_gu", ""),
                    "etiquette_en": lm.get("etiquette_en", ""), "etiquette_gu": lm.get("etiquette_gu", ""),
                    "visit_duration_min": lm.get("visit_duration_min"),
                    "narration_script_en": lm.get("narration_script_en", ""),
                    "narration_script_gu": lm.get("narration_script_gu", ""),
                    "sources": lm.get("sources", []),
                    "image_caption_en": lm.get("image_caption_en", ""), "image_caption_gu": lm.get("image_caption_gu", ""),
                },
            )
            if not created:
                for field, value in [
                    ("name_en", lm["name_en"]), ("name_gu", lm["name_gu"]),
                    ("short_intro_en", lm.get("short_intro_en", "")), ("short_intro_gu", lm.get("short_intro_gu", "")),
                    ("long_description_en", lm.get("long_description_en", "")), ("long_description_gu", lm.get("long_description_gu", "")),
                ]:
                    setattr(obj, field, value)
                obj.save()
            # Use the supplied real photograph if available, else a designed placeholder.
            if not obj.photo_webp and not obj.photo:
                real = _find_real_photo(lm["slug"])
                if real:
                    _import_landmark_photo(obj, real)
                else:
                    out = os.path.join(settings.MEDIA_ROOT, "landmarks", "webp", f"{lm['slug']}.webp")
                    generate_placeholder_image(lm["name_en"], lm["name_gu"], out)
                    with open(out, "rb") as fh:
                        obj.photo_webp.save(f"{lm['slug']}.webp", ContentFile(fh.read()), save=False)
                        obj.save(update_fields=["photo_webp"])
            # Generate synthetic bilingual narration audio for the landmark page.
            for lang_key, base_freq in (("en", 220.0), ("gu", 262.0)):
                field = f"narration_audio_{lang_key}"
                if not getattr(obj, field):
                    audio_path = os.path.join(
                        settings.MEDIA_ROOT, "landmarks", "narration", f"{lm['slug']}-{lang_key}.wav"
                    )
                    generate_placeholder_audio(audio_path, seconds=30, base_freq=base_freq)
                    with open(audio_path, "rb") as fh:
                        getattr(obj, field).save(
                            f"{lm['slug']}-{lang_key}.wav", ContentFile(fh.read()), save=False
                        )
                    obj.save(update_fields=[field])
            cache[lm["slug"]] = obj
        self.stdout.write("Landmarks seeded: %d" % len(cache))
        return cache

    # -- trails / stops / narrations --------------------------------------
    def seed_trails(self, landmarks):
        data = _load_json("trails.json")
        for tr in data["trails"]:
            cover = landmarks.get(tr["cover_landmark_slug"])
            trail, created = Trail.objects.get_or_create(
                slug=tr["slug"],
                defaults={
                    "title_en": tr["title_en"], "title_gu": tr["title_gu"],
                    "description_en": tr.get("description_en", ""), "description_gu": tr.get("description_gu", ""),
                    "category": tr.get("category", "mixed"), "difficulty": tr.get("difficulty", "easy"),
                    "distance_km": Decimal(str(tr["distance_km"])) if tr.get("distance_km") is not None else None,
                    "duration_min": tr.get("duration_min"),
                    "start_location_en": tr.get("start_location_en", ""), "start_location_gu": tr.get("start_location_gu", ""),
                    "end_location_en": tr.get("end_location_en", ""), "end_location_gu": tr.get("end_location_gu", ""),
                    "cover_landmark": cover, "status": tr.get("status", "draft"),
                },
            )
            if not created:
                trail.title_en = tr["title_en"]; trail.title_gu = tr["title_gu"]
                trail.description_en = tr.get("description_en", ""); trail.description_gu = tr.get("description_gu", "")
                trail.cover_landmark = cover
                trail.save()
            for st in tr["stops"]:
                landmark = landmarks.get(st["landmark_slug"]) if st.get("landmark_slug") else None
                stop, s_created = Stop.objects.update_or_create(
                    trail=trail, sequence=st["sequence"],
                    defaults={
                        "landmark": landmark,
                        "name_en": st["name_en"], "name_gu": st["name_gu"],
                        "description_en": st.get("description_en", ""), "description_gu": st.get("description_gu", ""),
                        "directions_text_en": st.get("directions_text_en", ""), "directions_text_gu": st.get("directions_text_gu", ""),
                        "transfer_note_en": st.get("transfer_note_en"), "transfer_note_gu": st.get("transfer_note_gu"),
                        "verification_status": st.get("verification_status", "draft"),
                        "image_caption_en": landmark.image_caption_en if landmark else st["name_en"],
                        "image_caption_gu": landmark.image_caption_gu if landmark else st["name_gu"],
                    },
                )
                # Stop photograph: reuse the landmark's photo, else a placeholder.
                if not stop.photo_webp and not stop.photo:
                    if landmark and landmark.photo_webp:
                        with open(landmark.photo_webp.path, "rb") as fh:
                            stop.photo_webp.save(
                                f"{trail.slug}-{st['sequence']}.webp", ContentFile(fh.read()), save=False
                            )
                        stop.save(update_fields=["photo_webp"])
                    else:
                        out = os.path.join(settings.MEDIA_ROOT, "stops", "webp", f"{trail.slug}-{st['sequence']}.webp")
                        generate_placeholder_image(st["name_en"], st["name_gu"], out)
                        with open(out, "rb") as fh:
                            stop.photo_webp.save(f"{trail.slug}-{st['sequence']}.webp", ContentFile(fh.read()), save=False)
                            stop.save(update_fields=["photo_webp"])
                # Bilingual narrations with synthetic placeholder audio.
                for lang in ("en", "gu"):
                    script_key = f"narration_script_{lang}"
                    # The transcript should match the narration language: prefer the
                    # landmark's language-specific script, else the stop's
                    # language-specific description (so GU transcripts are Gujarati).
                    transcript = (
                        (getattr(landmark, script_key, "") if landmark else "")
                        or st.get(f"description_{lang}", "")
                    )
                    narration, n_created = Narration.objects.get_or_create(
                        stop=stop, language=lang,
                        defaults={
                            "transcript": transcript,
                            "recording_status": "pending",
                            "review_status": "pending",
                            "source": "synthetic_placeholder",
                        },
                    )
                    if not n_created and narration.transcript != transcript:
                        narration.transcript = transcript
                        narration.save(update_fields=["transcript"])
                    if not narration.audio:
                        # Distinct base frequency per stop so placeholders differ.
                        base = 196.0 + (stop.sequence * 22.0) + (0 if lang == "en" else 60.0)
                        out = os.path.join(settings.MEDIA_ROOT, "narrations",
                                           f"{trail.slug}-{st['sequence']}-{lang}.wav")
                        _, dur = generate_placeholder_audio(out, seconds=24, base_freq=base)
                        with open(out, "rb") as fh:
                            narration.audio.save(f"{trail.slug}-{st['sequence']}-{lang}.wav",
                                                 ContentFile(fh.read()), save=False)
                        narration.duration_sec = dur
                        narration.recording_status = "uploaded"
                        narration.save(update_fields=["audio", "duration_sec", "recording_status"])
            self.stdout.write("Trail seeded: %s (%d stops)" % (trail.slug, trail.stops.count()))

    # -- publish -----------------------------------------------------------
    def publish_all(self):
        for trail in Trail.objects.all():
            if trail.stops.count() == 0:
                continue
            manifest = _build_manifest(trail)
            version_number = max([v.version_number for v in trail.versions.all()] or [0]) + 1
            TrailVersion.objects.update_or_create(
                trail=trail, version_number=version_number,
                defaults={"asset_manifest": manifest, "note": "Seeded version"},
            )
            trail.current_version = version_number
            trail.status = "published"
            trail.save(update_fields=["current_version", "status", "updated_at"])
            self.stdout.write("Published %s v%d (%d assets, %s bytes)." % (
                trail.slug, version_number, len(manifest["assets"]), manifest["total_bytes"]))

    # -- submission readiness ---------------------------------------------
    def seed_readiness(self):
        """Seed the real-world submission-readiness task tracker.

        These are the tasks that must be completed and evidenced before final
        submission. Automated tests and physical-device testing are tracked as
        distinct evidence types; none are marked complete until an author records
        verification evidence.
        """
        items = [
            ("physical-device-test", "Physical-device offline testing", "testing",
             "Verify the PWA works fully offline on real phones (airplane mode, no server).",
             "physical_device"),
            ("native-speaker-review", "Native Gujarati speaker review", "content",
             "A native Gujarati speaker reviews all Gujarati text and narration for accuracy.",
             "human_review"),
            ("field-route-verification", "Field route verification", "content",
             "Walk each trail on-site to confirm directions, distances and durations.",
             "field_visit"),
            ("human-audio-recording", "Human audio recording", "audio",
             "Replace synthetic placeholder narration with genuine human recordings (EN + gu).",
             "human_review"),
            ("filmed-demo", "Filmed demonstration video", "documentation",
             "Record a short demo video of the walking experience for submission.",
             "video"),
            ("accessibility-review", "Accessibility review", "testing",
             "Confirm WCAG AA contrast, keyboard navigation and screen-reader labels.",
             "human_review"),
        ]
        for key, title, category, description, evidence_type in items:
            SubmissionReadinessItem.objects.update_or_create(
                item_key=key,
                defaults={
                    "title": title,
                    "description": description,
                    "category": category,
                    "status": "pending",
                    "evidence_type": evidence_type,
                },
            )
        self.stdout.write(
            "Submission-readiness items seeded: %d" % SubmissionReadinessItem.objects.count()
        )