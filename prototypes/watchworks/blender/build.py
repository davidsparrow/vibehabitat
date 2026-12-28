"""Models every part of the Watchworks and exports world/watchworks.glb.

Runs headless, with Blender as a Python module (no Blender window, no MCP):

    uv venv -p 3.13 .venv && uv pip install -p .venv/bin/python bpy==5.3.1 shapely
    .venv/bin/python blender/build.py world/watchworks.glb

Flat watch parts (gears, bridges, cocks) are 2D outlines made with shapely, then extruded and
chamfered by Blender: that chamfer is what catches the light. Everything that never moves is
joined into one object, so the whole hall costs a handful of draw calls. There are no image
textures: the display's content security policy blocks how three.js loads them from a GLB, so
the world paints its own at start (see src/materials.js). Z is up here, Y is up in the world.
"""
import math
import random
import sys

import bpy  # first: it is what makes bmesh and mathutils importable
import bmesh
from mathutils import Euler, Matrix, Vector
from shapely.affinity import rotate as srot, translate as strans
from shapely.geometry import LineString, Point, Polygon, box as sbox
from shapely.ops import unary_union

OUT = sys.argv[-1]
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
COL = bpy.context.scene.collection
TAU = math.tau

# The belt, shared with src/line.js: a stadium of half-length L and radius R, N pallets.
L, R, N = 4.2, 5.6, 32
PERIM = 4 * L + TAU * R
PITCH = PERIM / N


def path(s):
    """Point and heading on the belt at distance s, from the back middle, turning left first."""
    s %= PERIM
    if s < L:
        return Vector((-s, R)), math.pi
    s -= L
    if s < math.pi * R:
        a = math.pi / 2 + s / R
        return Vector((-L + R * math.cos(a), R * math.sin(a))), a + math.pi / 2
    s -= math.pi * R
    if s < 2 * L:
        return Vector((-L + s, -R)), 0.0
    s -= 2 * L
    if s < math.pi * R:
        a = -math.pi / 2 + s / R
        return Vector((L + R * math.cos(a), R * math.sin(a))), a + math.pi / 2
    s -= math.pi * R
    return Vector((L - s, R)), math.pi


# ------------------------------------------------------------------ mesh helpers
_mats = {}


def mat(name):
    if name not in _mats:
        _mats[name] = bpy.data.materials.new(name)
    return _mats[name]


def obj(name, me, m=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    if m:
        me.materials.clear()
        me.materials.append(mat(m))
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(32))
    o = bpy.data.objects.new(name, me)
    o.location, o.rotation_euler = loc, rot
    COL.objects.link(o)
    return o


def planar_uv(me):
    uv = me.uv_layers.new(name="UVMap") if not me.uv_layers else me.uv_layers[0]
    co = me.vertices
    for lp in me.loops:
        v = co[lp.vertex_index].co
        uv.data[lp.index].uv = (v.x, v.y)


def cube(size, m, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.02, seg=1, name="b"):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size) * 0.45), segments=seg, affect="EDGES", profile=0.5)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    planar_uv(me)
    return obj(name, me, m, loc, rot)


def lathe(profile, m, loc=(0, 0, 0), rot=(0, 0, 0), seg=32, name="l"):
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
    me = bpy.data.meshes.new(name)
    me.from_pydata(vs, [], fs)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    planar_uv(me)
    return obj(name, me, m, loc, rot)


def cyl(r, h, m, loc=(0, 0, 0), rot=(0, 0, 0), seg=24, c=0.02, name="c"):
    """A cylinder standing on loc, with a chamfer at both ends."""
    c = min(c, r * 0.4, h * 0.4)
    return lathe([(0, 0), (r - c, 0), (r, c), (r, h - c), (r - c, h), (0, h)], m, loc, rot, seg, name)


def tube(points, r, m, loc=(0, 0, 0), rot=(0, 0, 0), res=3, smooth=False, name="t"):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    sp = cu.splines.new("NURBS" if smooth else "POLY")
    sp.points.add(len(points) - 1)
    for p, q in zip(sp.points, points):
        p.co = (*q, 1)
    if smooth:
        sp.use_endpoint_u = True
        sp.order_u = 3
        sp.resolution_u = 5
    cu.bevel_depth, cu.bevel_resolution, cu.use_fill_caps = r, res, True
    return from_curve(cu, m, loc, rot, name)


def from_curve(cu, m, loc, rot, name):
    tmp = bpy.data.objects.new("tmp", cu)
    COL.objects.link(tmp)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(tmp, do_unlink=True)
    planar_uv(me)
    return obj(name, me, m, loc, rot)


def plate(shape, h, m, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.02, name="p"):
    """A 2D outline (holes and all) as a chamfered plate standing on loc."""
    shape = shape.buffer(-bevel).simplify(0.002)
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions, cu.fill_mode = "2D", "BOTH"
    cu.extrude, cu.bevel_depth, cu.bevel_resolution = max(h / 2 - bevel, 0.001), bevel, 0
    for g in getattr(shape, "geoms", [shape]):
        for ring in [g.exterior, *g.interiors]:
            pts = list(ring.coords)[:-1]
            sp = cu.splines.new("POLY")
            sp.points.add(len(pts) - 1)
            for p, q in zip(sp.points, pts):
                p.co = (q[0], q[1], 0, 1)
            sp.use_cyclic_u = True
    o = from_curve(cu, m, loc, rot, name)
    o.data.transform(Matrix.Translation((0, 0, h / 2)))
    return o


def join(objs, name, origin=(0, 0, 0)):
    bpy.context.view_layer.update()
    bm = bmesh.new()
    names = []
    for o in objs:
        me = o.data.copy()
        me.transform(o.matrix_world)
        remap = []
        for ms in o.data.materials:
            if ms.name not in names:
                names.append(ms.name)
            remap.append(names.index(ms.name))
        for p in me.polygons:
            p.material_index = remap[p.material_index] if remap else 0
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for n in names:
        me.materials.append(mat(n))
    me.transform(Matrix.Translation(-Vector(origin)))
    for o in objs:
        bpy.data.objects.remove(o, do_unlink=True)
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(32))
    # The mesh hangs under an empty that keeps the pivot: quantizing the GLB moves mesh nodes about.
    pivot = bpy.data.objects.new(name, None)
    pivot.location = origin
    o = bpy.data.objects.new(name + "_mesh", me)
    o.parent = pivot
    COL.objects.link(pivot)
    COL.objects.link(o)
    return pivot


def moved(objs, loc, rz=0.0):
    """Places a group built at the origin."""
    m = Matrix.Translation(loc) @ Matrix.Rotation(rz, 4, "Z")
    bpy.context.view_layer.update()
    for o in objs:
        o.matrix_world = m @ o.matrix_world
    return objs


# ------------------------------------------------------------------ watch parts, in 2D
def disc(r, x=0, y=0, q=24):
    return Point(x, y).buffer(r, q)


def gear(r, teeth, spokes=5, rim=0.86, hub=0.2, depth=None):
    """A going-train wheel: rounded teeth, crossed out into spokes."""
    d = depth or r * 4.2 / teeth
    pts = []
    for i in range(teeth):
        for f, rr in ((-0.31, r - d), (-0.25, r - d * 0.25), (-0.13, r + d * 0.35), (0.13, r + d * 0.35), (0.25, r - d * 0.25), (0.31, r - d)):
            a = TAU * (i + f) / teeth
            pts.append((rr * math.cos(a), rr * math.sin(a)))
    g = Polygon(pts)
    if spokes:
        window = disc(r * rim - d, q=16).difference(disc(r * hub + 0.02, q=12))
        for i in range(spokes):
            a = TAU * i / spokes
            window = window.difference(LineString([(0, 0), (r * math.cos(a), r * math.sin(a))]).buffer(r * 0.055 + 0.012))
        g = g.difference(window.buffer(-0.02).buffer(0.02, 4))
    return g


def escape_wheel(r, teeth=15):
    pts = []
    for i in range(teeth):
        a = TAU * i / teeth
        s = TAU / teeth
        for f, rr in ((0, r * 0.74), (0.32, r * 0.78), (0.62, r * 1.0), (0.74, r * 1.0), (0.7, r * 0.76)):
            pts.append((rr * math.cos(a + f * s), rr * math.sin(a + f * s)))
    g = Polygon(pts).buffer(0)
    win = disc(r * 0.6, q=12).difference(disc(r * 0.22, q=8))
    for i in range(4):
        a = TAU * i / 4
        win = win.difference(LineString([(0, 0), (r * math.cos(a), r * math.sin(a))]).buffer(r * 0.07))
    return g.difference(win)


def finger(points, widths, eyes=()):
    """A bridge drawn as fat strokes between pivots, with softened inside corners."""
    parts = [disc(w, *p) for p, w in zip(points, widths)]
    for (a, wa), (b, wb) in zip(zip(points, widths), list(zip(points, widths))[1:]):
        parts.append(LineString([a, b]).buffer(min(wa, wb) * 0.72))
    s = unary_union(parts).buffer(0.12, 8).buffer(-0.12, 8)
    for x, y, r in eyes:
        s = s.difference(disc(r, x, y))
    return s


def screw(x, y, z, r=0.1, m="blued"):
    slot = disc(r, q=8).difference(sbox(-r * 1.2, -r * 0.13, r * 1.2, r * 0.13))
    a = random.uniform(0, 180)
    return [plate(srot(slot, a, origin=(0, 0)), r * 0.55, m, (x, y, z), bevel=r * 0.12), cyl(r * 0.9, r * 0.2, m, (x, y, z), seg=16, c=0.001)]


def jewel(x, y, z, r=0.09):
    """A ruby in its gold chaton."""
    return [lathe([(r * 0.9, 0), (r * 1.6, 0), (r * 1.6, r * 0.4), (r * 1.4, r * 0.55), (r, r * 0.35)], "gold", (x, y, z), seg=24),
            lathe([(r, 0), (r, r * 0.3), (r * 0.6, r * 0.5), (r * 0.22, r * 0.38), (0, r * 0.2)], "ruby", (x, y, z), seg=20)]


# ------------------------------------------------------------------ the hero movement
# Pivots placed so that every wheel meshes with the next pinion.
BARREL, CENTER = (-1.3, 1.1), (-0.1, 0.38)
THIRD, FOURTH = (0.905, 0.746), (1.358, -0.04)
ESCAPE, PALLET, BAL = (0.946, -0.754), (0.335, -0.862), (-0.36, -1.62)
RP = 3.2


def hero():
    parts = []

    def part(objs, name, pivot=(0, 0)):
        parts.append(join(objs, name, (*pivot, 0)))

    holes = unary_union([disc(1.28, *BARREL).intersection(disc(0.95, *BARREL)), disc(0.55, *THIRD), disc(0.98, BAL[0], BAL[1]).buffer(-0.18)])
    base = disc(RP, q=64).difference(holes)
    for a in (28, 152, 208, 332):
        base = base.difference(disc(0.09, 2.92 * math.cos(math.radians(a)), 2.92 * math.sin(math.radians(a))))
    objs = [plate(base, 0.26, "perlage", (0, 0, -0.26), bevel=0.05),
            lathe([(RP - 0.02, -0.36), (RP + 0.16, -0.34), (RP + 0.2, -0.2), (RP + 0.2, 0.06), (RP + 0.14, 0.14), (RP + 0.02, 0.14), (RP - 0.02, 0.02)], "gold", seg=128),
            plate(disc(RP - 0.1, q=48).difference(disc(RP - 0.34, q=48)), 0.02, "steel", (0, 0, 0), bevel=0.006)]
    for i in range(60):
        a = TAU * i / 60
        big = i % 5 == 0
        objs.append(cube((0.17 if big else 0.09, 0.045 if big else 0.02, 0.05), "gold" if big else "darksteel", ((RP - 0.22) * math.cos(a), (RP - 0.22) * math.sin(a), 0.035), (0, 0, a), 0.006))
    for x, y in (THIRD, FOURTH, ESCAPE, PALLET, CENTER):
        objs += jewel(x, y, 0.0, 0.1)
    # The keyless works: a pair of small wheels under their own bridge, there from the start.
    for (x, y), r, t in (((1.5, -1.85), 0.5, 40), ((0.75, -2.32), 0.39, 31)):
        objs += moved([plate(gear(r, t, 5), 0.07, "gold", (0, 0, 0.1), bevel=0.006), cyl(0.06, 0.3, "steel", (0, 0, 0), seg=16)], (x, y, 0), 0.05)
    objs.append(plate(finger([(1.5, -1.85), (0.75, -2.32), (0.1, -2.72)], [0.15, 0.15, 0.13]), 0.1, "stripes", (0, 0, 0.26), bevel=0.025))
    objs += [cyl(0.1, 0.28, "steel", (0.1, -2.72, 0), seg=16), *jewel(1.5, -1.85, 0.35, 0.07), *jewel(0.75, -2.32, 0.35, 0.07), *screw(0.1, -2.72, 0.36, 0.09)]
    part(objs, "hero_01_mainplate")

    def wheel(name, pivot, r, teeth, z, m="brass", spokes=5, pinion=None):
        o = [plate(gear(r, teeth, spokes), 0.075, m, (0, 0, z), bevel=0.007), cyl(0.05, 1.12, "steel", (0, 0, 0.02), seg=16),
             lathe([(0.05, 0), (r * 0.2, 0.0), (r * 0.17, 0.05), (0.05, 0.07)], "steel", (0, 0, z + 0.075), seg=24)]
        if pinion:
            pr, pt, pz = pinion
            o.append(plate(gear(pr, pt, 0, depth=pr * 0.4), 0.2, "steel", (0, 0, pz), bevel=0.008))
        part(moved(o, (*pivot, 0)), name, pivot)

    drum = [plate(gear(1.2, 72, 0), 0.09, "brass", (0, 0, 0.21), bevel=0.007), lathe([(0, 0.05), (1.02, 0.05), (1.05, 0.1), (1.05, 0.7), (1.0, 0.76), (0.9, 0.76), (0.88, 0.72), (0.3, 0.72), (0.28, 0.78), (0, 0.78)], "brass", seg=72)]
    for i in range(9):
        a0 = TAU * i / 9
        drum.append(tube([((0.36 + 0.058 * k) * math.cos(a0 + k * 0.35), (0.36 + 0.058 * k) * math.sin(a0 + k * 0.35), 0.735) for k in range(9)], 0.012, "blued", res=1))
    part(moved(drum, (*BARREL, 0)), "hero_02_barrel", BARREL)
    wheel("hero_03_center", CENTER, 0.95, 64, 0.55, "gold", 5, (0.2, 12, 0.2))
    wheel("hero_04_third", THIRD, 0.8, 60, 0.3, "brass", 5, (0.119, 8, 0.5))
    wheel("hero_05_fourth", FOURTH, 0.75, 60, 0.7, "gold", 6, (0.107, 8, 0.26))
    o = [plate(escape_wheel(0.45), 0.06, "steel", (0, 0, 0.45), bevel=0.01), cyl(0.04, 1.0, "steel", (0, 0, 0.02), seg=12), plate(gear(0.075, 6, 0, depth=0.03), 0.18, "steel", (0, 0, 0.64), bevel=0.005)]
    part(moved(o, (*ESCAPE, 0)), "hero_06_escape", ESCAPE)

    # The pallet fork: two ruby pallets toward the escape wheel, a forked tail toward the balance.
    ax, ay = ESCAPE[0] - PALLET[0], ESCAPE[1] - PALLET[1]
    ea = math.atan2(ay, ax)
    ba = math.atan2(BAL[1] - PALLET[1], BAL[0] - PALLET[0])
    p1, p2 = [(0.42 * math.cos(ea + d), 0.42 * math.sin(ea + d)) for d in (0.75, -0.75)]
    tail = (0.6 * math.cos(ba), 0.6 * math.sin(ba))
    f = unary_union([LineString([p1, (0, 0), p2]).buffer(0.055), LineString([(0, 0), tail]).buffer(0.045), disc(0.11), disc(0.09, *tail)]).difference(disc(0.045, tail[0] * 1.12, tail[1] * 1.12))
    o = [plate(f, 0.07, "steel", (0, 0, 0.44), bevel=0.012), cyl(0.035, 0.85, "steel", (0, 0, 0.02), seg=12)]
    for p in (p1, p2):
        o.append(cube((0.07, 0.17, 0.1), "ruby", (p[0] * 1.02, p[1] * 1.02, 0.475), (0, 0, ea), 0.01))
    part(moved(o, (*PALLET, 0)), "hero_07_pallet", PALLET)

    # Bridges: Geneva stripes on top (the "stripes" material), a bright chamfer all round.
    foot = lambda x, y, r=0.2: cyl(r, 0.92, "steel", (x, y, 0), seg=20)
    bb = finger([(-2.55, 0.1), (-2.2, 1.35), BARREL, (-0.75, 2.45), (0.35, 2.4)], [0.34, 0.42, 0.62, 0.42, 0.34], [(*BARREL, 0.14)])
    o = [plate(bb, 0.2, "stripes", (0, 0, 0.92), bevel=0.04), foot(-2.55, 0.1), foot(0.35, 2.4), foot(-2.2, 1.35)]
    for x, y in ((-2.55, 0.1), (0.35, 2.4), (-2.2, 1.35), (-0.75, 2.45)):
        o += screw(x, y, 1.12, 0.13)
    part(o, "hero_08_barrel_bridge")
    tb = unary_union([finger([CENTER, (0.55, 1.75), (1.75, 1.75)], [0.26, 0.26, 0.34]), finger([THIRD, (1.55, 1.25), (1.75, 1.75)], [0.24, 0.24, 0.34]),
                      finger([FOURTH, (2.35, 0.3)], [0.24, 0.32]), finger([ESCAPE, (1.7, -1.35), (2.3, -1.1)], [0.2, 0.22, 0.3])]).buffer(0.06, 8).buffer(-0.06, 8)
    o = [plate(tb, 0.17, "stripes", (0, 0, 1.0), bevel=0.035)]
    for x, y in ((1.75, 1.75), (2.35, 0.3), (2.3, -1.1)):
        o += [foot(x, y, 0.17)] + screw(x, y, 1.17, 0.12)
    for p in (CENTER, THIRD, FOURTH, ESCAPE):
        o += jewel(*p, 1.16, 0.085)
    part(o, "hero_09_train_bridge")

    o = [plate(gear(0.55, 30, 0), 0.09, "steel", (0, 0, 1.13), bevel=0.009), lathe([(0.3, 1.215), (0.42, 1.215), (0.42, 1.235), (0.3, 1.235)], "gold", seg=40)] + screw(0, 0, 1.22, 0.17)
    part(moved(o, (*BARREL, 0)), "hero_10_ratchet", BARREL)
    CROWN = (BARREL[0] - 0.68, BARREL[1] + 0.62)
    o = [plate(gear(0.35, 19, 0), 0.09, "steel", (0, 0, 1.13), bevel=0.009)] + screw(0, 0, 1.22, 0.11)
    part(moved(o, (*CROWN, 0)), "hero_11_crownwheel", CROWN)

    # The balance: a rim with gold timing screws and a blued hairspring over it.
    rim = disc(0.95, q=40).difference(disc(0.82, q=40)).union(LineString([(-0.86, 0), (0.86, 0)]).buffer(0.05)).union(disc(0.14))
    o = [plate(rim, 0.1, "gold", (0, 0, 0.72), bevel=0.02), cyl(0.045, 1.0, "steel", (0, 0, 0.1), seg=14), lathe([(0.05, 0.6), (0.2, 0.6), (0.2, 0.65), (0.05, 0.66)], "steel", seg=24)]
    for i in range(14):
        a = TAU * (i + 0.5) / 14
        o.append(cyl(0.045, 0.1, "blued" if i % 7 == 0 else "gold", (0.94 * math.cos(a), 0.94 * math.sin(a), 0.77), (0, math.pi / 2, a), 12, 0.01))
    part(moved(o, (*BAL, 0)), "hero_12_balance", BAL)
    spring = [((0.12 + 0.0052 * k) * math.cos(k * 0.38), (0.12 + 0.0052 * k) * math.sin(k * 0.38), 0.96) for k in range(92)]
    part(moved([tube(spring, 0.011, "blued", res=1)], (*BAL, 0)), "hero_13_hairspring", BAL)
    cb = finger([BAL, (-1.25, -2.05), (-1.95, -1.9)], [0.27, 0.27, 0.42], [])
    o = [plate(cb, 0.17, "stripes", (0, 0, 1.1), bevel=0.04), cyl(0.3, 1.1, "steel", (-1.95, -1.9, 0), seg=24)] + screw(-1.95, -1.9, 1.27, 0.15) + jewel(*BAL, 1.26, 0.1)
    reg = unary_union([disc(0.21), LineString([(0, 0), (0.62, 0.16)]).buffer(0.032), LineString([(0, 0), (0.26, -0.24)]).buffer(0.045)]).difference(disc(0.165))
    o.append(plate(reg, 0.035, "steel", (*BAL, 1.272), bevel=0.008))
    part(o, "hero_14_balance_cock")
    a = math.radians(152)
    o = [cyl(0.09, 1.5, "steel", (0, 0, 0), seg=16), plate(gear(0.42, 28, 0, depth=0.05), 0.42, "gold", (0, 0, 1.2), bevel=0.02), lathe([(0, 0), (0.34, 0), (0.28, 0.1), (0, 0.13)], "gold", (0, 0, 1.62), seg=32)]
    m = Matrix.Translation((2.55 * math.cos(a), 2.55 * math.sin(a), -0.08)) @ Matrix.Rotation(a, 4, "Z") @ Matrix.Rotation(math.pi / 2, 4, "Y")
    bpy.context.view_layer.update()
    for x in o:
        x.matrix_world = m @ x.matrix_world
    part(o, "hero_15_crown")
    return parts


# ------------------------------------------------------------------ the little watches on the line
def watches():
    r = 0.5
    join([lathe([(0, 0), (0.62, 0), (0.66, 0.03), (0.66, 0.1), (0.62, 0.14), (0.58, 0.14), (0.56, 0.11), (0, 0.11)], "darksteel", seg=40),
          lathe([(0.585, 0.14), (0.64, 0.14), (0.64, 0.155), (0.585, 0.155)], "brass", seg=40)], "w_pallet")
    lugs = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            lugs.append(cube((0.09, 0.2, 0.09), "steel", (sx * 0.26, sy * 0.5, 0.05), (sy * -0.25, 0, 0), 0.02, 2))
    join([lathe([(0, 0), (0.43, 0), (r - 0.01, 0.03), (r, 0.07), (r, 0.13), (0.47, 0.17), (0.43, 0.17), (0.42, 0.05), (0, 0.05)], "steel", seg=48),
          cyl(0.055, 0.09, "gold", (r - 0.01, 0, 0.09), (0, math.pi / 2, 0), 12, 0.01), *lugs], "w_case")
    mv = [cyl(0.41, 0.04, "perlage", (0, 0, 0.05), seg=36, c=0.008)]
    for x, y, g, t, m, z in ((-0.17, 0.14, 0.17, 24, "brass", 0.09), (0.08, 0.1, 0.13, 20, "gold", 0.1), (0.2, -0.06, 0.12, 18, "brass", 0.09)):
        mv.append(plate(gear(g, t, 4), 0.018, m, (x, y, z), bevel=0.004))
    mv.append(plate(disc(0.13, q=12).difference(disc(0.1, q=12)).union(LineString([(-0.11, 0), (0.11, 0)]).buffer(0.012)), 0.018, "gold", (-0.05, -0.23, 0.1), bevel=0.004))
    mv.append(plate(finger([(-0.32, -0.02), (-0.17, 0.14), (0.03, 0.33)], [0.05, 0.07, 0.05]), 0.02, "stripes", (0, 0, 0.112), bevel=0.005))
    for x, y in ((0.08, 0.1), (0.2, -0.06), (-0.05, -0.23)):
        mv.append(cyl(0.02, 0.015, "ruby", (x, y, 0.118), seg=10, c=0.004))
    join(mv, "w_movement")
    d = [cyl(0.415, 0.012, "dial", (0, 0, 0.136), seg=48, c=0.004)]
    for i in range(12):
        a = TAU * i / 12
        d.append(cube((0.075 if i % 3 == 0 else 0.05, 0.018, 0.012), "gold", (0.345 * math.cos(a), 0.345 * math.sin(a), 0.153), (0, 0, a), 0.003))
    d.append(lathe([(0.075, 0.148), (0.085, 0.148), (0.085, 0.153), (0.075, 0.153)], "gold", (0, -0.19, 0), seg=20))
    join(d, "w_dial")
    hand = lambda ln, w: Polygon([(-w, -0.05), (w, -0.05), (w * 1.6, ln * 0.45), (0, ln), (-w * 1.6, ln * 0.45)])
    join([plate(srot(hand(0.2, 0.014), 58, origin=(0, 0)), 0.01, "blued", (0, 0, 0.158), bevel=0.002), plate(srot(hand(0.32, 0.011), -60, origin=(0, 0)), 0.01, "blued", (0, 0, 0.168), bevel=0.002), cyl(0.025, 0.03, "gold", (0, 0, 0.156), seg=12, c=0.005)], "w_hands")
    join([lathe([(0.47, 0.165), (0.445, 0.19), (0.43, 0.19), (0.42, 0.165)], "gold", seg=48), lathe([(0.43, 0.175), (0.3, 0.2), (0.12, 0.208), (0, 0.21)], "crystal", seg=32)], "w_glass")
    join([cube((0.86, 0.86, 0.34), "box", (0, 0, 0.18), bevel=0.04, seg=2), cube((0.9, 0.9, 0.14), "boxlid", (0, 0, 0.41), bevel=0.04, seg=2),
          cube((0.13, 0.92, 0.5), "ribbon", (0, 0, 0.24), bevel=0.01), cube((0.92, 0.13, 0.5), "ribbon", (0, 0, 0.24), bevel=0.01),
          lathe([(0.05, 0), (0.13, 0.03), (0.14, 0.07), (0.05, 0.09)], "ribbon", (-0.09, 0, 0.49), (0, 0.5, 0), 12), lathe([(0.05, 0), (0.13, 0.03), (0.14, 0.07), (0.05, 0.09)], "ribbon", (0.09, 0, 0.49), (0, -0.5, 0), 12)], "w_box")


# ------------------------------------------------------------------ machines
def bolts(cx, cy, z, r, n, br=0.035, m="steel"):
    return [cyl(br, 0.04, m, (cx + r * math.cos(TAU * i / n), cy + r * math.sin(TAU * i / n), z), seg=6, c=0.008) for i in range(n)]


def arm():
    """A six-axis arm in four moving pieces; src/line.js bends it with two-bone IK."""
    join([cyl(0.42, 0.12, "darksteel", (0, 0, 0), seg=32, c=0.03), cyl(0.33, 0.42, "paintdark", (0, 0, 0.12), seg=32, c=0.04), *bolts(0, 0, 0.12, 0.375, 10)], "arm_base")
    join([cyl(0.31, 0.14, "paint", (0, 0, 0), seg=32, c=0.04), cube((0.16, 0.34, 0.42), "paint", (0, 0.17, 0.3), bevel=0.06, seg=2), cube((0.16, 0.34, 0.42), "paint", (0, -0.17, 0.3), bevel=0.06, seg=2),
          cyl(0.17, 0.62, "darksteel", (0, 0.31, 0.4), (math.pi / 2, 0, 0), 24, 0.03), cyl(0.1, 0.68, "brass", (0, 0.34, 0.4), (math.pi / 2, 0, 0), 20, 0.02),
          cube((0.24, 0.2, 0.2), "darksteel", (-0.26, 0, 0.16), bevel=0.04, seg=2)], "arm_turret")
    web = unary_union([disc(0.17), disc(0.13, 1.0, 0), Polygon([(0, 0.16), (1.0, 0.115), (1.0, -0.115), (0, -0.16)])])
    web = web.difference(unary_union([disc(0.06, x, 0) for x in (0.3, 0.5, 0.7)]))
    join([plate(web, 0.17, "paint", (0, 0.085, 0), (math.pi / 2, 0, 0), 0.03), cyl(0.1, 0.26, "darksteel", (1.0, 0.13, 0), (math.pi / 2, 0, 0), 20, 0.02), cyl(0.055, 0.3, "brass", (1.0, 0.15, 0), (math.pi / 2, 0, 0), 16, 0.01),
          tube([(0.05, 0.12, 0.13), (0.4, 0.15, 0.2), (0.75, 0.14, 0.17), (1.0, 0.1, 0.12)], 0.022, "rubber", smooth=True, res=2), cyl(0.045, 0.5, "steel", (0.2, 0, 0.17), (0, math.pi / 2, 0), 14, 0.01)], "arm_lower")
    web = unary_union([disc(0.12), disc(0.08, 1.0, 0), Polygon([(0, 0.11), (1.0, 0.07), (1.0, -0.07), (0, -0.11)])])
    join([plate(web, 0.13, "paint", (0, 0.065, 0), (math.pi / 2, 0, 0), 0.025), cube((0.3, 0.2, 0.2), "darksteel", (0.02, 0, 0.12), bevel=0.04, seg=2), cyl(0.07, 0.2, "darksteel", (1.0, 0.1, 0), (math.pi / 2, 0, 0), 16, 0.015),
          tube([(0.1, 0, 0.2), (0.5, 0, 0.19), (0.95, 0, 0.09)], 0.018, "rubber", smooth=True, res=2)], "arm_upper")
    g = [cyl(0.06, 0.2, "steel", (0, 0, -0.2), seg=16, c=0.01), cyl(0.11, 0.05, "darksteel", (0, 0, -0.24), seg=20, c=0.01), lathe([(0.11, -0.215), (0.122, -0.215), (0.122, -0.2), (0.11, -0.2)], "ledrole", seg=24)]
    for i in range(3):
        a = TAU * i / 3
        g += [cube((0.12, 0.03, 0.03), "steel", (0.12 * math.cos(a), 0.12 * math.sin(a), -0.25), (0, 0, a), 0.006), cyl(0.026, 0.07, "rubber", (0.17 * math.cos(a), 0.17 * math.sin(a), -0.33), seg=10, c=0.008)]
    join(g, "arm_grip")


def gantry(kind):
    """A press that straddles the belt (Y across it). The ram is its own moving object."""
    o = []
    for sy in (-1, 1):
        o += [cube((0.62, 0.3, 0.16), "darksteel", (0, sy * 1.02, 0.08), bevel=0.03), cube((0.4, 0.2, 2.3), "paintdark", (0, sy * 1.02, 1.3), bevel=0.05, seg=2),
              cyl(0.05, 1.5, "steel", (0.0, sy * 0.78, 0.92), seg=16, c=0.01), cube((0.3, 0.03, 0.5), "darksteel", (0, sy * 1.13, 1.0), bevel=0.01)]
        o += [cyl(0.022, 0.03, "steel", (x, sy * 1.14, z), (-sy * math.pi / 2, 0, 0), 6, 0.005) for x in (-0.12, 0.12) for z in (0.8, 1.2)]
        o += [cube((0.05, 0.02, 0.05), "led", (x, -1.135, 1.75), bevel=0.008) for x in (-0.1, 0, 0.1)] if sy < 0 else []
        o.append(tube([(0.12, sy * 1.0, 0.2), (0.3, sy * 1.12, 0.9), (0.26, sy * 1.1, 1.9), (0.1, sy * 0.9, 2.55)], 0.028, "copper", smooth=True, res=2))
    o += [cube((0.56, 2.36, 0.34), "paint", (0, 0, 2.52), bevel=0.07, seg=2), cyl(0.24, 0.5, "darksteel", (0, 0, 2.66), seg=28, c=0.04), cyl(0.17, 0.12, "brass", (0, 0, 3.16), seg=24, c=0.03), *bolts(0, 0, 3.14, 0.2, 8, 0.02)]
    o += [lathe([(0, 0), (0.12, 0), (0.13, 0.03), (0.11, 0.05), (0, 0.045)], "brass", (0.29, -0.6, 2.52), (0, math.pi / 2, 0), 24), lathe([(0, 0), (0.1, 0), (0, 0.004)], "cream", (0.337, -0.6, 2.52), (0, math.pi / 2, 0), 24)]
    ram = [cyl(0.09, 1.1, "steel", (0, 0, 0.2), seg=20, c=0.01), cyl(0.3, 0.14, "darksteel", (0, 0, 0.08), seg=32, c=0.03), cyl(0.36, 0.08, "brass", (0, 0, 0), seg=32, c=0.02), cube((0.24, 1.72, 0.12), "steel", (0, 0, 0.3), bevel=0.03)]
    return o, ram


def scanner():
    ring = Point(0, 0).buffer(1.12, 40).difference(Point(0, 0).buffer(0.86, 40)).intersection(sbox(-2, -0.55, 2, 2))
    o = [plate(ring, 0.42, "cream", (0.21, 0, 0.95), (math.pi / 2, 0, math.pi / 2), 0.04), cube((0.6, 0.44, 0.6), "paintdark", (0, 1.0, 0.3), bevel=0.05, seg=2), cube((0.6, 0.44, 0.6), "paintdark", (0, -1.0, 0.3), bevel=0.05, seg=2)]
    inner = Point(0, 0).buffer(0.87, 40).difference(Point(0, 0).buffer(0.84, 40)).intersection(sbox(-2, -0.4, 2, 2))
    o.append(plate(inner, 0.08, "scanlight", (0.04, 0, 0.95), (math.pi / 2, 0, math.pi / 2), 0.005))
    o += [cube((0.03, 0.05, 0.05), "led", (0.22, 0.99 * math.cos(a), 0.95 + 0.99 * math.sin(a)), bevel=0.006) for a in (0.5, 0.8, 1.1, 2.04, 2.34, 2.64)]
    o += [cube((0.5, 0.5, 0.3), "darksteel", (0, 0, 2.12), bevel=0.05, seg=2), tube([(0, 0.2, 2.2), (0, 0.8, 2.4), (0, 1.25, 1.6), (0, 1.2, 0.3)], 0.035, "rubber", smooth=True)]
    return o


def laser():
    o = [cube((0.5, 0.5, 0.5), "paintdark", (0, 1.05, 0.25), bevel=0.05, seg=2), cube((0.24, 0.24, 1.6), "paint", (0, 1.05, 1.2), bevel=0.05, seg=2), cube((0.26, 1.2, 0.24), "paint", (0, 0.55, 1.95), bevel=0.05, seg=2),
         cyl(0.16, 0.5, "darksteel", (0, 0, 1.55), seg=28, c=0.03), lathe([(0.12, 0), (0.05, -0.28), (0.03, -0.28), (0.03, 0)], "brass", (0, 0, 1.55), seg=24), lathe([(0.16, 0.0), (0.172, 0.0), (0.172, 0.03), (0.16, 0.03)], "led", (0, 0, 1.75), seg=28),
         tube([(0, 0, 2.02), (0.05, 0.1, 2.5), (0.05, 0.7, 2.55), (0, 1.1, 2.0)], 0.035, "rubber", smooth=True)]
    for i in range(6):
        o.append(lathe([(0.16, 0), (0.2, 0), (0.2, 0.02), (0.16, 0.02)], "steel", (0, 0, 1.82 + i * 0.035), seg=28))
    return o


STATIONS = {5: "press", 8: "arm", 11: "laser", 14: "arm", 17: "arm", 20: "press", 23: "scanner", 26: "press"}


# ------------------------------------------------------------------ the hall
def hall():
    o = []
    # Belt bed: two rails and a deck following the stadium.
    line = LineString([path(PERIM * i / 160)[0].to_tuple() for i in range(161)])
    ring = Polygon(line.coords)
    deck = ring.buffer(0.78, 24).difference(ring.buffer(-0.78, 24))
    o += [plate(deck, 0.12, "darksteel", (0, 0, 0.38), bevel=0.02), plate(ring.buffer(0.92, 24).difference(ring.buffer(0.76, 24)), 0.3, "brass", (0, 0, 0.36), bevel=0.03), plate(ring.buffer(-0.76, 24).difference(ring.buffer(-0.92, 24)), 0.3, "brass", (0, 0, 0.36), bevel=0.03)]
    for i in range(N * 2):
        p, a = path(PITCH * (i + 0.5) / 2)
        for side in (-1, 1):
            n = Vector((-math.sin(a), math.cos(a))) * side * 0.84
            if i % 2 == 0:
                o += [cube((0.12, 0.12, 0.36), "darksteel", (p.x + n.x, p.y + n.y, 0.18), (0, 0, a), 0.02), cyl(0.1, 0.03, "steel", (p.x + n.x, p.y + n.y, 0), seg=12, c=0.01)]
            else:
                o.append(cyl(0.035, 0.03, "steel", (p.x + n.x, p.y + n.y, 0.655), seg=8, c=0.008))
    # Dais: stepped, with a marker ring.
    o += [lathe([(0, 0), (4.0, 0), (4.0, 0.16), (3.9, 0.2), (3.55, 0.2), (3.55, 0.36), (3.45, 0.4), (3.1, 0.4), (3.1, 0.56), (3.0, 0.6), (0, 0.6)], "stone", seg=96),
          lathe([(3.56, 0.2), (3.72, 0.2), (3.72, 0.225), (3.56, 0.225)], "brass", seg=96), lathe([(2.72, 0.6), (2.86, 0.6), (2.86, 0.63), (2.72, 0.63)], "brass", seg=96), lathe([(3.95, 0.06), (4.02, 0.06), (4.02, 0.1), (3.95, 0.1)], "daislight", seg=96)]
    for i in range(48):
        a = TAU * i / 48
        o.append(cube((0.16, 0.05, 0.03), "brass", (3.28 * math.cos(a), 3.28 * math.sin(a), 0.41), (0, 0, a), 0.008))
    # The cradle the hero hangs in: two posts with trunnions and a counterweighted foot.
    for sx in (-1, 1):
        o += [cube((0.34, 0.7, 0.2), "darksteel", (sx * 3.0, 0.1, 0.68), bevel=0.04, seg=2), lathe([(0.2, 0), (0.24, 0.1), (0.13, 0.3), (0.11, 1.2), (0.16, 1.32), (0.11, 1.42), (0.11, 2.5), (0.17, 2.65), (0.17, 2.75), (0, 2.8)], "brass", (sx * 3.0, 0.1, 0.76), seg=28),
              cyl(0.2, 0.5, "darksteel", (sx * 3.0 - sx * 0.3, 0.1, 3.35), (0, sx * math.pi / 2, 0), 24, 0.04), cyl(0.13, 0.62, "brass", (sx * 3.0 - sx * 0.36, 0.1, 3.35), (0, sx * math.pi / 2, 0), 20, 0.03)]
    # The hall wall: brick between piers, tall arched windows, a cornice.
    WR, n = 13.6, 11
    span = math.radians(212)
    a0 = math.pi / 2 - span / 2
    da = span / n
    chord = 2 * WR * math.sin(da / 2)
    arch = lambda w, h0, h1: unary_union([sbox(-w, h0, w, h1), disc(w, 0, h1, 20)])
    for i in range(n):
        a = a0 + da * (i + 0.5)
        d = WR * math.cos(da / 2)
        base = Matrix.Translation((d * math.cos(a), d * math.sin(a), 0)) @ Matrix.Rotation(a - math.pi / 2, 4, "Z")
        rot = (math.pi / 2, 0, a - math.pi / 2)
        at = lambda x, y, z: tuple(base @ Vector((x, y, z)))
        wall = sbox(-chord / 2 - 0.02, 0, chord / 2 + 0.02, 9.6).difference(arch(1.15, 2.2, 6.2))
        o.append(plate(wall, 0.35, "brick", at(0, 0.35, 0), rot, 0.02))
        o.append(plate(arch(1.32, 2.05, 6.2).difference(arch(1.12, 2.25, 6.2)), 0.5, "stone", at(0, 0.32, 0), rot, 0.04))
        o.append(plate(arch(1.13, 2.24, 6.2), 0.02, "window", at(0, 0.3, 0), rot, 0.002))
        bars = [sbox(x - 0.03, 2.2, x + 0.03, 7.25) for x in (-0.56, 0, 0.56)] + [sbox(-1.13, z - 0.03, 1.13, z + 0.03) for z in (3.0, 3.8, 4.6, 5.4, 6.2)]
        o.append(plate(unary_union(bars).intersection(arch(1.14, 2.2, 6.2)), 0.09, "darksteel", at(0, 0.24, 0), rot, 0.012))
        o.append(cube((2.9, 0.5, 0.16), "stone", at(0, -0.05, 2.0), (0, 0, a - math.pi / 2), 0.03))
    for i in range(n + 1):
        a = a0 + da * i
        x, y = (WR - 0.2) * math.cos(a), (WR - 0.2) * math.sin(a)
        o += [cube((0.62, 0.62, 9.6), "brickdark", (x, y, 4.8), (0, 0, a), 0.04), cube((0.8, 0.8, 0.5), "stone", (x, y, 0.25), (0, 0, a), 0.05), cube((0.8, 0.8, 0.28), "stone", (x, y, 7.9), (0, 0, a), 0.05)]
        # roof trusses meeting at a ring over the hero
        ix, iy = 3.4 * math.cos(a), 3.4 * math.sin(a)
        top, bot = 9.9, 9.1
        o += [tube([(x, y, bot), (ix, iy, top + 0.6)], 0.07, "darksteel", res=1), tube([(x, y, top), (ix, iy, top + 1.4)], 0.07, "darksteel", res=1)]
        for k in range(6):
            t, u = k / 6, (k + 0.5) / 6
            q = lambda f, lo: (x + (ix - x) * f, y + (iy - y) * f, (bot + (top + 0.6 - bot) * f) if lo else (top + 1.4 * f))
            o += [tube([q(t, True), q(u, False)], 0.035, "darksteel", res=0), tube([q(u, False), q((k + 1) / 6, True)], 0.035, "darksteel", res=0)]
    arc = LineString([((WR - 0.1) * math.cos(a0 + span * i / 60), (WR - 0.1) * math.sin(a0 + span * i / 60)) for i in range(61)])
    o += [plate(arc.buffer(0.42, cap_style=2), 0.3, "stone", (0, 0, 9.45), bevel=0.05), plate(arc.buffer(0.3, cap_style=2), 0.22, "stone", (0, 0, 0.0), bevel=0.04)]
    # Pipes along the wall, with clamps and valves.
    for z, r, m in ((1.45, 0.09, "copper"), (1.18, 0.06, "brass"), (8.4, 0.12, "copper")):
        pts = [((WR - 0.62) * math.cos(a0 + span * i / 60), (WR - 0.62) * math.sin(a0 + span * i / 60), z) for i in range(61)]
        o.append(tube(pts, r, m, res=2))
        for i in range(0, 61, 5):
            a = a0 + span * i / 60
            o.append(cyl(r * 1.45, 0.09, "darksteel", pts[i], (math.pi / 2, 0, a), 16, 0.01))
    for i in (8, 21, 39, 52):
        a = a0 + span * i / 60
        p = ((WR - 0.8) * math.cos(a), (WR - 0.8) * math.sin(a), 1.45)
        o += [lathe([(0.15, -0.02), (0.18, 0), (0.15, 0.02), (0.13, 0)], "paint", p, (math.pi / 2, 0, a + math.pi / 2), 24), cube((0.28, 0.03, 0.03), "paint", p, (0, 0, a + math.pi / 2), 0.008), cube((0.03, 0.03, 0.28), "paint", p, (0, 0, a), 0.008)]
    # Benches, parts cabinets, racks and crates round the edge.
    for i in range(n):
        a = a0 + da * (i + 0.5)
        rz = a - math.pi / 2
        g = []
        kind = i % 3
        if kind == 0:
            g += [cube((2.3, 0.6, 1.5), "paintdark", (0, 0, 0.8), bevel=0.04)]
            for c in range(6):
                for q in range(5):
                    g += [cube((0.34, 0.05, 0.24), "cream" if (c * 3 + q) % 7 else "paint", (-0.93 + c * 0.372, -0.31, 0.27 + q * 0.27), bevel=0.012), cyl(0.022, 0.03, "brass", (-0.93 + c * 0.372, -0.33, 0.27 + q * 0.27), (math.pi / 2, 0, 0), 8, 0.004)]
        elif kind == 1:
            g += [cube((2.4, 0.8, 0.09), "wood", (0, 0, 1.0), bevel=0.02), cube((2.2, 0.7, 0.05), "wood", (0, 0, 0.35), bevel=0.01)] + [cube((0.09, 0.09, 0.96), "darksteel", (x, y, 0.48), bevel=0.015) for x in (-1.1, 1.1) for y in (-0.32, 0.32)]
            for k in range(5):
                gg = random.uniform(0.12, 0.24)
                g.append(plate(gear(gg, 20, 4), 0.05, random.choice(["brass", "gold", "steel"]), (-0.9 + k * 0.42, random.uniform(-0.15, 0.15), 1.05), bevel=0.008))
            g += [cyl(0.12, 0.04, "darksteel", (0.95, 0.2, 1.045), seg=20), tube([(0.95, 0.2, 1.08), (0.95, 0.25, 1.5), (0.75, 0.05, 1.72)], 0.02, "brass"), lathe([(0.03, 0.1), (0.14, 0), (0.12, 0), (0.02, 0.08)], "paint", (0.75, 0.05, 1.62), (0.5, 0, 0), 20), lathe([(0, 0), (0.045, 0.02), (0, 0.05)], "bulb", (0.75, 0.04, 1.63), seg=12)]
        else:
            for z in (0.12, 0.72, 1.32):
                g.append(cube((2.3, 0.7, 0.06), "wood", (0, 0, z), bevel=0.012))
                x = -0.98
                while x < 0.95:
                    w = random.uniform(0.24, 0.42)
                    h = random.uniform(0.2, 0.42)
                    g.append(cube((w - 0.04, 0.5, h), random.choice(["box", "boxlid", "cream", "wood"]), (x + w / 2, 0, z + 0.03 + h / 2), bevel=0.02))
                    x += w
            g += [cube((0.07, 0.07, 1.9), "darksteel", (x, y, 0.95), bevel=0.012) for x in (-1.12, 1.12) for y in (-0.32, 0.32)]
        o += moved(g, (12.2 * math.cos(a), 12.2 * math.sin(a), 0), rz)
    # Pendant lamps over the line.
    for i in range(10):
        p, _ = path(PERIM * (i + 0.5) / 10)
        k = 1.18
        if p.y < -3:
            continue
        o += [tube([(p.x * k, p.y * k, 5.3), (p.x * k, p.y * k, 10.6)], 0.018, "rubber", res=1), lathe([(0.05, 0.42), (0.12, 0.36), (0.16, 0.24), (0.5, 0.02), (0.52, 0), (0.48, 0.0), (0.14, 0.2), (0.05, 0.22)], "paint", (p.x * k, p.y * k, 4.95), seg=36), lathe([(0, -0.02), (0.1, 0.03), (0.12, 0.1), (0, 0.2)], "bulb", (p.x * k, p.y * k, 5.0), seg=16)]
    # The gatehouse at the back, where pallets go in empty and boxes come out.
    gate = sbox(-1.35, 0, 1.35, 2.5).difference(sbox(-0.82, -1, 0.82, 1.5))
    for x in (-3.3, 3.3):
        o.append(plate(gate, 0.24, "paintdark", (x - 0.12, R, 0), (math.pi / 2, 0, math.pi / 2), 0.03))
        o += [cube((0.03, 0.18, 0.05), "led", (x + math.copysign(0.13, x), R + y, 1.72), bevel=0.01) for y in (-0.4, 0, 0.4)]
    o += [cube((6.6, 0.16, 1.9), "paintdark", (0, R + 1.25, 1.55), bevel=0.03), cube((6.6, 0.16, 1.9), "paintdark", (0, R - 1.25, 1.55), bevel=0.03), cube((7.0, 2.9, 0.16), "paint", (0, R, 2.56), bevel=0.05, seg=2)]
    o += [cube((0.7, 0.05, 0.9), "darksteel", (-2.4 + i * 1.2, R - 1.34, 1.5), bevel=0.02) for i in range(5)]
    for i in range(3):
        o += [cyl(0.24, 0.5, "darksteel", (-1.8 + i * 1.8, R, 2.62), seg=24, c=0.04), lathe([(0.24, 0), (0.34, 0.06), (0.34, 0.1), (0, 0.24)], "brass", (-1.8 + i * 1.8, R, 3.12), seg=24)]
    # Stations. Heading runs along the belt, so a station's X is along it and Y points inside.
    rams = []
    for k, kind in STATIONS.items():
        p, a = path(k * PITCH)
        if kind == "press":
            body, ram = gantry(kind)
            o += moved(body, (p.x, p.y, 0), a)
            for q in ram:
                bpy.data.objects.remove(q, do_unlink=True)
        elif kind == "scanner":
            o += moved(scanner(), (p.x, p.y, 0), a)
        elif kind == "laser":
            o += moved(laser(), (p.x, p.y, 0), a + math.pi)
        else:
            # a parts feeder beside each arm
            q = Vector((p.x, p.y)) + Vector((-math.sin(a), math.cos(a))) * 1.25 + Vector((math.cos(a), math.sin(a))) * 1.0
            o += [cyl(0.07, 0.6, "darksteel", (q.x, q.y, 0), seg=16), lathe([(0, 0.6), (0.3, 0.6), (0.44, 0.68), (0.44, 0.74), (0.4, 0.74), (0.3, 0.65), (0, 0.65)], "brass", (q.x, q.y, 0), seg=36)]
    # The reject bin, outside the line just after the scanner.
    p, a = path(24 * PITCH)
    g = [plate(sbox(-0.5, -0.4, 0.5, 0.4).difference(sbox(-0.42, -0.32, 0.42, 0.32)), 0.75, "paint", (0, 0, 0.1), bevel=0.02), cube((0.9, 0.7, 0.06), "darksteel", (0, 0, 0.12), bevel=0.01)]
    o += moved(g, (p.x + math.sin(a) * 1.55, p.y - math.cos(a) * 1.55, 0), a)
    return o


hero()
watches()
arm()
body, ram = gantry("x")
for q in body:
    bpy.data.objects.remove(q, do_unlink=True)
join(ram, "press_ram")
join([cube((0.2, 1.46, 0.07), "slat", (0, 0, 0), bevel=0.018), cube((0.05, 0.1, 0.09), "brass", (0, 0.66, 0.0), bevel=0.01), cube((0.05, 0.1, 0.09), "brass", (0, -0.66, 0.0), bevel=0.01)], "belt_slat")
# Only surfaces with a texture need UVs, and UVs are the one thing quantizing can't shrink.
TEXTURED = {"stripes", "perlage", "brick", "wood"}
textured = lambda o: any(m.name in TEXTURED for m in o.data.materials)
surfaces, rest = [], []
for o in hall():
    (surfaces if textured(o) else rest).append(o)
join(surfaces, "hall_surfaces")
join(rest, "hall")
for o in bpy.data.objects:
    if o.type == "MESH" and not textured(o):
        while o.data.uv_layers:
            o.data.uv_layers.remove(o.data.uv_layers[0])

tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == "MESH"}
print("TRIS", sum(tris.values()), {k: v for k, v in sorted(tris.items(), key=lambda kv: -kv[1])[:12]})
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True, export_apply=False, export_materials="EXPORT", export_texcoords=True, export_animations=False)
