#!/usr/bin/env python3
"""Render the seller's PSA slab stand with a slab seated in its recess.

The stand geometry is the seller's own STL.  We rasterise it with the
printed finish (matte black cradle, navy base, red-over-white trim), then
map the slab artwork onto the recess the way a real slab drops in: the
recess is exactly PSA-slab sized, so the slab is projected into the pocket
and lit as if it were sitting 8 mm inside the frame.

The STL is not part of the site; keep it outside the public build.

Usage:
  python3 scripts/render_psa.py --stl /path/to/stand.stl --out public/stands/psa.webp
"""

import argparse
import os
import sys

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import render_stl as R  # noqa: E402
import slab_art  # noqa: E402

# The recess opening in the printed geometry, in millimetres.  Order is
# top-left, top-right, bottom-right, bottom-left in the panel's own plane.
RECESS_TL = (-7.3, 16.97, 157.73)
RECESS_TR = (75.2, 16.97, 157.73)
RECESS_BR = (75.2, -15.13, 25.09)
RECESS_BL = (-7.3, -15.13, 25.09)

# Outward normal of the leaning backrest.
PANEL_NORMAL = np.array([0.0, -0.97, 0.24])
PANEL_NORMAL /= np.linalg.norm(PANEL_NORMAL)

# The embossed plaque on the front of the base.
PLAQUE_TL = (32.68, -24.73, 9.63)
PLAQUE_TR = (40.48, -24.73, 9.63)
PLAQUE_BR = (40.48, -24.73, 2.83)
PLAQUE_BL = (32.68, -24.73, 2.83)


def find_coeffs(dst_quad, src_quad):
    """Coefficients for a projective map from `dst_quad` onto `src_quad`."""
    matrix = []
    for (dx, dy), (sx, sy) in zip(dst_quad, src_quad):
        matrix.append([dx, dy, 1, 0, 0, 0, -sx * dx, -sx * dy])
        matrix.append([0, 0, 0, dx, dy, 1, -sy * dx, -sy * dy])
    A = np.array(matrix, dtype=np.float64)
    B = np.array(src_quad, dtype=np.float64).reshape(8)
    res = np.linalg.solve(A.T @ A, A.T @ B)
    return res


def quad_to_screen(cam, corners):
    pts = np.asarray(corners, dtype=np.float64)
    x, y, _ = cam.project(pts)
    return [(float(a), float(b)) for a, b in zip(x, y)]


def inset(corners, amount):
    """Pull a quad's corners toward its centre by `amount` millimetres."""
    pts = np.asarray(corners, dtype=np.float64)
    centre = pts.mean(axis=0)
    out = []
    for point in pts:
        delta = point - centre
        length = np.linalg.norm(delta)
        out.append(tuple(point - delta / length * amount))
    return out


def warp_to_quad(image, cam, corners, canvas_size):
    """Project `image` onto a quad in the scene, returning (rgb, mask)."""
    screen = quad_to_screen(cam, corners)
    width, height = image.size
    src = [(0, 0), (width, 0), (width, height), (0, height)]
    coeffs = find_coeffs(screen, src)
    warped = image.transform(
        canvas_size, Image.PERSPECTIVE, coeffs, resample=Image.BICUBIC
    )
    mask = Image.new("L", (width, height), 255).transform(
        canvas_size, Image.PERSPECTIVE, coeffs, resample=Image.BILINEAR
    )
    return warped, mask


def shade_slab(texture, strength=0.97):
    """Light the slab the way it sits inside an 8 mm recess.

    The pocket only clips the outer millimetre of the slab, so the shadow
    has to stay gentle: anything heavier turns the white label to grey and
    flattens the card art.
    """
    width, height = texture.size
    yy = np.linspace(0.0, 1.0, height)[:, None]
    xx = np.linspace(0.0, 1.0, width)[None, :]

    # The top and right walls of the pocket shadow the slab.
    from_top = np.clip((0.10 - yy) / 0.10, 0, 1) ** 1.3
    from_right = np.clip((xx - 0.88) / 0.12, 0, 1) ** 1.3
    light = strength * (1.0 - 0.13 * from_top) * (1.0 - 0.10 * from_right)

    # Soft occlusion in the corners of the pocket.
    edge = np.zeros_like(yy * 0 + xx * 0 + 1.0)
    for ramp in (
        np.clip(yy / 0.035, 0, 1),
        np.clip((1 - yy) / 0.035, 0, 1),
        np.clip(xx / 0.035, 0, 1),
        np.clip((1 - xx) / 0.035, 0, 1),
    ):
        edge = np.maximum(edge, ramp)
    light *= 1.0 - 0.26 * edge

    arr = np.asarray(texture, dtype=np.float64)
    arr[..., :3] *= light[..., None]
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")


def build_plaque():
    """The small embossed PSA badge on the front of the base."""
    w, h = 320, 280
    img = Image.new("RGB", (w, h), (250, 249, 246))
    draw = ImageDraw.Draw(img)
    draw.rectangle([0, 0, w - 1, h - 1], outline=(214, 45, 40), width=14)
    font = ImageFont.truetype(slab_art.FONT_ANTON, 152)
    letters = [("P", (24, 48, 150)), ("S", (206, 32, 38)), ("A", (24, 48, 150))]
    widths = [draw.textlength(ch, font=font) for ch, _ in letters]
    x = (w - sum(widths)) / 2
    for (ch, colour), width in zip(letters, widths):
        draw.text((x, h / 2 + 6), ch, font=font, fill=colour, anchor="lm")
        x += width
    return img


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--stl", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--card", default="assets/art/collector-series.png")
    ap.add_argument("--width", type=int, default=850)
    ap.add_argument("--height", type=int, default=1013)
    ap.add_argument("--az", type=float, default=-108.0)
    ap.add_argument("--el", type=float, default=12.0)
    ap.add_argument("--fov", type=float, default=26.0)
    ap.add_argument("--fit", type=float, default=0.90)
    ap.add_argument("--ss", type=int, default=2)
    ap.add_argument("--seed", type=int, default=7)
    args = ap.parse_args()

    ss = args.ss
    W, H = args.width * ss, args.height * ss

    tris = R.load_stl(args.stl)
    verts, faces = R.weld(tris)
    normals = R.vertex_normals(tris).reshape(-1, 3)
    flat = tris.reshape(-1, 3)
    keys = np.round(flat / 1e-5).astype(np.int64)
    _, index, inverse = np.unique(keys, axis=0, return_index=True, return_inverse=True)
    acc = np.zeros((len(index), 3))
    np.add.at(acc, inverse, normals)
    acc /= np.maximum(np.linalg.norm(acc, axis=1, keepdims=True), 1e-12)
    vnormals = acc

    lo, hi = verts.min(axis=0), verts.max(axis=0)
    centre = (lo + hi) / 2.0
    radius = float(np.linalg.norm(hi - lo)) / 2.0
    cam = R.fit_camera(
        verts, centre, args.az, args.el, radius * 2.9, args.fov, W, H, args.fit
    )

    key = np.array([0.55, -0.62, 0.56])
    fill = np.array([-0.75, -0.35, 0.30])
    rim = np.array([-0.25, 0.82, 0.42])
    lights = [
        {
            "dir": key,
            "color": (1.0, 0.95, 0.88),
            "intensity": 1.15,
            "spec_color": (1.0, 0.97, 0.92),
        },
        {
            "dir": fill,
            "color": (0.30, 0.36, 0.50),
            "intensity": 0.85,
            "spec_color": (0.5, 0.6, 0.9),
        },
        {
            "dir": rim,
            "color": (0.40, 0.48, 0.62),
            "intensity": 0.55,
            "spec_color": (0.7, 0.8, 1.0),
        },
    ]
    material = {
        "base": [0.055, 0.058, 0.070],
        "spec": 0.42,
        "shininess": 42.0,
        "ambient": 1.0,
        "sky": [0.32, 0.35, 0.44],
        "ground": [0.09, 0.09, 0.11],
        "rim": [0.45, 0.52, 0.68],
        "rim_strength": 0.55,
    }

    face_colors = R.assign_colors(tris, "psa")
    zbuf, colorbuf = R.rasterize(
        cam, verts, faces, vnormals, W, H, material, lights, face_colors=face_colors
    )

    alpha = (zbuf > 0).astype(np.float64)
    img = Image.fromarray((np.clip(colorbuf, 0, 1) * 255).astype(np.uint8), "RGB")

    # --- the slab, seated in the recess ------------------------------------
    texture = shade_slab(slab_art.build(args.card))
    recessed = [tuple(np.asarray(c) + 0.5 * -PANEL_NORMAL) for c in RECESS_CORNERS]
    # A hair of clearance all round, so the slab reads as a separate object
    # sitting in the cradle rather than a picture printed on it.
    slab, mask = warp_to_quad(texture, cam, inset(recessed, 1.1), (W, H))
    # The clear body of the slab lets the pocket show through it.
    mask = ImageChops.multiply(mask, slab.getchannel("A"))
    img.paste(slab.convert("RGB"), (0, 0), mask)

    # --- the badge on the front of the base ---------------------------------
    plaque, pmask = warp_to_quad(build_plaque(), cam, PLAQUE_CORNERS, (W, H))
    img.paste(plaque, (0, 0), pmask)

    out = Image.fromarray(
        np.dstack(
            [
                np.asarray(img, dtype=np.uint8),
                (alpha * 255).astype(np.uint8),
            ]
        ),
        "RGBA",
    )
    out = out.resize((args.width, args.height), Image.LANCZOS)
    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    ext = os.path.splitext(args.out)[1].lower()
    fmt = {".png": "PNG", ".webp": "WEBP", ".jpg": "JPEG", ".jpeg": "JPEG"}.get(ext)
    out.save(args.out, format=fmt)
    print(f"wrote {args.out} {out.size} (tris={len(tris)}, faces={len(faces)})")


RECESS_CORNERS = [RECESS_TL, RECESS_TR, RECESS_BR, RECESS_BL]
PLAQUE_CORNERS = [PLAQUE_TL, PLAQUE_TR, PLAQUE_BR, PLAQUE_BL]


if __name__ == "__main__":
    main()
