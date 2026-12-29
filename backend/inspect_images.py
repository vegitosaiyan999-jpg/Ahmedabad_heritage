"""Inspect the nine supplied heritage photographs (validity + dimensions)."""
import os
from PIL import Image

DIR = r"C:\Users\JAY THAKKAR\OneDrive\Projects\Ahmedabad_heritage\images"
for name in sorted(os.listdir(DIR)):
    if not name.lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
        continue
    path = os.path.join(DIR, name)
    try:
        with Image.open(path) as im:
            im.verify()  # validates the file is a readable image
        with Image.open(path) as im:
            exif = im.getexif()
            has_gps = any(0x8200 <= tag <= 0x8300 for tag in exif)
            print(f"{name:28} {im.format:4} {im.mode:5} {im.size[0]}x{im.size[1]}  exif={len(exif)} gps={has_gps}")
    except Exception as exc:  # noqa: BLE001
        print(f"{name:28} ERROR: {exc}")