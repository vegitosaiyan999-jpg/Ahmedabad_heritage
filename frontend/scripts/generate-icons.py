"""Generate the PWA icon set for Amdavad Heritage Trails.

Design: a three-arch *jali* motif (ivory #F5EFE0) on a terracotta (#8B5E3C)
background — echoing the Indo-Saracenic arches found across Old Ahmedabad.
Run from the frontend/ directory:  python scripts/generate-icons.py
"""
import os

from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "icons")
os.makedirs(OUT, exist_ok=True)

TERRACOTTA = (139, 94, 60)  # #8B5E3C — theme_color
IVORY = (245, 239, 224)     # #F5EFE0 — background_color / motif


def make_icon(size: int) -> Image.Image:
    """Render the three-arch jali icon at the given pixel size."""
    img = Image.new("RGB", (size, size), TERRACOTTA)
    d = ImageDraw.Draw(img)
    s = size / 512.0  # design grid is 512 units

    def rect(x0, y0, x1, y1):
        d.rectangle([x0 * s, y0 * s, x1 * s, y1 * s], fill=IVORY)

    def pie(x0, y0, x1, y1, a0, a1):
        d.pieslice([x0 * s, y0 * s, x1 * s, y1 * s], a0, a1, fill=IVORY)

    # Three arches: 110 wide, 40 gap, centred in the 512 grid.
    for x_left in (51, 201, 351):
        x_right = x_left + 110
        # Semicircular top (top half of a circle; diameter at y=205).
        pie(x_left, 150, x_right, 260, 180, 360)
        # Rectangular body.
        rect(x_left, 205, x_right, 430)
    # Shared base platform.
    rect(51, 430, 461, 446)
    return img


def favicon_svg() -> str:
    """A scalable SVG version of the same motif (favicon + fallback)."""
    arches = []
    for cx, x in ((106, 51), (256, 201), (406, 351)):
        arches.append(f'    <circle cx="{cx}" cy="205" r="55"/>')
        arches.append(f'    <rect x="{x}" y="205" width="110" height="225"/>')
    arches.append('    <rect x="51" y="430" width="410" height="16"/>')
    body = "\n".join(arches)
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">\n'
        '  <rect width="512" height="512" fill="#8B5E3C"/>\n'
        '  <g fill="#F5EFE0">\n'
        f"{body}\n"
        "  </g>\n"
        "</svg>\n"
    )


def main() -> None:
    for name, size in (
        ("icon-512.png", 512),
        ("icon-192.png", 192),
        ("apple-touch-icon.png", 180),
    ):
        make_icon(size).save(os.path.join(OUT, name), "PNG")
        print(f"wrote {name} ({size}x{size})")
    with open(os.path.join(OUT, "favicon.svg"), "w", encoding="utf-8") as fh:
        fh.write(favicon_svg())
    print("wrote favicon.svg")


if __name__ == "__main__":
    main()