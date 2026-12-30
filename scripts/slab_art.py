#!/usr/bin/env python3
"""Build the artwork for a PSA slab, as seen from the front.

The slab is drawn flat at `PX_PER_MM` so that it can be mapped straight onto
the recess of the printed stand: the recess in the seller's geometry is
82.5 x 136.47 mm, which is exactly a PSA slab in the stand's own plane.

Layers, bottom to top:
  * the dark card holder, with a polished acrylic rim around it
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
RIM = 4.0  # polished acrylic edge around the card holder
CARD_W = 70.5
CARD_BOTTOM = 7.6
LABEL_BOTTOM = 108.0
LABEL_INSET = 1.4

# The card holder is dark; the acrylic rim around it is what catches light.
HOLDER_TOP = (62, 68, 79)
HOLDER_BOTTOM = (34, 38, 46)
ACRYLIC = (196, 208, 218)
ACRYLIC_EDGE = (240, 247, 251)

INK = (33, 19, 41)
RED = (214, 45, 40)

# The card art was recovered from the old mockup, so it still carries that
# mockup's shading and reads a good deal darker than a sample card sitting
# in a slab under studio light.  These settings lift it back up.  The floor
# raises the crushed shadows off black and the low gamma opens the midtones
# without flattening them; the saturation is pushed back afterwards so the
# lift does not turn the art grey.
CARD_GAMMA = 1.15
CARD_BLACK = 0.03
CARD_FLOOR = 0.10
CARD_SATURATION = 1.30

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

    pad = border + mm(1.7)
    inner = width - 2 * pad

    # Grade, right aligned.  Reserve its width before setting the title so
    # the two never collide.
    grade_font = load_font(FONT_ANTON, mm(11.0))
    sample_font = load_font(FONT_ANTON, mm(4.8))
    grade_w = draw.textlength("10", font=grade_font)
    sample_w = draw.textlength("SAMPLE", font=sample_font)
    right_w = max(grade_w, sample_w)

    title_font = load_font(FONT_ANTON, mm(6.6))
    title_w = draw.textlength("SHOWCHASR", font=title_font)
    sub_font = load_font(FONT_BARLOW, mm(3.4))
    sub_w = draw.textlength("COLLECTOR SERIES", font=sub_font)

    # The title shrinks to fit rather than running under the grade.
    title_size = mm(6.6)
    while title_w > inner - right_w - mm(2.0) and title_size > mm(4.0):
        title_size -= 1
        title_font = load_font(FONT_ANTON, title_size)
        title_w = draw.textlength("SHOWCHASR", font=title_font)

    draw.text((pad, mm(1.6)), "SHOWCHASR", font=title_font, fill=INK)
    draw.text((pad, mm(9.0)), "COLLECTOR SERIES", font=sub_font, fill=INK)

    draw.text((width - pad, mm(1.4)), "SAMPLE", font=sample_font, fill=INK, anchor="ra")
    draw.text((width - pad, mm(6.6)), "10", font=grade_font, fill=INK, anchor="ra")

    code = barcode(mm(46.0), mm(4.4))
    label.paste(Image.merge("RGB", (code, code, code)), (pad, height - mm(6.4)))
    return label


def acrylic_body(width, height):
    """The slab: a polished acrylic rim around a dark card holder."""
    # The holder behind the card, shaded from top to bottom.
    yy = np.linspace(0.0, 1.0, height)[:, None]
    top = np.array(HOLDER_TOP, dtype=np.float64)
    bottom = np.array(HOLDER_BOTTOM, dtype=np.float64)
    grad = top[None, None, :] * (1 - yy[..., None]) + bottom[None, None, :] * yy[..., None]

    # Slight horizontal falloff so the slab reads as a curved surface.
    xx = np.linspace(0.0, 1.0, width)[None, :]
    side = 1.0 - 0.16 * (np.abs(xx - 0.5) * 2.0) ** 2
    body = np.asarray(grad, dtype=np.float64) * side[..., None]

    out = Image.fromarray(np.clip(body, 0, 255).astype(np.uint8), "RGB").convert("RGBA")

    # The polished acrylic rim: a bright band around the outside of the slab,
    # brighter along the top where the key light lands.
    rim = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(rim)
    inset = mm(RIM)
    draw.rounded_rectangle(
        [inset, inset, width - 1 - inset, height - 1 - inset],
        radius=mm(1.2),
        outline=ACRYLIC + (235,),
        width=inset,
    )
    rim = rim.filter(ImageFilter.GaussianBlur(mm(0.35)))

    # The outer edge of the slab, a hard bright specular line.
    edge = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    ImageDraw.Draw(edge).rounded_rectangle(
        [0, 0, width - 1, height - 1], radius=mm(1.6), outline=ACRYLIC_EDGE + (210,), width=max(2, mm(0.45))
    )
    edge = edge.filter(ImageFilter.GaussianBlur(mm(0.12)))

    out = Image.alpha_composite(out, rim)
    out = Image.alpha_composite(out, edge)
    return out


def lift_card(
    image,
    gamma=CARD_GAMMA,
    black=CARD_BLACK,
    floor=CARD_FLOOR,
    saturation=CARD_SATURATION,
):
    """Brighten the graded card art without blowing out the highlights."""
    arr = np.asarray(image.convert("RGB"), dtype=np.float64) / 255.0
    arr = np.clip((arr - black) / (1.0 - black), 0.0, 1.0)
    arr = floor + (1.0 - floor) * arr ** (1.0 / gamma)
    luma = arr @ np.array([0.2126, 0.7152, 0.0722])
    arr = luma[..., None] + (arr - luma[..., None]) * saturation
    return Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8), "RGB")


def sheen(size, strength=0.26):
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
    card_x0 = mm(RIM + (SLAB_W - 2 * RIM - CARD_W) / 2)
    card_x1 = card_x0 + mm(CARD_W)
    card_y1 = height - mm(CARD_BOTTOM)
    card_h = int(round(card_x1 - card_x0) * 1050 / 820)
    card_y0 = card_y1 - card_h
    draw.rectangle(
        [card_x0 - mm(0.7), card_y0 - mm(0.7), card_x1 + mm(0.7), card_y1 + mm(0.7)],
        fill=(126, 140, 152, 130),
    )
    slab = Image.alpha_composite(slab, cavity.filter(ImageFilter.GaussianBlur(mm(0.9))))

    # --- the graded card ---------------------------------------------------
    card = lift_card(Image.open(card_path))
    card = card.resize((card_x1 - card_x0, card_h), Image.LANCZOS)
    shadow = Image.new("RGBA", slab.size, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rectangle(
        [card_x0 + mm(0.5), card_y0 + mm(0.5), card_x1 + mm(0.5), card_y1 + mm(0.5)],
        fill=(12, 15, 20, 165),
    )
    slab = Image.alpha_composite(
        slab, shadow.filter(ImageFilter.GaussianBlur(mm(1.0)))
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
        fill=(14, 17, 22, 150),
    )
    slab = Image.alpha_composite(slab, lshadow.filter(ImageFilter.GaussianBlur(mm(0.8))))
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
