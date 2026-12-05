"""
Builds ClariBuddy's B-flat clarinet in Blender, from nothing but this file.

    Blender -b -P scripts/blender/build_clarinet.py -- export <out.glb>
    Blender -b -P scripts/blender/build_clarinet.py -- render <out-dir> [samples] [shots]
    Blender -b -P scripts/blender/build_clarinet.py -- compare <out-dir> [samples]

The instrument follows the reference model the user chose (TurboSquid 1035904),
measured off its straight front and side preview renders: the outline of every
joint, where the bands and joints fall, and where each key sits around the
body. Its maker's logos are left off.

`export` writes the model the app loads (assets/clarinet.glb): lighter meshes,
one node per piece, fingering keys tagged in each node's extras and the key
layout in the scene's extras (see useReference in src/three/scene/clarinetScene.js).
`render` lights a finer copy like the reference's studio shots and writes PNGs
with Cycles. `compare` renders flat front, left and right views framed like the
reference's, for checking the two side by side.

Everything below is laid out in "measured" units, as read off the reference
(bell rim at -0.02, the beak's tip at 10.554), and scaled into the app's units
(the instrument 10.48 long, bell rim at 0) at the end. Angles `phi` are the
reference's: 0 is the front, +90 the player's right, 180 the back. The app's
angle is -phi. Blender is Z-up; the front faces -Y.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['render', '/tmp']
MODE = ARGS[0]
OUT = ARGS[1]
SAMPLES = int(ARGS[2]) if len(ARGS) > 2 else 192
FINE = MODE != 'export'

SEG = 128 if FINE else 48       # around the body
SEG_S = 28 if FINE else 12      # around small parts
D2R = math.pi / 180
HEIGHT = 10.48
Y0, K = 0.02, 10.48 / 10.574    # measured -> app: y' = (y + Y0) * K, r' = r * K

# ---------------------------------------------------------------- the body
#
# Outside radius against height, from the bell's lip to the mouthpiece tip.

OUTLINE = [
    (0.110, 0.566), (0.140, 0.562), (0.170, 0.552), (0.190, 0.536), (0.215, 0.508), (0.250, 0.474), (0.286, 0.453), (0.322, 0.435),
    (0.358, 0.419), (0.393, 0.405), (0.429, 0.392), (0.465, 0.380), (0.501, 0.369), (0.536, 0.359),
    (0.572, 0.349), (0.608, 0.339), (0.644, 0.329), (0.679, 0.320), (0.715, 0.311), (0.751, 0.303),
    (0.787, 0.295), (0.822, 0.288), (0.858, 0.281), (0.894, 0.275), (0.930, 0.269), (0.965, 0.263),
    (1.001, 0.258), (1.037, 0.253), (1.073, 0.249), (1.108, 0.245), (1.144, 0.241), (1.180, 0.237),
    (1.216, 0.233), (1.252, 0.230), (1.287, 0.227), (1.323, 0.224), (1.359, 0.221), (1.395, 0.218),
    (1.430, 0.216), (1.466, 0.214), (1.502, 0.212), (1.538, 0.210), (1.573, 0.208), (1.609, 0.207),
    (1.645, 0.206),
    (5.455, 0.206), (5.500, 0.204), (8.607, 0.198), (8.690, 0.206),
    (8.770, 0.209), (8.844, 0.215), (8.919, 0.218), (8.993, 0.215), (9.068, 0.209), (9.142, 0.2035),
    (9.217, 0.200), (9.291, 0.196), (9.366, 0.191), (9.450, 0.188),
    (9.460, 0.186), (9.600, 0.184), (9.640, 0.172), (9.700, 0.166), (10.030, 0.157), (10.111, 0.152),
    (10.185, 0.155), (10.259, 0.154), (10.334, 0.153), (10.420, 0.152), (10.490, 0.151), (10.545, 0.150),
    (10.562, 0.135), (10.574, 0.0),
]
BELL_TOP, MID, UJ_TOP, BARREL_TOP = 1.715, 5.455, 8.68, 9.45
BANDS = [(1.647, 1.783, 0.214), (5.396, 5.515, 0.212), (8.607, 8.748, 0.210), (9.385, 9.512, 0.196)]


def interp(table, y):
    if y <= table[0][0]:
        return table[0][1]
    for (y0, r0), (y1, r1) in zip(table, table[1:]):
        if y <= y1:
            return r0 + (r1 - r0) * (y - y0) / (y1 - y0) if y1 > y0 else r1
    return table[-1][1]


def rb(y):
    """The wood's outside radius at height y (measured units)."""
    return interp(OUTLINE, y)


# ---------------------------------------------------------------- geometry helpers

def P(phi, R, y):
    a = phi * D2R
    return Vector((-math.sin(a) * R, -math.cos(a) * R, y))


def N(phi):
    a = phi * D2R
    return Vector((-math.sin(a), -math.cos(a), 0.0))


def TAN(phi):
    a = phi * D2R
    return Vector((-math.cos(a), math.sin(a), 0.0))


def frame(n, up=Vector((0, 0, 1))):
    """A rotation whose local Z is `n` and whose local Y leans toward `up`."""
    n = n.normalized()
    x = up.cross(n)
    if x.length < 1e-6:
        x = Vector((1, 0, 0)).cross(n)
    x.normalize()
    y = n.cross(x).normalized()
    return Matrix((x, y, n)).transposed().to_4x4()


def at(phi, y, R):
    m = frame(N(phi))
    m.translation = P(phi, R, y)
    return m


def lathe_bm(bm, prof, seg, closed=True, matrix=None):
    before = set(bm.verts)
    rings = []
    for r, z in prof:
        if r <= 1e-9:
            rings.append([bm.verts.new((0.0, 0.0, z))])
            continue
        rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)])
    count = len(rings) if closed else len(rings) - 1
    for j in range(count):
        a, b = rings[j], rings[(j + 1) % len(rings)]
        for i in range(seg):
            i2 = (i + 1) % seg
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                face = (a[0], b[i2], b[i])
            elif len(b) == 1:
                face = (a[i], a[i2], b[0])
            else:
                face = (a[i], a[i2], b[i2], b[i])
            try:
                bm.faces.new(face)
            except ValueError:
                pass
    if matrix is not None:
        bmesh.ops.transform(bm, matrix=matrix, verts=[v for v in bm.verts if v not in before])


def densify(pts, vals, steps):
    """Catmull-Rom through pts, with per-point values carried along linearly."""
    pts = [Vector(p) for p in pts]
    out_p, out_v = [], []
    if len(pts) < 3:
        for i in range(len(pts) - 1):
            for s in range(steps):
                t = s / steps
                out_p.append(pts[i].lerp(pts[i + 1], t))
                out_v.append(tuple(a + (b - a) * t for a, b in zip(vals[i], vals[i + 1])))
        out_p.append(pts[-1])
        out_v.append(vals[-1])
        return out_p, out_v
    ext = [pts[0] * 2 - pts[1]] + pts + [pts[-1] * 2 - pts[-2]]
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        for s in range(steps):
            t = s / steps
            out_p.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
            va, vb = vals[i - 1], vals[i]
            out_v.append(tuple(a + (b - a) * t for a, b in zip(va, vb)))
    out_p.append(pts[-1])
    out_v.append(vals[-1])
    return out_p, out_v


def loft_bm(bm, pts, hw, ht, up=None, ex=0.55, steps=None, n_sec=None):
    """
    Sweeps a rounded, flattened section along a path: arms, straps and
    touch-pieces. hw/ht are the half width and half thickness at each point;
    the thickness points along `up` (default: straight out from the axis), so
    the broad face lies on the body.
    """
    steps = steps or (8 if FINE else 3)
    n_sec = n_sec or (20 if FINE else 10)
    vals = [(w, t) for w, t in zip(hw, ht)]
    if up is not None:
        vals = [(w, t, u.x, u.y, u.z) for (w, t), u in zip(vals, up)]
    ps, vs = densify(pts, vals, steps)
    rings = []
    for i, p in enumerate(ps):
        tg = (ps[min(i + 1, len(ps) - 1)] - ps[max(i - 1, 0)])
        tg = tg.normalized() if tg.length > 1e-9 else Vector((0, 0, 1))
        v = vs[i]
        if up is not None:
            n = Vector(v[2:5])
        else:
            n = Vector((p.x, p.y, 0.0))
            n = n.normalized() if n.length > 1e-6 else Vector((0, -1, 0))
        n = n - tg * n.dot(tg)
        n = n.normalized() if n.length > 1e-6 else Vector((0, 0, 1))
        u = tg.cross(n)
        w, t = max(v[0], 2e-4), max(v[1], 2e-4)
        ring = []
        for k in range(n_sec):
            th = 2 * math.pi * k / n_sec
            c, s = math.cos(th), math.sin(th)
            ring.append(bm.verts.new(p + u * (math.copysign(abs(c) ** ex, c) * w) + n * (math.copysign(abs(s) ** ex, s) * t)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(n_sec):
            try:
                bm.faces.new((a[k], a[(k + 1) % n_sec], b[(k + 1) % n_sec], b[k]))
            except ValueError:
                pass
    for ring, p in ((rings[0], ps[0]), (rings[-1], ps[-1])):
        c = bm.verts.new(p)
        for k in range(n_sec):
            try:
                bm.faces.new((ring[k], ring[(k + 1) % n_sec], c))
            except ValueError:
                pass


def tube_bm(bm, pts, radius, seg=None):
    """A round bar along a polyline."""
    loft_bm(bm, pts, [radius] * len(pts), [radius] * len(pts), ex=1.0, n_sec=seg or SEG_S, steps=6 if len(pts) > 2 else 1)


class Part:
    """Geometry collected into one object."""

    def __init__(self, name, mat, **extras):
        self.name, self.mat, self.extras = name, mat, extras
        self.bm = bmesh.new()

    def lathe(self, prof, seg=None, closed=True, matrix=None):
        lathe_bm(self.bm, prof, seg or SEG, closed, matrix)
        return self

    def loft(self, pts, hw, ht, up=None, ex=0.55, steps=None):
        loft_bm(self.bm, pts, hw, ht, up, ex, steps)
        return self

    def tube(self, pts, radius, seg=None):
        tube_bm(self.bm, pts, radius, seg)
        return self

    def build(self, smooth_angle=40):
        bm = self.bm
        bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=1e-7)
        bmesh.ops.dissolve_degenerate(bm, edges=list(bm.edges), dist=1e-7)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        me = bpy.data.meshes.new(self.name)
        bm.to_mesh(me)
        bm.free()
        for p in me.polygons:
            p.use_smooth = True
        me.use_auto_smooth = True
        me.auto_smooth_angle = smooth_angle * D2R
        ob = bpy.data.objects.new(self.name, me)
        ob.data.materials.append(self.mat)
        for k, v in self.extras.items():
            ob[k] = v
        bpy.context.scene.collection.objects.link(ob)
        return ob


# ---------------------------------------------------------------- materials

def principled(name, base, metallic=0.0, rough=0.4, coat=0.0, coat_rough=0.05, spec=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*base, 1)
    b.inputs['Metallic'].default_value = metallic
    b.inputs['Roughness'].default_value = rough
    b.inputs['Clearcoat'].default_value = coat
    b.inputs['Clearcoat Roughness'].default_value = coat_rough
    b.inputs['Specular'].default_value = spec
    return m


def grain(mat, color2, rough_mix):
    """Fine streaks running down the wood, in colour and in sheen."""
    nt = mat.node_tree
    b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (90.0, 90.0, 2.2)
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 2.5
    noise.inputs['Detail'].default_value = 14.0
    noise.inputs['Distortion'].default_value = 0.8
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.38
    ramp.color_ramp.elements[1].position = 0.72
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    nt.links.new(mp.outputs['Vector'], noise.inputs['Vector'])
    nt.links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    mix = nt.nodes.new('ShaderNodeMixRGB')
    mix.inputs['Color1'].default_value = b.inputs['Base Color'].default_value
    mix.inputs['Color2'].default_value = (*color2, 1)
    nt.links.new(ramp.outputs['Color'], mix.inputs['Fac'])
    nt.links.new(mix.outputs['Color'], b.inputs['Base Color'])
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs['To Min'].default_value = rough_mix[0]
    mr.inputs['To Max'].default_value = rough_mix[1]
    nt.links.new(ramp.outputs['Color'], mr.inputs['Value'])
    nt.links.new(mr.outputs['Result'], b.inputs['Roughness'])


def hammered(mat, scale=11.0, strength=0.12):
    """The bands' dimpled, hand-hammered finish."""
    nt = mat.node_tree
    b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    vor = nt.nodes.new('ShaderNodeTexVoronoi')
    vor.feature = 'F1'
    vor.inputs['Scale'].default_value = scale
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = strength
    bump.inputs['Distance'].default_value = 0.02
    nt.links.new(tc.outputs['Object'], vor.inputs['Vector'])
    nt.links.new(vor.outputs['Distance'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])


# Near-black lacquered grenadilla: a glossy coat over fine, faint streaks, so
# the light shows as a soft line down the body instead of a grey haze.
WOOD = principled('grenadilla', (0.006, 0.0058, 0.0058), rough=0.34, coat=0.22, coat_rough=0.12, spec=0.35)
grain(WOOD, (0.016, 0.0155, 0.015), (0.30, 0.40))
EBONITE = principled('ebonite', (0.011, 0.011, 0.012), rough=0.14, coat=0.5, coat_rough=0.04)
REED = principled('reed', (0.030, 0.030, 0.031), rough=0.45)
METAL = principled('nickel silver', (0.90, 0.90, 0.89), metallic=1.0, rough=0.07)
BANDMET = principled('band', (0.90, 0.90, 0.89), metallic=1.0, rough=0.08)
hammered(BANDMET)
PAD = principled('pad', (0.30, 0.20, 0.11), rough=0.6)

# ---------------------------------------------------------------- build

for ob in list(bpy.data.objects):
    bpy.data.objects.remove(ob)

objects = []


def keep(ob):
    objects.append(ob)
    return ob


def piece_profile(y0, y1, bore, step=0.05):
    ys = {y0, y1}
    ys.update(y for y, _ in OUTLINE if y0 < y < y1)
    ys.update(y0 + i * step for i in range(1, int((y1 - y0) / step)))
    out = [(rb(y), y) for y in sorted(ys)]
    return [(bore, y0)] + out + [(bore, y1)]


# The bell: lip under the rim, flaring bore inside.
bell_out = [(rb(y), y) for y in sorted({0.11, BELL_TOP, *[y for y, _ in OUTLINE if 0.11 < y < BELL_TOP]})]
bell_in = [(0.100, BELL_TOP), (0.104, 1.40), (0.125, 1.05), (0.175, 0.72), (0.265, 0.45), (0.375, 0.27), (0.470, 0.13), (0.508, 0.04)]
bell = Part('bell', WOOD, wood=True).lathe([(0.530, 0.04)] + bell_out + bell_in)
lower = Part('lower joint', WOOD, wood=True).lathe(piece_profile(BELL_TOP, MID, 0.075))
upper = Part('upper joint', WOOD, wood=True).lathe(piece_profile(MID, UJ_TOP, 0.075))
barrel = Part('barrel', WOOD, wood=True).lathe(piece_profile(UJ_TOP, BARREL_TOP, 0.075, 0.03))
mouth = Part('mouthpiece', EBONITE, wood=True).lathe([(0.0, 9.44)] + [(rb(y), y) for y in sorted({9.44, *[y for y, _ in OUTLINE if y > 9.44 and y < 10.574], *[9.44 + 0.03 * i for i in range(1, 38)]})] + [(0.0, 10.574)], closed=False)

wood_objs = {n: keep(p.build(smooth_angle=30)) for n, p in
             (('bell', bell), ('lower', lower), ('upper', upper), ('barrel', barrel), ('mouth', mouth))}


def boolean(ob, cutter_part, op='DIFFERENCE'):
    c = cutter_part.build()
    mod = ob.modifiers.new('cut', 'BOOLEAN')
    mod.operation = op
    mod.object = c
    mod.solver = 'EXACT'
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(c)


def drill(joint, phi, y, r):
    """A tone hole straight through the wall, with a slight countersink."""
    cut = Part('cut', WOOD)
    m = frame(N(phi))
    m.translation = Vector((0, 0, y))
    R = rb(y)
    cut.lathe([(0.0, 0.05), (r, 0.05), (r, R - 0.012), (r + 0.010, R + 0.004), (r + 0.04, R + 0.3), (0.0, R + 0.3)],
              seg=SEG_S * 2 if FINE else 18, closed=False, matrix=m)
    boolean(wood_objs[joint], cut)


def slab(name, pts):
    cut = Part(name, EBONITE)
    vs = [cut.bm.verts.new(p) for p in pts]
    bmesh.ops.convex_hull(cut.bm, input=vs)
    return cut


# Mouthpiece: the flat table on the reed side (back, +Y) and the beak sloping
# down to the tip in front.
TABLE = 0.130


def beak_d(y):
    """How far in front of the axis the beak's face is at height y."""
    return 0.150 - (0.150 + TABLE) * (y - 10.07) / (10.56 - 10.07)


boolean(wood_objs['mouth'], slab('table', [Vector((x, d, z)) for x in (-0.5, 0.5) for d in (TABLE, 1.0) for z in (9.65, 10.7)]))
boolean(wood_objs['mouth'], slab('beak', [Vector((x, d, z)) for x in (-0.5, 0.5) for z in (9.95, 10.7) for d in (-beak_d(z), -1.0)]))
# Seen from the front the beak ends in a rounded tip.
plan = [(9.40, 0.30)]
for i in range(15):
    u = i / 14
    plan.append((10.20 + 0.38 * u, 0.157 * max(0.0, 1 - u ** 2.5) ** 0.4 + 0.002))
boolean(wood_objs['mouth'], slab('plan', [Vector((sx * w, d, z)) for z, w in plan for sx in (-1, 1) for d in (-0.5, 0.5)]),
        op='INTERSECT')

# Reed: black, as on the reference; flat on the table, the vamp thinning to the tip.
reed = Part('reed', REED, finish='reed')
RZ0, RZ1, RW = 9.66, 10.556, 0.078


def reed_t(z, x):
    base = 0.022 if z < 9.93 else 0.022 * (1 - (z - 9.93) / (RZ1 - 9.93)) ** 1.4 + 0.0025
    return base * (0.35 + 0.65 * math.sqrt(max(0.0, 1 - (x / RW) ** 2)))


def reed_hw(z):
    f = (z - (RZ1 - 0.07)) / 0.07
    return RW if f <= 0 else RW * math.sqrt(max(0.0, 1 - f * f * 0.5))


nz, nx = (50, 16) if FINE else (20, 8)
top, bot = [], []
for i in range(nz + 1):
    z = RZ0 + (RZ1 - RZ0) * i / nz
    hw = reed_hw(z)
    top.append([reed.bm.verts.new((-hw + 2 * hw * j / nx, TABLE + reed_t(z, -hw + 2 * hw * j / nx), z)) for j in range(nx + 1)])
    bot.append([reed.bm.verts.new((-hw + 2 * hw * j / nx, TABLE - 0.0005, z)) for j in range(nx + 1)])
for i in range(nz):
    for j in range(nx):
        reed.bm.faces.new((top[i][j], top[i][j + 1], top[i + 1][j + 1], top[i + 1][j]))
        reed.bm.faces.new((bot[i][j], bot[i + 1][j], bot[i + 1][j + 1], bot[i][j + 1]))
    for j in (0, nx):
        reed.bm.faces.new((bot[i][j], bot[i + 1][j], top[i + 1][j], top[i][j]))
for g in (0, nz):
    reed.bm.faces.new(bot[g] + list(reversed(top[g])))
keep(reed.build(smooth_angle=50))

# ---------------------------------------------------------------- metal: bands, rim, ligature



def band(part, y0, y1, rout):
    rin, w, b, g = rout - 0.022, y1 - y0, 0.006, 0.004
    yg = y0 + 0.78 * w
    prof = [(rin, y0), (rout - b, y0), (rout - 0.002, y0 + b)]
    for i in range(1, 6):
        yy = y0 + b + (yg - g - y0 - b) * i / 6
        prof.append((rout - 0.002 + 0.003 * math.sin(math.pi * i / 6), yy))
    prof += [(rout - 0.001, yg - g), (rout - g, yg), (rout - 0.001, yg + g), (rout - 0.001, y1 - b), (rout - b, y1), (rin, y1)]
    part.lathe(prof)


# One piece per band, so the app can hide the ones on joints it swaps out.
for i, (y0, y1, r) in enumerate(BANDS):
    b = Part('band %d' % (i + 1), BANDMET)
    band(b, y0, y1, r)
    keep(b.build())

# The rolled rim round the bell's mouth.
rim = Part('bell rim', METAL)
rim.lathe([(0.503, -0.004), (0.535, -0.020), (0.568, -0.002), (0.588, 0.035), (0.594, 0.070), (0.590, 0.100),
           (0.577, 0.121), (0.562, 0.128), (0.556, 0.100), (0.516, 0.025)])
keep(rim.build())

# Ligature: a sleeve with three windows, two screws on the back corner.
LIG0, LIG1 = 9.665, 10.06


def lig_r(y):
    return 0.177 + (0.170 - 0.177) * (y - LIG0) / (LIG1 - LIG0)


lig = Part('ligature', METAL)
lig.lathe([(lig_r(LIG0) - 0.011, LIG0), (lig_r(LIG0) - 0.003, LIG0), (lig_r(LIG0), LIG0 + 0.004),
           (lig_r(LIG1), LIG1 - 0.004), (lig_r(LIG1) - 0.003, LIG1), (lig_r(LIG1) - 0.011, LIG1)])
screws = Part('ligature screws', METAL)
for yc in (9.715, 10.03):
    # Screw: two lugs standing off the sleeve, the screw lying along the axis
    # through them, pointed toward the bell, a knurled knob toward the tip.
    for dy in (-0.032, 0.022):
        screws.lathe([(0.0, 0.0), (0.017, 0.0), (0.015, 0.075), (0.019, 0.090), (0.019, 0.112), (0.0, 0.112)], seg=SEG_S,
                     matrix=at(137, yc + dy, 0.165))
    c = P(137, 0.265, yc)
    screws.tube([c + Vector((0, 0, -0.065)), c + Vector((0, 0, 0.040))], 0.015)
    screws.lathe([(0.0, -0.065), (0.018, -0.065), (0.006, -0.10), (0.0, -0.102)], seg=SEG_S, matrix=Matrix.Translation(c))
    knob = [(0.0, 0.0), (0.030, 0.0), (0.035, 0.008)]
    for k in range(9):
        knob.append((0.035 if k % 2 == 0 else 0.032, 0.012 + 0.0045 * k))
    knob += [(0.035, 0.054), (0.030, 0.060), (0.0, 0.060)]
    screws.lathe(knob, seg=SEG_S, matrix=Matrix.Translation(c + Vector((0, 0, 0.040))))
lig_ob = keep(lig.build())
keep(screws.build())


def window(phi_c, half, z0=9.785, z1=9.98):
    pts = []
    for k in range(28):
        th = 2 * math.pi * k / 28
        a, b = math.cos(th), math.sin(th)
        ph = phi_c + half * math.copysign(abs(a) ** 0.35, a)
        z = (z0 + z1) / 2 + (z1 - z0) / 2 * math.copysign(abs(b) ** 0.35, b)
        for R in (0.12, 0.26):
            pts.append(P(ph, R, z))
    return slab('window', pts)


for phi_c, half in ((0, 44), (96, 30), (-96, 30)):
    boolean(lig_ob, window(phi_c, half))

# ---------------------------------------------------------------- keywork

m_lower = Part('lower keywork', METAL)
m_upper = Part('upper keywork', METAL)
PADS = Part('pads', PAD, finish='pad')
CHIM = Part('tone hole chimneys', WOOD, wood=True)
tagged = {}
ANCH = {}


def key_part(key, role):
    p = tagged.get((key, role))
    if not p:
        p = tagged[(key, role)] = Part(f'{key}_{role}', METAL, key=key, role=role)
    return p


def rod(part, phi, R, y0, y1, r=0.0135):
    part.tube([P(phi, R, y0), P(phi, R, y1)], r)


def post(part, phi, y, R_top, ball=0.025):
    base = rb(y) - 0.012
    m = frame(N(phi))
    m.translation = Vector((0, 0, y))
    prof = [(0.0, base), (0.034, base), (0.034, base + 0.012), (0.019, base + 0.028), (0.016, R_top - ball * 0.7)]
    for i in range(1, 9):
        a = -math.pi / 2 + math.pi * i / 8
        prof.append((ball * math.cos(a), R_top + ball * math.sin(a)))
    prof[-1] = (0.0, R_top + ball)
    part.lathe(prof, seg=SEG_S, closed=False, matrix=m)


def rod_with_posts(part, phi, R, y0, y1, posts):
    rod(part, phi, R, y0, y1)
    for y in posts:
        post(part, phi, y, R)


def sleeve(part, phi, R, y, length=0.07):
    part.tube([P(phi, R, y - length / 2), P(phi, R, y + length / 2)], 0.019)


def cup(part, phi, y, rc, lift=0.012, h=0.034):
    """A pad cup: thick, flat-topped, the pad showing under its rim. Returns the top's height."""
    R = rb(y) + lift
    m = at(phi, y, R)
    part.lathe([(0.0, 0.0), (rc - 0.004, 0.0), (rc, 0.005), (rc, h - 0.008), (rc - 0.007, h), (rc * 0.55, h + 0.003), (0.0, h + 0.004)],
               seg=SEG_S * 2 if FINE else 18, closed=False, matrix=m)
    PADS.lathe([(0.0, -0.014), (rc * 0.90, -0.014), (rc * 0.92, -0.006), (rc * 0.90, 0.001), (0.0, 0.001)],
               seg=SEG_S * 2 if FINE else 14, closed=False, matrix=m)
    return R + h


def washer(part, phi, y, ri, ro, h=0.026, lift=0.012):
    """A ring key's ring: a broad, rounded band standing just off its hole."""
    R = rb(y) + lift
    m = at(phi, y, R)
    n = 20 if FINE else 10
    cr, hw, hh = (ri + ro) / 2, (ro - ri) / 2, h / 2
    prof = []
    for k in range(n):
        th = 2 * math.pi * k / n
        c, s = math.cos(th), math.sin(th)
        prof.append((cr + math.copysign(abs(c) ** 0.5, c) * hw, hh + math.copysign(abs(s) ** 0.5, s) * hh))
    part.lathe(prof, seg=SEG_S * 2 if FINE else 20, matrix=m)
    return R + h


def chimney(phi, y, r_hole, top):
    """A raised wooden rim round a tone hole, inside its ring."""
    m = frame(N(phi))
    m.translation = Vector((0, 0, y))
    base = rb(y) - 0.02
    CHIM.lathe([(r_hole, base), (r_hole + 0.012, base), (r_hole + 0.012, top - 0.003), (r_hole + 0.009, top), (r_hole, top)],
               seg=SEG_S * 2 if FINE else 18, matrix=m)


def arm(part, pts, w0, w1=None, t=0.013, up=None):
    """A flat arm along a path, broad face out, tapering from w0 to w1."""
    w1 = w0 if w1 is None else w1
    n = len(pts)
    hw = [(w0 + (w1 - w0) * i / max(1, n - 1)) / 2 for i in range(n)]
    part.loft(pts, hw, [t / 2] * n, up=up)


def stem(part, phi, y, R0, edge, rod_phi, rod_R, w0=0.055, w1=0.024, t=0.017, y1=None, start=0.55):
    """From the rim of a ring or cup round the body to its rod: a spade at the key, narrowing."""
    y1 = y if y1 is None else y1
    sgn = 1 if rod_phi > phi else -1
    R_key = R0
    phi0 = phi + sgn * (edge * start / R_key) / D2R
    phi1 = rod_phi - sgn * 4
    n = 6
    pts = []
    for i in range(n + 1):
        f = i / n
        pts.append(P(phi0 + (phi1 - phi0) * f, R_key + (rod_R - R_key) * f ** 1.3, y + (y1 - y) * f))
    hw = [(w0 + (w1 - w0) * min(1.0, (i / n) * 2.2)) / 2 for i in range(n + 1)]
    part.loft(pts, hw, [t / 2] * (n + 1))
    sleeve(part, rod_phi, rod_R, y1)
    if start < 0.8:
        # On a cup, the stem runs up over the lid to a point near its middle.
        def ang(f):
            return phi + sgn * (edge * f / R_key) / D2R
        part.loft([P(ang(0.06), R0 + 0.0135, y), P(ang(0.35), R0 + 0.013, y), P(phi0, R0 + 0.004, y)],
                  [0.002, w0 * 0.30, w0 * 0.5], [0.003, 0.008, t / 2], steps=6)


def shape(kind, t):
    if kind == 'oval':
        return math.sqrt(max(0.0, 1 - (2 * t - 1) ** 2)) ** 0.8
    if kind == 'paddle':
        return max(0.0, 1 - abs(2 * t - 1) ** 5) ** 0.22
    if kind == 'drop':      # broad end first, drawn out to a point
        b = 0.33
        return math.sqrt(max(0.0, 1 - ((b - t) / b) ** 2)) if t < b else max(0.0, 1 - ((t - b) / (1 - b)) ** 1.5) ** 0.9
    if kind == 'bulb':      # a short neck, then a big round bowl
        b = 0.42
        return 0.30 + 0.70 * math.sin(t / b * math.pi / 2) ** 1.2 if t < b else math.sqrt(max(0.0, 1 - ((t - b) / (1 - b)) ** 2))
    if kind == 'spoon':     # a neck, then a broad rounded end
        b = 0.62
        return 0.28 + 0.72 * math.sin(t / b * math.pi / 2) ** 1.3 if t < b else math.sqrt(max(0.0, 1 - ((t - b) / (1 - b)) ** 2))
    return 1.0


def touch(part, kind, phi, y, R, length, width, thick, tilt=0.0, flip=False, curl=0.0, face=None):
    """A flat touch-piece on the body's tangent plane at (phi, y), long axis up the body
    (turned `tilt` degrees toward +phi). `flip` puts the shape's first end toward +y."""
    n = N(phi if face is None else face)
    d = Vector((0, 0, 1)) * math.cos(tilt * D2R) + TAN(phi if face is None else face) * math.sin(tilt * D2R)
    if flip:
        d = -d
    c = P(phi, R, y)
    m = 16 if FINE else 8
    pts, hw, ht = [], [], []
    for i in range(m + 1):
        t = i / m
        f = shape(kind, t)
        pts.append(c + d * ((t - 0.5) * length) + n * (curl * (2 * t - 1) ** 2))
        hw.append(max(0.003, width / 2 * f))
        ht.append(max(0.003, thick / 2 * (0.35 + 0.65 * f ** 0.5)))
    part.loft(pts, hw, ht, up=[n] * len(pts), ex=0.6, steps=2)
    return c


def anchor(key, y, phi, R, pivot=None, reach=None):
    """Where the finger presses a key. `reach` (y, phi, R) is where the fingertip
    goes instead, for keys worked with the side of the finger."""
    ANCH[key] = {'y': y, 'phi': phi, 'R': R, 'pivot': pivot, 'reach': reach}


# ---- lower joint, front: three rings and a plate on the ring rod, the sliver
LRR = (68, 0.281)
rod_with_posts(m_lower, *LRR, 3.99, 5.20, (3.99, 4.66, 5.20))
for key, y in (('R3', 4.104), ('R2', 4.457), ('R1', 4.859)):
    top_ = washer(key_part(key, 'touch'), -4, y, 0.082, 0.119)
    chimney(-4, y, 0.068, top_ - 0.006)
    stem(key_part(key, 'arm'), -4, y, top_ - 0.01, 0.119, *LRR, start=0.85)
    anchor(key, y, -4, top_, LRR)
top_ = cup(m_lower, -2, 5.112, 0.089)
stem(m_lower, -2, 5.112, top_ - 0.012, 0.089, *LRR)
# The sliver key between R3 and R2.
m_lower.loft([P(58, 0.272, 4.405), P(42, 0.250, 4.385), P(22, 0.236, 4.345), P(5, 0.231, 4.31), P(-7, 0.229, 4.292)],
             [0.004, 0.009, 0.012, 0.010, 0.005], [0.006] * 5)

# ---- lower joint, right: the front rod, two big low cups, the right little-finger cluster
FRR = (0, 0.29)
rod_with_posts(m_lower, *FRR, 1.85, 3.95, (1.86, 2.62, 3.94))
for y, rc in ((2.05, 0.118), (3.198, 0.118)):
    top_ = cup(m_lower, 68, y, rc)
    stem(m_lower, 68, y, top_ - 0.012, rc, *FRR, w0=0.07, w1=0.022)
for key, y, phi in (('RpE', 3.82, 20), ('RpF', 3.63, 20), ('RpFs', 3.868, 44), ('RpGs', 3.675, 44)):
    c = touch(key_part(key, 'touch'), 'bulb', phi, y, 0.36, 0.175, 0.13, 0.052, tilt=-8, face=phi * 0.35)
    arm(key_part(key, 'arm'), [P(phi, 0.352, y - 0.065), P(phi * 0.75, 0.34, y - 0.11), P(phi * 0.35, 0.31, y - 0.15), P(4, 0.293, y - 0.17)], 0.034, 0.024, 0.017)
    sleeve(key_part(key, 'arm'), *FRR, y - 0.17)
    # Toward the outer edge of each spoon, the side the little finger comes from.
    anchor(key, y, phi + 8, 0.375, FRR)
# Pad high on the right side, on its own rod.
rod_with_posts(m_lower, 90, 0.27, 4.17, 5.03, (4.17, 5.03))
top_ = cup(m_lower, 140, 4.89, 0.072)
stem(m_lower, 140, 4.89, top_ - 0.012, 0.072, 90, 0.27)

# ---- lower joint, left: rods, low cups, the left little-finger keys and their long arms
rod_with_posts(m_lower, -130, 0.265, 1.86, 4.00, (1.86, 2.90, 3.98))
rod_with_posts(m_lower, -55, 0.27, 2.02, 2.34, (2.02, 2.34))
touch(m_lower, 'oval', -64, 1.86, 0.262, 0.075, 0.072, 0.024)
arm(m_lower, [P(-68, 0.258, 1.885), P(-90, 0.268, 1.905), P(-115, 0.27, 1.925), P(-126, 0.265, 1.93)], 0.018, 0.014, 0.011)
sleeve(m_lower, -130, 0.265, 1.93)
top_ = cup(m_lower, -90, 2.17, 0.07)
stem(m_lower, -90, 2.17, top_ - 0.012, 0.07, -55, 0.27, w0=0.04)
stem(m_lower, -90, 2.17, top_ - 0.012, 0.07, -130, 0.265, w0=0.04)
LLR = (-39, 0.27)
rod_with_posts(m_lower, *LLR, 3.04, 5.18, (3.06, 3.60, 4.40, 5.18))
top_ = cup(m_lower, -66, 2.72, 0.125)
stem(m_lower, -66, 2.72, top_ - 0.012, 0.125, *FRR, w0=0.07, w1=0.022)
top_ = cup(m_lower, -85, 3.57, 0.10)
stem(m_lower, -85, 3.57, top_ - 0.012, 0.10, *LLR, w0=0.06)
for y in (4.31, 4.40, 4.48):
    post(m_lower, -90, y, 0.245, ball=0.016)
LP_ARMS = {
    'LpE': [P(-42, 0.345, 5.33), P(-50, 0.34, 5.15), P(-58, 0.33, 4.80), P(-62, 0.325, 4.40), P(-60, 0.32, 4.00),
            P(-56, 0.30, 3.72), P(-42, 0.272, 3.64)],
    'LpFs': [P(-55, 0.38, 5.22), P(-60, 0.37, 5.05), P(-64, 0.35, 4.70), P(-66, 0.335, 4.30), P(-63, 0.325, 3.98),
             P(-56, 0.30, 3.82), P(-42, 0.272, 3.74)],
    'LpF': [P(-72, 0.355, 5.26), P(-70, 0.35, 5.05), P(-70, 0.34, 4.70), P(-70, 0.33, 4.30), P(-67, 0.32, 4.08),
            P(-56, 0.30, 3.92), P(-42, 0.272, 3.84)],
}
for key, y, phi, R in (('LpE', 5.43, -42, 0.345), ('LpFs', 5.32, -55, 0.385), ('LpF', 5.36, -72, 0.36)):
    touch(key_part(key, 'touch'), 'spoon', phi, y, R, 0.22, 0.115, 0.045, face=phi - 20)
    arm(key_part(key, 'arm'), LP_ARMS[key], 0.040, 0.026, 0.019)
    sleeve(key_part(key, 'arm'), *LLR, LP_ARMS[key][-1].z)
    anchor(key, y + 0.04, phi, R + 0.025, LLR)

# Thumb rest: a curved plate on a post, up the back.
post(m_lower, 180, 4.14, 0.232)
tr_pts = [P(180, 0.226, 4.12), P(180, 0.238, 4.25), P(180, 0.262, 4.38), P(180, 0.292, 4.49), P(180, 0.305, 4.54)]
m_lower.loft(tr_pts, [0.026, 0.050, 0.064, 0.060, 0.040], [0.008, 0.022, 0.034, 0.030, 0.014])
anchor('thumbRest', 4.33, 180, 0.27)
# A short bar up the back toward the joint.
post(m_lower, 180, 4.97, 0.235, ball=0.015)
rod(m_lower, 180, 0.235, 4.97, 5.24)

# ---- the side trill keys: four touches at the joint, pads up the upper joint's right side
TRR = (101, 0.30)
rod_with_posts(m_upper, *TRR, 5.57, 7.75, (5.57, 6.55, 7.06, 7.75))
for i, (y, wy, lph) in enumerate(((5.22, 0.10, 0.22), (5.37, 0.10, 0.18), (5.50, 0.065, 0.11), (5.60, 0.065, 0.11))):
    key = 'RS4' if i == 0 else None
    tp = key_part('RS4', 'touch') if key else m_upper
    ap = key_part('RS4', 'arm') if key else m_upper
    touch(tp, 'paddle', 88, y, 0.45, lph, wy, 0.040, tilt=90)
    y_r = 5.64 + 0.08 * i
    arm(ap, [P(88, 0.43, y + 0.04), P(91, 0.40, y + 0.10), P(96, 0.345, (y + y_r) / 2 + 0.03), P(100, 0.305, y_r)], 0.024, 0.017, 0.012)
    sleeve(ap, *TRR, y_r)
    if key:
        # Pressed with the side of the index near its knuckle: the tip slides up
        # the front, between its ring and the plate.
        anchor('RS4', y, 88, 0.455, reach=(5.03, 14, 0.251))
for y, phi, rc in ((5.75, 145, 0.06), (6.15, 130, 0.06), (6.91, 130, 0.06), (7.52, 135, 0.065)):
    top_ = cup(m_upper, phi, y, rc)
    stem(m_upper, phi, y, top_ - 0.012, rc, *TRR, w0=0.045)
rod_with_posts(m_upper, 152, 0.26, 6.79, 7.10, (6.79, 7.10))

# ---- upper joint, front
URR = (73, 0.264)
rod_with_posts(m_upper, *URR, 5.57, 6.80, (5.57, 6.22, 6.80))
drill('upper', -5, 5.72, 0.055)
for key, y in (('L3', 6.133), ('L1', 6.655)):
    top_ = washer(key_part(key, 'touch'), -3, y, 0.066, 0.100)
    chimney(-3, y, 0.052, top_ - 0.006)
    stem(key_part(key, 'arm'), -3, y, top_ - 0.01, 0.100, *URR, start=0.85)
    anchor(key, y, -3, top_, URR)
top_ = cup(key_part('L2', 'touch'), -2, 6.364, 0.082)
stem(key_part('L2', 'arm'), -2, 6.364, top_ - 0.012, 0.082, *URR)
anchor('L2', 6.364, -2, top_, URR)

# The C#/G# lever: a strap round the front just above the joint, its spoon
# among the left little-finger keys.
touch(key_part('LpGs', 'touch'), 'paddle', -90, 5.535, 0.285, 0.25, 0.125, 0.034, tilt=90, curl=-0.025)
arm(key_part('LpGs', 'arm'), [P(69, 0.264, 5.68), P(55, 0.258, 5.625), P(30, 0.244, 5.60), P(0, 0.238, 5.59),
                              P(-30, 0.248, 5.595), P(-52, 0.272, 5.598), P(-68, 0.288, 5.578), P(-80, 0.291, 5.555)],
    0.040, 0.075, 0.018)
sleeve(key_part('LpGs', 'arm'), *URR, 5.68)
anchor('LpGs', 5.535, -90, 0.32, URR)

# Small sliver key on the front, its rod and pad on the left side.
LSR = (-55, 0.27)
rod_with_posts(m_upper, *LSR, 5.96, 6.27, (5.96, 6.27))
touch(m_upper, 'drop', 4, 5.94, 0.232, 0.10, 0.036, 0.018, tilt=90, flip=True)
arm(m_upper, [P(8, 0.232, 5.975), P(-15, 0.236, 6.00), P(-38, 0.252, 6.03), P(-51, 0.268, 6.045)], 0.012, 0.016, 0.010)
sleeve(m_upper, *LSR, 6.045)
top_ = cup(m_upper, -92, 6.08, 0.07)
stem(m_upper, -92, 6.08, top_ - 0.012, 0.07, *LSR, w0=0.045)

# Throat A: the teardrop above L1, its arm running up to the pad on the front.
touch(key_part('ThA', 'touch'), 'drop', -6, 6.95, rb(6.95) + 0.034, 0.32, 0.18, 0.048)
anchor('ThA', 6.95, -6, rb(6.95) + 0.047)
tha = key_part('ThA', 'arm')
arm(tha, [P(-3, 0.233, 7.08), P(-1, 0.236, 7.22), P(0, 0.244, 7.38), P(0, 0.246, 7.41)], 0.028, 0.022, 0.012)
top_ = cup(tha, 0, 7.44, 0.067)
# The crossbar it turns on.
for ph in (35, -19):
    post(m_upper, ph, 7.146, 0.258)
m_upper.tube([P(35 - 6 * i * 9 / 6, 0.258, 7.146) for i in range(7)], 0.0105)

# G-sharp: the long spoon down the left side, its arm across the front to the pad.
GSR = (-45, 0.26)
rod_with_posts(m_upper, *GSR, 7.04, 7.42, (7.04, 7.42))
touch(key_part('ThGs', 'touch'), 'spoon', -64, 6.78, 0.29, 0.36, 0.10, 0.036, flip=True, face=-42)
# The index rolls onto it from its ring: the tip goes up and round to the left.
anchor('ThGs', 6.72, -66, 0.30, reach=(6.86, -24, 0.25))
tgs = key_part('ThGs', 'arm')
arm(tgs, [P(-62, 0.282, 6.95), P(-55, 0.272, 7.01), P(-47, 0.262, 7.06)], 0.022, 0.018, 0.012)
sleeve(tgs, *GSR, 7.10)
arm(tgs, [P(-45, 0.262, 7.265), P(-25, 0.266, 7.265), P(0, 0.268, 7.265), P(22, 0.262, 7.265), P(34, 0.258, 7.265)], 0.022, 0.03, 0.012)
top_ = cup(tgs, 42, 7.265, 0.058)
sleeve(tgs, *GSR, 7.265)

# Thumb hole: a raised metal ring round it, on the back.
drill('upper', 180, 6.88, 0.046)
top_ = washer(key_part('T', 'touch'), 180, 6.88, 0.046, 0.068, h=0.022, lift=0.003)
chimney(180, 6.88, 0.040, top_ - 0.004)
anchor('T', 6.88, 180, top_)

# Register key: thumb spoon above the hole, arm up the back, pad on the right.
touch(key_part('REG', 'touch'), 'spoon', 172, 7.26, 0.245, 0.20, 0.085, 0.030, flip=True, face=148)
anchor('REG', 7.22, 180, 0.25)
reg = key_part('REG', 'arm')
arm(reg, [P(180, 0.232, 7.30), P(178, 0.236, 7.50), P(176, 0.240, 7.72), P(176, 0.240, 7.95), P(176, 0.238, 8.07)], 0.024, 0.020, 0.012)
arm(reg, [P(175, 0.240, 7.80), P(150, 0.245, 7.88), P(118, 0.244, 7.94), P(97, 0.236, 7.99)], 0.020, 0.024, 0.012)
top_ = cup(reg, 91, 8.026, 0.07)
rod_with_posts(m_upper, 168, 0.248, 7.70, 8.10, (7.70, 8.10))
sleeve(reg, 168, 0.248, 7.90, 0.12)

for p in (m_lower, m_upper, PADS, CHIM):
    keep(p.build())
for p in tagged.values():
    keep(p.build())

# Ring-key tone holes, after the chimneys are placed.
for joint, phi, y, r in (('lower', -4, 4.104, 0.068), ('lower', -4, 4.457, 0.068), ('lower', -4, 4.859, 0.068),
                         ('upper', -3, 6.133, 0.052), ('upper', -3, 6.655, 0.052)):
    drill(joint, phi, y, r)

# ---------------------------------------------------------------- into the app's units

MS = Matrix.Translation((0, 0, Y0 * K)) @ Matrix.Scale(K, 4)
for ob in objects:
    ob.data.transform(MS)
    ob.data.update()


def app_y(y):
    return round((y + Y0) * K, 4)


scene = bpy.context.scene
anchors_out = {}
for k, v in ANCH.items():
    a = {'y': app_y(v['y']), 'angle': round(-v['phi'], 2), 'r': round(v['R'] * K, 4)}
    if v['pivot']:
        p = P(v['pivot'][0], v['pivot'][1], 0) * K
        a['pivot'] = [round(p.x, 4), round(-p.y, 4)]
    if v['reach']:
        ry, rphi, rR = v['reach']
        a['reach'] = {'y': app_y(ry), 'angle': round(-rphi, 2), 'r': round(rR * K, 4)}
    anchors_out[k] = a
scene['source'] = 'ClariBuddy original model (scripts/blender/build_clarinet.py), after TurboSquid 1035904'
scene['height'] = HEIGHT
scene['profileStep'] = 0.05
scene['profile'] = [round(rb(i * 0.05 / K - Y0) * K, 4) for i in range(int(HEIGHT / 0.05) + 2)]
scene['anchors'] = anchors_out
scene['joints'] = {'bell': app_y(BELL_TOP), 'lower': app_y(MID), 'upper': app_y(UJ_TOP), 'barrel': app_y(BARREL_TOP)}

if MODE == 'export':
    bpy.ops.export_scene.gltf(
        filepath=OUT, export_format='GLB', export_extras=True, export_yup=True, export_apply=True,
        export_materials='EXPORT', export_normals=True, export_texcoords=False, export_colors=False,
        export_cameras=False, export_lights=False, use_selection=False,
    )
    tris = 0
    for o in objects:
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
    print('EXPORTED', OUT, 'objects', len(objects), 'triangles', tris)
    sys.exit(0)

# ---------------------------------------------------------------- studio

os.makedirs(OUT, exist_ok=True)
sc = scene
sc.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
try:
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    sc.cycles.device = 'GPU'
except Exception:
    sc.cycles.device = 'CPU'
sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = True
# Render each frame whole: tiles spill to temporary files on disk.
sc.cycles.use_auto_tile = False
sc.render.resolution_percentage = int(os.environ.get('PCT', '100'))
sc.cycles.max_bounces = 10
sc.cycles.glossy_bounces = 6
sc.view_settings.view_transform = 'Filmic'
sc.view_settings.look = 'Medium Contrast'
sc.render.film_transparent = False

world = bpy.data.worlds.new('studio')
world.use_nodes = True
bg = world.node_tree.nodes['Background']
bg.inputs['Color'].default_value = (0.88, 0.88, 0.90, 1)
bg.inputs['Strength'].default_value = 0.16
sc.world = world

# A seamless light-grey sweep: floor at z=0, curving up into a wall well
# behind anything lying on it.
sweep = Part('backdrop', principled('backdrop', (0.80, 0.80, 0.81), rough=0.85))
rows = []
for x in (-40, 40):
    row = []
    for i in range(81):
        t = i / 80
        if t < 0.4:
            yy, zz = -40 + 58 * (t / 0.4), 0.0
        else:
            q = (t - 0.4) / 0.6 * math.pi / 2
            yy, zz = 18 + 22 * math.sin(q), 22 * (1 - math.cos(q))
        row.append(sweep.bm.verts.new((x, yy, zz)))
    rows.append(row)
for i in range(80):
    sweep.bm.faces.new((rows[0][i], rows[1][i], rows[1][i + 1], rows[0][i + 1]))
backdrop = sweep.build(smooth_angle=80)


def area(name, loc, target, size, energy, color=(1, 1, 1), size_y=None):
    ld = bpy.data.lights.new(name, 'AREA')
    ld.energy = energy
    ld.color = color
    ld.shape = 'RECTANGLE'
    ld.size = size
    ld.size_y = size_y or size
    ob = bpy.data.objects.new(name, ld)
    ob.location = loc
    d = (Vector(target) - Vector(loc)).normalized()
    ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(ob)
    return ob


root = bpy.data.objects.new('clarinet', None)
sc.collection.objects.link(root)
for o in objects:
    o.parent = root



def rig(c):
    """Soft studio light around the subject at c: a broad overhead key, a cool
    rim from behind, a long strip for the line of light down the body, and a
    weak fill from the camera's side."""
    for o in list(sc.objects):
        if o.type == 'LIGHT':
            bpy.data.objects.remove(o)
    c = Vector(c)
    area('key', c + Vector((-3, -5, 11)), c, 9, 2600)
    area('rim', c + Vector((2, 9, 6)), c, 6, 1400, (0.94, 0.97, 1.0))
    area('strip', c + Vector((-8, 1, 4)), c, 1.4, 1100, (1.0, 0.98, 0.95), size_y=14)
    area('fill', c + Vector((3, -12, 2)), c, 8, 260)



def set_camera(loc, target, lens=50, ortho=None, dof=None, fstop=4.0):
    for o in list(sc.objects):
        if o.type == 'CAMERA':
            bpy.data.objects.remove(o)
    cd = bpy.data.cameras.new('cam')
    cd.lens = lens
    if ortho:
        cd.type = 'ORTHO'
        cd.ortho_scale = ortho
    cd.clip_end = 500
    ob = bpy.data.objects.new('cam', cd)
    ob.location = loc
    d = (Vector(target) - Vector(loc)).normalized()
    ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    if dof:
        cd.dof.use_dof = True
        cd.dof.focus_distance = (Vector(target) - Vector(loc)).length
        cd.dof.aperture_fstop = fstop
    sc.collection.objects.link(ob)
    sc.camera = ob


def render(name, w, h):
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', sc.render.filepath)


def pose(rot_z=0.0, tilt=0.0, spin=0.0, lift=0.0, x=0.0, y=0.0):
    """spin turns the instrument about its own axis (degrees of phi brought to the front)."""
    root.matrix_world = (Matrix.Translation((x, y, lift)) @ Matrix.Rotation(rot_z, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'X')
                         @ Matrix.Rotation(spin * D2R, 4, 'Z'))
    bpy.context.view_layer.update()


if MODE == 'compare':
    # Flat views at the reference crops' scale: 3600 x 520 px for 10.727 measured units.
    backdrop.hide_render = True
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    bg.inputs['Color'].default_value = (1, 1, 1, 1)
    bg.inputs['Strength'].default_value = 0.75
    s = 10.48 / (3549 - 32)
    for name, spin, cy in (('front', 0, 265), ('left', 90, 329), ('right', -90, 268)):
        # Lie the axis along +X, then turn the wanted side to the camera (at -Y).
        root.matrix_world = Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Rotation(-spin * D2R, 4, 'Z')
        bpy.context.view_layer.update()
        cx = (1768 * s + Y0) * K
        cz = (cy - 260) * s * K
        set_camera((cx, -30, cz), (cx, 0, cz), ortho=3600 * s * K)
        render(name, 3600, 520)
    sys.exit(0)

which = ARGS[3].split(',') if len(ARGS) > 3 else ['full', 'joint', 'keys', 'front', 'hero']
# Lying on the floor keys up, bell toward the lower left, resting on the bell's
# rim and dipping toward the mouthpiece until the ligature screws touch.
LIE = dict(tilt=-math.pi / 2 - 0.036, lift=0.595)


def lying_at(z_local):
    pose(rot_z=-0.62, **LIE)
    return root.matrix_world @ Vector((0, 0, z_local))


if 'full' in which:
    rig(lying_at(5.24))
    # From the instrument's right, turned toward the bell, so it runs corner to corner.
    c = lying_at(4.75)
    set_camera(c + Vector((4.8, -10.6, 11.7)), c, lens=50)
    render('full', 2800, 1600)
if 'joint' in which:
    # Low along the joint from the bell end, the keys in focus.
    t = lying_at(5.4)
    rig(t)
    set_camera(t + Vector((-2.6, -2.2, 1.35)), t, lens=55, dof=True, fstop=2.8)
    render('joint', 2800, 1600)
if 'keys' in which:
    # From the barrel end back down the upper joint.
    t = lying_at(6.6)
    rig(t)
    set_camera(t + Vector((2.2, 1.0, 1.25)), t, lens=55, dof=True, fstop=2.8)
    render('keys', 2800, 1600)
if 'front' in which:
    # Straight on, on white, like the reference's own preview.
    backdrop.hide_render = True
    bg.inputs['Color'].default_value = (0.97, 0.97, 0.97, 1)
    bg.inputs['Strength'].default_value = 0.9
    root.matrix_world = Matrix.Rotation(math.pi / 2, 4, 'Y')
    bpy.context.view_layer.update()
    rig((5.24, 0, 0))
    set_camera((5.24, -40, 0), (5.24, 0, 0), lens=115)
    render('front', 3200, 900)
    backdrop.hide_render = False
    bg.inputs['Color'].default_value = (0.88, 0.88, 0.90, 1)
    bg.inputs['Strength'].default_value = 0.16
if 'hero' in which:
    # Standing, slightly turned, for the app's own screens.
    pose(rot_z=0.35)
    rig((0, 0, 5.25))
    set_camera((0, -30, 4.6), (0, 0, 5.25), lens=80)
    render('hero', 1600, 2400)
