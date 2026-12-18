"""
Headless Blender (bpy 5.x) asset pipeline for the rainy forest scene.

  * 6 rock variants: high-poly sculpt (plane-cut facets + strata + fBm) baked
    onto low-poly game meshes -> shared 2048 atlas (albedo w/ AO, normal)
  * fallen log + tree stump (bark UVs, end-cap ring mask in vertex color)
  * 3 fern variants (procedural fronds, vertex colors, UV = wind weights)
  * 2 mushroom clusters
  * Cycles preview render of the asset kit

Run:  python tools/blender_assets.py <out_dir> <preview_png>
"""
import sys, math, random, os
import bpy, bmesh
from mathutils import Vector, Matrix, noise

OUT = sys.argv[-2] if len(sys.argv) > 2 else "public/models"
PREVIEW = sys.argv[-1] if len(sys.argv) > 2 else "preview.png"
TEX_OUT = os.path.join(os.path.dirname(OUT.rstrip("/")), "textures")
os.makedirs(OUT, exist_ok=True)
os.makedirs(TEX_OUT, exist_ok=True)
ATLAS = 2048

# ------------------------------------------------------------------ helpers
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj

def mesh_obj(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return link(bpy.data.objects.new(name, me))

def select_only(*objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[-1]

def fbm(p, octaves=5, lac=2.0, gain=0.5):
    a, f, s, n = 1.0, 1.0, 0.0, 0.0
    for _ in range(octaves):
        s += a * noise.noise(p * f, noise_basis="PERLIN_ORIGINAL")
        n += a; a *= gain; f *= lac
    return s / n

def shade_smooth(obj):
    for p in obj.data.polygons:
        p.use_smooth = True

def add_color_layer(me, name="Col"):
    return me.color_attributes.new(name=name, type="BYTE_COLOR", domain="CORNER")


# ------------------------------------------------------------------ ROCKS
def rock_shape(co, seed, planes, detail):
    p = co.copy()
    off = Vector((seed * 13.1, seed * 7.7, seed * 3.3))
    r = 1.0 + 0.28 * fbm(p * 1.1 + off, 3)
    p = p.normalized() * r
    # flatten against random planes -> chiselled facets
    for n, d in planes:
        h = p.dot(n)
        if h > d:
            p -= n * (h - d) * 0.92
    if detail:
        # sedimentary strata + crumbly detail
        strata = math.sin((p.z * 9.0 + 1.5 * fbm(p * 0.8 + off, 2)) * 2.0)
        p += p.normalized() * (0.018 * strata + 0.05 * fbm(p * 4.0 + off, 5) + 0.012 * fbm(p * 18.0 + off, 3))
        # small chips
        v = noise.cell(p * 6.0 + off)
        p -= p.normalized() * 0.02 * v
    # flatten bottom so it sits in the soil
    if p.z < -0.35:
        p.z = -0.35 + (p.z + 0.35) * 0.15
    return p

def make_rock(i):
    rnd = random.Random(100 + i)
    planes = []
    for _ in range(rnd.randint(6, 10)):
        n = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.6, 1))).normalized()
        planes.append((n, rnd.uniform(0.62, 0.9)))
    scale = Vector((rnd.uniform(1.0, 1.5), rnd.uniform(0.75, 1.1), rnd.uniform(0.55, 0.9)))

    def build(name, subdiv, detail):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
        for v in bm.verts:
            p = rock_shape(v.co, i, planes, detail)
            v.co = Vector((p.x * scale.x, p.y * scale.y, p.z * scale.z))
        o = mesh_obj(name, bm)
        shade_smooth(o)
        return o

    hi = build(f"rock_{i}_hi", 7, True)
    lo = build(f"rock_{i}", 4, False)
    # decimate the game mesh a bit further, keep silhouette
    m = lo.modifiers.new("dec", "DECIMATE")
    m.ratio = 0.45
    select_only(lo)
    bpy.ops.object.modifier_apply(modifier="dec")
    shade_smooth(lo)
    return hi, lo


def rock_bake_material():
    """Procedural rock material for the high-poly (baked to the atlas)."""
    mat = bpy.data.materials.new("rock_proc")
    nt = mat.node_tree
    nodes, links = nt.nodes, nt.links
    bsdf = nodes.get("Principled BSDF")
    tc = nodes.new("ShaderNodeTexCoord")
    n1 = nodes.new("ShaderNodeTexNoise"); n1.inputs["Scale"].default_value = 2.2; n1.inputs["Detail"].default_value = 8
    n2 = nodes.new("ShaderNodeTexNoise"); n2.inputs["Scale"].default_value = 24; n2.inputs["Detail"].default_value = 6
    links.new(tc.outputs["Object"], n1.inputs["Vector"])
    links.new(tc.outputs["Object"], n2.inputs["Vector"])
    add = nodes.new("ShaderNodeMath"); add.operation = "MULTIPLY_ADD"
    add.inputs[1].default_value = 0.3
    links.new(n2.outputs["Fac"], add.inputs[0])
    links.new(n1.outputs["Fac"], add.inputs[2])
    ramp = nodes.new("ShaderNodeValToRGB")
    els = ramp.color_ramp.elements
    els[0].position = 0.45; els[0].color = (0.16, 0.15, 0.135, 1)
    els[1].position = 0.95; els[1].color = (0.46, 0.43, 0.38, 1)
    e = els.new(0.7); e.color = (0.32, 0.29, 0.25, 1)
    links.new(add.outputs[0], ramp.inputs["Fac"])
    geo = nodes.new("ShaderNodeNewGeometry")
    cav = nodes.new("ShaderNodeValToRGB")
    cav.color_ramp.elements[0].position = 0.44; cav.color_ramp.elements[0].color = (0.45, 0.43, 0.4, 1)
    cav.color_ramp.elements[1].position = 0.53; cav.color_ramp.elements[1].color = (1, 1, 1, 1)
    links.new(geo.outputs["Pointiness"], cav.inputs["Fac"])
    mix = nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    links.new(ramp.outputs["Color"], mix.inputs[6])
    links.new(cav.outputs["Color"], mix.inputs[7])
    links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.8
    return mat


def rock_ao_material():
    """Emission = self-occlusion only (ignores the low-poly cage)."""
    mat = bpy.data.materials.new("rock_ao")
    nt = mat.node_tree
    for n in list(nt.nodes):
        if n.type != "OUTPUT_MATERIAL":
            nt.nodes.remove(n)
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.only_local = True
    ao.samples = 24
    ao.inputs["Distance"].default_value = 0.35
    em = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(ao.outputs["AO"], em.inputs["Color"])
    nt.links.new(em.outputs["Emission"], nt.nodes["Material Output"].inputs["Surface"])
    return mat


def bake_rocks(pairs):
    scn = bpy.context.scene
    scn.render.engine = "CYCLES"
    scn.cycles.device = "CPU"
    scn.cycles.samples = 48
    scn.render.bake.use_selected_to_active = True
    scn.render.bake.cage_extrusion = 0.06
    scn.render.bake.max_ray_distance = 0.15
    scn.render.bake.margin = 8

    proc = rock_bake_material()
    lows = [lo for _, lo in pairs]

    # shared UV atlas for all low-poly rocks
    select_only(*lows)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.004)
    bpy.ops.uv.pack_islands(margin=0.004, rotate=True)
    bpy.ops.object.mode_set(mode="OBJECT")

    imgs = {}
    for kind in ("albedo", "normal", "ao"):
        img = bpy.data.images.new(f"rocks_{kind}", ATLAS, ATLAS, alpha=False, float_buffer=False)
        img.generated_color = (0.5, 0.5, 1, 1) if kind == "normal" else (0.5, 0.5, 0.5, 1)
        if kind != "albedo":
            img.colorspace_settings.name = "Non-Color"
        imgs[kind] = img

    bake_mat = bpy.data.materials.new("rock_bake_target")
    img_node = bake_mat.node_tree.nodes.new("ShaderNodeTexImage")
    bake_mat.node_tree.nodes.active = img_node
    for hi, lo in pairs:
        hi.data.materials.append(proc)
        lo.data.materials.clear()
        lo.data.materials.append(bake_mat)

    ao_mat = rock_ao_material()
    for kind, btype in (("normal", "NORMAL"), ("albedo", "DIFFUSE"), ("ao", "EMIT")):
        img_node.image = imgs[kind]
        if kind == "ao":
            scn.cycles.samples = 4
            for hi, _ in pairs:
                hi.data.materials[0] = ao_mat
        for idx, (hi, lo) in enumerate(pairs):
            select_only(hi, lo)
            kw = dict(type=btype, use_clear=(idx == 0), use_selected_to_active=True,
                      cage_extrusion=0.06, max_ray_distance=0.15, margin=8)
            if btype == "DIFFUSE":
                kw["pass_filter"] = {"COLOR"}
            if btype == "NORMAL":
                kw["normal_space"] = "TANGENT"
            bpy.ops.object.bake(**kw)
            print(f"  baked {kind} for {lo.name}", flush=True)

    # combine albedo * AO (multiplied softly), save images
    import numpy as np
    alb = np.array(imgs["albedo"].pixels[:]).reshape(ATLAS, ATLAS, 4)
    ao = np.array(imgs["ao"].pixels[:]).reshape(ATLAS, ATLAS, 4)[..., :1]
    alb[..., :3] = alb[..., :3] * (0.25 + 0.75 * ao)
    imgs["albedo"].pixels[:] = alb.ravel()
    for kind in ("albedo", "normal", "ao"):
        img = imgs[kind]
        img.filepath_raw = os.path.join(TEX_OUT, f"rocks_{kind}.png")
        img.file_format = "PNG"
        img.save()
    # ship the albedo as JPEG; keep the lossless bakes next to the tools
    from PIL import Image as PILImage
    src = os.path.join(TEX_OUT, "rocks_albedo.png")
    PILImage.open(src).convert("RGB").save(os.path.join(TEX_OUT, "rocks_albedo.jpg"), quality=90)
    print("rock atlas saved", flush=True)

    for hi, _ in pairs:
        bpy.data.objects.remove(hi, do_unlink=True)
    return imgs


# ------------------------------------------------------------------ FALLEN LOG / STUMP
def make_log():
    bm = bmesh.new()
    segs, rings, L, R = 28, 40, 5.5, 0.34
    uv_layer = bm.loops.layers.uv.new("UVMap")
    rows = []
    for j in range(rings + 1):
        t = j / rings
        row = []
        bend = Vector((0, 0.25 * math.sin(t * math.pi), -0.06 * math.sin(t * math.pi)))
        flare = 1.0 + 0.35 * max(0.0, 1 - t * 6) ** 2
        for i in range(segs):
            a = i / segs * 2 * math.pi
            dirv = Vector((0, math.cos(a), math.sin(a)))
            p3 = Vector((t * L, math.cos(a), math.sin(a)))
            r = R * flare * (1 + 0.07 * fbm(p3 * 1.3, 3) + 0.04 * math.sin(a * 7 + t * 9))
            # broken, jagged far end
            x = t * L
            if j == rings:
                x -= 0.25 * abs(fbm(p3 * 4.0, 2)) + 0.12 * (math.sin(a * 5) * 0.5 + 0.5)
            row.append(bm.verts.new(Vector((x, 0, 0)) + dirv * r + bend))
        rows.append(row)
    vcol = bm.loops.layers.color.new("Col")
    for j in range(rings):
        for i in range(segs):
            i2 = (i + 1) % segs
            f = bm.faces.new((rows[j][i], rows[j][i2], rows[j + 1][i2], rows[j + 1][i]))
            us = [i / segs, (i + 1) / segs, (i + 1) / segs, i / segs]
            vs = [j / rings, j / rings, (j + 1) / rings, (j + 1) / rings]
            for k, loop in enumerate(f.loops):
                loop[uv_layer].uv = (us[k] * 3.0, vs[k] * L / 1.2)
                loop[vcol] = (0, 0, 0, 1)
    # end caps (vertex color R=1 marks cut wood, UV holds polar coords for rings)
    for j, sign in ((0, -1), (rings, 1)):
        ring = rows[j]
        c = sum((v.co for v in ring), Vector()) / segs
        cv = bm.verts.new(c + Vector((sign * 0.03, 0, 0)))
        for i in range(segs):
            i2 = (i + 1) % segs
            verts = (cv, ring[i2], ring[i]) if sign < 0 else (cv, ring[i], ring[i2])
            f = bm.faces.new(verts)
            for loop in f.loops:
                d = loop.vert.co - c
                loop[uv_layer].uv = (0.5 + d.y, 0.5 + d.z)
                loop[vcol] = (1, 0, 0, 1)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh_obj("log", bm)
    shade_smooth(o)
    o.location = (-L / 2, 0, 0)
    select_only(o)
    bpy.ops.object.transform_apply(location=True)
    return o


def make_stump():
    bm = bmesh.new()
    segs, rings, H = 36, 14, 0.75
    uv_layer = bm.loops.layers.uv.new("UVMap")
    vcol = bm.loops.layers.color.new("Col")
    rows = []
    for j in range(rings + 1):
        t = j / rings
        row = []
        for i in range(segs):
            a = i / segs * 2 * math.pi
            roots = max(0.0, math.sin(a * 5 + 0.7)) ** 3 * (1 - t) ** 3 * 0.55
            r = 0.42 * (1 + 0.9 * (1 - t) ** 4 + roots) * (1 + 0.05 * fbm(Vector((a, t * 3, 1.7)), 3))
            z = t * H - 0.15
            if j == rings:
                z -= 0.12 * abs(fbm(Vector((math.cos(a) * 3, math.sin(a) * 3, 0.2)), 2)) + 0.05 * (math.sin(a * 3) * 0.5 + 0.5)
            row.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
        rows.append(row)
    for j in range(rings):
        for i in range(segs):
            i2 = (i + 1) % segs
            f = bm.faces.new((rows[j][i], rows[j][i2], rows[j + 1][i2], rows[j + 1][i]))
            us = [i / segs, (i + 1) / segs, (i + 1) / segs, i / segs]
            vs = [j / rings, j / rings, (j + 1) / rings, (j + 1) / rings]
            for k, loop in enumerate(f.loops):
                loop[uv_layer].uv = (us[k] * 4, vs[k] * 1.3)
                loop[vcol] = (0, 0, 0, 1)
    top = rows[-1]
    c = sum((v.co for v in top), Vector()) / segs
    cv = bm.verts.new(c + Vector((0, 0, -0.04)))
    for i in range(segs):
        f = bm.faces.new((cv, top[i], top[(i + 1) % segs]))
        for loop in f.loops:
            d = loop.vert.co - c
            loop[uv_layer].uv = (0.5 + d.x, 0.5 + d.y)
            loop[vcol] = (1, 0, 0, 1)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh_obj("stump", bm)
    shade_smooth(o)
    return o


# ------------------------------------------------------------------ FERNS
def make_fern(idx):
    rnd = random.Random(500 + idx)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    vcol = bm.loops.layers.color.new("Col")
    fronds = rnd.randint(9, 13)
    base_green = Vector((0.10, 0.24, 0.04)) * rnd.uniform(0.85, 1.15)
    for f_i in range(fronds):
        yaw = f_i / fronds * 2 * math.pi + rnd.uniform(-0.25, 0.25)
        pitch = math.radians(rnd.uniform(18, 52))      # from vertical
        length = rnd.uniform(0.75, 1.15)
        droop = rnd.uniform(1.3, 2.2)
        steps = 22
        pos = Vector((0, 0, 0))
        fwd_h = Vector((math.cos(yaw), math.sin(yaw), 0))
        side = Vector((-math.sin(yaw), math.cos(yaw), 0))
        spine = []
        for s_i in range(steps + 1):
            s = s_i / steps
            ang = pitch + droop * s * s          # increasingly bends over
            d = fwd_h * math.sin(ang) + Vector((0, 0, math.cos(ang)))
            spine.append((pos.copy(), d.copy(), s))
            pos += d * (length / steps)
        tint = base_green * rnd.uniform(0.85, 1.2)
        for k in range(1, steps):
            p, d, s = spine[k]
            up = d.cross(side).normalized()
            plen = 0.22 * length * math.sin(math.pi * min(1.0, s * 1.08)) ** 0.7 * (1 - 0.55 * s) + 0.015
            pw = plen * 0.22
            for sgn in (-1, 1):
                pd = (side * sgn * 0.85 + d * 0.45 - up * 0.25).normalized()
                pn = pd.cross(d).normalized() * sgn
                v0 = bm.verts.new(p)
                v1 = bm.verts.new(p + pd * plen * 0.35 + pn * pw * 0.5)
                v2 = bm.verts.new(p + pd * plen * 0.35 - pn * pw * 0.5)
                v3 = bm.verts.new(p + pd * plen * 0.72 + pn * pw * 0.35 - up * plen * 0.06)
                v4 = bm.verts.new(p + pd * plen * 0.72 - pn * pw * 0.35 - up * plen * 0.06)
                v5 = bm.verts.new(p + pd * plen - up * plen * 0.15)
                tris = [(v0, v1, v2), (v1, v3, v4), (v1, v4, v2), (v3, v5, v4)]
                ts = {v0: 0.0, v1: 0.35, v2: 0.35, v3: 0.72, v4: 0.72, v5: 1.0}
                for tri in tris:
                    try:
                        face = bm.faces.new(tri)
                    except ValueError:
                        continue
                    for loop in face.loops:
                        t = ts[loop.vert]
                        loop[uv_layer].uv = (s, t)
                        c = tint * (0.8 + 0.5 * t) + Vector((0.05, 0.06, 0.0)) * s
                        loop[vcol] = (min(c.x, 1), min(c.y, 1), min(c.z, 1), 1)
        # stem strip
        for k in range(steps):
            p0, d0, s0 = spine[k]
            p1, d1, s1 = spine[k + 1]
            w0 = 0.006 * (1 - s0) + 0.002
            w1 = 0.006 * (1 - s1) + 0.002
            a = bm.verts.new(p0 + side * w0); b = bm.verts.new(p0 - side * w0)
            c_ = bm.verts.new(p1 - side * w1); e = bm.verts.new(p1 + side * w1)
            face = bm.faces.new((a, b, c_, e))
            for loop, (uu, vv) in zip(face.loops, ((s0, 0), (s0, 0), (s1, 0), (s1, 0))):
                loop[uv_layer].uv = (uu, vv)
                loop[vcol] = (0.12, 0.17, 0.05, 1)
    o = mesh_obj(f"fern_{idx}", bm)
    shade_smooth(o)
    return o


# ------------------------------------------------------------------ MUSHROOMS
def make_mushrooms(idx):
    rnd = random.Random(900 + idx)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    vcol = bm.loops.layers.color.new("Col")
    cap_col = [Vector((0.55, 0.30, 0.12)), Vector((0.62, 0.42, 0.22)), Vector((0.75, 0.62, 0.42))][idx % 3]
    for m in range(rnd.randint(4, 7)):
        base = Vector((rnd.uniform(-0.12, 0.12), rnd.uniform(-0.12, 0.12), 0))
        h = rnd.uniform(0.05, 0.16)
        cr = h * rnd.uniform(0.45, 0.8)
        lean = Vector((rnd.uniform(-0.3, 0.3), rnd.uniform(-0.3, 0.3), 1)).normalized()
        top = base + lean * h
        sr = cr * 0.18
        segs = 10
        # stem
        ring0 = [bm.verts.new(base + Vector((math.cos(a) * sr * 1.2, math.sin(a) * sr * 1.2, 0))) for a in [i / segs * 6.283 for i in range(segs)]]
        ring1 = [bm.verts.new(top + Vector((math.cos(a) * sr, math.sin(a) * sr, -cr * 0.1))) for a in [i / segs * 6.283 for i in range(segs)]]
        for i in range(segs):
            f = bm.faces.new((ring0[i], ring0[(i + 1) % segs], ring1[(i + 1) % segs], ring1[i]))
            for loop in f.loops:
                loop[vcol] = (0.85, 0.8, 0.7, 1)
                loop[uv_layer].uv = (0, 0)
        # cap: lip ring, underside, dome
        lat = 5
        rings = []
        for li in range(lat + 1):
            phi = li / lat * math.pi * 0.5
            rr = cr * math.cos(phi)
            zz = cr * 0.55 * math.sin(phi)
            rings.append([bm.verts.new(top + Vector((math.cos(a) * rr, math.sin(a) * rr, zz))) for a in [i / segs * 6.283 for i in range(segs)]])
        for li in range(lat):
            for i in range(segs):
                f = bm.faces.new((rings[li][i], rings[li][(i + 1) % segs], rings[li + 1][(i + 1) % segs], rings[li + 1][i]))
                for loop in f.loops:
                    k = 0.75 + 0.35 * (li / lat)
                    c = cap_col * k
                    loop[vcol] = (c.x, c.y, c.z, 1)
                    loop[uv_layer].uv = (1, 0)
        under_c = bm.verts.new(top + Vector((0, 0, -cr * 0.08)))
        for i in range(segs):
            f = bm.faces.new((under_c, rings[0][(i + 1) % segs], rings[0][i]))
            for loop in f.loops:
                loop[vcol] = (0.78, 0.7, 0.58, 1)
                loop[uv_layer].uv = (0, 1)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0001)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh_obj(f"mushrooms_{idx}", bm)
    shade_smooth(o)
    return o


# ------------------------------------------------------------------ PREVIEW RENDER
def preview_render(objs, imgs):
    scn = bpy.context.scene
    # display materials for the preview only
    rock_mat = bpy.data.materials.new("rock_preview")
    nt = rock_mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    ta = nt.nodes.new("ShaderNodeTexImage"); ta.image = imgs["albedo"]
    tn = nt.nodes.new("ShaderNodeTexImage"); tn.image = imgs["normal"]
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(ta.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Roughness"].default_value = 0.75
    vc_mat = bpy.data.materials.new("vc_preview")
    vnt = vc_mat.node_tree
    vb = vnt.nodes.get("Principled BSDF")
    attr = vnt.nodes.new("ShaderNodeAttribute"); attr.attribute_name = "Col"
    vnt.links.new(attr.outputs["Color"], vb.inputs["Base Color"])
    vb.inputs["Roughness"].default_value = 0.6
    wood = bpy.data.materials.new("wood_preview")
    wood.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (0.13, 0.09, 0.06, 1)

    placements = {
        "rock_0": (-2.2, 0.6, 0.3, 0.9), "rock_1": (-0.5, 1.4, 0.25, 0.7), "rock_2": (1.2, 1.2, 0.2, 0.6),
        "rock_3": (2.6, 0.5, 0.25, 0.8), "rock_4": (-1.3, -0.6, 0.15, 0.45), "rock_5": (0.4, -0.4, 0.12, 0.35),
        "log": (0.2, 2.8, 0.25, 0.8), "stump": (3.4, 2.4, 0.1, 1.0),
        "fern_0": (-3.4, 2.0, 0, 1.0), "fern_1": (-1.6, 2.6, 0, 0.9), "fern_2": (4.2, 0.9, 0, 0.8),
        "mushrooms_0": (1.8, -0.4, 0, 1.6), "mushrooms_1": (-2.6, -0.5, 0, 1.6),
    }
    clones = []
    for o in objs:
        if o.name not in placements:
            continue
        x, y, z, s = placements[o.name]
        c = o.copy(); c.data = o.data.copy(); link(c)
        c.location = (x, y, z); c.scale = (s, s, s)
        c.rotation_euler = (0, 0, random.uniform(0, 6.28))
        c.data.materials.clear()
        if o.name.startswith("rock"):
            c.data.materials.append(rock_mat)
        elif o.name in ("log", "stump"):
            c.data.materials.append(wood)
        else:
            c.data.materials.append(vc_mat)
        clones.append(c)
    for o in objs:
        o.hide_render = True
    bpy.ops.mesh.primitive_plane_add(size=30)
    ground = bpy.context.active_object
    gm = bpy.data.materials.new("ground"); ground.data.materials.append(gm)
    gm.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (0.09, 0.07, 0.05, 1)

    world = bpy.data.worlds.new("w"); scn.world = world
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.55, 0.62, 0.7, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.8
    sun = bpy.data.lights.new("sun", "SUN"); sun.energy = 3.0; sun.angle = math.radians(8)
    so = link(bpy.data.objects.new("sun", sun)); so.rotation_euler = (math.radians(50), math.radians(15), math.radians(-30))
    cam = bpy.data.cameras.new("cam"); cam.lens = 40
    co = link(bpy.data.objects.new("cam", cam)); scn.camera = co
    co.location = (0.6, -7.2, 3.4)
    co.rotation_euler = (math.radians(68), 0, 0)
    scn.render.resolution_x = 1280; scn.render.resolution_y = 640
    scn.cycles.samples = 64
    scn.cycles.use_denoising = True
    scn.render.filepath = PREVIEW
    scn.view_settings.view_transform = "AgX"
    bpy.ops.render.render(write_still=True)
    for c in clones + [ground, so, co]:
        bpy.data.objects.remove(c, do_unlink=True)
    for o in objs:
        o.hide_render = False


# ------------------------------------------------------------------ main
reset()
random.seed(1)
pairs = [make_rock(i) for i in range(6)]
print("rocks modeled", flush=True)
imgs = bake_rocks(pairs)
extra = [make_log(), make_stump()] + [make_fern(i) for i in range(3)] + [make_mushrooms(i) for i in range(2)]

objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
for o in objs:
    o.data.materials.clear()
    print(f"{o.name}: {len(o.data.polygons)} faces")

preview_render(objs, imgs)

# export geometry-only GLB (materials are authored in TSL at runtime)
select_only(*objs)
# the .glb is the source asset (kept out of public/, so it isn't deployed);
# run tools/glb2json.mjs to refresh the served public/models/forest_kit.json
kw = dict(filepath=os.path.join(os.path.dirname(__file__), "forest_kit.glb"), export_format="GLB", use_selection=True,
          export_apply=True, export_materials="NONE", export_yup=True)
try:
    bpy.ops.export_scene.gltf(**kw, export_vertex_color="ACTIVE")
except TypeError:
    bpy.ops.export_scene.gltf(**kw, export_colors=True)
print("exported", flush=True)
