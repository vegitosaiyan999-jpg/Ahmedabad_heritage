"""WCAG 2.1 AA contrast audit for the Amdavad Heritage Trails palette.

Computes the real contrast ratio for each key foreground/background pair and
checks it against the AA threshold (4.5:1 normal text, 3:1 large text / UI).
Run from frontend/ or backend/ with:  python contrast_audit.py
"""


def _lum(hex_color):
    h = hex_color.lstrip("#")
    r, g, b = (int(h[i : i + 2], 16) / 255 for i in (0, 2, 4))

    def lin(c):
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)


def contrast(fg, bg):
    l1, l2 = _lum(fg), _lum(bg)
    lighter, darker = max(l1, l2), min(l1, l2)
    return (lighter + 0.05) / (darker + 0.05)


# (label, foreground, background, AA threshold)
PAIRS = [
    ("Body text on page background", "#3e2b1f", "#f5efe0", 4.5),
    ("Body text on card surface", "#3e2b1f", "#fffdf8", 4.5),
    ("Soft / secondary text on bg", "#5a4636", "#f5efe0", 4.5),
    ("Link (accent-strong) on bg", "#6f4a2e", "#f5efe0", 4.5),
    ("Primary button text (#fff) on terracotta", "#ffffff", "#8b5e3c", 4.5),
    ("Nav active / lang chip (#fff) on terracotta", "#ffffff", "#8b5e3c", 4.5),
    ("Success badge (#fff) on green", "#ffffff", "#2d4a3a", 4.5),
    ("Warn badge (#fff) on deep amber", "#ffffff", "#7f6400", 4.5),
    ("Hero h1 (#fff, large) on terracotta", "#ffffff", "#8b5e3c", 3.0),
    ("Hero body (ivory) on terracotta", "#f5efe0", "#8b5e3c", 4.5),
    ("High-contrast text on bg", "#1a120b", "#fffef9", 4.5),
    ("High-contrast soft text on bg", "#3a2c20", "#fffef9", 4.5),
]

print(f"{'RESULT':6} {'RATIO':>7}  {'NEED':>5}  PAIR")
print("-" * 78)
failures = 0
for label, fg, bg, threshold in PAIRS:
    ratio = contrast(fg, bg)
    ok = ratio >= threshold
    if not ok:
        failures += 1
    print(f"{'PASS' if ok else 'FAIL':6} {ratio:6.2f}:1  {threshold:>4}  {label}  [{fg} on {bg}]")

print("-" * 78)
print(f"{len(PAIRS) - failures}/{len(PAIRS)} pairs meet WCAG AA. "
      f"{'All pass.' if failures == 0 else f'{failures} below threshold.'}")