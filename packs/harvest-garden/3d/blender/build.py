"""Models the hand-made parts of the 3D Harvest Garden and exports them as one GLB, plus the tree's
layout (where its leaves, blossom, fruit and lanterns hang) as src/tree.json.

Runs headless, with Blender as a Python module (no Blender window, no MCP). See ../README.md.

    python blender/build.py garden.glb src/tree.json

Plants, leaves, grass, bricks and stones are not here: the world grows those itself, each one
different (src/plants.js, src/ground.js). There are no image textures: the display's content security
policy blocks how three.js loads them from a GLB, so colour is painted on the vertices. Materials only
say what a surface is: matte, satin, metal, glass, glow, or a `tint_*` the world colours per gardener.
Z is up here and the garden's front is -Y; in the world Y is up and the front is +Z.
"""
import json
import math
import random
import sys

import bpy  # first: it is what makes bmesh and mathutils importable
import bmesh
from mathutils import Matrix, Vector, noise

OUT, TREE = sys.argv[-2], sys.argv[-1]
TAU = math.tau
rng = random.Random(11)
bpy.ops.wm.read_factory_settings(use_empty=True)
COL = bpy.context.scene.collection


# ------------------------------------------------------------------ helpers
def lin(c):
    """'#rrggbb' to the linear colour glTF wants."""
    v = [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v]


def mat(name):
    m = bpy.data.materials.get(name)
    if not m:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        # The exporter writes the painted colours only for a material that reads them.
        c = m.node_tree.nodes.new("ShaderNodeVertexColor")
        c.layer_name = "Col"
        m.node_tree.links.new(c.outputs["Color"], next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"])
    return m


def paint(me, color, vary=0.12, grain=6.0):
    """One colour over a mesh, with a hand-painted unevenness."""
    base = lin(color) if isinstance(color, str) else color
    a = me.color_attributes.get("Col") or me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    k0 = 1 + rng.uniform(-vary, vary) * 0.6
    seed = Vector((rng.random() * 50, rng.random() * 50, 0))
    for i, v in enumerate(me.vertices):
        k = k0 * (1 + vary * noise.noise(v.co * grain + seed))
        a.data[i].color = (*[min(1, x * k) for x in base], 1)
    me.color_attributes.active_color = a


def make(bm_or_me, color, kind="matte", loc=(0, 0, 0), rot=(0, 0, 0), name="o", vary=0.12, sharp=38):
    if isinstance(bm_or_me, bmesh.types.BMesh):
        me = bpy.data.meshes.new(name)
        bm_or_me.to_mesh(me)
        bm_or_me.free()
    else:
        me = bm_or_me
    me.materials.clear()
    me.materials.append(mat(kind))
    paint(me, color, vary)
    me.shade_smooth()
    if sharp:
        me.set_sharp_from_angle(angle=math.radians(sharp))
    o = bpy.data.objects.new(name, me)
    o.location, o.rotation_euler = loc, rot
    COL.objects.link(o)
    return o


def box(size, color, loc=(0, 0, 0), rot=(0, 0, 0), kind="matte", bevel=0.025, wobble=0.0, seg=1, **k):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if wobble:
        for v in bm.verts:
            v.co += Vector([rng.uniform(-wobble, wobble) for _ in range(3)])
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size) * 0.42), segments=seg, affect="EDGES", profile=0.5)
    return make(bm, color, kind, loc, rot, **k)


def lathe(profile, color, loc=(0, 0, 0), rot=(0, 0, 0), kind="matte", seg=20, squash=None, **k):
    """Spins (radius, height) points round Z. A radius of 0 closes the end."""
    vs, fs, rings = [], [], []
    for r, z in profile:
        if r <= 1e-6:
            rings.append([len(vs)])
            vs.append((0, 0, z))
        else:
            rings.append(list(range(len(vs), len(vs) + seg)))
            vs += [(r * math.cos(TAU * i / seg), r * math.sin(TAU * i / seg), z) for i in range(seg)]
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                fs.append((a[0], b[j], b[i]))
            elif len(b) == 1:
                fs.append((a[i], a[j], b[0]))
            else:
                fs.append((a[i], a[j], b[j], b[i]))
    me = bpy.data.meshes.new("l")
    me.from_pydata([squash(*v) for v in vs] if squash else vs, [], fs)
    bm = bmesh.new()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return make(bm, color, kind, loc, rot, **k)


def cyl(r, h, color, loc=(0, 0, 0), rot=(0, 0, 0), kind="matte", seg=16, c=0.02, top=None, **k):
    c = min(c, r * 0.4, h * 0.4)
    t = top if top is not None else r
    return lathe([(0, 0), (r - c, 0), (r, c), (t, h - c), (t - c, h), (0, h)], color, loc, rot, kind, seg, **k)


def ball(r, color, loc=(0, 0, 0), scale=(1, 1, 1), kind="matte", sub=3, rot=(0, 0, 0), lump=0.0, **k):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    if lump:
        s = Vector((rng.random() * 99, 0, 0))
        for v in bm.verts:
            v.co *= 1 + lump * noise.noise(v.co * (1.6 / r) + s)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    k.setdefault("sharp", 0)
    return make(bm, color, kind, loc, rot, **k)


def tube(points, r, color, loc=(0, 0, 0), rot=(0, 0, 0), kind="matte", seg=8, smooth=2, **k):
    """A round bar through points; r is one radius or one per point."""
    pts = [Vector(p) for p in points]
    rad = [r] * len(pts) if isinstance(r, (int, float)) else list(r)
    for _ in range(smooth):
        if len(pts) < 3:
            break
        np, nr = [pts[0]], [rad[0]]
        for a, b, ra, rb in zip(pts, pts[1:], rad, rad[1:]):
            np += [a.lerp(b, 0.25), a.lerp(b, 0.75)]
            nr += [ra * 0.75 + rb * 0.25, ra * 0.25 + rb * 0.75]
        pts, rad = np + [pts[-1]], nr + [rad[-1]]
    vs, fs = [], []
    side = None
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if side is None:
            side = d.orthogonal().normalized()
        side = (side - d * side.dot(d)).normalized()
        up = d.cross(side)
        vs += [tuple(p + (side * math.cos(TAU * j / seg) + up * math.sin(TAU * j / seg)) * rad[i]) for j in range(seg)]
    for i in range(len(pts) - 1):
        for j in range(seg):
            q = (j + 1) % seg
            fs.append((i * seg + j, i * seg + q, (i + 1) * seg + q, (i + 1) * seg + j))
    fs.append(tuple(reversed(range(seg))))
    fs.append(tuple(range(len(vs) - seg, len(vs))))
    me = bpy.data.meshes.new("t")
    me.from_pydata(vs, [], fs)
    return make(me, color, kind, loc, rot, **k)


def place(objs, loc=(0, 0, 0), rz=0.0, s=1.0, rx=0.0, ry=0.0):
    m = Matrix.Translation(loc) @ Matrix.Rotation(rz, 4, "Z") @ Matrix.Rotation(ry, 4, "Y") @ Matrix.Rotation(rx, 4, "X") @ Matrix.Scale(s, 4)
    bpy.context.view_layer.update()
    for o in objs:
        o.matrix_world = m @ o.matrix_world
    return objs


def join(objs, name):
    """One node of the GLB. Its pivot is the origin. Quantizing moves mesh nodes about, so an empty holds it."""
    bpy.context.view_layer.update()
    names, bm = [], bmesh.new()
    for o in objs:
        me = o.data.copy()
        me.transform(o.matrix_world)
        if o.matrix_world.determinant() < 0:
            me.flip_normals()
        remap = []
        for ms in me.materials:
            if ms.name not in names:
                names.append(ms.name)
            remap.append(names.index(ms.name))
        for p in me.polygons:
            p.material_index = remap[p.material_index]
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for n in names:
        me.materials.append(mat(n))
    me.color_attributes.active_color = me.color_attributes["Col"]
    pivot = bpy.data.objects.new(name, None)
    o = bpy.data.objects.new(name + "_mesh", me)
    o.parent = pivot
    COL.objects.link(pivot)
    COL.objects.link(o)
    for x in objs:
        bpy.data.objects.remove(x, do_unlink=True)
    return pivot


def modified(o, *mods):
    """Applies modifiers: (type, {settings}) each."""
    for t, kw in mods:
        m = o.modifiers.new(t, t)
        for k, v in kw.items():
            setattr(m, k, v)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    o.modifiers.clear()
    o.data = me
    return o


WOOD, WOODDARK, WOODPALE = "#8a5f3a", "#5b3c25", "#b58a5a"
IRON, BRASS = "#3a3d42", "#c79545"


# ------------------------------------------------------------------ the old tree
def tree():
    """Grown limb by limb, melted together, then given bark. Returns where things hang on it."""
    limbs = []   # (points, radii)
    tips = []    # (point, direction, bough number)
    r = random.Random(5)

    def grow(p, d, rad, length, level, bough):
        pts, rs = [p.copy()], [rad]
        n = 5 if level < 2 else 4
        end = rad * (0.62 if level < 3 else 0.35)
        for i in range(1, n + 1):
            d = (d + Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-0.6, 0.9))) * (0.2 if level < 2 else 0.3)).normalized()
            # Old limbs reach out, sag, then turn up at the end.
            d = (d + Vector((0, 0, 0.1 if i > n / 2 else -0.03))).normalized()
            p = p + d * (length / n)
            pts.append(p.copy())
            rs.append(rad + (end - rad) * i / n)
            if level >= 2 and i >= 2:
                tips.append((p.copy(), d.copy(), bough))
        limbs.append((pts, rs))
        if level == 3:
            return
        kids = {0: 0, 1: 3, 2: 3}[level]
        for k in range(kids):
            a = TAU * (k + r.random() * 0.6) / kids
            side = d.orthogonal().normalized()
            q = Matrix.Rotation(a, 3, d) @ side
            spread = r.uniform(0.55, 0.95)
            nd = (d * (1 - spread * 0.45) + q * spread + Vector((0, 0, 0.12))).normalized()
            grow(pts[-1 - (k % 2)], nd, end * r.uniform(0.62, 0.8), length * r.uniform(0.58, 0.8), level + 1, bough if level > 1 else len(boughs_seen(bough, k)))

    seen = {}

    def boughs_seen(bough, k):
        seen[(bough, k)] = True
        return range(list(seen).index((bough, k)))

    # The trunk leans one way and corrects itself.
    trunk = [Vector(p) for p in ((0, 0, -0.35), (0.02, 0.0, 0.3), (-0.12, 0.05, 1.0), (-0.2, 0.02, 1.7), (-0.05, -0.05, 2.35), (0.08, 0, 2.9))]
    limbs.append((trunk, [0.86, 0.7, 0.56, 0.5, 0.52, 0.42]))
    heads = [((-0.1, 0, 2.1), (-1.0, -0.25, 0.42), 0.34, 2.2), ((0.0, 0, 2.35), (0.95, -0.35, 0.5), 0.33, 2.1), ((0.05, 0, 2.75), (0.3, 0.85, 0.75), 0.3, 1.8),
             ((0.05, 0, 2.8), (-0.45, 0.55, 1.1), 0.3, 1.9), ((0.08, 0, 2.85), (0.45, -0.3, 1.3), 0.31, 1.9), ((-0.05, -0.05, 2.5), (-0.15, -1.0, 0.62), 0.26, 1.7)]
    for i, (p, d, rad, ln) in enumerate(heads):
        grow(Vector(p), Vector(d).normalized(), rad, ln, 1, i)
    for i in range(8):   # roots
        a = TAU * (i + r.uniform(-0.25, 0.25)) / 8
        ln = r.uniform(1.0, 1.75)
        pts = [Vector((math.cos(a) * 0.35, math.sin(a) * 0.35, 0.55))]
        for k in range(1, 6):
            a += r.uniform(-0.22, 0.22)
            pts.append(Vector((math.cos(a) * (0.42 + ln * k / 5), math.sin(a) * (0.42 + ln * k / 5), 0.34 - 0.13 * k + (0.05 if k == 3 else 0))))
        limbs.append((pts, [0.34, 0.29, 0.23, 0.17, 0.12, 0.05]))

    thick = [tube(p, rr, WOOD, seg=10, smooth=2) for p, rr in limbs if rr[0] > 0.13]
    twigs = [tube(p, [max(0.022, x) for x in rr], "#5f4632", seg=5, smooth=1) for p, rr in limbs if rr[0] <= 0.13]
    # A hollow, with a rim: something lives there.
    body = join(thick, "tmp").children[0]
    body.parent = None
    modified(body, ("REMESH", {"mode": "VOXEL", "voxel_size": 0.05}), ("SMOOTH", {"factor": 0.6, "iterations": 7}))
    me = body.data
    me.materials.clear()
    me.materials.append(mat("matte"))
    normals = [v.normal.copy() for v in me.vertices]
    col = me.color_attributes.get("Col") or me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    dark, light, moss = lin("#33251b"), lin("#927457"), lin("#6f7d35")
    for i, v in enumerate(me.vertices):
        c = v.co
        # Furrows that wander up the trunk, finer on the limbs.
        q = Vector((c.x * 3.6 + noise.noise(c * 0.9) * 1.4, c.y * 3.6 + noise.noise(c * 0.9 + Vector((9, 0, 0))) * 1.4, c.z * 0.75))
        f = 1 - abs(noise.noise(q * 1.7)) * 2.4
        fine = noise.noise(Vector((c.x * 14, c.y * 14, c.z * 4)))
        away = max(0.0, 1 - math.hypot(c.x, c.y) / 2.2)
        v.co = c - normals[i] * (max(0, f) ** 2 * (0.075 * away + 0.012) - fine * 0.012)
        k = min(1, max(0, 1 - max(0, f) ** 1.5 + fine * 0.35))
        m = max(0, min(1, (noise.noise(c * 1.3) + 0.25) * 1.6)) * max(0, min(1, (1.3 - c.z) / 1.1 + max(0, normals[i].z) * 0.7)) * 0.8
        rgb = [d + (l - d) * k for d, l in zip(dark, light)]
        col.data[i].color = (*[a + (b - a) * m for a, b in zip(rgb, moss)], 1)
    modified(body, ("DECIMATE", {"ratio": min(1, 15000 / max(1, len(me.polygons) * 2))}))
    body.data.shade_smooth()
    for ch in [o for o in bpy.data.objects if o.name.startswith("tmp") and o.type == "EMPTY"]:
        bpy.data.objects.remove(ch)
    join([body, *twigs], "tree")

    # Leaves all along the outer twigs, turned to the light.
    centre = Vector((0, 0, 4.3))
    leaves, fruit = [], []
    for p, d, b in tips:
        for _ in range(3):
            q = p + Vector((r.gauss(0, 0.26), r.gauss(0, 0.26), r.gauss(0.04, 0.2)))
            n = ((q - centre).normalized() + Vector((r.uniform(-0.5, 0.5), r.uniform(-0.5, 0.5), 0.45))).normalized()
            leaves.append([round(x, 3) for x in (q.x, q.z, -q.y, n.x, n.z, -n.y)] + [b])
    r.shuffle(leaves)
    low = sorted((t for t in tips), key=lambda t: t[0].z)
    picked = []
    for p, d, b in sorted(tips, key=lambda t: r.random()):
        q = p + Vector((0, 0, -0.12))
        if all((q - o).length > 0.42 for o in picked) and len(picked) < 64:
            picked.append(q)
            fruit.append([round(x, 3) for x in (q.x, q.z, -q.y)] + [b])
    lamps = []
    for p, d, b in low:
        # Lanterns: at the front, under the low boughs, apart from each other.
        if p.y < 0.6 and p.z < 3.9 and all(math.hypot(p.x - o[0], p.y + o[2]) > 1.1 for o in lamps) and len(lamps) < 7:
            lamps.append([round(x, 3) for x in (p.x, p.z, -p.y)] + [b])
    zs = [t[0].z for t in tips]
    print("tree:", len(leaves), "leaf sprays", len(fruit), "fruit", len(lamps), "lamps", "boughs", 1 + max(t[2] for t in tips), "z", min(zs), max(zs), "x", min(t[0].x for t in tips), max(t[0].x for t in tips))
    json.dump({"leaves": leaves, "fruit": fruit, "lamps": lamps, "boughs": 1 + max(t[2] for t in tips)}, open(TREE, "w"), separators=(",", ":"))


# ------------------------------------------------------------------ the gardeners: jointed like an artist's figure
def gardener():
    S, P, A, T, B, H, HA, BA = "tint_skin", "tint_shirt", "tint_apron", "tint_trousers", "satin", "tint_hat", "tint_hair", "tint_band"
    W = "#ffffff"
    sm = dict(sharp=0, vary=0.05)
    # Everything hangs from the hips (0.44 up when standing). Front is -Y.
    pear = lambda x, y, z: (x, y * 0.82 - 0.02 * math.sin(z * 7), z)
    torso = [lathe([(0, -0.09), (0.12, -0.085), (0.185, -0.03), (0.205, 0.05), (0.19, 0.15), (0.155, 0.26), (0.12, 0.33), (0.06, 0.365), (0, 0.37)], W, kind=P, seg=22, squash=pear, **sm),
             lathe([(0, -0.1), (0.13, -0.095), (0.193, -0.03), (0.2, 0.0), (0.196, 0.02), (0, 0.021)], W, kind=T, seg=22, squash=pear, **sm)]
    # The apron: a bib and skirt a hair outside the shirt, front half only.
    vs, fs = [], []
    rows = [(-0.2, 0.225, 1.15), (-0.1, 0.222, 1.2), (0.0, 0.222, 1.25), (0.05, 0.217, 1.2), (0.13, 0.208, 0.85), (0.24, 0.176, 0.72), (0.275, 0.162, 0.66)]
    for z, rr, half in rows:
        for i in range(11):
            a = -math.pi / 2 + half * (i / 5 - 1)
            x, y, zz = pear(rr * math.cos(a), rr * math.sin(a), z)
            vs.append((x, y, z))
    for j in range(len(rows) - 1):
        for i in range(10):
            fs.append((j * 11 + i, j * 11 + i + 1, (j + 1) * 11 + i + 1, (j + 1) * 11 + i))
    me = bpy.data.meshes.new("apron")
    me.from_pydata(vs, [], fs)
    ap = make(me, W, A, **sm)
    modified(ap, ("SOLIDIFY", {"thickness": 0.014, "offset": 1.0}))
    torso.append(ap)
    torso.append(box((0.16, 0.02, 0.085), W, (0, -0.196, 0.0), kind=A, bevel=0.01, vary=0.05))
    for s in (-1, 1):   # straps
        torso.append(tube([(0.07 * s, -0.14, 0.27), (0.1 * s, -0.08, 0.345), (0.09 * s, 0.03, 0.345), (0.04 * s, 0.13, 0.22)], 0.014, W, kind=A, seg=6, **sm))
    torso.append(cyl(0.055, 0.08, W, (0, 0, 0.33), kind=S, seg=12, **sm))
    torso.append(lathe([(0.055, 0.35), (0.085, 0.34), (0.095, 0.365), (0.075, 0.39), (0.055, 0.385)], W, kind=BA, seg=14, **sm))   # a scarf in the job's colour
    join(torso, "g_torso")

    # The head hangs from the neck.
    head = [ball(0.175, W, (0, 0, 0.155), (1, 0.95, 0.98), S, 3, **sm), ball(0.036, W, (0, -0.176, 0.135), (1, 1, 0.9), S, 2, **sm)]
    for s in (-1, 1):
        head.append(ball(0.036, W, (0.172 * s, 0.0, 0.15), (0.6, 1, 1.15), S, 2, **sm))
        head.append(ball(0.034, "#e07a6a", (0.094 * s, -0.137, 0.108), (1, 0.35, 0.75), "matte", 2, rot=(0, 0, 0.55 * s), **sm))
    head.append(tube([(-0.034, -0.164, 0.082), (0, -0.17, 0.07), (0.034, -0.164, 0.082)], 0.0065, "#7d3b2c", seg=5, **sm))
    join(head, "g_head")
    join([ball(0.0205, "#1c1714", (0.062 * s, -0.158, 0), (1, 0.55, 1.3), "satin", 2, **sm) for s in (-1, 1)], "g_eyes")

    # The straw hat, turned up a little at the edge; the band wears the colour of the job.
    wav = lambda x, y, z: (x, y, z + (0.018 * math.sin(math.atan2(y, x) * 3 + 0.6) * (math.hypot(x, y) / 0.3) ** 2 if math.hypot(x, y) > 0.17 else 0))
    hat = [lathe([(0.165, 0.0), (0.24, -0.012), (0.315, -0.004), (0.325, 0.008), (0.31, 0.012), (0.24, 0.006), (0.172, 0.02), (0.166, 0.075), (0.15, 0.125), (0.1, 0.15), (0, 0.154)], W, kind=H, seg=30, squash=wav, sharp=0, vary=0.16),
           lathe([(0.174, 0.012), (0.18, 0.018), (0.176, 0.056), (0.168, 0.06)], W, kind=BA, seg=30, **sm)]
    for k in range(4):   # plaited rings
        rr = 0.2 + 0.034 * k
        hat.append(lathe([(rr, 0.004), (rr + 0.012, 0.015), (rr + 0.024, 0.004)], "#e9dcb8", kind=H, seg=30, squash=wav, sharp=0, vary=0.2))
    join(hat, "g_hat")
    join([ball(0.03, "#f4e9dc", (0, 0, 0), (1, 1, 0.4), "matte", 1), *[ball(0.026, W, (0.042 * math.cos(a), 0.042 * math.sin(a), 0), (1, 1, 0.35), BA, 1) for a in [TAU * i / 5 for i in range(5)]]], "g_hatflower")

    # Hair: a cap of it, then what makes each head its own.
    def cap(extra, name):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=0.187)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < -0.062 and v.co.z < 0.075 or v.co.z < -0.075], context="VERTS")
        o = make(bm, W, HA, (0, 0.004, 0.16), sharp=0, vary=0.2)
        modified(o, ("SOLIDIFY", {"thickness": 0.02, "offset": -1}))
        join([o, *extra], name)
    cap([], "g_hair_short")
    cap([ball(0.075, W, (0, 0.2, 0.17), kind=HA, sub=2, lump=0.15, sharp=0)], "g_hair_bun")
    braids = []
    for s in (-1, 1):
        for k in range(5):
            braids.append(ball(0.042 - k * 0.004, W, (0.165 * s + 0.012 * s * k, 0.0 - 0.01 * k, 0.06 - 0.052 * k), (1, 1, 0.85), HA, 1, sharp=0))
        braids.append(ball(0.022, W, (0.23 * s, -0.05, -0.19), kind=BA, sub=1))
    cap(braids, "g_hair_braids")
    cap([ball(0.07, W, (0.1 * math.cos(a), 0.1 + 0.07 * math.sin(a), 0.06), kind=HA, sub=2, lump=0.3, sharp=0) for a in (0, 1.2, 2, math.pi)], "g_hair_curly")
    beard = [ball(0.105, W, (0, -0.1, 0.03), (1.05, 0.62, 1.05), HA, 3, lump=0.3, sharp=0, vary=0.25)]
    beard += [ball(0.036, W, (0.036 * s, -0.176, 0.098), (1.25, 0.6, 0.55), HA, 2, rot=(0, 0.35 * s, 0), sharp=0, vary=0.2) for s in (-1, 1)]
    join(beard, "g_beard")
    glasses = []
    for s in (-1, 1):
        ring = [(0.066 * s + 0.044 * math.cos(a), -0.186, 0.16 + 0.044 * math.sin(a)) for a in [TAU * i / 14 for i in range(15)]]
        glasses += [tube(ring, 0.0055, BRASS, kind="metal", seg=5, smooth=0), tube([(0.11 * s, -0.182, 0.165), (0.18 * s, -0.02, 0.175)], 0.0045, BRASS, kind="metal", seg=4, smooth=0)]
    glasses.append(tube([(-0.024, -0.188, 0.166), (0, -0.194, 0.172), (0.024, -0.188, 0.166)], 0.005, BRASS, kind="metal", seg=4, smooth=0))
    join(glasses, "g_glasses")

    # Limbs hang down -Z from the joint; both links are 0.21 long, so the world can solve them.
    join([ball(0.066, W, (0, 0, 0), kind=P, sub=2, **sm), lathe([(0, 0.02), (0.06, 0.0), (0.056, -0.1), (0.052, -0.21), (0, -0.23)], W, kind=P, seg=12, **sm)], "g_uparm")
    fore = [ball(0.052, W, (0, 0, 0), kind=P, sub=2, **sm), lathe([(0, 0.0), (0.051, 0.0), (0.05, -0.06), (0.056, -0.085), (0.056, -0.105), (0.04, -0.11), (0, -0.11)], W, kind=P, seg=12, **sm),
            cyl(0.034, 0.1, W, (0, 0, -0.19), kind=S, seg=10, **sm), ball(0.05, "#b98d52", (0, 0, -0.225), (0.95, 0.85, 1.1), "tint_glove", 2, **sm), ball(0.021, "#b98d52", (0.0, -0.046, -0.205), (1, 1, 1.4), "tint_glove", 1, **sm)]
    join(fore, "g_forearm")
    join([ball(0.088, W, (0, 0, 0), kind=T, sub=2, **sm), lathe([(0, 0.03), (0.084, 0.0), (0.078, -0.1), (0.066, -0.21), (0, -0.23)], W, kind=T, seg=12, **sm)], "g_thigh")
    boot = lambda x, y, z: (x, y * 1.0, z)
    shin = [ball(0.066, W, (0, 0, 0), kind=T, sub=2, **sm), lathe([(0, 0), (0.065, 0), (0.062, -0.08), (0, -0.081)], W, kind=T, seg=12, **sm),
            lathe([(0.055, -0.065), (0.076, -0.062), (0.079, -0.08), (0.066, -0.1), (0.064, -0.19), (0, -0.2)], W, kind="tint_boot", seg=14, **sm),
            ball(0.07, W, (0, -0.045, -0.187), (0.98, 1.5, 0.66), "tint_boot", 2, **sm), box((0.125, 0.225, 0.026), "#2d2520", (0, -0.042, -0.22), bevel=0.012, vary=0.05)]
    join(shin, "g_shin")


def tools():
    """Each with the hand at the origin and the working end down -Z."""
    m = dict(kind="metal", vary=0.08)
    blade = lambda x, y, z: (x * 1.0, y * 0.22 - 0.035 * math.cos(x * 9), z)
    join([cyl(0.016, 0.66, WOODPALE, (0, 0, -0.42), seg=8), tube([(-0.06, 0, 0.3), (-0.045, 0, 0.255), (0, 0, 0.23), (0.045, 0, 0.255), (0.06, 0, 0.3), (-0.06, 0, 0.3)], 0.012, WOODDARK, seg=6, smooth=0),
          lathe([(0.02, -0.38), (0.095, -0.45), (0.098, -0.6), (0.06, -0.69), (0, -0.73), (0.05, -0.68), (0.085, -0.6), (0.082, -0.46)], "#aab2ba", squash=blade, seg=16, **m)], "t_spade")
    join([cyl(0.02, 0.13, "#a4452f", (0, 0, -0.06), seg=10, kind="satin"), cyl(0.008, 0.08, "#aab2ba", (0, 0, -0.13), seg=6, **m),
          lathe([(0.012, -0.12), (0.04, -0.16), (0.036, -0.24), (0, -0.29), (0.03, -0.23), (0.032, -0.165)], "#aab2ba", squash=lambda x, y, z: (x, y * 0.3 - 0.012, z), seg=12, **m)], "t_trowel")
    join([cyl(0.015, 0.98, WOODPALE, (0, 0, -0.62), seg=8), tube([(0, 0, -0.6), (0, -0.03, -0.66), (0, -0.075, -0.68)], 0.01, IRON, seg=6, **m), box((0.17, 0.012, 0.1), "#aab2ba", (0, -0.085, -0.72), (0.25, 0, 0), bevel=0.004, **m)], "t_hoe")
    can = "#5f8f86"
    join([lathe([(0, -0.27), (0.1, -0.27), (0.108, -0.26), (0.1, -0.12), (0.096, -0.09), (0.085, -0.088), (0.085, -0.1), (0, -0.1)], can, kind="satin", seg=20),
          tube([(0, 0.1, -0.13), (0, 0.13, -0.05), (0, 0.06, 0.0), (0, -0.05, 0.0), (0, -0.095, -0.1)], 0.011, can, kind="satin", seg=7),
          tube([(0, -0.09, -0.23), (0, -0.17, -0.18), (0, -0.27, -0.06)], [0.024, 0.018, 0.013], can, kind="satin", seg=8, smooth=1),
          lathe([(0.012, 0), (0.042, 0.04), (0.04, 0.05), (0, 0.056)], BRASS, (0, -0.265, -0.065), (0.95, 0, 0), seg=14, **m), lathe([(0.1, -0.2), (0.105, -0.195), (0.1, -0.19)], BRASS, seg=20, **m)], "t_can")
    ring = [(0.062 * math.cos(a), 0, 0.13 + 0.062 * math.sin(a)) for a in [TAU * i / 18 for i in range(19)]]
    join([cyl(0.012, 0.09, WOODDARK, (0, 0, -0.02), seg=8), tube(ring, 0.008, BRASS, seg=6, smooth=0, **m), lathe([(0, -0.003), (0.058, -0.002), (0.058, 0.002), (0, 0.003)], "#ffffff", (0, 0, 0.13), (math.pi / 2, 0, 0), kind="glass", seg=18)], "t_lens")
    join([box((0.12, 0.012, 0.16), "#f0e3c4", (0, 0, 0.05), bevel=0.004), box((0.124, 0.016, 0.035), "#c65a3a", (0, 0, 0.11), bevel=0.004), ball(0.03, "#5c9a4a", (0, -0.008, 0.035), (1, 0.25, 1.2), sub=1), ball(0.018, "#f2c14e", (0, -0.012, 0.062), (1, 0.3, 1), sub=1)], "t_packet")
    b = basket(0.17, 0.15)
    join(place(b, (0, 0, -0.34)) + [tube([(-0.16, 0, -0.2), (-0.13, 0, -0.03), (0, 0, 0.02), (0.13, 0, -0.03), (0.16, 0, -0.2)], 0.012, WOODDARK, seg=6)], "t_basket")


def basket(r, h, rows=6, posts=14):
    """Woven for real: rounds of wicker that go in and out of the stakes."""
    out = []
    for k in range(rows):
        rr = r * (0.8 + 0.2 * k / (rows - 1))
        z = h * (k + 0.5) / rows
        n = posts * 2
        pts = [((rr + 0.055 * r * (1 if (i + k) % 2 else -1)) * math.cos(TAU * i / n), (rr + 0.055 * r * (1 if (i + k) % 2 else -1)) * math.sin(TAU * i / n), z) for i in range(n + 1)]
        out.append(tube(pts, h / rows * 0.55, rng.choice(["#b98a4e", "#a87a42", "#c79a5e"]), seg=5, smooth=0, sharp=0))
    for i in range(posts):
        a = TAU * i / posts
        out.append(tube([(r * 0.8 * math.cos(a), r * 0.8 * math.sin(a), 0), (r * math.cos(a), r * math.sin(a), h * 1.03)], r * 0.045, "#8f6636", seg=4, smooth=0))
    n = posts * 3
    out.append(tube([((r * 1.02) * math.cos(TAU * i / n), (r * 1.02) * math.sin(TAU * i / n), h * 1.02 + 0.012 * r * math.sin(i * 2.1)) for i in range(n + 1)], r * 0.075, "#9a6f3c", seg=6, smooth=0, sharp=0))
    out.append(cyl(r * 0.8, 0.02, "#6e4f2b", (0, 0, 0.0), seg=16))
    return out


# ------------------------------------------------------------------ furniture of the garden
def furniture():
    # The bench: slats, a curved back, somewhere to rest.
    o = []
    for i in range(4):
        o.append(box((2.3, 0.105, 0.045), "#6f8f86", (0, -0.17 + i * 0.12, 0.4 + rng.uniform(-0.004, 0.004)), (0, 0, rng.uniform(-0.006, 0.006)), bevel=0.012, kind="satin"))
    for i in range(3):
        o.append(box((2.3, 0.035, 0.09), "#6f8f86", (0, 0.27 + i * 0.018, 0.56 + i * 0.13), (-0.14, 0, rng.uniform(-0.006, 0.006)), bevel=0.012, kind="satin"))
    for x in (-1.02, 0, 1.02):
        o += [tube([(x, -0.2, 0), (x, -0.16, 0.2), (x, -0.2, 0.38)], 0.03, IRON, seg=6, kind="satin"), tube([(x, 0.24, 0), (x, 0.2, 0.36), (x, 0.32, 0.92)], 0.03, IRON, seg=6, kind="satin"), box((0.04, 0.5, 0.04), IRON, (x, 0, 0.36), kind="satin", bevel=0.01)]
    for x in (-1.12, 1.12):
        o.append(tube([(x, -0.22, 0.38), (x, -0.24, 0.6), (x, -0.1, 0.65), (x, 0.28, 0.63)], 0.026, IRON, seg=6, kind="satin"))
    join(o, "bench")

    # The harvest cart: a tub of planks between two big wheels.
    o = []
    for i in range(6):
        o.append(box((1.7, 0.135, 0.05), WOOD, (0, -0.36 + i * 0.144, 0.5), bevel=0.014, wobble=0.004))
    for s in (-1, 1):
        for k in range(3):
            o.append(box((1.74, 0.04, 0.13), rng.choice([WOOD, "#94683f", "#7f5633"]), (0, s * (0.44 + k * 0.025), 0.59 + k * 0.142), (s * -0.17, 0, rng.uniform(-0.008, 0.008)), bevel=0.012))
        for k in range(3):
            o.append(box((0.04, 0.88 + k * 0.05, 0.13), rng.choice([WOOD, "#94683f"]), (s * 0.86, 0, 0.59 + k * 0.142), (0, 0, rng.uniform(-0.01, 0.01)), bevel=0.012))
        for x in (-0.84, 0, 0.84):
            o.append(box((0.06, 0.05, 0.5), WOODDARK, (x, s * 0.5, 0.68), (s * -0.17, 0, 0), bevel=0.012))
        o.append(tube([(0.6, s * 0.3, 0.46), (1.2, s * 0.3, 0.5), (1.75, s * 0.24, 0.62)], [0.04, 0.035, 0.03], WOODDARK, seg=8))
    o.append(tube([(1.7, -0.27, 0.6), (1.7, 0.27, 0.6)], 0.028, WOODPALE, seg=8, smooth=0))
    o.append(tube([(-0.15, -0.72, 0.42), (-0.15, 0.72, 0.42)], 0.045, IRON, seg=8, smooth=0, kind="satin"))
    o.append(box((0.06, 0.06, 0.44), WOODDARK, (0.8, 0, 0.24)))
    join(o, "cart")
    o = [lathe([(0.36, -0.035), (0.42, -0.035), (0.42, 0.035), (0.36, 0.035), (0.36, -0.035)], "#a8683a", seg=36), lathe([(0.42, -0.04), (0.435, -0.036), (0.435, 0.036), (0.42, 0.04)], IRON, seg=36, kind="metal"), cyl(0.075, 0.16, WOODDARK, (0, 0, -0.08), seg=12)]
    for i in range(10):
        a = TAU * i / 10
        o.append(tube([(0.05 * math.cos(a), 0.05 * math.sin(a), 0), (0.37 * math.cos(a), 0.37 * math.sin(a), 0)], [0.026, 0.02], WOODPALE, seg=6, smooth=0))
    join(place(o, rx=math.pi / 2), "cart_wheel")

    # The potting shed: boards, a crooked roof of shingles, a round window.
    o = []
    w, d, h = 2.5, 1.7, 1.75
    for i in range(14):
        x = -w / 2 + (i + 0.5) * w / 14
        if not (3 <= i <= 6):
            o.append(box((w / 14 - 0.012, 0.05, h + rng.uniform(-0.02, 0.02)), rng.choice(["#8fa79a", "#88a093", "#97aea2"]), (x, -d / 2, h / 2), (0, rng.uniform(-0.006, 0.006), 0), bevel=0.01))
        else:
            o.append(box((w / 14 - 0.012, 0.05, 0.3), "#8fa79a", (x, -d / 2, h - 0.15), bevel=0.01))
    for s in (-1, 1):
        for i in range(9):
            y = -d / 2 + (i + 0.5) * d / 9
            o.append(box((0.05, d / 9 - 0.012, h + 0.62 * (1 - abs(2 * (i + 0.5) / 9 - 1))), rng.choice(["#8fa79a", "#88a093", "#97aea2"]), (s * w / 2, y, h / 2 + 0.31 * (1 - abs(2 * (i + 0.5) / 9 - 1))), bevel=0.01))
        for y in (-d / 2, d / 2):
            o.append(box((0.1, 0.1, h + 0.04), "#e8e0cc", (s * w / 2, y, h / 2), bevel=0.015))
    o.append(box((w, 0.05, h), "#6d8278", (0, d / 2, h / 2)))
    door = [box((0.155, 0.05, 1.36), rng.choice(["#c9793f", "#c07038", "#d08247"]), (-0.235 + i * 0.158, 0, 0.7), bevel=0.012) for i in range(4)]
    door += [box((0.62, 0.03, 0.09), "#a85f2e", (0, -0.035, z), bevel=0.01) for z in (0.3, 1.1)] + [box((0.95, 0.03, 0.08), "#a85f2e", (0, -0.035, 0.7), (0, -0.98, 0), bevel=0.01), ball(0.03, BRASS, (0.24, -0.055, 0.72), kind="metal", sub=2)]
    place(door, (-w / 2 + 5 * w / 14, -d / 2 - 0.01, 0.02))
    o += door
    for sx in (-1, 1):
        o.append(box((0.07, 0.07, 1.46), "#e8e0cc", (-w / 2 + 5 * w / 14 + sx * 0.36, -d / 2 - 0.02, 0.73), bevel=0.012))
    o.append(box((0.86, 0.08, 0.08), "#e8e0cc", (-w / 2 + 5 * w / 14, -d / 2 - 0.02, 1.46), bevel=0.012))
    o += place([lathe([(0.25, 0), (0.33, 0), (0.33, 0.07), (0.25, 0.07), (0.25, 0)], "#e8e0cc", seg=28), cyl(0.26, 0.02, "#ffd89a", kind="glow", seg=24), box((0.5, 0.03, 0.05), "#e8e0cc", (0, 0, 0.04), bevel=0.008), box((0.03, 0.5, 0.05), "#e8e0cc", (0, 0, 0.04), bevel=0.008)], (0.62, -d / 2 - 0.02, 1.1), rx=math.pi / 2)
    o.append(box((0.8, 0.22, 0.05), WOOD, (0.62, -d / 2 - 0.12, 0.66), bevel=0.012))   # sill, with pots
    for i in range(3):
        o += place(pot(0.09, "#c4683f", plant=True), (0.36 + i * 0.26, -d / 2 - 0.13, 0.685), s=1)
    pitch = math.atan2(0.72, d / 2 + 0.2)
    for s in (-1, 1):
        for row in range(7):
            n = 15
            for i in range(n):
                t = (row + 0.35) / 7
                y, z = s * (d / 2 + 0.22) * (1 - t), h + 0.0 + 0.74 * t + 0.035
                x = -w / 2 - 0.16 + (i + 0.5 + (0.5 if row % 2 else 0)) * (w + 0.32) / n
                if x > w / 2 + 0.18:
                    continue
                o.append(box(((w + 0.3) / n - 0.01, 0.23, 0.028), rng.choice(["#8a4a3a", "#7d4335", "#98543f", "#6f4a3f", "#85604a"]), (x, y, z), (s * pitch + s * 0.07 + rng.uniform(-0.03, 0.03), rng.uniform(-0.02, 0.02), rng.uniform(-0.05, 0.05)), bevel=0.008))
    o.append(tube([(-w / 2 - 0.18, 0, h + 0.8), (0, 0, h + 0.785), (w / 2 + 0.18, 0, h + 0.8)], 0.05, "#6b3a2f", seg=8))
    o += [cyl(0.085, 0.5, "#4a4d52", (0.75, 0.28, h + 0.5), seg=12, kind="satin"), lathe([(0.02, 0.62), (0.15, 0.54), (0.15, 0.525), (0, 0.6)], "#4a4d52", (0.75, 0.28, h + 0.45), seg=14, kind="satin")]
    # A rail of tools on the side that faces the tree.
    for i, c in enumerate(["#a4452f", WOODPALE, "#5f8f86", WOODPALE]):
        o += [cyl(0.014, 0.8, c, (w / 2 + 0.06, -0.5 + i * 0.27, 0.45), seg=6), box((0.02, 0.12, 0.16), "#9aa2aa", (w / 2 + 0.06, -0.5 + i * 0.27, 0.38), bevel=0.005, kind="metal")]
    o.append(box((0.03, 1.2, 0.06), WOODDARK, (w / 2 + 0.05, -0.1, 1.2), bevel=0.01))
    join(o, "shed")

    # The gate: stone piers with balls on, an arch of iron, and two leaves that swing.
    o = []
    for s in (-1, 1):
        for k in range(9):
            o.append(box((0.5 + rng.uniform(-0.02, 0.02), 0.5 + rng.uniform(-0.02, 0.02), 0.262), rng.choice(["#b3a48d", "#a89a84", "#bcae98"]), (s * 1.18, 0, 0.13 + k * 0.268), (0, 0, rng.uniform(-0.03, 0.03)), bevel=0.03, wobble=0.012))
        o += [box((0.66, 0.66, 0.1), "#c5b8a2", (s * 1.18, 0, 2.46), bevel=0.03), lathe([(0, 0), (0.12, 0), (0.08, 0.06), (0.1, 0.09), (0.19, 0.19), (0.2, 0.27), (0.16, 0.38), (0.07, 0.45), (0, 0.46)], "#c5b8a2", (s * 1.18, 0, 2.5), seg=18, sharp=0)]
    for r0 in (0.98, 1.16):
        o.append(tube([(r0 * math.cos(a), 0, 2.42 + 0.62 * r0 * math.sin(a)) for a in [math.pi * i / 16 for i in range(17)]], 0.024, IRON, seg=6, smooth=0, kind="satin"))
    for i in range(1, 12):
        a = math.pi * i / 12
        o.append(tube([(0.98 * math.cos(a), 0, 2.42 + 0.608 * math.sin(a)), (1.16 * math.cos(a), 0, 2.42 + 0.72 * math.sin(a))], 0.014, IRON, seg=5, smooth=0, kind="satin"))
    join(o, "gate")
    for s, n in ((1, "gate_l"), (-1, "gate_r")):   # hinge at the origin, leaf along +X or -X
        o = [box((0.05, 0.05, 1.75), "#45604f", (s * 0.03, 0, 0.95), kind="satin", bevel=0.01), box((0.05, 0.05, 1.95), "#45604f", (s * 0.86, 0, 1.03), kind="satin", bevel=0.01)]
        o += [box((0.84, 0.045, 0.07), "#45604f", (s * 0.44, 0, z), kind="satin", bevel=0.01) for z in (0.25, 1.05)]
        o.append(tube([(s * 0.03, 0, 1.75), (s * 0.4, 0, 1.78), (s * 0.86, 0, 2.02)], 0.03, "#45604f", seg=6, kind="satin"))
        for i in range(6):
            x = 0.14 + i * 0.125
            o.append(cyl(0.017, 1.5 + 0.02 * i * i * 0.42, "#45604f", (s * x, 0, 0.27), seg=6, kind="satin"))
        o.append(tube([(s * 0.8, -0.03, 1.08), (s * 0.74, -0.08, 1.05), (s * 0.7, -0.03, 1.02)], 0.013, BRASS, seg=5, kind="metal"))
        join(o, n)

    # The shelf on the wall, for the jars.
    o = []
    for k in range(3):
        o.append(box((2.5, 0.24, 0.05), WOOD, (0, -0.12, 0.42 + k * 0.5), (0, rng.uniform(-0.006, 0.006), 0), bevel=0.012))
        for x in (-1.05, 0, 1.05):
            o.append(box((0.05, 0.2, 0.05), WOODDARK, (x, -0.1, 0.37 + k * 0.5), bevel=0.01))
    for x in (-1.24, 1.24):
        o.append(box((0.07, 0.26, 1.62), WOODDARK, (x, -0.12, 0.86), bevel=0.014))
    join(o, "shelf")
    join([lathe([(0, 0), (0.085, 0), (0.1, 0.015), (0.1, 0.17), (0.075, 0.205), (0.075, 0.225)], "#ffffff", kind="glass", seg=20, sharp=0)], "jar")
    join([lathe([(0, 0.012), (0.085, 0.012), (0.091, 0.02), (0.091, 0.155), (0, 0.16)], "#ffffff", kind="tint_fill", seg=16, vary=0.02)], "jar_fill")
    join([lathe([(0.0, 0.255), (0.07, 0.25), (0.088, 0.235), (0.1, 0.19), (0.104, 0.186), (0.09, 0.212), (0.0, 0.232)], "#ffffff", kind="tint_lid", seg=18, squash=lambda x, y, z: (x * (1 + 0.05 * math.sin(6 * math.atan2(y, x)) * (z < 0.22)), y * (1 + 0.05 * math.sin(6 * math.atan2(y, x)) * (z < 0.22)), z), vary=0.04), lathe([(0.079, 0.205), (0.084, 0.21), (0.079, 0.216)], "#a8402f", seg=16)], "jar_lid")

    # Odds and ends, each a node so the world can stand it where it likes.
    o = []
    for i in range(14):
        a = TAU * i / 14
        o.append(lathe([(0.075, 0), (0.09, 0.0), (0.105, 0.35), (0.09, 0.72), (0.075, 0.72)], rng.choice([WOOD, "#7f5633", "#94683f"]), (0, 0, 0), seg=4, vary=0.1))
        bpy.data.objects.remove(o.pop(), do_unlink=True)
    stave = lambda x, y, z: (x * (1 + 0.012 * math.sin(14 * math.atan2(y, x))), y * (1 + 0.012 * math.sin(14 * math.atan2(y, x))), z)
    o = [lathe([(0, 0.02), (0.27, 0), (0.33, 0.2), (0.345, 0.38), (0.33, 0.56), (0.28, 0.76), (0.245, 0.76), (0.245, 0.66), (0, 0.66)], WOOD, seg=56, squash=stave, vary=0.2), cyl(0.245, 0.012, "#3f6a78", (0, 0, 0.655), seg=24, kind="satin")]
    for z, r in ((0.1, 0.305), (0.24, 0.337), (0.52, 0.337), (0.66, 0.31)):
        o.append(lathe([(r, z - 0.02), (r + 0.014, z - 0.02), (r + 0.014, z + 0.02), (r, z + 0.02)], IRON, seg=28, kind="metal"))
    join(o, "barrel")
    def skep(s):   # a straw beehive, coiled
        out = []
        n = 9
        for k in range(n):
            t = k / (n - 1)
            r = 0.34 * math.sqrt(max(0.02, 1 - t ** 2.3))
            out.append(tube([(r * math.cos(TAU * i / 22), r * math.sin(TAU * i / 22), 0.03 + k * 0.066) for i in range(23)], 0.043, rng.choice(["#d9b064", "#cfa355", "#e0bb74"]), seg=6, smooth=0, sharp=0, vary=0.2))
        out.append(ball(0.05, "#cfa355", (0, 0, 0.62), sub=2))
        out.append(ball(0.075, "#241a10", (0, -0.335, 0.1), (1, 0.45, 0.8), sub=2))
        out += [box((0.86, 0.8, 0.05), WOODPALE, (0, 0, -0.03), bevel=0.012)] + [box((0.07, 0.07, 0.4), WOODDARK, (x, y, -0.25), bevel=0.012) for x in (-0.34, 0.34) for y in (-0.3, 0.3)]
        return place(out, (0, 0, 0.45), s=s)
    join(skep(1.0), "hive")
    # Wheelbarrow, half full of earth.
    o = [lathe([(0.0, 0.3), (0.25, 0.3), (0.36, 0.55), (0.375, 0.55), (0.265, 0.27), (0, 0.27)], "#b5512f", seg=4, rot=(0, 0, math.pi / 4), kind="satin"), ball(0.31, "#4a3222", (0, 0, 0.43), (0.95, 0.8, 0.42), lump=0.5, sub=3)]
    for y in (-0.2, 0.2):
        o += [tube([(-0.55, y * 0.35, 0.17), (0.0, y, 0.28), (0.72, y * 1.25, 0.42)], 0.024, WOODPALE, seg=6, smooth=1), tube([(0.32, y, 0.33), (0.38, y * 1.2, 0)], 0.02, IRON, seg=5, smooth=0)]
    o += place([lathe([(0.1, -0.03), (0.17, -0.03), (0.17, 0.03), (0.1, 0.03), (0.1, -0.03)], "#2a2a2c", seg=22), cyl(0.03, 0.12, IRON, (0, 0, -0.06), seg=8), *[box((0.22, 0.02, 0.02), IRON, rot=(0, 0, math.pi * i / 4)) for i in range(4)]], (-0.55, 0, 0.17), rx=math.pi / 2)
    join(o, "barrow")
    o = []
    for (x, y, s, c) in ((0, 0, 1.3, "#c4683f"), (0.34, 0.1, 1.0, "#b95f38"), (0.13, -0.31, 0.8, "#cf7549"), (-0.33, 0.12, 0.9, "#a8553a")):
        o += place(pot(0.14, c, plant=True), (x, y, 0), s=s, rz=rng.random() * 6)
    o += place(pot(0.12, "#b95f38"), (0.5, -0.25, 0.1), ry=1.45, rz=0.6)
    join(o, "pots")
    o = []
    for s in (-1, 1):
        o.append(tube([(s * 0.26, 0, 0), (s * 0.17, 0, 2.9)], 0.03, WOODPALE, seg=6, smooth=0))
    for k in range(8):
        w = 0.25 - 0.01 * k
        o.append(tube([(-w, 0, 0.3 + k * 0.33), (w, 0, 0.3 + k * 0.33)], 0.021, WOOD, seg=6, smooth=0))
    join(o, "ladder")
    join([*[box((0.5, 0.03, 0.09), WOODPALE, (0, s * 0.18, 0.07 + k * 0.11), bevel=0.008) for s in (-1, 1) for k in range(3)], *[box((0.03, 0.36, 0.09), WOODPALE, (s * 0.24, 0, 0.07 + k * 0.11), bevel=0.008) for s in (-1, 1) for k in range(3)], box((0.46, 0.34, 0.03), WOOD, (0, 0, 0.03), bevel=0.006), box((0.5, 0.4, 0.03), WOOD, (0, 0, 0.36), bevel=0.006)], "crate")
    join(basket(0.3, 0.3, 7, 16), "basket")
    # The birdbath, on a turned pillar.
    join([lathe([(0, 0), (0.24, 0), (0.24, 0.05), (0.13, 0.1), (0.09, 0.2), (0.12, 0.4), (0.08, 0.6), (0.14, 0.68), (0.38, 0.76), (0.42, 0.84), (0.39, 0.85), (0.33, 0.8), (0, 0.76)], "#b9b0a0", seg=28), cyl(0.35, 0.006, "#7fb0c4", (0, 0, 0.812), seg=26, kind="satin", vary=0.02)], "birdbath")
    # A lantern, hung by its ring at the origin.
    o = [tube([(0.03 * math.cos(a), 0, -0.03 + 0.03 * math.sin(a)) for a in [TAU * i / 10 for i in range(11)]], 0.007, IRON, seg=5, smooth=0, kind="metal"), lathe([(0.0, -0.06), (0.03, -0.07), (0.05, -0.1), (0.125, -0.15), (0.13, -0.165), (0, -0.165)], "#2f3a38", seg=6, kind="satin"), lathe([(0, -0.4), (0.1, -0.4), (0.12, -0.385), (0.12, -0.36), (0, -0.355)], "#2f3a38", seg=6, kind="satin")]
    o += [tube([(0.105 * math.cos(a), 0.105 * math.sin(a), -0.16), (0.105 * math.cos(a), 0.105 * math.sin(a), -0.37)], 0.009, "#2f3a38", seg=4, smooth=0, kind="satin") for a in [TAU * i / 6 for i in range(6)]]
    join(o, "lantern")
    join([lathe([(0, -0.345), (0.07, -0.34), (0.085, -0.27), (0.07, -0.19), (0, -0.175)], "#ffffff", kind="glow", seg=12, sharp=0, vary=0.0)], "lantern_light")

    # A raised bed: planks, posts, and earth heaped by hand. 3.4 long, 1.8 deep.
    o = []
    for s in (-1, 1):
        for k in range(2):
            o.append(box((3.36, 0.075, 0.165), rng.choice(["#9a6f45", "#8a6038", "#a67a4e"]), (rng.uniform(-0.01, 0.01), s * 0.86, 0.09 + k * 0.172), (0, rng.uniform(-0.004, 0.004), 0), bevel=0.018, wobble=0.006, vary=0.22))
            o.append(box((0.075, 1.66, 0.165), rng.choice(["#9a6f45", "#8a6038", "#a67a4e"]), (s * 1.64, 0, 0.09 + k * 0.172), (rng.uniform(-0.004, 0.004), 0, 0), bevel=0.018, wobble=0.006, vary=0.22))
        for y in (-0.86, 0.86):
            o.append(box((0.13, 0.13, 0.46), "#7a5230", (s * 1.64, y, 0.21), bevel=0.022, vary=0.2))
    join(o, "bed")
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=68, y_segments=36, size=0.5)
    for v in bm.verts:
        x, y = v.co.x * 3.24, v.co.y * 1.66
        e = min(1, (1 - abs(v.co.x) * 2) * 7) * min(1, (1 - abs(v.co.y) * 2) * 4)
        lump = noise.noise(Vector((x * 3.1, y * 3.1, 0))) * 0.05 + noise.noise(Vector((x * 9, y * 9, 4))) * 0.034 + abs(noise.noise(Vector((x * 17, y * 17, 8)))) * 0.02
        v.co = Vector((x, y, 0.27 + e * (0.075 + 0.02 * math.cos(y * 7.4)) + lump))
    soil = make(bm, "#ffffff", "tint_soil", vary=0.3)
    c = soil.data.color_attributes["Col"]
    for i, v in enumerate(soil.data.vertices):
        k = max(0.35, min(1, 0.62 + (v.co.z - 0.34) * 5.5))
        c.data[i].color = (k, k, k, 1)
    clods = []
    for _ in range(46):
        x, y = rng.uniform(-1.52, 1.52), rng.uniform(-0.74, 0.74)
        clods.append(ball(rng.uniform(0.018, 0.045), "#d8d8d8", (x, y, 0.36), (1, 1, 0.75), "tint_soil", 1, lump=0.8, vary=0.4))
    join([soil, *clods], "bed_soil")


def pot(r, color, plant=False):
    out = [lathe([(0, 0.01), (r * 0.68, 0), (r * 0.92, r * 1.4), (r * 1.06, r * 1.42), (r * 1.08, r * 1.75), (r * 0.94, r * 1.76), (r * 0.9, r * 1.55), (0, r * 1.52)], color, seg=20, vary=0.18), cyl(r * 0.88, r * 0.12, "#3f2b1d", (0, 0, r * 1.46), seg=14)]
    if plant:
        c = rng.choice(["#6f9a48", "#5c8a4a", "#86a85a"])
        f = rng.choice(["#e9798a", "#f0b64a", "#f3ead2", "#b58ad0"])
        for i in range(9):
            a = TAU * i / 9 + rng.random()
            q = r * rng.uniform(0.3, 0.95)
            z = r * rng.uniform(1.9, 2.8)
            out.append(ball(r * 0.36, c, (q * math.cos(a), q * math.sin(a), z), (1, 1, 0.7), sub=1, lump=0.7))
            if i % 2:
                out.append(ball(r * 0.17, f, (q * 1.1 * math.cos(a), q * 1.1 * math.sin(a), z + r * 0.3), sub=1))
    return out


# ------------------------------------------------------------------ whoever else lives here
def creatures():
    sm = dict(sharp=0)
    # A robin-sized messenger. Nose is -Y. Wings hinge at the shoulder.
    join([ball(0.1, "#6d5a4a", (0, 0, 0), (0.85, 1.25, 0.9), sub=3, **sm), ball(0.075, "#d9683a", (0, -0.055, -0.012), (0.95, 1.0, 1.0), sub=3, **sm), ball(0.066, "#6d5a4a", (0, -0.105, 0.075), sub=3, **sm), ball(0.05, "#d9683a", (0, -0.13, 0.06), (0.95, 0.8, 0.95), sub=2, **sm),
          lathe([(0.014, 0), (0.008, 0.03), (0, 0.045)], "#d8a03c", (0, -0.168, 0.072), (math.pi / 2, 0, 0), seg=8), *[ball(0.0105, "#15110e", (s * 0.042, -0.147, 0.092), kind="satin", sub=1) for s in (-1, 1)],
          box((0.07, 0.13, 0.014), "#54453a", (0, 0.165, 0.015), (0.18, 0, 0), bevel=0.005)], "bird")
    for s, n in ((1, "wing_r"), (-1, "wing_l")):
        join([ball(0.1, "#5c4b3e", (s * 0.075, 0.03, 0), (0.9, 0.62, 0.1), sub=2, **sm), ball(0.07, "#4a3c32", (s * 0.15, 0.055, 0), (0.75, 0.5, 0.08), sub=2, **sm)], n)
        vs = []
        shape = [(0, 0.0), (0.05, -0.075), (0.125, -0.09), (0.145, -0.04), (0.095, 0.01), (0.115, 0.055), (0.07, 0.095), (0.02, 0.06)]
        me = bpy.data.meshes.new("b")
        me.from_pydata([(s * x, y, 0) for x, y in shape] + [(s * 0.07, 0, 0)], [], [((i, (i + 1) % 8, 8) if s > 0 else ((i + 1) % 8, i, 8)) for i in range(8)])
        wing = make(me, "#ffffff", "tint_wing", vary=0.02, sharp=0)
        a = wing.data.color_attributes["Col"]
        for i in (2, 3, 5, 6):
            a.data[i].color = (0.12, 0.09, 0.08, 1)
        join([wing], "bfly_r" if s > 0 else "bfly_l")
    join([ball(0.016, "#2a211c", (0, 0, 0), (0.75, 3.4, 0.75), sub=2, **sm)], "bfly_body")
    join([ball(0.032, "#e8ab2f", (0, 0.0, 0), (0.95, 1.35, 0.95), sub=2, **sm), lathe([(0.0315, -0.006), (0.034, 0), (0.0315, 0.006)], "#2a211c", (0, 0.004, 0), (math.pi / 2, 0, 0), seg=12), lathe([(0.026, -0.006), (0.029, 0), (0.025, 0.006)], "#2a211c", (0, 0.023, 0), (math.pi / 2, 0, 0), seg=12), ball(0.022, "#2a211c", (0, -0.042, 0.002), sub=2, **sm)], "bee")
    join([ball(0.034, "#dfe9f2", (s * 0.035, 0.0, 0.03), (1.0, 0.55, 0.08), "glass", 1, rot=(0, -0.4 * s, 0)) for s in (-1, 1)], "bee_wings")
    # The pest: a fat striped beetle, purple so that nobody takes it for a ladybird.
    join([ball(0.062, "#2a1f2e", (0, -0.06, 0.03), (1, 0.75, 0.8), "satin", 2, **sm), ball(0.075, "#3a2a3f", (0, 0.02, 0.035), (0.95, 1.15, 0.6), "satin", 2, **sm), *[tube([(s * 0.05, y, 0.03), (s * 0.1, y * 1.2, 0.045), (s * 0.12, y * 1.35, 0)], 0.007, "#1c151f", seg=4, smooth=0) for s in (-1, 1) for y in (-0.04, 0.015, 0.07)],
          *[tube([(s * 0.02, -0.1, 0.045), (s * 0.05, -0.15, 0.08)], 0.005, "#1c151f", seg=4, smooth=0) for s in (-1, 1)]], "beetle")
    for s, n in ((1, "shell_r"), (-1, "shell_l")):   # wing cases, hinged at the front
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=0.084)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.x * s < -0.003 or v.co.z < -0.012], context="VERTS")
        bmesh.ops.scale(bm, vec=(0.98, 1.18, 0.78), verts=bm.verts)
        bmesh.ops.translate(bm, vec=(0, 0.075, 0.0), verts=bm.verts)
        o = make(bm, "#8a4fa8", "satin", (0, -0.05, 0.038), sharp=0, vary=0.0)
        a = o.data.color_attributes["Col"]
        for i, v in enumerate(o.data.vertices):
            if math.sin(v.co.y * 95) > 0.35:
                a.data[i].color = (*lin("#e9c65a"), 1)
        join([o], n)
    # The cat on the wall, asleep, nose to tail.
    fur = "#d98a45"
    def striped(o):
        a = o.data.color_attributes["Col"]
        for i, v in enumerate(o.data.vertices):
            if math.sin(math.atan2(v.co.y, v.co.x) * 13 + v.co.z * 6) > 0.45 and v.co.z > -0.05:
                a.data[i].color = (*[x * 0.55 for x in lin(fur)], 1)
        return o
    join([
        striped(ball(0.27, fur, (0.02, 0.01, 0.165), (1.3, 0.86, 0.64), sub=4, **sm)),
        striped(ball(0.17, fur, (0.2, -0.1, 0.145), (1.18, 0.86, 0.86), sub=3, **sm)),  # a haunch
        striped(ball(0.13, fur, (-0.19, -0.1, 0.13), (1.0, 0.8, 0.95), sub=3, **sm)),   # a shoulder
        ball(0.05, "#f2e2cb", (0.06, -0.235, 0.045), (1.9, 0.9, 0.72), sub=2, **sm),
        ball(0.045, "#f2e2cb", (-0.27, -0.215, 0.04), (1.7, 0.95, 0.75), sub=2, **sm),
        ball(0.045, "#f2e2cb", (-0.33, -0.14, 0.04), (1.7, 0.95, 0.75), sub=2, **sm),
    ], "cat_body")
    join([striped(ball(0.135, fur, (0, 0, 0), (1.05, 0.95, 0.86), sub=3, **sm)), ball(0.05, "#f2e2cb", (0, -0.115, -0.03), (1.2, 0.7, 0.8), sub=2, **sm), ball(0.015, "#b5574f", (0, -0.15, -0.008), sub=1), *[tube([(s * 0.035, -0.128, 0.022), (s * 0.06, -0.122, 0.012), (s * 0.082, -0.108, 0.022)], 0.006, "#5a3418", seg=4) for s in (-1, 1)]], "cat_head")
    join([lathe([(0.055, 0), (0.035, 0.05), (0, 0.095)], fur, seg=8, squash=lambda x, y, z: (x, y * 0.45, z), **sm), lathe([(0.032, 0.008), (0.02, 0.04), (0, 0.07)], "#e8a99a", (0, -0.012, 0), seg=8, squash=lambda x, y, z: (x, y * 0.4, z), **sm)], "cat_ear")
    join([tube([(0, 0, 0), (0.02, -0.02, -0.16), (0.0, -0.05, -0.3)], [0.05, 0.047, 0.044], fur, seg=10, **sm)], "cat_tail1")
    join([tube([(0, 0, 0), (-0.02, -0.03, -0.12), (-0.09, -0.06, -0.2)], [0.045, 0.043, 0.03], "#b56d30", seg=10, **sm), ball(0.034, "#f2e2cb", (-0.095, -0.062, -0.205), sub=2, **sm)], "cat_tail2")
    # A snail, for the wall.
    join([ball(0.05, "#b9a07a", (0, -0.02, 0.022), (0.7, 2.0, 0.5), sub=2, **sm), *[tube([(s * 0.014, -0.1, 0.03), (s * 0.026, -0.125, 0.085)], 0.005, "#b9a07a", seg=4, smooth=0) for s in (-1, 1)], place([lathe([(0, -0.03), (0.05, -0.028), (0.066, 0), (0.05, 0.028), (0, 0.03)], "#a8623a", seg=18, **sm)], (0, 0.02, 0.075), ry=math.pi / 2)[0]], "snail")
    # A cloud of cotton wool.
    puffs = [ball(r, "#ffffff", (x, y, z), sub=3) for x, y, z, r in ((-1.25, 0, 0, 0.62), (-0.6, -0.15, 0.32, 0.82), (0.25, 0.05, 0.42, 0.95), (1.0, -0.05, 0.12, 0.72), (1.6, 0.05, -0.08, 0.46), (0.2, -0.5, 0.0, 0.62), (-0.55, 0.45, 0.02, 0.6), (0.65, 0.45, 0.05, 0.62))]
    p = join(puffs, "tmpc")
    c = p.children[0]
    c.parent = None
    bpy.data.objects.remove(p)
    modified(c, ("REMESH", {"mode": "VOXEL", "voxel_size": 0.085}), ("SMOOTH", {"factor": 0.5, "iterations": 4}))
    me = c.data
    ns = [v.normal.copy() for v in me.vertices]
    for i, v in enumerate(me.vertices):
        if v.co.z < -0.28:
            v.co.z = -0.28 + (v.co.z + 0.28) * 0.3
        v.co += ns[i] * (noise.noise(v.co * 2.6) * 0.11 + noise.noise(v.co * 7) * 0.05)
    me.materials.clear()
    me.materials.append(mat("cloud"))
    paint(me, "#ffffff", 0.02)
    me.shade_smooth()
    join([c], "cloud")


# ------------------------------------------------------------------ the ground it all stands on: a slice of earth on a plinth
X0, X1, Y0, Y1 = -11.8, 11.8, -7.4, 9.0   # front is Y0


def slab():
    """The cut edge shows turf, earth, clay and stones, with roots and a few lodgers."""
    def outline(inset, n=10, rad=1.3):
        pts = []
        for cx, cy, a0 in ((X1 - rad, Y1 - rad, 0), (X0 + rad, Y1 - rad, 90), (X0 + rad, Y0 + rad, 180), (X1 - rad, Y0 + rad, 270)):
            for i in range(n + 1):
                a = math.radians(a0 + 90 * i / n)
                pts.append(Vector((cx + (rad - inset) * math.cos(a), cy + (rad - inset) * math.sin(a), 0)))
        # Even steps along the long sides, so the edge can be uneven.
        out = []
        for a, b in zip(pts, pts[1:] + pts[:1]):
            k = max(1, round((b - a).length / 0.16))
            out += [a.lerp(b, i / k) for i in range(k)]
        return out
    base = outline(0)
    layers = [(0.0, "#7f9a45"), (-0.05, "#6f8a3c"), (-0.11, "#5a4028"), (-0.3, "#4a3222"), (-0.5, "#543a27"), (-0.66, "#7a5637"), (-0.9, "#94683f"), (-1.08, "#a67d52"), (-1.22, "#8d7b66"), (-1.45, "#7a6c5c")]
    vs, cols, fs = [], [], []
    n = len(base)
    c = Vector(((X0 + X1) / 2, (Y0 + Y1) / 2, 0))
    for k, (z, col) in enumerate(layers):
        for p in base:
            out = (p - c).normalized()
            wob = noise.noise(Vector((p.x * 0.9, p.y * 0.9, k * 0.8))) * 0.13 + noise.noise(Vector((p.x * 3.4, p.y * 3.4, k * 1.7))) * 0.08
            dz = noise.noise(Vector((p.x * 0.45, p.y * 0.45, 3.1 + (k > 4)))) * 0.13 if 2 < k < 9 else 0
            q = p + out * ((wob if 0 < k < 9 else 0) + (0.05 if k == 1 else 0) - 0.03 * k)
            vs.append((q.x, q.y, z + dz))
            j = 1 + 0.35 * noise.noise(Vector((p.x * 5, p.y * 5, k * 2.0)))
            cols.append((*[min(1, x * j) for x in lin(col)], 1))
    for k in range(len(layers) - 1):
        for i in range(n):
            j = (i + 1) % n
            fs.append((k * n + i, (k + 1) * n + i, (k + 1) * n + j, k * n + j))
    fs.append(tuple(range((len(layers) - 1) * n + n - 1, (len(layers) - 1) * n - 1, -1)))
    me = bpy.data.meshes.new("slab")
    me.from_pydata(vs, [], fs)
    o = make(me, "#ffffff", sharp=60)
    a = me.color_attributes["Col"]
    for i, cc in enumerate(cols):
        a.data[i].color = cc
    objs = [o]
    edge = lambda x, z, d=0.0: (x, Y0 - 0.02 - d, z)
    r = random.Random(4)
    for _ in range(95):   # stones in the lower layers
        z = r.uniform(-1.35, -0.7) if r.random() < 0.8 else r.uniform(-0.6, -0.25)
        s = r.uniform(0.05, 0.17)
        objs.append(ball(s, r.choice(["#9a8f82", "#857a6e", "#b0a494", "#7d6f62"]), edge(r.uniform(X0 + 1.2, X1 - 1.2), z, -0.04), (1.25, 0.7, 0.85), sub=2, lump=0.5, rot=(0, r.random() * 3, 0)))
    for s in (-1, 1):
        for _ in range(28):
            objs.append(ball(r.uniform(0.06, 0.17), r.choice(["#9a8f82", "#857a6e", "#b0a494"]), (s * (X1 - 0.02), r.uniform(Y0 + 1.2, Y1 - 1.2), r.uniform(-1.35, -0.6)), (0.7, 1.25, 0.85), sub=1, lump=0.5))
    for _ in range(17):   # roots coming through
        x = r.uniform(-8.5, 8.5)
        pts = [Vector(edge(x, -0.1))]
        for k in range(1, 5):
            pts.append(Vector(edge(x + r.uniform(-0.3, 0.3) * k, -0.1 - 0.17 * k * r.uniform(0.7, 1.1), r.uniform(-0.03, 0.06))))
        objs.append(tube(pts, [0.035, 0.028, 0.02, 0.013, 0.006], r.choice(["#8f6a48", "#7a5638", "#a5805a"]), seg=6, smooth=1))
    # A burrow with a light on: a mouse has furnished it.
    bx, bz = -6.4, -0.72
    objs += [ball(0.44, "#2b1c12", edge(bx, bz, 0.02), (1.25, 0.16, 0.78), sub=3), ball(0.05, "#ffd58a", edge(bx + 0.22, bz + 0.12, 0.11), kind="glow", sub=2), ball(0.13, "#b9a694", edge(bx - 0.12, bz - 0.2, 0.1), (1.25, 0.8, 0.8), sub=2),
             ball(0.07, "#b9a694", edge(bx + 0.05, bz - 0.2, 0.15), sub=2), *[ball(0.035, "#e0b0a4", edge(bx + 0.03 + 0.06 * s, bz - 0.125, 0.15), (1, 0.4, 1), sub=1) for s in (-1, 1)], ball(0.19, "#a4452f", edge(bx - 0.17, bz - 0.24, 0.07), (1.3, 0.7, 0.45), sub=2),
             box((0.2, 0.1, 0.04), WOODPALE, edge(bx + 0.27, bz - 0.13, 0.08), bevel=0.01), box((0.03, 0.05, 0.15), WOODDARK, edge(bx + 0.27, bz - 0.22, 0.08), bevel=0.006)]
    for x, z, col in ((4.4, -0.45, "#d9b58a"), (5.1, -0.38, "#c98f5a"), (-1.9, -0.42, "#d9b58a")):   # bulbs asleep
        objs += [lathe([(0, -0.1), (0.08, -0.07), (0.11, 0), (0.07, 0.09), (0.02, 0.17), (0, 0.2)], col, edge(x, z, 0.03), seg=14, sharp=0, vary=0.2), *[tube([edge(x + 0.03 * k, z - 0.09, 0.04), edge(x + 0.06 * k, z - 0.2, 0.05)], 0.006, "#e6d5b8", seg=4, smooth=0) for k in (-1, 0, 1)]]
    objs.append(tube([edge(1.3 + 0.11 * i, -0.55 + 0.07 * math.sin(i * 1.4), 0.05) for i in range(8)], [0.014, 0.03, 0.033, 0.036, 0.033, 0.032, 0.028, 0.012], "#d98a80", seg=8, sharp=0))   # a worm
    join(objs, "slab")

    # The plinth: a moulded wooden stand with a brass line in it.
    ins = outline(0)
    prof = [(-0.12, -1.38, "#4a2f1e"), (0.16, -1.38, "#5b3a24"), (0.2, -1.42, "#5b3a24"), (0.2, -1.56, "#5b3a24"), (0.15, -1.6, "#4a2f1e"), (0.17, -1.62, BRASS), (0.17, -1.655, BRASS), (0.13, -1.67, "#4a2f1e"), (0.2, -1.78, "#54341f"), (0.38, -1.9, "#5b3a24"), (0.42, -1.96, "#5b3a24"), (0.42, -2.1, "#4a2f1e")]
    vs, cols, fs = [], [], []
    for d, z, col in prof:
        for p in ins:
            # Corner-true offset: from the nearest point of the straight core.
            core = Vector((max(X0 + 1.3, min(X1 - 1.3, p.x)), max(Y0 + 1.3, min(Y1 - 1.3, p.y)), 0))
            u = (p - core).normalized()
            q = p + u * d
            vs.append((q.x, q.y, z))
            g = 1 + 0.3 * noise.noise(Vector((q.x * 0.7, q.y * 0.7, z * 14)))
            cols.append((*[x * g for x in lin(col)], 1))
    for k in range(len(prof) - 1):
        for i in range(n):
            j = (i + 1) % n
            fs.append((k * n + i, (k + 1) * n + i, (k + 1) * n + j, k * n + j))
    me = bpy.data.meshes.new("plinth")
    me.from_pydata(vs, [], fs)
    o = make(me, "#ffffff", "satin", sharp=25)
    o.data.flip_normals() if o.data.polygons[0].normal.dot(o.data.polygons[0].center - c) < 0 and False else None
    a = me.color_attributes["Col"]
    for i, cc in enumerate(cols):
        a.data[i].color = cc
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.to_mesh(me)
    bm.free()
    join([o], "plinth")


tree()
gardener()
tools()
furniture()
creatures()
slab()
bpy.context.view_layer.update()
tris = 0
for o in bpy.data.objects:
    if o.type == "MESH":
        o.data.calc_loop_triangles()
        n = len(o.data.loop_triangles)
        tris += n
        if n > 2500:
            print(f"  {o.name}: {n} triangles")
print("total", tris)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True, export_apply=True, export_texcoords=False, export_materials="EXPORT", export_vertex_color="MATERIAL", export_all_vertex_colors=False, export_animations=False)
