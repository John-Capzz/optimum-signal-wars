"""
Derive game-ready sprites from the official Optimum assets.

The originals in public/assets/brand/ are NEVER modified. This script only
produces *derived* files next to them:

  mascot-head.png   - the mascot's head + halo, cut out of mascot.jpg with a
                      circular/elliptical mask (transparent background). Used
                      as the face of every soldier on the battlefield, so the
                      troops are literally the official mascot, just smaller.
  optimum-logo-alpha.png - the official logo with its flat navy background
                      keyed to transparency, for use on light/colored surfaces.

Run:  python tools/prepare_assets.py
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
BRAND = ROOT / "public" / "assets" / "brand"


def mascot_head():
    src = Image.open(BRAND / "mascot.jpg").convert("RGB")
    # crop region measured from the reference (see docs/BUILD_LOG.md)
    ox, oy = 260, 0
    crop = src.crop((ox, oy, ox + 380, oy + 380)).convert("RGBA")
    mask = Image.new("L", crop.size, 0)
    d = ImageDraw.Draw(mask)
    cx, cy, r = 186, 201, 150          # head circle
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=255)
    d.rectangle((28, 176, 348, 244), fill=255)   # visor strap ends
    d.ellipse((38, 10, 306, 52), fill=255)        # halo ellipse
    d.ellipse((62, 20, 282, 42), fill=0)          # halo hole
    # re-add the head top that the hole cut away (hole sits above the head)
    mask = mask.filter(ImageFilter.GaussianBlur(1.2))
    crop.putalpha(mask)
    bbox = mask.getbbox()
    out = crop.crop(bbox)
    # square canvas, head centred
    size = max(out.size)
    sq = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sq.paste(out, ((size - out.size[0]) // 2, (size - out.size[1]) // 2))
    sq.resize((160, 160), Image.LANCZOS).save(BRAND / "mascot-head.png")


def logo_alpha():
    src = Image.open(BRAND / "optimum-logo.jpg").convert("RGB")
    bg = src.getpixel((2, 2))
    px = src.load()
    w, h = src.size
    out = Image.new("RGBA", (w, h))
    op = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            dist = max(abs(r - bg[0]), abs(g - bg[1]), abs(b - bg[2]))
            a = max(0, min(255, int((dist - 6) * 255 / 40)))
            op[x, y] = (r, g, b, a)
    out = out.crop(out.getbbox())
    out.save(BRAND / "optimum-logo-alpha.png")


if __name__ == "__main__":
    mascot_head()
    logo_alpha()
    print("derived assets written to", BRAND)
