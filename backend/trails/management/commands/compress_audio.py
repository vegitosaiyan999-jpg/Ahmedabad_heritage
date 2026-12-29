"""Compress seeded WAV narrations to reduce the offline download size.

The audio workflow accepts compressed formats on upload (MP3/OGG/WebM/Opus) and
MediaRecorder records compressed WebM/Opus, but the seeded placeholder narration
is uncompressed 16-bit/16 kHz WAV. This command applies a genuine size reduction
to those WAV files using Python's built-in ``wave`` + ``audioop`` modules (no
external dependencies): each narration is downsampled to a smaller sample rate
and its ``audio_size`` is recorded so authors can see the download impact.

Idempotent: narrations already at or below the target rate are skipped, and the
compressed file gets a unique name so previously published trail versions keep
resolving their original assets.

Usage:  python manage.py compress_audio [--target-rate 8000]
"""
import os
import wave
from io import BytesIO

import audioop
from django.conf import settings
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand

from trails.models import Narration

DEFAULT_TARGET_RATE = 8000  # Hz — halves the WAV size vs. the 16 kHz placeholder.


class Command(BaseCommand):
    help = "Compress WAV narrations (downsample) to reduce offline download size."

    def add_arguments(self, parser):
        parser.add_argument(
            "--target-rate",
            type=int,
            default=DEFAULT_TARGET_RATE,
            help=f"Target sample rate in Hz (default {DEFAULT_TARGET_RATE}).",
        )

    def handle(self, *args, **options):
        target = options["target_rate"]
        compressed = 0
        skipped = 0
        for narration in Narration.objects.exclude(audio="").exclude(audio=None):
            path = narration.audio.path
            if not path.lower().endswith(".wav"):
                skipped += 1
                continue
            try:
                with wave.open(path, "rb") as w:
                    rate = w.getframerate()
                    if rate <= target:
                        skipped += 1
                        continue
                    params = w.getparams()
                    frames = w.readframes(w.getnframes())
                    # Downsample to the target rate (state carried across calls).
                    new_frames, _ = audioop.ratecv(
                        frames, params.sampwidth, params.nchannels, rate, target, None
                    )
            except Exception as exc:  # pragma: no cover — defensive
                self.stderr.write(f"Skip {os.path.basename(path)}: {exc}")
                skipped += 1
                continue

            base = os.path.splitext(os.path.basename(path))[0]
            out_name = f"{base}-{target}hz.wav"
            buf = BytesIO()
            with wave.open(buf, "wb") as w:
                w.setnchannels(params.nchannels)
                w.setsampwidth(params.sampwidth)
                w.setframerate(target)
                w.writeframes(new_frames)
            data = buf.getvalue()

            # Point the narration at the compressed file and record its size.
            narration.audio.save(out_name, ContentFile(data), save=False)
            narration.audio_size = len(data)
            narration.save(update_fields=["audio", "audio_size"])
            compressed += 1

        self.stdout.write(self.style.SUCCESS(
            f"Compressed {compressed} narration(s) to <= {target} Hz; skipped {skipped}."
        ))