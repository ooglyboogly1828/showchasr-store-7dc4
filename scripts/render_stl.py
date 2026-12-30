#!/usr/bin/env python3
"""Offline renderer for the seller's printable stand geometry.

Reads a binary STL, rasterises it with a z-buffer, shades it like 3D-printed
filament (matte body + edge sheen) and composites it onto a studio backdrop
with a soft contact shadow. Used to build the product renders on the site;
the STL itself never ships to the public build.

Usage:
  python3 scripts/render_stl.py --stl in.stl --out out.png --az 35 --el 18
"""

import argparse
import struct
import sys

import numpy as np
from PIL import Image, ImageFilter


# ---------------------------------------------------------------- loading


def load_stl(path):
    with open(path, "rb") as handle:
        data = handle.read()
    count = struct.unpack("<I", data[80:84])[0]
    if len(data) < 84 + count * 50:
        raise ValueError(f"{path}: truncated binary STL")
    raw = np.frombuffer(data, dtype=np.uint8, count=count * 50, offset=84)
    raw = raw.reshape(count, 50).copy()
    floats = raw[:, :48].copy().view(np.float32).reshape(count, 12)
    tris = floats[:, 3:12].reshape(count, 3, 3).astype(np.float64)
    return tris


def vertex_normals(tris):
    """Area-weighted vertex normals."""
    v0, v1, v2 = tris[:, 0], tris[:, 1], tris[:, 2]
    fn = np.cross(v1 - v0, v2 - v0)
    fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    area = np.linalg.norm(np.cross(v1 - v0, v2 - v0), axis=1) * 0.5
    vn = np.zeros((tris.shape[0] * 3, 3))
    for i in range(3):
        np.add.at(vn, np.arange(tris.shape[0]) * 3 + i, fn * area[:, None])
    vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12)
    return vn.reshape(-1, 3, 3)


def weld(tris, tol=1e-5):
    """Merge duplicate vertices so normals stay continuous across faces."""
    flat = tris.reshape(-1, 3)
    keys = np.round(flat / tol).astype(np.int64)
    _, index, inverse = np.unique(keys, axis=0, return_index=True, return_inverse=True)
    verts = flat[index]
    faces = inverse.reshape(-1, 3)
    return verts, faces


# ---------------------------------------------------------------- camera


class Camera:
    def __init__(self, center, dist, az, el, fov, width, height):
        self.center = np.asarray(center, dtype=np.float64)
        az, el = np.radians(az), np.radians(el)
        direction = np.array(
            [np.cos(el) * np.cos(az), np.cos(el) * np.sin(az), np.sin(el)]
        )
        self.eye = self.center + direction * dist
        self.dist = dist
        forward = self.center - self.eye
        forward /= np.linalg.norm(forward)
        right = np.cross(forward, np.array([0.0, 0.0, 1.0]))
        if np.linalg.norm(right) < 1e-6:
            right = np.array([1.0, 0.0, 0.0])
        right /= np.linalg.norm(right)
        up = np.cross(right, forward)
        self.basis = np.stack([right, up, forward])
        self.focal = (height * 0.5) / np.tan(np.radians(fov) * 0.5)
        self.width, self.height = width, height

    def project(self, pts):
        """World points -> screen (x, y) and inverse depth."""
        rel = pts - self.eye
        view = rel @ self.basis.T
        iw = 1.0 / np.maximum(view[:, 2], 1e-6)
        sx = self.focal * view[:, 0] * iw
        sy = -self.focal * view[:, 1] * iw
        x = self.width * 0.5 + sx
        y = self.height * 0.5 + sy
        return x, y, iw


# ---------------------------------------------------------------- raster


def rasterize(
    cam,
    verts,
    faces,
    normals,
    width,
    height,
    material,
    lights,
    zbuf=None,
    colorbuf=None,
    face_colors=None,
    worldbuf=None,
    normalbuf=None,
):
    """Z-buffered scanline fill with per-pixel Phong shading.

    When `worldbuf` / `normalbuf` are supplied they are filled with the
    world-space position and normal of the winning fragment.  The print
    finish (layer lines, grain, ambient occlusion) is a screen-space effect
    that needs both.
    """
    if zbuf is None:
        zbuf = np.zeros((height, width), dtype=np.float64)
        colorbuf = np.zeros((height, width, 3), dtype=np.float64)
    if worldbuf is None and normalbuf is None:
        pass
    x, y, iw = cam.project(verts)
    vn = normals.reshape(-1, 3)

    for fi, f in enumerate(faces):
        i0, i1, i2 = f
        if min(iw[i0], iw[i1], iw[i2]) <= 0:
            continue
        x0, x1, x2 = x[i0], x[i1], x[i2]
        y0, y1, y2 = y[i0], y[i1], y[i2]
        area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(area) < 1e-9:
            continue
        xmin = max(int(np.floor(min(x0, x1, x2))), 0)
        xmax = min(int(np.ceil(max(x0, x1, x2))), width - 1)
        ymin = max(int(np.floor(min(y0, y1, y2))), 0)
        ymax = min(int(np.ceil(max(y0, y1, y2))), height - 1)
        if xmin > xmax or ymin > ymax:
            continue

        px = np.arange(xmin, xmax + 1) + 0.5
        py = np.arange(ymin, ymax + 1) + 0.5
        gx, gy = np.meshgrid(px, py)
        # barycentric weights via edge functions
        w0 = ((x1 - gx) * (y2 - gy) - (x2 - gx) * (y1 - gy)) / area
        w1 = ((gx - x0) * (y2 - y0) - (x2 - x0) * (gy - y0)) / area
        w2 = ((x1 - x0) * (gy - y0) - (gx - x0) * (y1 - y0)) / area
        inside = (w0 >= 0) & (w1 >= 0) & (w2 >= 0)
        if not inside.any():
            continue

        iw0, iw1, iw2 = iw[i0], iw[i1], iw[i2]
        # interpolated 1/w: larger means nearer the camera, 0 means empty
        invz = w0 * iw0 + w1 * iw1 + w2 * iw2
        invz = np.where(np.abs(invz) < 1e-12, 1e-12, invz)
        sub = zbuf[ymin : ymax + 1, xmin : xmax + 1]
        ok = inside & (invz > sub)
        if not ok.any():
            continue
        denom = invz

        n0, n1, n2 = vn[i0], vn[i1], vn[i2]
        nrm = (
            w0[..., None] * n0 * iw0
            + w1[..., None] * n1 * iw1
            + w2[..., None] * n2 * iw2
        ) / denom[..., None]
        nrm /= np.maximum(np.linalg.norm(nrm, axis=2, keepdims=True), 1e-12)

        pos = (
            w0[..., None] * verts[f[0]] * iw0
            + w1[..., None] * verts[f[1]] * iw1
            + w2[..., None] * verts[f[2]] * iw2
        ) / denom[..., None]

        view_dir = np.asarray(cam.eye) - verts[f].mean(axis=0)
        view_dir /= np.linalg.norm(view_dir)
        view_dir = np.broadcast_to(view_dir, nrm.shape)

        shaded = np.zeros(nrm.shape, dtype=np.float64)
        if face_colors is not None:
            base = face_colors[fi]
        else:
            base = np.asarray(material["base"], dtype=np.float64)
        for light in lights:
            ldir = np.asarray(light["dir"], dtype=np.float64)
            ldir /= np.linalg.norm(ldir)
            ndotl = np.maximum(nrm @ ldir, 0.0)
            diffuse = ndotl[..., None] * np.asarray(light["color"]) * light.get("intensity", 1.0)
            half = ldir + view_dir
            half /= np.maximum(np.linalg.norm(half, axis=2, keepdims=True), 1e-12)
            ndotp = np.maximum((nrm * half).sum(axis=2), 0.0)
            spec = (ndotp[..., None] ** material["shininess"]) * material["spec"] * np.asarray(
                light.get("spec_color", light["color"])
            )
            shaded += diffuse * base + spec

        # Rectangular softboxes: reflect the view ray off the surface and
        # see whether it lands on the light.  This is what gives printed
        # plastic its big soft studio streak instead of a point glint.
        for box in material.get("softboxes", ()):
            shaded += (
                softbox_specular(box, nrm, pos, view_dir, base)
                * material["spec"]
                * material.get("softbox_strength", 0.9)
            )

        # hemisphere ambient + rim
        sky = np.asarray(material.get("sky", [0.30, 0.33, 0.40]))
        ground = np.asarray(material.get("ground", [0.10, 0.10, 0.12]))
        hemi = np.clip(nrm[..., 2] * 0.5 + 0.5, 0, 1)[..., None]
        shaded += (sky * hemi + ground * (1 - hemi)) * base * material.get("ambient", 1.0)
        rim = np.power(
            np.clip(1.0 - np.maximum((nrm * view_dir).sum(axis=2), 0.0), 0, 1), 3.0
        )[..., None]
        shaded += rim * np.asarray(material.get("rim", [0.35, 0.40, 0.52])) * material.get(
            "rim_strength", 0.5
        )

        target = colorbuf[ymin : ymax + 1, xmin : xmax + 1]
        target[ok] = np.clip(shaded[ok], 0, 1)
        sub[ok] = invz[ok]
        if worldbuf is not None:
            wtarget = worldbuf[ymin : ymax + 1, xmin : xmax + 1]
            wtarget[ok] = pos[ok]
        if normalbuf is not None:
            ntarget = normalbuf[ymin : ymax + 1, xmin : xmax + 1]
            ntarget[ok] = nrm[ok]
    return zbuf, colorbuf


def softbox_specular(box, normal, position, view_dir, base):
    """Reflection of a rectangular area light, per pixel.

    `box` is (centre, normal, half_width, half_height, colour, softness).
    The view ray is reflected about the surface normal and intersected with
    the plane of the light; the hit is then tested against the rectangle.
    """
    centre = np.asarray(box["centre"], dtype=np.float64)
    lnorm = np.asarray(box["normal"], dtype=np.float64)
    lnorm /= np.linalg.norm(lnorm)
    hu, hv = box["half_size"]
    soft = box.get("softness", 0.25)

    # Reflect the incident direction (surface -> eye) about the normal.
    refl = 2.0 * np.sum(normal * view_dir, axis=2, keepdims=True) * normal - view_dir

    denom = np.sum(refl * lnorm, axis=2, keepdims=True)
    safe = np.where(np.abs(denom) < 1e-6, 1e-6, denom)
    t = np.sum((centre - position) * lnorm, axis=2, keepdims=True) / safe
    hit = position + np.where(t > 0, t, 0.0) * refl

    # Light-local axes.
    up = np.array([0.0, 0.0, 1.0])
    if abs(float(np.dot(up, lnorm))) > 0.9:
        up = np.array([0.0, 1.0, 0.0])
    u = np.cross(up, lnorm)
    u /= np.linalg.norm(u)
    v = np.cross(lnorm, u)

    du = np.sum((hit - centre) * u, axis=2) / hu
    dv = np.sum((hit - centre) * v, axis=2) / hv
    inside = (np.abs(du) < 1.0) & (np.abs(dv) < 1.0) & (t[..., 0] > 0)
    # Soft edge so the panel does not end in a hard line.
    falloff = np.clip((1.0 - np.abs(du)) / soft, 0, 1) * np.clip(
        (1.0 - np.abs(dv)) / soft, 0, 1
    )
    amount = np.where(inside, falloff, 0.0)
    return amount[..., None] * np.asarray(box["color"], dtype=np.float64)


def mask_from_geometry(cam, tris, width, height):
    """Rasterise a flat silhouette (used for contact shadows)."""
    mask = np.zeros((height, width), dtype=np.float64)
    verts = tris.reshape(-1, 3)
    x, y, iw = cam.project(verts)
    faces = np.arange(len(verts)).reshape(-1, 3)
    for f in faces:
        i0, i1, i2 = f
        if min(iw[i0], iw[i1], iw[i2]) <= 0:
            continue
        x0, x1, x2 = x[i0], x[i1], x[i2]
        y0, y1, y2 = y[i0], y[i1], y[i2]
        area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(area) < 1e-9:
            continue
        xmin = max(int(np.floor(min(x0, x1, x2))), 0)
        xmax = min(int(np.ceil(max(x0, x1, x2))), width - 1)
        ymin = max(int(np.floor(min(y0, y1, y2))), 0)
        ymax = min(int(np.ceil(max(y0, y1, y2))), height - 1)
        if xmin > xmax or ymin > ymax:
            continue
        px = np.arange(xmin, xmax + 1) + 0.5
        py = np.arange(ymin, ymax + 1) + 0.5
        gx, gy = np.meshgrid(px, py)
        w0 = (((x1 - gx) * (y2 - gy) - (x1 - gy) * (x2 - gx)) / area)
        w1 = (((x2 - gx) * (y0 - gy) - (x2 - gy) * (x0 - gx)) / area)
        w2 = 1.0 - w0 - w1
        inside = (w0 >= 0) & (w1 >= 0) & (w2 >= 0)
        if inside.any():
            window = mask[ymin : ymax + 1, xmin : xmax + 1]
            np.maximum(window, inside.astype(np.float64), out=window)
    return mask


# ---------------------------------------------------------------- scene


# The trim on the front of the base is two tapering wedges: a red one hugging
# the top edge and a white one hugging the bottom edge.  Both pinch to nothing
# at the ends of the base, so the trim reads as a pair of chevrons.  These are
# the corners of the two boundary lines, read straight off the seller's mesh.
_TRIM_LEFT = (30.08, 9.61, 1.70)  # x where the badge gap starts, top, bottom
_TRIM_RIGHT = (43.08, 9.61, 1.70)  # x where the badge gap ends
_BASE_LEFT = -34.92
_BASE_RIGHT = 104.08
_BASE_TOP = 13.00

# The stand is printed in a single deep blue; the silver trim is added later
# as its own geometry, so every face of the body shares one colour.
BODY_BLUE = np.array([0.048, 0.105, 0.360])


def assign_colors(tris, style="psa"):
    """Per-face base colours for the printed finish.

    The PSA slab stand prints in a single colour: one blue for the cradle,
    the base and the badge boss.  The silver trim lines are separate
    geometry, so the body itself stays one flat colour.
    """
    colors = np.tile(BODY_BLUE, (len(tris), 1)).astype(np.float64)
    if style != "psa":
        return colors
    return colors


def fit_camera(verts, center, az, el, dist, fov, width, height, margin=0.86):
    """Centre the mesh in the frame and pull back until its silhouette fits.

    Framing off the real vertices (rather than a bounding sphere) matters for
    a tall thin object like a slab stand: the sphere would waste most of the
    frame and leave the product tiny.
    """
    center = np.asarray(center, dtype=np.float64)
    for _ in range(40):
        cam = Camera(center, dist, az, el, fov, width, height)
        x, y, _ = cam.project(verts)
        # Re-centre by sliding the look-at point along the camera's own axes.
        dx = (x.max() + x.min()) * 0.5 - width * 0.5
        dy = (y.max() + y.min()) * 0.5 - height * 0.5
        depth = float(np.mean(cam.project(verts)[2]))
        center = center - (dx / cam.focal) * depth * cam.basis[0]
        center = center + (dy / cam.focal) * depth * cam.basis[1]

        cam = Camera(center, dist, az, el, fov, width, height)
        x, y, _ = cam.project(verts)
        span = max((x.max() - x.min()) / width, (y.max() - y.min()) / height)
        need = span / margin
        if abs(need - 1.0) < 0.002:
            break
        dist *= need
    return Camera(center, dist, az, el, fov, width, height)


def studio_backdrop(width, height, seed=7):
    rng = np.random.default_rng(seed)
    yy = np.linspace(0, 1, height)[:, None]
    xx = np.linspace(0, 1, width)[None, :]
    base = np.zeros((height, width, 3))
    top = np.array([0.115, 0.125, 0.145])
    bottom = np.array([0.030, 0.032, 0.038])
    for c in range(3):
        base[..., c] = top[c] * (1 - yy) ** 1.6 + bottom[c] * yy**0.6
    pool = np.exp(-(((xx - 0.5) / 0.34) ** 2 + ((yy - 0.30) / 0.30) ** 2) * 1.7)
    base += pool[..., None] * np.array([0.055, 0.058, 0.070])
    noise = rng.normal(0, 1, (height, width, 1))
    noise = np.asarray(
        Image.fromarray(((noise[..., 0] * 40) + 128).clip(0, 255).astype(np.uint8)).filter(
            ImageFilter.GaussianBlur(1.1)
        ),
        dtype=np.float64,
    )
    noise = (noise - 128) / 40.0
    base += noise[..., None] * 0.020
    vig = 1.0 - 0.55 * np.clip(((xx - 0.5) * 2) ** 2 + ((yy - 0.45) * 1.7) ** 2, 0, 1)
    base *= vig[..., None]
    return np.clip(base, 0, 1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--stl", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--width", type=int, default=1200)
    ap.add_argument("--height", type=int, default=1200)
    ap.add_argument("--az", type=float, default=35.0)
    ap.add_argument("--el", type=float, default=16.0)
    ap.add_argument("--dist", type=float, default=2.9)
    ap.add_argument("--fov", type=float, default=26.0)
    ap.add_argument("--lift", type=float, default=0.0, help="move camera target up (fraction of radius)")
    ap.add_argument("--zoom", type=float, default=1.0)
    ap.add_argument("--base", default="0.055,0.058,0.070")
    ap.add_argument("--spec", type=float, default=0.42)
    ap.add_argument("--shininess", type=float, default=42.0)
    ap.add_argument("--ambient", type=float, default=1.0)
    ap.add_argument("--shadow", type=float, default=0.72)
    ap.add_argument("--bg", default="studio", choices=["studio", "none"])
    ap.add_argument("--style", default="psa", choices=["psa", "none"])
    ap.add_argument("--fit", type=float, default=0.86)
    ap.add_argument("--ss", type=int, default=2)
    ap.add_argument("--seed", type=int, default=7)
    args = ap.parse_args()

    tris = load_stl(args.stl)
    verts, faces = weld(tris)
    normals = vertex_normals(tris)
    normals = normals.reshape(-1, 3)

    # welded vertex normals
    flat = tris.reshape(-1, 3)
    keys = np.round(flat / 1e-5).astype(np.int64)
    _, index, inverse = np.unique(keys, axis=0, return_index=True, return_inverse=True)
    acc = np.zeros((len(index), 3))
    np.add.at(acc, inverse, normals)
    acc /= np.maximum(np.linalg.norm(acc, axis=1, keepdims=True), 1e-12)
    vnormals = acc

    ss = args.ss
    W, H = args.width * ss, args.height * ss
    pts = verts
    lo, hi = pts.min(axis=0), pts.max(axis=0)
    center = (lo + hi) / 2.0
    radius = float(np.linalg.norm(hi - lo)) / 2.0
    center = center + np.array([0.0, 0.0, radius * args.lift])

    cam = fit_camera(
        pts, center, args.az, args.el, radius * args.dist / args.zoom, args.fov, W, H, args.fit
    )
    if args.lift:
        cam = Camera(
            cam.center + np.array([0.0, 0.0, radius * args.lift]),
            cam.dist,
            args.az,
            args.el,
            args.fov,
            W,
            H,
        )

    key = np.array([0.55, -0.62, 0.56])
    fill = np.array([-0.75, -0.35, 0.30])
    rim = np.array([-0.25, 0.82, 0.42])
    lights = [
        {"dir": key, "color": (1.0, 0.95, 0.88), "intensity": 1.15, "spec_color": (1.0, 0.97, 0.92)},
        {"dir": fill, "color": (0.30, 0.36, 0.50), "intensity": 0.85, "spec_color": (0.5, 0.6, 0.9)},
        {"dir": rim, "color": (0.40, 0.48, 0.62), "intensity": 0.55, "spec_color": (0.7, 0.8, 1.0)},
    ]
    base = [float(c) for c in args.base.split(",")]
    material = {
        "base": base,
        "spec": args.spec,
        "shininess": args.shininess,
        "ambient": args.ambient,
        "sky": [0.32, 0.35, 0.44],
        "ground": [0.09, 0.09, 0.11],
        "rim": [0.45, 0.52, 0.68],
        "rim_strength": 0.55,
    }

    face_colors = assign_colors(tris, args.style) if args.style != "none" else None
    zbuf, colorbuf = rasterize(
        cam, verts, faces, vnormals, W, H, material, lights, face_colors=face_colors
    )

    # contact shadow: flatten the mesh onto the ground plane along the key light
    light_dir = key / np.linalg.norm(key)
    ground_pts = tris.reshape(-1, 3).copy()
    drop = ground_pts[:, 2] / light_dir[2]
    ground_pts = ground_pts - np.outer(drop, light_dir)
    shadow_mask = mask_from_geometry(cam, ground_pts, W, H)
    shadow_img = Image.fromarray((shadow_mask * 255).astype(np.uint8)).filter(
        ImageFilter.GaussianBlur(ss * 3.0)
    )
    shadow = np.asarray(shadow_img, dtype=np.float64) / 255.0

    if args.bg == "studio":
        bg = studio_backdrop(W, H, seed=args.seed)
    else:
        bg = np.zeros((H, W, 3))

    shade = (1.0 - args.shadow * shadow)[..., None]
    bg = bg * shade

    mesh_rgb = colorbuf
    alpha = (zbuf > 0).astype(np.float64)
    img = bg * (1 - alpha[..., None]) + mesh_rgb * alpha[..., None]

    out = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))
    if args.bg != "studio":
        rgba = np.dstack([(np.clip(img, 0, 1) * 255).astype(np.uint8), (alpha * 255).astype(np.uint8)])
        out = Image.fromarray(rgba, mode="RGBA")
    out = out.resize((args.width, args.height), Image.LANCZOS)
    out.save(args.out)
    print(
        f"wrote {args.out} {args.width}x{args.height} "
        f"(tris={len(tris)}, verts={len(verts)}, faces={len(faces)})"
    )


if __name__ == "__main__":
    sys.exit(main())
