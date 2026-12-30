#!/usr/bin/env python3
"""Build the artwork for a PSA slab, as seen from the front.

The slab is drawn flat at `PX_PER_MM` so that it can be mapped straight onto
the recess of the printed stand: the recess in the seller's geometry is
82.5 x 136.47 mm, which is exactly a PSA slab in the stand's own plane.

Layers, bottom to top:
  * clear acrylic body with a soft vertical gradient
  * the graded card, dropped into its cavity with a contact shadow
  * the label panel, raised with a red border
  * a broad glass sheen across the upper left of the slab

Usage:
  python3 scripts/slab_art.py --card assets/art/collector-series.png \
      --out out/slab-front.png
"""

import argparse
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

PX_PER_MM = 10.0

# The recess in the printed geometry, in millimetres.
SLAB_W = 82.5
SLAB_H = 136.47

# Layout, measured up from the bottom of the slab.
CARD_W = 70.0
CARD_BOTTOM = 7.0
LABEL_BOTTOM = 108.0
LABEL_INSET = 1.4

# The acrylic body is clear, so the pocket behind the slab shows through it.
BODY_ALPHA = 118

INK = (33, 19, 41)
RED = (214, 45, 40)

FONT_ANTON = os.path.join(ROOT, "assets", "fonts", "anton-400.ttf")
FONT_BARLOW = os.path.join(ROOT, "assets", "fonts", "barlow-condensed-600.ttf")


def mm(value):
    return int(round(value * PX_PER_MM))


def load_font(path, size):
    return ImageFont.truetype(path, size)


def barcode(width, height, seed=11):
    """A deterministic barcode strip."""
    rng = np.random.default_rng(seed)
    img = Image.new("L", (width, height), 255)
    draw = ImageDraw.Draw(img)
    x = 0
    while x < width:
        bar = int(rng.integers(1, 4))
        if rng.random() < 0.62:
            draw.rectangle([x, 0, x + bar - 1, height], fill=0)
        x += bar
    return img


def draw_label(width, height):
    """The white label panel with its red border."""
    label = Image.new("RGB", (width, height), (252, 251, 249))
    draw = ImageDraw.Draw(label)

    border = max(2, mm(0.9))
    draw.rectangle([0, 0, width - 1, height - 1], outline=RED, width=border)

    pad = border + mm(1.6)
    anton = load_font(FONT_ANTON, mm(7.4))
    barlow = load_font(FONT_BARLOW, mm(3.5))

    draw.text((pad, mm(1.2)), "SHOWCHASR", font=anton, fill=INK)
    draw.text((pad, mm(9.6)), "COLLECTOR SERIES", font=barlow, fill=INK)

    # Grade, right aligned.
    grade_font = load_font(FONT_ANTON, mm(11.0))
    sample_font = load_font(FONT_ANTON, mm(5.4))
    draw.text((width - pad, mm(1.0)), "SAMPLE", font=sample_font, fill=INK, anchor="ra")
    draw.text((width - pad, mm(7.0)), "10", font=grade_font, fill=INK, anchor="ra")

    code = barcode(mm(48.0), mm(4.6))
    label.paste(Image.merge("RGB", (code, code, code)), (pad, height - mm(6.2)))
    return label


def acrylic_body(width, height):
    """The clear slab body, with a vertical gradient and a bright rim."""
    yy = np.linspace(0.0, 1.0, height)[:, None]
    top = np.array([238, 243, 246], dtype=np.float64)
    bottom = np.array([198, 209, 216], dtype=np.float64)
    grad = top[None, None, :] * (1 - yy[..., None]) + bottom[None, None, :] * yy[..., None]
    body = Image.fromarray(grad.astype(np.uint8), "RGB")

    # Slight horizontal falloff so the slab reads as a curved surface.
    xx = np.linspace(0.0, 1.0, width)[None, :]
    side = 1.0 - 0.10 * (np.abs(xx - 0.5) * 2.0) ** 2
    body = Image.fromarray(
        (np.asarray(body, dtype=np.float64) * side[..., None]).clip(0, 255).astype(np.uint8),
        "RGB",
    )

    # The body is clear acrylic; only the polished edge is fully opaque.
    alpha = Image.new("L", (width, height), BODY_ALPHA)
    draw = ImageDraw.Draw(alpha)
    rim = max(2, mm(0.7))
    draw.rectangle([0, 0, width - 1, height - 1], outline=255, width=rim)

    out = body.convert("RGBA")
    out.putalpha(alpha)
    draw_out = ImageDraw.Draw(out)
    draw_out.rectangle([0, 0, width - 1, height - 1], outline=(250, 252, 253), width=rim)
    draw_out.rectangle(
        [rim // 2, rim // 2, width - 1 - rim // 2, height - 1 - rim // 2],
        outline=(176, 188, 196),
        width=max(1, rim // 2),
    )
    return out


def sheen(size, strength=0.30):
    """A broad diagonal reflection across the acrylic."""
    width, height = size
    yy = np.linspace(0.0, 1.0, height)[:, None]
    xx = np.linspace(0.0, 1.0, width)[None, :]
    band = np.exp(-(((xx * 0.75 + yy * 0.65 - 0.42) / 0.20) ** 2))
    soft = np.exp(-(((xx * 0.75 + yy * 0.65 - 0.62) / 0.30) ** 2)) * 0.45
    alpha = np.clip((band + soft) * strength, 0, 1)
    layer = np.zeros((height, width, 4), dtype=np.uint8)
    layer[..., :3] = 255
    layer[..., 3] = (alpha * 255).astype(np.uint8)
    return Image.fromarray(layer, "RGBA")


def build(card_path):
    width, height = mm(SLAB_W), mm(SLAB_H)
    slab = acrylic_body(width, height).convert("RGBA")

    # --- cavity behind the card -------------------------------------------
    cavity = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(cavity)
    card_x0 = mm((SLAB_W - CARD_W) / 2)
    card_x1 = mm((SLAB_W + CARD_W) / 2)
    card_y1 = height - mm(CARD_BOTTOM)
    card_h = int(round(card_x1 - card_x0) * 1050 / 820)
    card_y0 = card_y1 - card_h
    draw.rectangle(
        [card_x0 - mm(0.6), card_y0 - mm(0.6), card_x1 + mm(0.6), card_y1 + mm(0.6)],
        fill=(150, 162, 170, 120),
    )
    slab = Image.alpha_composite(slab, cavity.filter(ImageFilter.GaussianBlur(mm(0.8))))

    # --- the graded card ---------------------------------------------------
    card = Image.open(card_path).convert("RGB")
    card = card.resize((card_x1 - card_x0, card_h), Image.LANCZOS)
    shadow = Image.new("RGBA", slab.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rectangle(
        [card_x0 + mm(0.5), card_y0 + mm(0.5), card_x1 + mm(0.5), card_y1 + mm(0.5)],
        fill=(20, 24, 30, 150),
    )
    slab = Image.alpha_composite(
        slab, shadow.filter(ImageFilter.GaussianBlur(mm(0.9)))
    )
    slab.paste(card, (card_x0, card_y0))

    # --- the label ---------------------------------------------------------
    label_w = mm(SLAB_W - 2 * LABEL_INSET)
    label_h = mm(SLAB_H - LABEL_BOTTOM - LABEL_INSET)
    label = draw_label(label_w, label_h)
    lx, ly = mm(LABEL_INSET), mm(LABEL_INSET)
    lshadow = Image.new("RGBA", slab.size, (0, 0, 0, 0))
    ImageDraw.Draw(lshadow).rectangle(
        [lx + mm(0.4), ly + mm(0.4), lx + label_w + mm(0.4), ly + label_h + mm(0.4)],
        fill=(24, 28, 34, 130),
    )
    slab = Image.alpha_composite(slab, lshadow.filter(ImageFilter.GaussianBlur(mm(0.7))))
    slab.paste(label, (lx, ly))

    # --- glass -------------------------------------------------------------
    slab = Image.alpha_composite(slab, sheen(slab.size))
    return slab


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--card", default="assets/art/collector-series.png")
    ap.add_argument("--out", default="out/slab-front.png")
    args = ap.parse_args()

    slab = build(args.card)
    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    slab.save(args.out)
    print(f"wrote {args.out} {slab.size}")


if __name__ == "__main__":
    main()
