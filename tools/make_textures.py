"""
Procedural, seamlessly-tiling PBR texture generator for the forest floor.

Generates three material sets (sand, moss, forest floor w/ leaf litter):
  <name>_albedo.jpg   sRGB base color
  <name>_normal.png   OpenGL (+Y) tangent-space normal
  <name>_data.png     R = height, G = roughness, B = ambient occlusion

Everything is built from periodic (wrapping) value noise and Worley noise so the
textures tile with no seams.
"""
import sys, os, math
import numpy as np
from PIL import Image

N = 1024
OUT = sys.argv[1] if len(sys.argv) > 1 else "public/textures"
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)

yy, xx = np.meshgrid(np.arange(N), np.arange(N), indexing="ij")
U = (xx + 0.5) / N
V = (yy + 0.5) / N


# ---------------------------------------------------------------- noise utils
def value_noise(cells, seed):
    r = np.random.default_rng(seed).random((cells, cells))
    u = U * cells
    v = V * cells
    i0 = np.floor(u).astype(int) % cells
    j0 = np.floor(v).astype(int) % cells
    i1 = (i0 + 1) % cells
    j1 = (j0 + 1) % cells
    fu = u - np.floor(u)
    fv = v - np.floor(v)
    fu = fu * fu * fu * (fu * (fu * 6 - 15) + 10)
    fv = fv * fv * fv * (fv * (fv * 6 - 15) + 10)
    a = r[j0, i0]; b = r[j0, i1]; c = r[j1, i0]; d = r[j1, i1]
    return (a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv


def fbm(cells, octaves, seed, gain=0.5):
    total = np.zeros((N, N)); amp = 1.0; norm = 0.0
    for o in range(octaves):
        total += amp * value_noise(cells * 2 ** o, seed + o * 101)
        norm += amp; amp *= gain
    return total / norm


def worley(cells, seed, second=False):
    r = np.random.default_rng(seed)
    pts = r.random((cells, cells, 2))
    u = U * cells; v = V * cells
    ci = np.floor(u).astype(int); cj = np.floor(v).astype(int)
    f1 = np.full((N, N), 9.0); f2 = np.full((N, N), 9.0)
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            ni = ci + di; nj = cj + dj
            p = pts[nj % cells, ni % cells]
            dx = ni + p[..., 0] - u
            dy = nj + p[..., 1] - v
            d = np.sqrt(dx * dx + dy * dy)
            f2 = np.where(d < f1, f1, np.minimum(f2, d))
            f1 = np.minimum(f1, d)
    return (f1, f2) if second else f1


def norm01(a):
    return (a - a.min()) / (a.max() - a.min() + 1e-9)


def normal_from_height(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5
    nx = -dx * strength
    ny = dy * strength  # image rows go down, +V goes up (OpenGL convention)
    nz = np.ones_like(h)
    l = np.sqrt(nx * nx + ny * ny + nz * nz)
    n = np.stack([nx / l, ny / l, nz / l], -1)
    return ((n * 0.5 + 0.5) * 255).clip(0, 255).astype(np.uint8)


def ao_from_height(h, radius_px=(4, 12, 28)):
    ao = np.zeros_like(h)
    for r in radius_px:
        blur = h.copy()
        # cheap periodic box blur via cumulative rolls
        acc = np.zeros_like(h)
        k = 0
        for s in range(-r, r + 1, max(1, r // 4)):
            acc += np.roll(blur, s, 0); k += 1
        blur = acc / k
        acc = np.zeros_like(h); k = 0
        for s in range(-r, r + 1, max(1, r // 4)):
            acc += np.roll(blur, s, 1); k += 1
        blur = acc / k
        ao += np.clip(1.0 - (blur - h) * 4.0, 0, 1)
    return ao / len(radius_px)


def save(name, albedo, height, rough, ao, nstrength):
    a = (np.clip(albedo, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)
    Image.fromarray(a, "RGB").save(f"{OUT}/{name}_albedo.jpg", quality=92)
    Image.fromarray(normal_from_height(height, nstrength), "RGB").save(f"{OUT}/{name}_normal.png")
    data = np.stack([height, rough, ao], -1)
    Image.fromarray((np.clip(data, 0, 1) * 255).astype(np.uint8), "RGB").save(f"{OUT}/{name}_data.png")
    print("wrote", name)


def lerp(a, b, t):
    return a + (b - a) * t[..., None]


def col(r, g, b):
    return np.array([r, g, b], dtype=np.float64)


# ---------------------------------------------------------------- SAND
def make_sand():
    warp = fbm(4, 4, 11)
    # wind ripples, domain warped so they meander
    ripple = np.sin((V * 22 + warp * 2.2 + fbm(8, 3, 12) * 0.6) * 2 * math.pi)
    ripple = (ripple * 0.5 + 0.5) ** 1.6
    large = fbm(3, 4, 13)
    grain = np.random.default_rng(14).random((N, N))
    f1 = worley(48, 15)
    pebbles = np.clip(1 - f1 / 0.22, 0, 1) ** 0.7
    pebbles *= (value_noise(48, 16) > 0.72)  # only some cells hold a pebble
    height = norm01(ripple * 0.35 + large * 0.35 + grain * 0.08 + pebbles * 0.9)

    base = lerp(col(0.62, 0.52, 0.38), col(0.74, 0.64, 0.48), large)
    base = lerp(base, col(0.55, 0.47, 0.36), (1 - ripple) * 0.35)
    speck = np.random.default_rng(17).random((N, N))
    base = np.where((speck > 0.985)[..., None], col(0.22, 0.2, 0.18), base)   # dark minerals
    base = np.where((speck < 0.012)[..., None], col(0.9, 0.86, 0.8), base)    # quartz
    base *= (0.9 + grain * 0.2)[..., None]
    peb_col = lerp(col(0.35, 0.33, 0.30), col(0.55, 0.5, 0.44), value_noise(96, 18))
    base = lerp(base, peb_col, np.clip(pebbles * 3, 0, 1))
    rough = 0.85 + grain * 0.1 - pebbles * 0.2
    save("sand", base, height, rough, ao_from_height(height), 6.0)


# ---------------------------------------------------------------- MOSS
def make_moss():
    f1, f2 = worley(14, 21, second=True)
    g1 = worley(37, 25)
    g2 = worley(90, 26)
    clumps = np.clip(1 - f1 * 1.2, 0, 1) ** 0.8
    small = np.clip(1 - g1 * 1.5, 0, 1)
    tiny = np.clip(1 - g2 * 1.6, 0, 1)
    fibers = fbm(160, 2, 22)
    fine = np.random.default_rng(23).random((N, N))
    large = fbm(4, 4, 24)
    height = norm01(clumps * 0.35 + small * 0.25 + tiny * 0.2 + fibers * 0.25 + fine * 0.12 + large * 0.25)
    c_dark = col(0.05, 0.09, 0.02)
    c_mid = col(0.15, 0.25, 0.045)
    c_tip = col(0.36, 0.44, 0.09)
    base = lerp(c_dark, c_mid, np.clip(height * 1.4 - 0.1, 0, 1))
    base = lerp(base, c_tip, np.clip((height - 0.55) * 2.4, 0, 1) * (0.4 + fine * 0.6))
    base = lerp(base, col(0.30, 0.29, 0.09), np.clip(large - 0.55, 0, 1) * 1.6)
    base *= (0.85 + fine * 0.3)[..., None]
    rough = 0.9 + fine * 0.08
    save("moss", base, height, rough, ao_from_height(height, (2, 6, 16)), 10.0)


# ---------------------------------------------------------------- FOREST FLOOR + LEAF LITTER
def make_forest_floor():
    soil = fbm(6, 6, 31)
    crumbs = worley(80, 32)
    height = soil * 0.25 + np.clip(1 - crumbs * 2, 0, 1) * 0.15
    base = lerp(col(0.10, 0.07, 0.045), col(0.20, 0.14, 0.09), soil)
    rough = np.full((N, N), 0.92)
    r = np.random.default_rng(33)
    leaf_cols = [col(0.36, 0.20, 0.07), col(0.45, 0.28, 0.08), col(0.28, 0.17, 0.08),
                 col(0.33, 0.30, 0.12), col(0.50, 0.33, 0.12), col(0.22, 0.13, 0.06)]
    # twigs
    for _ in range(160):
        L = r.uniform(30, 140); w = r.uniform(1.2, 3.0); ang = r.uniform(0, math.pi)
        cx, cy = r.uniform(0, N, 2)
        R = int(L / 2 + 4)
        ys, xs = np.mgrid[-R:R + 1, -R:R + 1]
        ca, sa = math.cos(ang), math.sin(ang)
        lx = xs * ca + ys * sa; ly = -xs * sa + ys * ca
        m = np.clip(1 - np.abs(ly) / w, 0, 1) * (np.abs(lx) < L / 2)
        iy = (ys + int(cy)) % N; ix = (xs + int(cx)) % N
        hv = 0.55 + m * 0.25
        sel = (m > 0) & (hv > height[iy, ix])
        height[iy[sel], ix[sel]] = hv[sel]
        base[iy[sel], ix[sel]] = col(0.18, 0.12, 0.07) * (0.7 + 0.5 * m[sel, None])
    # leaves (later ones lie on top)
    for k in range(900):
        L = r.uniform(26, 64); W = L * r.uniform(0.28, 0.5); ang = r.uniform(0, 2 * math.pi)
        cx, cy = r.uniform(0, N, 2)
        R = int(L / 2 + 3)
        ys, xs = np.mgrid[-R:R + 1, -R:R + 1]
        ca, sa = math.cos(ang), math.sin(ang)
        lx = (xs * ca + ys * sa) / (L / 2); ly = (-xs * sa + ys * ca) / (W / 2)
        # pointed leaf outline: width profile sin(pi*t)
        t = (lx + 1) * 0.5
        prof = np.sin(np.clip(t, 0, 1) * math.pi) ** 0.8
        inside = (np.abs(ly) < prof) & (np.abs(lx) <= 1)
        if not inside.any():
            continue
        curl = (1 - np.abs(ly)) * 0.1 + 0.02 * np.sin(lx * 6)
        vein = np.clip(1 - np.abs(ly) * 14, 0, 1) * 0.6
        side = np.clip(1 - np.abs(np.abs(ly) - np.abs(lx - 0.3) * 0.6) * 10, 0, 1) * 0.25
        layer = 0.6 + k / 900 * 0.3
        hv = layer + curl + vein * 0.04
        iy = (ys + int(cy)) % N; ix = (xs + int(cx)) % N
        sel = inside & (hv > height[iy, ix])
        c = leaf_cols[r.integers(len(leaf_cols))] * r.uniform(0.75, 1.15)
        shade = (1 - vein * 0.35 - side * 0.3)[..., None] * (0.85 + 0.25 * (1 - np.abs(ly)))[..., None]
        cc = np.clip(c * shade, 0, 1)
        height[iy[sel], ix[sel]] = hv[sel]
        base[iy[sel], ix[sel]] = cc[sel]
        rough[iy[sel], ix[sel]] = 0.7
    grain = np.random.default_rng(34).random((N, N))
    base *= (0.92 + grain * 0.16)[..., None]
    height = norm01(height)
    save("forest", base, height, rough, ao_from_height(height, (3, 8, 20)), 7.0)


make_sand()
make_moss()
make_forest_floor()
