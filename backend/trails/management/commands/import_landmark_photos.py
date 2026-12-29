"""Import the nine real heritage photographs into landmark + stop records.

Reads the supplied photographs from the project-root ``images/`` folder, matches
each to a landmark by slug, stores the original JPEG plus an optimized WebP
derivative, sets bilingual image captions, wires the photo to every trail stop
that features the landmark, and re-publishes the affected trails so the offline
manifest reflects the real photographs.

Idempotent: safe to re-run.

Usage:  python manage.py import_landmark_photos
"""
import io
import json
import os

from django.conf import settings
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand
from PIL import Image

from trails.models import Landmark, TrailVersion
from trails.views import _build_manifest

IMAGES_DIR = settings.BASE_DIR.parent / "images"
SEED_DATA = settings.BASE_DIR / "trails" / "seed_data"


def _normalize(text):
    """Lowercase alphanumerics only — so 'Rani no Hajiro' matches 'rani-no-hajiro'."""
    return "".join(ch for ch in text.lower() if ch.isalnum())


class Command(BaseCommand):
    help = "Import the nine real landmark photographs (original + WebP) and wire them to stops."

    def add_arguments(self, parser):
        parser.add_argument("--max-width", type=int, default=1600, help="Max WebP width in px.")
        parser.add_argument("--quality", type=int, default=82, help="WebP quality (1-100).")

    def handle(self, *args, **options):
        max_width = options["max_width"]
        quality = options["quality"]

        # Index the supplied photographs by a normalized basename.
        images = {}
        if IMAGES_DIR.exists():
            for name in sorted(os.listdir(IMAGES_DIR)):
                if name.lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
                    images[_normalize(os.path.splitext(name)[0])] = IMAGES_DIR / name
        else:
            self.stdout.write(self.style.ERROR(f"Images folder not found: {IMAGES_DIR}"))
            return

        # Bilingual captions from the seed data (keyed by slug).
        captions = {}
        seed_path = SEED_DATA / "landmarks.json"
        if seed_path.exists():
            with open(seed_path, encoding="utf-8") as fh:
                for lm in json.load(fh)["landmarks"]:
                    captions[lm["slug"]] = (
                        lm.get("image_caption_en", ""),
                        lm.get("image_caption_gu", ""),
                    )

        affected = {}
        imported = 0
        for lm in Landmark.objects.all():
            src = images.get(_normalize(lm.slug))
            if not src:
                self.stdout.write(
                    self.style.WARNING(f"No supplied photo for '{lm.slug}' — leaving placeholder.")
                )
                continue

            # 1. Retain the original photograph.
            with open(src, "rb") as fh:
                original = fh.read()
            lm.photo.save(f"{lm.slug}{src.suffix.lower()}", ContentFile(original), save=False)

            # 2. Optimized WebP derivative (bounded width, sensible quality).
            with Image.open(src) as im:
                im.load()
                webp_img = im.convert("RGB")
                if webp_img.width > max_width:
                    ratio = max_width / webp_img.width
                    webp_img = webp_img.resize((max_width, int(webp_img.height * ratio)))
                buf = io.BytesIO()
                webp_img.save(buf, "WEBP", quality=quality, method=6)
                webp_bytes = buf.getvalue()
            lm.photo_webp.save(f"{lm.slug}.webp", ContentFile(webp_bytes), save=False)

            # 3. Bilingual image description.
            cap_en, cap_gu = captions.get(lm.slug, ("", ""))
            if cap_en:
                lm.image_caption_en = cap_en
            if cap_gu:
                lm.image_caption_gu = cap_gu
            lm.save(
                update_fields=[
                    "photo", "photo_webp", "image_caption_en", "image_caption_gu", "updated_at",
                ]
            )

            # 4. Wire the real photo to every stop featuring this landmark.
            stop_count = 0
            for stop in lm.stops.all():
                stop.photo_webp.save(
                    f"{stop.trail.slug}-{stop.sequence}.webp",
                    ContentFile(webp_bytes),
                    save=False,
                )
                stop.save(update_fields=["photo_webp", "updated_at"])
                affected[stop.trail_id] = stop.trail
                stop_count += 1
            imported += 1
            self.stdout.write(
                self.style.SUCCESS(f"Imported '{lm.slug}' (original + WebP; {stop_count} stops wired).")
            )

        # 5. Re-publish affected trails so the manifest + offline download use the
        #    real photographs (a new immutable version; old versions stay usable).
        for trail in affected.values():
            manifest = _build_manifest(trail)
            version = max([v.version_number for v in trail.versions.all()] or [0]) + 1
            TrailVersion.objects.update_or_create(
                trail=trail,
                version_number=version,
                defaults={"asset_manifest": manifest, "note": "Real photographs imported"},
            )
            trail.current_version = version
            trail.status = "published"
            trail.save(update_fields=["current_version", "status", "updated_at"])
            self.stdout.write(
                self.style.SUCCESS(
                    f"Re-published {trail.slug} v{version} "
                    f"({len(manifest['assets'])} assets, {manifest['total_bytes']} bytes)."
                )
            )

        self.stdout.write(self.style.SUCCESS(f"Done. Imported {imported} landmark photographs."))