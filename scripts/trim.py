#!/usr/bin/env python3
"""Metal trim lines for the printed stands.

The stands are printed in one colour, and the trim is a separate, thinner
metal inlay laid into the surface.  Here it is built as real geometry: a
low chamfered ridge that rises out of the face it decorates, so it catches
the same light as the body and drops its own edge shadow into it.

The bands are defined in the plane of the face they sit on, using the
seller's own measurements, so they follow the real edges of the part.

Usage:
  from trim import band_between_rects
  tris = band_between_rects(origin, U, V, outer, inner, normal)
"""

import numpy as np


def plane_point(origin, U, V, u, v):
    """A point in a plane, addressed by its two in-plane coordinates."""
    return origin + np.asarray(U) * u + np.asarray(V) * v


def inset(u0, u1, v0, v1, amount):
    """A rectangle pulled in by `amount` on every side."""
    return (u0 + amount, u1 - amount, v0 + amount, v1 - amount)


def expand(u0, u1, v0, v1, amount):
    """A rectangle pushed out by `amount` on every side."""
    return (u0 - amount, u1 + amount, v0 - amount, v1 + amount)


def _rect_perimeter(rect, step=4.0):
    """The perimeter of a rectangle, as (point, inward direction) pairs.

    Corners get the mitered direction, so the inner edge of the band is
    the plain inset rectangle.
    """
    u0, u1, v0, v1 = rect
    corners = [
        ((u0, v0), np.array([1.0, 1.0]) / np.sqrt(2.0)),
        ((u1, v0), np.array([-1.0, 1.0]) / np.sqrt(2.0)),
        ((u1, v1), np.array([-1.0, -1.0]) / np.sqrt(2.0)),
        ((u0, v1), np.array([1.0, -1.0]) / np.sqrt(2.0)),
    ]
    sides = [
        ((u0, v0), (u1, v0), np.array([0.0, 1.0])),
        ((u1, v0), (u1, v1), np.array([-1.0, 0.0])),
        ((u1, v1), (u0, v1), np.array([0.0, -1.0])),
        ((u0, v1), (u0, v0), np.array([1.0, 0.0])),
    ]

    samples = []
    for index, (start, end, inward) in enumerate(sides):
        samples.append(corners[index])
        length = abs(end[0] - start[0]) + abs(end[1] - start[1])
        count = max(2, int(round(length / step)))
        for i in range(1, count):
            t = i / count
            samples.append(
                (
                    (start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t),
                    inward,
                )
            )
    return samples


# The cross-section of the band, as a fraction of the crest height.  Flat
# top, chamfered shoulders: that is what makes a metal line read as metal.
_PROFILE = (0.0, 0.62, 1.0, 1.0, 0.62, 0.0)


def band_between_rects(
    origin, U, V, outer, inner, normal, crest=0.26, lift=0.012, step=4.0
):
    """A chamfered metal band lying in a plane, between two rectangles.

    `outer` and `inner` are (u0, u1, v0, v1).  The band runs from the outer
    rectangle inward to the inner one, rising `crest` above the surface in
    the middle so it catches the studio light like a machined inlay.
    """
    origin = np.asarray(origin, dtype=np.float64)
    U = np.asarray(U, dtype=np.float64)
    V = np.asarray(V, dtype=np.float64)
    normal = np.asarray(normal, dtype=np.float64)
    normal = normal / np.linalg.norm(normal)

    u0o, u1o, v0o, v1o = outer
    u0i, u1i, v0i, v1i = inner
    width = abs(u0o - u0i)

    perimeter = _rect_perimeter(outer, step=step)
    count = len(perimeter)

    # The inner edge of the band: the same perimeter, pushed inward.
    inner_points = []
    for (u, v), inward in perimeter:
        inner_points.append((u + inward[0] * width, v + inward[1] * width))

    # Cross-section samples across the band.
    rows = []
    for (point, _inward), (iu, iv) in zip(perimeter, inner_points):
        u, v = point
        row = []
        for k, height in enumerate(_PROFILE):
            t = k / (len(_PROFILE) - 1)
            pu = u + (iu - u) * t
            pv = v + (iv - v) * t
            point = plane_point(origin, U, V, pu, pv) + normal * (
                lift + crest * height
            )
            row.append(point)
        rows.append(row)

    triangles = []
    for i in range(count):
        a = rows[i]
        b = rows[(i + 1) % count]
        for k in range(len(_PROFILE) - 1):
            triangles.append(np.array([a[k], b[k], b[k + 1]]))
            triangles.append(np.array([a[k], b[k + 1], a[k + 1]]))
    return np.array(triangles)


def band_mesh(triangle_groups):
    """Concatenate lists of (3, 3) triangle arrays into one mesh."""
    groups = [g for g in triangle_groups if len(g)]
    if not groups:
        return np.zeros((0, 3, 3), dtype=np.float64)
    return np.concatenate(groups, axis=0)


def to_scene(tris):
    """Split a triangle soup into the (verts, faces) the rasteriser wants."""
    verts = tris.reshape(-1, 3)
    faces = np.arange(len(verts)).reshape(-1, 3)
    return verts, faces
