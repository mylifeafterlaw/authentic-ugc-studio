"""Lawyer-to-creator morph for jesscousin.com: scales of justice become a phone
on a ring light. Renders the frames that src/components/Opening.tsx plays
over the hero when the site opens.

Run (no Blender window needed):
  "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" -b -P design/3d/morph.py -- \
      --out <folder> [--frames 80] [--only 0,20,40] [--res 800] [--samples 64]

Frames are PNGs with a transparent background; design/3d/morph-export.sh turns
them into the site's WebPs.

How it changes shape (p runs 0 to 1):
  the scales settle, the chains draw up into the beam, the beam bends into the
  ring and the column drops to a light stand. The two pans glide in front of it
  and nest into one dish, which flattens and tips up as the phone. Then the
  light flickers, warms and comes on, and the screen wakes. Every frame's
  meshes are built from scratch from p, so it all lives in this one file.
  Opening.tsx decides how long each stretch takes.
"""
import argparse
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
ap = argparse.ArgumentParser()
ap.add_argument("--out", required=True)
ap.add_argument("--frames", type=int, default=80)
ap.add_argument("--only", default="")
ap.add_argument("--res", type=int, default=800)
ap.add_argument("--samples", type=int, default=64)
ap.add_argument("--threads", type=int, default=12)
ap.add_argument("--part", default="all", choices=("all", "stand", "phone"))  # split the last frame for the opening
ap.add_argument("--screen", default=os.path.join(HERE, "morph-screen.jpg"))
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
os.makedirs(args.out, exist_ok=True)

TAU = 2 * math.pi
clamp = lambda t: max(0.0, min(1.0, t))
span = lambda p, a, b: clamp((p - a) / (b - a))
smooth = lambda t: t * t * (3 - 2 * t)
lerp = lambda a, b, t: a + (b - a) * t

# Sizes
POLE_LAW, POLE_AD = 3.5, 1.08      # column height, before and after
BEAM_L, RING_R = 3.45, 1.14        # beam length; ring radius
PAN_R, PAN_D, CHAIN = 0.62, 0.20, 1.75
PH_W, PH_H, PH_C, PH_T = 0.408, 0.83, 0.105, 0.045  # phone half-sizes, corner, half-thickness (screen is 9:19, like the hero's)
BEZEL = 0.028

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ------------------------------------------------------------- materials
def principled(name, colour, metallic, rough, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*colour, 1)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = rough
    b.inputs["Coat Weight"].default_value = coat
    return m


CHAMPAGNE = (0.72, 0.49, 0.34)
METAL = principled("Champagne", CHAMPAGNE, 1.0, 0.24)


def mix_metal_with(m):
    """Adds a metal -> m's own look mix; returns the factor socket."""
    nt = m.node_tree
    out = nt.nodes["Material Output"]
    own = out.inputs["Surface"].links[0].from_socket
    met = nt.nodes.new("ShaderNodeBsdfPrincipled")
    met.inputs["Base Color"].default_value = (*CHAMPAGNE, 1)
    met.inputs["Metallic"].default_value = 1
    met.inputs["Roughness"].default_value = 0.24
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(met.outputs[0], mix.inputs[1])
    nt.links.new(own, mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    return mix.inputs[0]


DIFFUSER = principled("Diffuser", (0.36, 0.29, 0.26), 0, 0.45, 0.3)  # frosted, dull until lit
DIFFUSER.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (1.0, 0.87, 0.72, 1)
DIFFUSER_GLOW = DIFFUSER.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]
DIFFUSER_MIX = mix_metal_with(DIFFUSER)

SCREEN = principled("Screen", (0.004, 0.003, 0.004), 0, 0.12, 0.6)
_b = SCREEN.node_tree.nodes["Principled BSDF"]
_t = SCREEN.node_tree.nodes.new("ShaderNodeTexImage")
_t.image = bpy.data.images.load(args.screen)
SCREEN.node_tree.links.new(_t.outputs["Color"], _b.inputs["Emission Color"])
SCREEN_GLOW = _b.inputs["Emission Strength"]
SCREEN_MIX = mix_metal_with(SCREEN)
IMG_ASPECT = _t.image.size[0] / _t.image.size[1]


# ------------------------------------------------------------- mesh tools
made = []


def add(name, verts, faces, mats, face_mats=None, uvs=None, sharp=35):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    for m in mats:
        me.materials.append(m)
    if face_mats:
        me.polygons.foreach_set("material_index", face_mats)
    if uvs:
        lay = me.uv_layers.new(name="UVMap")
        for loop in me.loops:
            lay.data[loop.index].uv = uvs[loop.vertex_index]
    me.validate()
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(sharp))
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    made.append(ob)
    return ob


def grid(rows, closed=True):
    """Faces joining consecutive rows of equal length (row = vertex indices)."""
    fs = []
    for a, b in zip(rows, rows[1:]):
        n = len(a)
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            fs.append((a[i], a[j], b[j], b[i]))
    return fs


def lathe(name, profile, segs=72, mats=(METAL,), at=(0, 0, 0)):
    vs, rows = [], []
    for r, z in profile:
        rows.append(range(len(vs), len(vs) + segs))
        vs += [(at[0] + max(r, 1e-4) * math.cos(TAU * i / segs),
                at[1] + max(r, 1e-4) * math.sin(TAU * i / segs), at[2] + z) for i in range(segs)]
    return add(name, vs, grid([list(r) for r in rows]), mats)


def ball(name, at, r):
    if r > 0.002:
        lathe(name, [(r * math.sin(math.pi * k / 20), -r * math.cos(math.pi * k / 20)) for k in range(21)], 40, at=at)


def rod(name, a, b, r):
    a, b = Vector(a), Vector(b)
    if r < 0.001 or (b - a).length < 0.01:
        return
    d = (b - a).normalized()
    u = d.orthogonal().normalized()
    w = d.cross(u)
    vs = [p + r * (math.cos(TAU * i / 12) * u + math.sin(TAU * i / 12) * w) for p in (a, b) for i in range(12)]
    add(name, vs, grid([list(range(12)), list(range(12, 24))]) + [tuple(range(11, -1, -1)), tuple(range(12, 24))], [METAL])


# ------------------------------------------------------------- the parts
def column(h, k):
    """Base and column. k: 0 = turned and ornate, 1 = plain light stand."""
    lathe("Base", [(0, 0), (0.86, 0), (0.88, 0.02), (0.88, 0.075), (0.85, 0.10), (0.66, 0.115), (0.64, 0.135),
                   (0.64, 0.175), (0.61, 0.20), (0.34, 0.235), (0.20, 0.30), (0.13, 0.39), (0.115, 0.405), (0, 0.41)], 128)
    bump = lambda t, c, w, a: a * math.exp(-(((t - c) * POLE_LAW) / w) ** 2)
    prof = []
    for i in range(161):
        t = i / 160
        ornate = 0.058 + 0.028 * (1 - t) + bump(t, 0.15, 0.05, 0.06) + bump(t, 0.19, 0.03, 0.03) + \
            bump(t, 0.5, 0.09, 0.055) + bump(t, 0.455, 0.022, 0.04) + bump(t, 0.545, 0.022, 0.04) + \
            bump(t, 0.90, 0.04, 0.05)
        plain = 0.05 + (0.022 if t < 0.5 else 0)
        prof.append((lerp(ornate, plain, k), 0.3 + (h - 0.3) * t))
    lathe("Column", prof, 64)
    ball("Pivot", (0, 0, h), lerp(0.15, 0.10, k))
    s = 1 - smooth(clamp(k * 1.6))
    if s > 0.02:
        lathe("Finial", [(0.05 * s, 0), (0.035 * s, 0.05 * s), (0.075 * s, 0.13 * s), (0.055 * s, 0.20 * s),
                         (0.02 * s, 0.27 * s), (0, 0.34 * s)], 40, at=(0, 0, h + 0.13))


def beam_point(u, h, b, tilt):
    """Beam centre line at u in [-0.5, 0.5]; also its in-plane normal."""
    length = lerp(BEAM_L, TAU * RING_R, b)
    s, k = u * length, b * TAU / length
    if k < 1e-5:
        x, z, th = s, 0.0, 0.0
    else:
        x, z, th = math.sin(k * s) / k, (1 - math.cos(k * s)) / k, k * s
    # A gentle classical dip in the straight beam, gone once it bends.
    z += (1 - smooth(clamp(b * 4))) * (0.10 * math.cos(TAU * u) - 0.10)
    c, d = math.cos(tilt), math.sin(tilt)
    n = Vector((-math.sin(th), 0, math.cos(th)))
    return (Vector((x * c - z * d, 0, h + x * d + z * c)), Vector((n.x * c - n.z * d, 0, n.x * d + n.z * c)))


def beam(h, b, k, tilt):
    n, m = 200, 28
    vs, fs, fm = [], [], []
    for i in range(n + 1):
        u = i / n - 0.5
        p, nrm = beam_point(u, h, b, tilt)
        slim = 0.032 + 0.045 * (1 - abs(2 * u)) ** 1.3
        half_w, half_d = lerp(slim, 0.135, k), lerp(slim, 0.065, k)
        for j in range(m):
            a = TAU * j / m
            # squarer section as it becomes the ring's housing
            q = lerp(1.0, 0.62, k)
            ca, sa = math.cos(a), math.sin(a)
            vs.append(p + nrm * half_w * math.copysign(abs(ca) ** q, ca)
                      + Vector((0, 1, 0)) * half_d * math.copysign(abs(sa) ** q, sa))
    for i in range(n):
        for j in range(m):
            j2 = (j + 1) % m
            fs.append((i * m + j, i * m + j2, (i + 1) * m + j2, (i + 1) * m + j))
            mid = (j + 0.5) / m * 360
            fm.append(1 if 215 < mid < 325 else 0)  # the side facing the camera
    fs += [tuple(range(m)), tuple(n * m + j for j in range(m - 1, -1, -1))]
    fm += [0, 0]
    add("Beam", vs, fs, [METAL, DIFFUSER], fm)


def outline(s, r, hw, hh, rc, n=96):
    """n points round a shape blended from a circle (s=0) to a rounded rectangle (s=1)."""
    sides = [hh - rc, None, 2 * (hw - rc), None, 2 * (hh - rc), None, 2 * (hw - rc), None, hh - rc]
    arc = math.pi / 2 * rc
    total = 4 * (hw - rc) + 4 * (hh - rc) + 4 * arc
    pts = []
    for i in range(n):
        d = total * i / n
        x, y, dx, dy = hw, 0.0, 0.0, 1.0
        for L in sides:
            step = arc if L is None else L
            if d <= step + 1e-9:
                if L is None:
                    a = d / rc
                    nx, ny = dy, -dx  # outward normal
                    x += rc * (dx * math.sin(a) - nx * (1 - math.cos(a)))
                    y += rc * (dy * math.sin(a) - ny * (1 - math.cos(a)))
                else:
                    x, y = x + dx * d, y + dy * d
                break
            d -= step
            if L is None:
                nx, ny = dy, -dx
                x, y = x + rc * (dx - nx), y + rc * (dy - ny)
                dx, dy = -dy, dx
            else:
                x, y = x + dx * L, y + dy * L
        a = TAU * i / n
        pts.append((lerp(r * math.cos(a), x, s), lerp(r * math.sin(a), y, s)))
    return pts


def pan(name, mat4, s, flat, front):
    """A scale pan (s=0) that becomes half of the phone (s=1); flat takes out its dip."""
    n = 320  # round corners, even up close
    depth, th = PAN_D * (1 - flat), lerp(0.022, PH_T, s)
    outer = outline(s, PAN_R, PH_W, PH_H, PH_C, n)
    lip = lerp(0.03, BEZEL, s)
    inner = outline(s, PAN_R - lip, PH_W - BEZEL, PH_H - BEZEL, PH_C - BEZEL * 0.6, n)
    sag = lambda q: -depth * (1 - q * q)
    vs, rows, uv = [], [], []
    iw, ih = PH_W - BEZEL, PH_H - BEZEL
    cover = (iw / ih) / IMG_ASPECT  # share of the photo's width that fits the screen

    def row(pts, scale, w):
        rows.append(list(range(len(vs), len(vs) + n)))
        for x, y in pts:
            vs.append((x * scale, y * scale, w))
            uv.append((0.5 + x * scale / (2 * iw) * cover, 0.5 + y * scale / (2 * ih)))

    for k in range(11):                       # upper face, centre outwards
        q = max(k / 10, 0.004)
        row(inner, q, sag(q))
    screen_rows = len(rows) - 1
    row(inner, 1.0, 0.004 * s + 0.0001)       # step up onto the frame
    row(outer, 0.992, 0.004 * s + 0.0002)
    row(outer, 1.0, -0.008)
    row(outer, 1.0, -th + 0.008)
    row(outer, 0.99, -th)
    for k in range(9, -1, -1):                # underside, back to the centre
        q = max(k / 10, 0.004)
        row(outer, q * 0.99, sag(q) - th)
    fs = grid(rows)
    fm = [1 if front and i < screen_rows * n else 0 for i in range(len(fs))]
    ob = add(name, vs, fs, [METAL, SCREEN], fm, uv)
    ob.matrix_world = mat4


def build(p):
    b = smooth(span(p, 0.27, 0.62))          # beam -> ring
    k = smooth(span(p, 0.30, 0.66))          # ornate -> plain, metal -> light
    h = lerp(POLE_LAW, POLE_AD, smooth(span(p, 0.25, 0.54)))
    swing = span(p, 0.0, 0.25)
    tilt = 0.15 * (1 - smooth(swing)) * math.cos(swing * math.pi * 1.5)
    column(h, k)
    beam(h, b, k, tilt)

    drawn = smooth(span(p, 0.20, 0.33))      # chains reel up into the beam
    fly = smooth(span(p, 0.27, 0.56))
    flat = smooth(span(p, 0.48, 0.62))       # the dip goes before the shape changes, so it never looks dented
    s = smooth(span(p, 0.55, 0.72))          # disc -> phone
    turn = smooth(span(p, 0.53, 0.72))
    centre = Vector((0, 0, POLE_AD + RING_R))
    face = Matrix.Rotation(math.radians(90) * turn, 4, "X")
    for side, front in ((1, True), (-1, False)):
        end, _ = beam_point(0.5 * side * 0.985, h, b, tilt)
        e0, _ = beam_point(0.5 * side * 0.985, POLE_LAW, 0, tilt)
        hang = Vector((e0.x, 0, e0.z - CHAIN))
        pos = hang.lerp(centre, fly)
        pos.y -= 0.85 * math.sin(math.pi * fly)  # both pass in front of the bending beam
        if front:                            # settles into the other from above
            pos.z += 0.34 * math.sin(math.pi * fly) + 0.30 * smooth(fly) * (1 - smooth(span(p, 0.46, 0.575)))
            pos += (face @ Vector((0, 0, lerp(0.022, PH_T, s)))) * fly
        pan("Pan" + ("R" if side > 0 else "L"), Matrix.Translation(pos) @ face, s, flat, front)
        if drawn < 0.98:
            top = end - Vector((0, 0, 0.05))
            for a in (90, 210, 330):
                rim = pos + Vector(((PAN_R - 0.015) * math.cos(math.radians(a)), (PAN_R - 0.015) * math.sin(math.radians(a)), 0))
                rod("Chain", top, rim.lerp(top, drawn), 0.012)
        ball("Hook", end - Vector((0, 0, 0.03)), 0.055 * (1 - smooth(span(p, 0.30, 0.42))))

    grow = smooth(span(p, 0.67, 0.75))       # holder that carries the phone
    if grow > 0:
        foot = Vector((0, 0.02, POLE_AD + 0.05))
        top = Vector((0, 0.02, centre.z - PH_H + 0.02))
        rod("Holder", foot, foot.lerp(top, grow), 0.032)
        if grow > 0.6:
            g = (grow - 0.6) / 0.4
            rod("Clamp", (-0.17 * g, 0.0, centre.z - PH_H - 0.018), (0.17 * g, 0.0, centre.z - PH_H - 0.018), 0.026)

    # Light: two flickers, a warm glow, then full; the screen wakes just after.
    glow = 0.26 * smooth(span(p, 0.80, 0.85)) + 0.74 * smooth(span(p, 0.86, 0.93))
    for at, much in ((0.768, 0.16), (0.79, 0.24)):
        glow = max(glow, much * max(0.0, 1 - abs(p - at) / 0.011))
    DIFFUSER_MIX.default_value = k
    DIFFUSER_GLOW.default_value = 2.2 * glow
    SCREEN_MIX.default_value = smooth(span(p, 0.54, 0.68))
    SCREEN_GLOW.default_value = 1.0 * smooth(span(p, 0.90, 0.99))
    return centre


# ------------------------------------------------------------- the studio
world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.80, 0.62, 0.55, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.32


def area(name, loc, look, energy, size, colour):
    ld = bpy.data.lights.new(name, "AREA")
    ld.shape = "RECTANGLE"
    ld.energy, ld.size, ld.size_y, ld.color = energy, size[0], size[1], colour
    ob = bpy.data.objects.new(name, ld)
    ob.location = loc
    ob.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(ob)


area("Key", (-4.5, -5.0, 6.0), (0, 0, 1.6), 470, (2.5, 2.5), (1.0, 0.94, 0.87))
area("Strip", (4.6, -2.0, 2.8), (0, 0, 1.8), 260, (0.8, 5.0), (1.0, 0.74, 0.70))
area("Back", (-2.5, 4.5, 4.5), (0, 0, 2.0), 330, (3.0, 1.0), (1.0, 0.90, 0.80))

bpy.ops.mesh.primitive_plane_add(size=30)
bpy.context.object.is_shadow_catcher = True

cd = bpy.data.cameras.new("Cam")
cam = bpy.data.objects.new("Cam", cd)
scene.collection.objects.link(cam)
scene.camera = cam

scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = args.samples
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = 0.03
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 6
scene.cycles.seed = 7
scene.render.use_persistent_data = False
scene.render.threads_mode = "FIXED"
scene.render.threads = args.threads
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = args.res
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "Standard"

MARGIN = 1.05
DIST = 13.0


def clear():
    for ob in made:
        me = ob.data
        bpy.data.objects.remove(ob)
        bpy.data.meshes.remove(me)
    made.clear()


def angles(p):
    """The camera drifts round to face the phone squarely, so the site can lay a
    playing video over its screen."""
    t = smooth(clamp(p / 0.9))
    yaw, pitch = math.radians(lerp(-22, 0, t)), math.radians(lerp(8, 1.5, t))
    back = Vector((math.sin(yaw) * math.cos(pitch), -math.cos(yaw) * math.cos(pitch), math.sin(pitch)))
    right = Vector((math.cos(yaw), math.sin(yaw), 0))
    return back, right, back.cross(right)


def fit(p):
    """Smallest square view that holds everything: (size, height of its middle).
    The stand's foot stays on the bottom edge, so nothing floats."""
    build(p)
    bpy.context.view_layer.update()
    back, right, up = angles(p)
    mid = Vector((0, 0, 2.0))
    w = lo = hi = 0.0
    for ob in made:
        for v in ob.data.vertices:
            d = ob.matrix_world @ v.co - mid
            f = DIST / (DIST - d.dot(back))
            w, lo, hi = max(w, abs(d.dot(right)) * f), min(lo, d.dot(up) * f), max(hi, d.dot(up) * f)
    size = MARGIN * max(2 * w, hi - lo)
    clear()
    return size, lo


# Measure every frame first, then smooth the sizes so the camera glides. Each
# frame takes the largest size nearby before averaging, so nothing is cropped.
n = args.frames
fits = [fit(f / (n - 1)) for f in range(n)]
near = lambda f, r: range(max(0, f - r), min(n, f + r + 1))
peak = [max(fits[g][0] for g in near(f, 5)) for f in range(n)]
sizes = [sum(peak[g] for g in near(f, 5)) / len(near(f, 5)) for f in range(n)]
feet = [sum(fits[g][1] for g in near(f, 5)) / len(near(f, 5)) for f in range(n)]
print("SIZES", [round(x, 2) for x in sizes[::7]], flush=True)

which = [int(x) for x in args.only.split(",")] if args.only else range(n)
for f in which:
    p = f / (n - 1)
    clear()
    build(p)
    if args.part != "all":
        phone = {o for o in made if o.name.startswith("Pan")}
        for ob in scene.objects:
            if ob.type == "MESH" and (ob in phone) == (args.part == "stand"):
                ob.visible_camera = False
                if ob in phone:  # the stand must not keep its phone's shadow
                    ob.hide_render = True
    back, _, up = angles(p)
    look = Vector((0, 0, 2.0)) + up * (feet[f] - 0.03 * sizes[f] + sizes[f] / 2)
    cam.location = look + back * DIST
    cam.rotation_euler = (-back).to_track_quat("-Z", "Y").to_euler()
    cd.angle = 2 * math.atan(sizes[f] / 2 / DIST)
    scene.render.filepath = os.path.join(args.out, f"{f:03d}.png")
    bpy.ops.render.render(write_still=True)
    print(f"FRAME_DONE {f}", flush=True)
