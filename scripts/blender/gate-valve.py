"""Build a subsea-style hydraulic gate valve and export it as .glb.

Run headless (Blender version pinned in the README, section "Blender models"):

    blender --background --factory-startup --python scripts/blender/gate-valve.py -- \
        --out examples/subsea-gate-valve/assets/gate-valve.glb

VERIFIED_ARCHITECTURE (references in examples/subsea-gate-valve/scene.mjs):
  - Through-conduit slab gate: a gate with a port hole slides across the bore
    between two seats; open when the hole lines up with the bore.
  - Hydraulic actuator on the bonnet: control fluid above the piston pushes the
    stem down and opens the valve; a spring under the piston pushes it back up
    and closes it when pressure is lost (fail-safe close, US6041804A).

Modelling units are the page's units. Blender is Z-up with the bore along X;
the glTF export turns that Y-up, so the page sees the stem along +Y. The front
half (Blender -Y, the page's +Z) of every housing is cut away so the walls show
their thickness; moving parts (gate, stem, piston, spring) stay whole.

Every node is drawn in the valve's CLOSED position. Nodes that move have their
origin where the page needs it: gate, stem and piston slide down by STROKE to
open; the spring's origin is its bottom so the page scales it along its axis.
"""

import math
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

# ---- Dimensions (page units) ------------------------------------------------
BORE_R = 0.30          # bore radius
STROKE = 0.68          # gate travel, closed -> open (bore diameter + overlap)
SEG = 64               # segments for round parts

BODY_X, BODY_Y = 1.50, 1.30
BODY_Z0, BODY_Z1 = -1.20, 0.95
HUB_R, HUB_X = 0.55, 1.15
NECK_L = 0.12          # flange weld neck, between the body hub and the flange
CAVITY_X, CAVITY_Y = 0.22, 0.90

FLANGE_R, FLANGE_T = 0.82, 0.16
BOLT_PCD, BOLT_R, BOLTS = 0.66, 0.055, 8

GATE_T, GATE_W = 0.16, 0.80
GATE_Z0, GATE_Z1 = -0.40, 1.06     # closed
GATE_HOLE_Z = STROKE               # hole centre when closed

BONNET_Z0, BONNET_Z1 = BODY_Z1, 1.25
BONNET_NECK_R, BONNET_NECK_Z1 = 0.32, 1.55

STEM_R = 0.06
ACT_R, ACT_WALL = 0.48, 0.06
ACT_Z0, ACT_Z1 = BONNET_NECK_Z1, 3.15
ACT_PLATE = 0.12
PISTON_R, PISTON_T = ACT_R - ACT_WALL - 0.01, 0.12
PISTON_Z0 = 2.85                   # closed: piston bottom
SPRING_Z0 = ACT_Z0 + ACT_PLATE     # spring seat on the bottom plate
SPRING_R, SPRING_WIRE, SPRING_TURNS = 0.30, 0.035, 7


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def new_object(name, bm):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def cylinder(name, r, z0, z1, axis="Z", seg=SEG, center=(0.0, 0.0, 0.0)):
    """Closed cylinder from z0 to z1 along axis, through center."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=z1 - z0)
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector((0, 0, (z0 + z1) / 2)))
    rot = {"Z": Matrix.Identity(3), "X": Matrix.Rotation(math.pi / 2, 3, "Y"), "Y": Matrix.Rotation(-math.pi / 2, 3, "X")}[axis]
    bmesh.ops.rotate(bm, verts=bm.verts, matrix=rot)
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(center))
    return new_object(name, bm)


def box(name, x0, x1, y0, y1, z0, z1):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, verts=bm.verts, vec=Vector((x1 - x0, y1 - y0, z1 - z0)))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)))
    return new_object(name, bm)


def apply_modifiers(obj):
    dg = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    obj.modifiers.clear()
    old = obj.data
    obj.data = mesh
    bpy.data.meshes.remove(old)


def boolean(target, cutter, op="DIFFERENCE"):
    mod = target.modifiers.new("bool", "BOOLEAN")
    mod.operation = op
    mod.solver = "MANIFOLD"
    mod.object = cutter
    apply_modifiers(target)
    bpy.data.objects.remove(cutter)
    bm = bmesh.new()
    bm.from_mesh(target.data)
    bad = sum(1 for e in bm.edges if not e.is_manifold)
    bm.free()
    if bad:
        raise RuntimeError(f"{target.name}: {op} left {bad} non-manifold edges")


def union(target, *others):
    for o in others:
        boolean(target, o, "UNION")
    return target


def bevel(obj, width, segments=2):
    mod = obj.modifiers.new("bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    apply_modifiers(obj)


def cut_front_half(obj):
    """Remove the Blender -Y half (the page's +Z, facing the camera)."""
    boolean(obj, box("cut", -5, 5, -5, 0, -5, 6))


def finish(obj, angle_deg=30):
    """Weld, recalc normals, smooth by angle so the export keeps hard edges."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.shade_smooth()
    obj.data.set_sharp_from_angle(angle=math.radians(angle_deg))
    return obj


def set_origin(obj, origin):
    """Move the object's origin to origin (world) without moving its geometry."""
    o = Vector(origin)
    obj.data.transform(Matrix.Translation(-o))
    obj.location = o


# ---- Parts ------------------------------------------------------------------

def make_body():
    body = box("body", -BODY_X / 2, BODY_X / 2, -BODY_Y / 2, BODY_Y / 2, BODY_Z0, BODY_Z1)
    bevel(body, 0.06)
    union(body, cylinder("hub", HUB_R, -(HUB_X - NECK_L), HUB_X - NECK_L, axis="X"))
    boolean(body, cylinder("bore", BORE_R, -2, 2, axis="X"))
    boolean(body, box("cavity", -CAVITY_X / 2, CAVITY_X / 2, -CAVITY_Y / 2, CAVITY_Y / 2, BODY_Z0 + 0.06, BODY_Z1 + 0.1))
    # Seat rings either side of the gate, pressed into the body.
    for sx in (-1, 1):
        x0 = sx * (GATE_T / 2 + 0.005)
        x1 = sx * (CAVITY_X / 2 + 0.03)
        seat = cylinder("seat", BORE_R + 0.09, min(x0, x1), max(x0, x1), axis="X")
        boolean(seat, cylinder("seat_bore", BORE_R, -2, 2, axis="X"))
        union(body, seat)
    cut_front_half(body)
    return finish(body)


def make_flange(name, sx):
    x_face = sx * HUB_X
    x_out = sx * (HUB_X + FLANGE_T)
    fl = cylinder(name, FLANGE_R, min(x_face, x_out), max(x_face, x_out), axis="X")
    # Raised-face hub neck tying the flange to the body hub.
    neck_x0, neck_x1 = sx * (HUB_X - NECK_L), sx * (HUB_X + 0.02)
    union(fl, cylinder("neck", HUB_R + 0.03, min(neck_x0, neck_x1), max(neck_x0, neck_x1), axis="X"))
    boolean(fl, cylinder("bore", BORE_R, -3, 3, axis="X"))
    for i in range(BOLTS):
        a = (i + 0.5) * 2 * math.pi / BOLTS
        c = (0.0, BOLT_PCD * math.cos(a), BOLT_PCD * math.sin(a))
        boolean(fl, cylinder("bolt", BOLT_R, -3, 3, axis="X", seg=20, center=c))
    cut_front_half(fl)
    return finish(fl)


def make_bonnet():
    bon = box("bonnet", -0.58, 0.58, -0.58, 0.58, BONNET_Z0, BONNET_Z1)
    bevel(bon, 0.04)
    union(bon, cylinder("neck", BONNET_NECK_R, BONNET_Z1 - 0.01, BONNET_NECK_Z1))
    # Cavity continues up into the bonnet so the closed gate fits.
    boolean(bon, box("cavity", -CAVITY_X / 2, CAVITY_X / 2, -CAVITY_Y / 2, CAVITY_Y / 2, BONNET_Z0 - 0.1, GATE_Z1 + 0.06))
    boolean(bon, cylinder("stem_hole", STEM_R + 0.012, 0, 3, seg=24))
    # Studs and nuts clamping the bonnet to the body.
    for sx in (-1, 1):
        for sy in (-1, 1):
            c = (sx * 0.46, sy * 0.46, 0.0)
            stud = cylinder("stud", 0.04, BODY_Z1 - 0.25, BONNET_Z1 + 0.14, seg=16, center=c)
            nut = cylinder("nut", 0.075, BONNET_Z1 - 0.01, BONNET_Z1 + 0.09, seg=6, center=c)
            union(bon, stud, nut)
    cut_front_half(bon)
    return finish(bon)


def make_gate():
    gate = box("gate", -GATE_T / 2, GATE_T / 2, -GATE_W / 2, GATE_W / 2, GATE_Z0, GATE_Z1)
    bevel(gate, 0.015, 1)
    boolean(gate, cylinder("port", BORE_R, -1, 1, axis="X", center=(0, 0, GATE_HOLE_Z)))
    # Stem coupling (T-slot boss) on top of the gate.
    union(gate, cylinder("boss", 0.1, GATE_Z1 - 0.02, GATE_Z1 + 0.06, seg=32))
    finish(gate)
    set_origin(gate, (0, 0, 0))
    return gate


def make_stem():
    stem = cylinder("stem", STEM_R, GATE_Z1 + 0.04, PISTON_Z0 + 0.02, seg=32)
    return finish(stem)


def make_actuator():
    act = cylinder("actuator", ACT_R, ACT_Z0, ACT_Z1)
    boolean(act, cylinder("bore", ACT_R - ACT_WALL, ACT_Z0 + ACT_PLATE, ACT_Z1 - ACT_PLATE))
    boolean(act, cylinder("stem_hole", STEM_R + 0.012, ACT_Z0 - 1, ACT_Z0 + 1, seg=24))
    # Bottom flange ring bolted to the bonnet neck, top cap lip.
    union(act, cylinder("base_ring", ACT_R + 0.08, ACT_Z0 + 0.005, ACT_Z0 + 0.08))
    union(act, cylinder("cap_ring", ACT_R + 0.05, ACT_Z1 - 0.1, ACT_Z1 - 0.005))
    boolean(act, cylinder("stem_hole2", STEM_R + 0.012, ACT_Z0 - 1, ACT_Z0 + 1, seg=24))
    # Hydraulic control port feeding the chamber above the piston.
    zc = ACT_Z1 - ACT_PLATE - 0.03
    port = cylinder("port", 0.07, ACT_R - 0.05, ACT_R + 0.24, axis="Y", seg=24, center=(0, 0, zc))
    union(act, port)
    boolean(act, cylinder("port_hole", 0.032, ACT_R - ACT_WALL - 0.05, ACT_R + 0.3, axis="Y", seg=16, center=(0, 0, zc)))
    cut_front_half(act)
    return finish(act)


def make_piston():
    p = cylinder("piston", PISTON_R, PISTON_Z0, PISTON_Z0 + PISTON_T)
    # Two seal grooves.
    for z in (PISTON_Z0 + 0.035, PISTON_Z0 + 0.085):
        ring = cylinder("groove", PISTON_R + 0.1, z - 0.012, z + 0.012)
        boolean(ring, cylinder("in", PISTON_R - 0.018, z - 1, z + 1))
        boolean(p, ring)
    # Spring cup under the piston.
    union(p, cylinder("cup", SPRING_R + 0.05, PISTON_Z0 - 0.04, PISTON_Z0 + 0.001))
    finish(p)
    set_origin(p, (0, 0, PISTON_Z0))
    return p


def make_spring():
    """Helical compression spring between the bottom plate and the piston cup."""
    z0, z1 = SPRING_Z0, PISTON_Z0 - 0.04
    length = z1 - z0
    steps = SPRING_TURNS * 32
    ring = 10
    bm = bmesh.new()
    rings = []
    for i in range(steps + 1):
        t = i / steps
        a = t * SPRING_TURNS * 2 * math.pi
        # Closed, ground ends: flatten pitch over the first and last quarter turn.
        zt = min(max((t * SPRING_TURNS - 0.25) / (SPRING_TURNS - 0.5), 0.0), 1.0)
        centre = Vector((SPRING_R * math.cos(a), SPRING_R * math.sin(a), z0 + SPRING_WIRE + zt * (length - 2 * SPRING_WIRE)))
        tangent = Vector((-math.sin(a), math.cos(a), 0.0))
        radial = Vector((math.cos(a), math.sin(a), 0.0))
        up = tangent.cross(radial).normalized()
        verts = []
        for k in range(ring):
            b = k * 2 * math.pi / ring
            verts.append(bm.verts.new(centre + SPRING_WIRE * (math.cos(b) * radial + math.sin(b) * up)))
        rings.append(verts)
    for a_ring, b_ring in zip(rings, rings[1:]):
        for k in range(ring):
            bm.faces.new((a_ring[k], a_ring[(k + 1) % ring], b_ring[(k + 1) % ring], b_ring[k]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    spring = new_object("spring", bm)
    finish(spring, angle_deg=60)
    set_origin(spring, (0, 0, z0))
    return spring


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = argv[argv.index("--out") + 1] if "--out" in argv else "gate-valve.glb"
    reset_scene()
    parts = [
        make_body(),
        make_flange("flange_in", -1),
        make_flange("flange_out", 1),
        make_bonnet(),
        make_gate(),
        make_stem(),
        make_actuator(),
        make_piston(),
        make_spring(),
    ]
    for obj in parts:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=out,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=False,
        export_normals=True,
        export_materials="NONE",
        export_animations=False,
        export_extras=False,
    )
    stats = {o.name: len(o.data.polygons) for o in parts}
    print("gate-valve: wrote", out, stats)


main()
