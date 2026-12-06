"""
Build the site's social preview image (Open Graph / Twitter card): the wordmark and the
tagline on Night, with a soft glow from the ring's palette.

Output
  client/public/og.png   1200 x 630

Run from the repo root:  python brand/build_og.py
Needs Pillow with FreeType (for the WOFF2 fonts in client/public/brand/fonts).
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "client/public"
W, H = 1200, 630
SCALE = 2  # draw at 2x, then downsample for clean edges

NIGHT = (10, 9, 8)
PAPER = (251, 248, 244)
# The Glow gradient (dark theme), as in client/src/brand/brand.data.js
GLOW = [(0.0, (255, 194, 133)), (0.30, (255, 138, 92)), (0.62, (242, 100, 154)), (1.0, (169, 139, 255))]


def lerp_stops(stops, t):
    for (p0, c0), (p1, c1) in zip(stops, stops[1:]):
        if t <= p1:
            k = (t - p0) / (p1 - p0) if p1 > p0 else 0
            return tuple(round(a + (b - a) * k) for a, b in zip(c0, c1))
    return stops[-1][1]


def font(name, size, weight):
    f = ImageFont.truetype(str(PUBLIC / "brand/fonts" / name), size * SCALE)
    f.set_variation_by_axes([weight])
    return f


def main():
    w, h = W * SCALE, H * SCALE
    img = Image.new("RGB", (w, h), NIGHT)

    # A soft, wide bloom behind the wordmark.
    bloom = Image.new("RGB", (w, h), (0, 0, 0))
    d = ImageDraw.Draw(bloom)
    for i, (cx, color) in enumerate([(0.36, (255, 138, 92)), (0.5, (242, 100, 154)), (0.64, (125, 147, 255))]):
        r = 260 * SCALE
        x, y = cx * w, 0.42 * h
        d.ellipse([x - r, y - r * 0.6, x + r, y + r * 0.6], fill=color)
    bloom = bloom.filter(ImageFilter.GaussianBlur(170 * SCALE))
    img = Image.blend(img, bloom, 0.22)

    # Wordmark
    logo = Image.open(PUBLIC / "brand/logos/lotru-logo-on-dark.png").convert("RGBA")
    lw = 560 * SCALE
    logo = logo.resize((lw, round(logo.height * lw / logo.width)), Image.LANCZOS)
    img.paste(logo, ((w - lw) // 2, round(0.40 * h - logo.height / 2)), logo)

    # Tagline: "Your home. Your data." in Geist, then "Finally smart." in Fredoka with the Glow.
    draw = ImageDraw.Draw(img)
    lead, accent = "Your home. Your data. ", "Finally smart."
    f_lead = font("Geist-Variable.woff2", 44, 600)
    f_accent = font("Fredoka-Variable.woff2", 46, 600)
    lead_w = draw.textlength(lead, font=f_lead)
    accent_w = draw.textlength(accent, font=f_accent)
    x0 = (w - lead_w - accent_w) / 2
    y = 0.72 * h
    draw.text((x0, y), lead, font=f_lead, fill=PAPER, anchor="ls")

    mask = Image.new("L", (w, h), 0)
    ImageDraw.Draw(mask).text((x0 + lead_w, y), accent, font=f_accent, fill=255, anchor="ls")
    left, right = int(x0 + lead_w), int(x0 + lead_w + accent_w)
    grad = Image.new("RGB", (w, h), NIGHT)
    gd = ImageDraw.Draw(grad)
    for x in range(left, right + 1):
        gd.line([(x, 0), (x, h)], fill=lerp_stops(GLOW, (x - left) / max(1, right - left)))
    img.paste(grad, (0, 0), mask)

    img = img.resize((W, H), Image.LANCZOS)
    out = PUBLIC / "og.png"
    img.save(out, optimize=True)
    print(f"wrote {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
