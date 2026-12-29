"""Audit the narration system: EN/GU coverage, source labels, WAV validity,
and transcript language. Run from backend/ with:  python verify_narrations.py
"""
import os
import re
import wave

import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

from trails.models import Narration, Stop  # noqa: E402


def has_gujarati(text):
    return any(0x0A80 <= ord(ch) <= 0x0AFF for ch in (text or ""))


total_stops = Stop.objects.count()
en_stops = gu_stops = 0
src_synthetic = src_human_rec = src_human_up = 0
wav_ok = wav_bad = 0
gu_transcript_gujarati = 0
en_transcript_latin = 0

for stop in Stop.objects.prefetch_related("narrations").all():
    langs = {n.language for n in stop.narrations.all()}
    if "en" in langs:
        en_stops += 1
    if "gu" in langs:
        gu_stops += 1
    for n in stop.narrations.all():
        if n.source == "synthetic_placeholder":
            src_synthetic += 1
        elif n.source == "human_recorded":
            src_human_rec += 1
        elif n.source == "human_uploaded":
            src_human_up += 1
        if n.audio:
            try:
                with wave.open(n.audio.path, "rb") as wf:
                    wf.getnchannels(), wf.getframerate(), wf.getnframes()
                wav_ok += 1
            except Exception:
                wav_bad += 1
        if n.language == "gu" and has_gujarati(n.transcript):
            gu_transcript_gujarati += 1
        if n.language == "en" and re.search(r"[A-Za-z]", n.transcript or ""):
            en_transcript_latin += 1

print(f"Total stops:                {total_stops}")
print(f"Stops with EN narration:    {en_stops}")
print(f"Stops with GU narration:    {gu_stops}")
print(f"Narration source — synthetic_placeholder: {src_synthetic}")
print(f"Narration source — human_recorded:        {src_human_rec}")
print(f"Narration source — human_uploaded:       {src_human_up}")
print(f"WAV files valid / invalid:  {wav_ok} / {wav_bad}")
print(f"GU transcripts in Gujarati script: {gu_transcript_gujarati}/{gu_stops}")
print(f"EN transcripts with Latin text:     {en_transcript_latin}/{en_stops}")
print(f"Total narration records:     {Narration.objects.count()}")