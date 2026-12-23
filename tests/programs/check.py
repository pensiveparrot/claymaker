"""Open ClayMaker's files in another program and compare every corner.

    python tests/programs/check.py trimesh|meshlab|open3d|vtk|assimp|blender|validator|godot PATH|printing

Each run adds lines to out/results.jsonl. Where a program can write files,
its own exports go to out/returned/PROGRAM/SUBJECT/ for the way back.
"""
import json
from pathlib import Path
import re
import subprocess
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from shared import FRAMES, OUT, SUBJECTS, attempt, match, ours, part_names, record, to_srgb  # noqa: E402

STILL = ['glb', 'obj', 'ply', 'stl', 'off']


def back(program, subject):
    folder = OUT/'returned'/program/subject
    folder.mkdir(parents=True, exist_ok=True)
    return folder


def facts_of(subject):
    return json.loads((OUT/subject/'facts.json').read_text(encoding='utf8'))


def named(found, subject):
    """How many part names arrived. Programs number doubles and swap odd letters."""
    plain = lambda name: re.sub(r'[\W_]+', ' ', re.sub(r'\.\d{3}$', '', name)).strip().lower()
    wanted = {plain(name) for name in part_names(subject)}
    return dict(names=len(wanted & {plain(name) for name in found}), of=len(wanted))


def with_trimesh():
    import trimesh

    def read(path):
        scene = trimesh.load(path, force='scene', process=False)
        triangles, colors, names = [], [], []
        for node in scene.graph.nodes_geometry:
            matrix, name = scene.graph[node]
            mesh = scene.geometry[name]
            triangles.append(trimesh.transform_points(mesh.vertices, matrix)[mesh.faces])
            names.append(node)
            if mesh.visual.kind == 'vertex':
                colors.append(np.asarray(mesh.visual.vertex_colors)[:, :3][mesh.faces]/255)
        return np.concatenate(triangles), np.concatenate(colors) if len(colors) == len(triangles) else None, names, scene
    for subject in SUBJECTS:
        base, paint = ours(subject)[0], ours(subject, 'model-color.obj')[1]
        for kind in STILL:
            def work():
                triangles, colors, names, scene = read(OUT/subject/f'model.{kind}')
                if kind == 'glb':
                    colors = to_srgb(colors) if colors is not None else None
                    scene.export(back('trimesh', subject)/'model.glb')
                elif kind == 'ply':
                    mesh = scene.to_geometry()
                    for ending in ('ply', 'stl', 'off', 'obj'):
                        mesh.export(back('trimesh', subject)/f'model.{ending}')
                extra = named(names, subject) if kind == 'glb' else {}
                return dict(match(base, triangles, paint if kind == 'ply' else None, colors if kind == 'ply' else None), **extra)
            attempt('trimesh', trimesh.__version__, subject, f'model.{kind}', work)


def with_meshlab():
    import pymeshlab
    from importlib.metadata import version
    for subject in SUBJECTS:
        base, paint = ours(subject)[0], ours(subject, 'model-color.obj')[1]
        for file in ['model.obj', 'model-color.obj', 'model.ply', 'model.stl', 'model.off', 'model.glb']:
            def work():
                shop = pymeshlab.MeshSet()
                shop.load_new_mesh(str(OUT/subject/file))
                if shop.mesh_number() > 1:
                    shop.generate_by_merging_visible_meshes(mergevertices=False)
                mesh = shop.current_mesh()
                faces = mesh.face_matrix()
                colors = mesh.vertex_color_matrix()[:, :3][faces] if mesh.has_vertex_color() and file in ('model-color.obj', 'model.ply') else None
                if file == 'model.ply':
                    for ending in ('ply', 'stl', 'off', 'obj'):
                        shop.save_current_mesh(str(back('MeshLab', subject)/f'model.{ending}'))
                return match(base, mesh.vertex_matrix()[faces], paint if colors is not None else None, colors)
            attempt('MeshLab', version('pymeshlab'), subject, file, work)


def with_open3d():
    import open3d as o3d
    for subject in SUBJECTS:
        base, paint = ours(subject)[0], ours(subject, 'model-color.obj')[1]
        for kind in STILL:
            def work():
                mesh = o3d.io.read_triangle_mesh(str(OUT/subject/f'model.{kind}'))
                faces = np.asarray(mesh.triangles)
                colors = np.asarray(mesh.vertex_colors)[faces] if kind == 'ply' and mesh.has_vertex_colors() else None
                if kind == 'ply':
                    for ending in ('ply', 'off', 'obj', 'glb'):
                        o3d.io.write_triangle_mesh(str(back('Open3D', subject)/f'model.{ending}'), mesh)
                return match(base, np.asarray(mesh.vertices)[faces], paint if colors is not None else None, colors)
            attempt('Open3D', o3d.__version__, subject, f'model.{kind}', work)


def with_vtk():
    import vtk
    from vtk.util.numpy_support import vtk_to_numpy
    readers = dict(obj=vtk.vtkOBJReader, ply=vtk.vtkPLYReader, stl=vtk.vtkSTLReader, off=vtk.vtkOFFReader, glb=vtk.vtkGLTFReader)
    for subject in SUBJECTS:
        base = ours(subject)[0]
        for kind, reader in readers.items():
            def work():
                source = reader()
                source.SetFileName(str(OUT/subject/f'model.{kind}'))
                source.Update()
                if kind == 'glb':
                    merged = vtk.vtkCompositeDataGeometryFilter()
                    merged.SetInputConnection(source.GetOutputPort())
                    source = merged
                flat = vtk.vtkTriangleFilter()
                flat.SetInputConnection(source.GetOutputPort())
                flat.Update()
                data = flat.GetOutput()
                faces = vtk_to_numpy(data.GetPolys().GetConnectivityArray()).reshape(-1, 3)
                return match(base, vtk_to_numpy(data.GetPoints().GetData())[faces])
            attempt('ParaView (VTK)', vtk.vtkVersion.GetVTKVersion(), subject, f'model.{kind}', work)


def with_assimp():
    import assimp_py
    from importlib.metadata import version
    for subject in SUBJECTS:
        base = ours(subject)[0]
        for kind in [*STILL, 'fbx']:
            def work():
                scene = assimp_py.import_file(str(OUT/subject/f'model.{kind}'), assimp_py.Process_Triangulate | assimp_py.Process_PreTransformVertices if hasattr(assimp_py, 'Process_PreTransformVertices') else assimp_py.Process_Triangulate)
                triangles = [np.asarray(m.vertices, float).reshape(-1, 3)[np.asarray(m.indices, int).reshape(-1, 3)] for m in scene.meshes]
                # Assimp hands out FBX lengths as stored: centimeters.
                return dict(match(base, np.concatenate(triangles)/(100 if kind == 'fbx' else 1)), **(named([m.name for m in scene.meshes], subject) if kind in ('glb', 'obj') else {}))
            attempt('Assimp', version('assimp-py'), subject, f'model.{kind}', work)


def with_validator():
    """Khronos' own judge of what is and is not valid glTF."""
    tool = sys.argv[2]
    for subject in SUBJECTS:
        for file in ('model.glb', 'model-motion.glb'):
            def work():
                report = json.loads(subprocess.run([tool, '--stdout', str(OUT/subject/file)], capture_output=True, check=False).stdout)
                issues, info = report['issues'], report['info']
                bad = issues['numErrors'] + issues['numWarnings']
                first = issues['messages'][0] if issues['messages'] else {}
                return dict(ok=not bad, triangles=info['totalTriangleCount'], why=f"{first.get('code')} {first.get('pointer', '')}" if bad else ''), dict(errors=issues['numErrors'], warnings=issues['numWarnings'], animations=info['animationCount'], morphs=info.get('hasMorphTargets'), skins=info.get('hasSkins'))
            try:
                facts, more = work()
            except Exception as error:  # noqa: BLE001
                facts, more = dict(ok=False, why=str(error)[:200]), {}
            record('Khronos glTF Validator', '2.0.0-dev.3.10', subject, file, facts, **more)


def with_godot():
    """Godot loads the files itself. godot.gd prints what it found."""
    tool = sys.argv[2]
    version = subprocess.run([tool, '--version'], capture_output=True, text=True).stdout.split('.official')[0].strip()
    for subject in SUBJECTS:
        facts = facts_of(subject)
        for file in ('model.glb', 'model-motion.glb', 'model.fbx'):
            def work():
                run = subprocess.run([tool, '--headless', '--script', str(Path(__file__).with_name('godot.gd')), '--', str((OUT/subject/file).resolve())], capture_output=True, text=True, timeout=300)
                line = next((l for l in run.stdout.splitlines() if l.startswith('FOUND ')), None)
                if not line:
                    raise RuntimeError((run.stdout + run.stderr)[-250:])
                found = json.loads(line[6:])
                result = match(ours(subject)[0], np.array(found.pop('corners')).reshape(-1, 3, 3))
                if file != 'model.glb':
                    clips = [facts['clip'], *facts['clips']]
                    result.update(bones=len(found['bones']), clips=len(found['clips']))
                    # Godot replaces a few characters in names.
                    if len(found['bones']) != len(facts['joints']) or sorted(found['clips']) != sorted(clips):
                        result.update(ok=False, why=f"bones {len(found['bones'])}, clips {found['clips']}")
                return result
            attempt('Godot', version, subject, file, work)


def with_printing():
    """Would a slicer accept the STL? Every shell must be closed and solid."""
    import trimesh
    from importlib.metadata import version
    import manifold3d
    for subject in SUBJECTS:
        def work():
            mesh = trimesh.load(OUT/subject/'model.stl')
            shells = mesh.split(only_watertight=False)
            solid = [s for s in shells if s.is_watertight and s.is_winding_consistent and s.volume > 0]
            joined = manifold3d.Manifold.batch_boolean([manifold3d.Manifold(manifold3d.Mesh(np.asarray(s.vertices, np.float32), np.asarray(s.faces, np.uint32))) for s in solid], manifold3d.OpType.Add)
            return dict(ok=not joined.is_empty(), triangles=len(mesh.faces), shells=len(shells), solid=len(solid), volume=joined.volume(), error=0)
        attempt('Manifold (3D printing)', version('manifold3d'), subject, 'model.stl', work)


def with_blender():
    import bpy
    version = bpy.app.version_string

    def fresh():
        bpy.ops.wm.read_factory_settings(use_empty=True)

    def corners(upright=True, evaluated=False):
        """Every triangle in world space, turned back from Blender's Z-up."""
        triangles, colors, names = [], [], []
        graph = bpy.context.evaluated_depsgraph_get()
        for item in bpy.context.scene.objects:
            # The importer adds a little ball as the look of its bones.
            if item.type != 'MESH' or any(c.name.startswith('glTF_not_exported') for c in item.users_collection):
                continue
            holder = item.evaluated_get(graph) if evaluated else item
            mesh = holder.to_mesh()
            mesh.calc_loop_triangles()
            points = np.empty(3*len(mesh.vertices), np.float32)
            mesh.vertices.foreach_get('co', points)
            points = points.reshape(-1, 3) @ np.array(holder.matrix_world)[:3, :3].T + np.array(holder.matrix_world)[:3, 3]
            faces = np.empty(3*len(mesh.loop_triangles), np.int32)
            mesh.loop_triangles.foreach_get('vertices', faces)
            faces = faces.reshape(-1, 3)
            triangles.append(points[faces])
            names.append(item.name)
            if mesh.color_attributes and mesh.color_attributes[0].domain == 'POINT':
                values = np.empty(4*len(mesh.vertices), np.float32)
                mesh.color_attributes[0].data.foreach_get('color', values)
                colors.append(values.reshape(-1, 4)[:, :3][faces])
            holder.to_mesh_clear()
        found = np.concatenate(triangles)
        if upright:
            found = np.stack([found[..., 0], found[..., 2], -found[..., 1]], axis=-1)
        return found, np.concatenate(colors) if len(colors) == len(triangles) else None, names
    fbx = bpy.ops.wm.fbx_import if hasattr(bpy.types, 'WM_OT_fbx_import') else bpy.ops.import_scene.fbx
    loads = {'glb': lambda path: bpy.ops.import_scene.gltf(filepath=path), 'fbx': lambda path: fbx(filepath=path, anim_offset=0), 'obj': lambda path: bpy.ops.wm.obj_import(filepath=path),
             'ply': lambda path: bpy.ops.wm.ply_import(filepath=path, forward_axis='NEGATIVE_Z', up_axis='Y'), 'stl': lambda path: bpy.ops.wm.stl_import(filepath=path, forward_axis='NEGATIVE_Z', up_axis='Y')}
    for subject in SUBJECTS:
        base, paint = ours(subject)[0], ours(subject, 'model-color.obj')[1]
        facts = facts_of(subject)
        for file in ('model.glb', 'model.obj', 'model-color.obj', 'model.ply', 'model.stl'):
            def work():
                fresh()
                kind = file.split('.')[-1]
                loads[kind](str((OUT/subject/file).resolve()))
                found, colors, names = corners()
                extra = named(names, subject) if file in ('model.glb', 'model.obj') else {}
                if file == 'model.glb':
                    # Finishes must arrive as settings a renderer understands.
                    shiny = [m.name for m in bpy.data.materials if m.use_nodes and any(n.type == 'BSDF_PRINCIPLED' and n.inputs['Metallic'].default_value > .5 for n in m.node_tree.nodes)]
                    extra.update(materials=len(bpy.data.materials), metal=len(shiny))
                    folder = back('Blender', subject)
                    bpy.ops.export_scene.gltf(filepath=str((folder/'model.glb').resolve()))
                    bpy.ops.export_scene.fbx(filepath=str((folder/'model.fbx').resolve()))
                    bpy.ops.wm.obj_export(filepath=str((folder/'model.obj').resolve()), export_materials=False)
                    bpy.ops.wm.stl_export(filepath=str((folder/'model.stl').resolve()), forward_axis='NEGATIVE_Z', up_axis='Y')
                    bpy.ops.wm.ply_export(filepath=str((folder/'model.ply').resolve()), forward_axis='NEGATIVE_Z', up_axis='Y')
                compare = colors is not None and file in ('model.ply', 'model-color.obj', 'model.glb')
                return dict(match(base, found, paint if compare else None, to_srgb(colors) if compare else None), **extra)
            attempt('Blender', version, subject, file, work)

        def moving():
            fresh()
            loads[file.split('.')[-1]](str((OUT/subject/file).resolve()))
            scene = bpy.context.scene
            rig = next(o for o in scene.objects if o.type == 'ARMATURE')
            clips = {t.name: t for t in rig.animation_data.nla_tracks} if rig.animation_data else {}
            # FBX takes arrive as actions, with the first one already playing.
            clips = clips or {a.name: a for a in bpy.data.actions}
            for holder in [rig, *[o for o in scene.objects if o.type == 'MESH' and o.data.shape_keys and o.data.shape_keys.animation_data]]:
                data = holder.animation_data if holder is rig else holder.data.shape_keys.animation_data
                for track in data.nla_tracks:
                    track.mute = not track.name.startswith(facts['clip'])
                    track.is_solo = False
            worst = dict(ok=True, triangles=0, error=0)
            rate = scene.render.fps/scene.render.fps_base
            for frame in FRAMES:
                time = frame/30*rate
                scene.frame_set(int(time), subframe=time - int(time))
                found, _, _ = corners(evaluated=True)
                facts_now = match(ours(subject, f'frame-{frame}.obj')[0], found)
                worst.update(triangles=facts_now.get('triangles', 0), error=max(worst['error'], facts_now.get('error', 0)))
                # Blender interpolates between baked frames and skins in 32 bits.
                size = float(np.ptp(base.reshape(-1, 3), axis=0).max())
                if facts_now.get('error', 9) > 2e-3*size:
                    worst.update(ok=False, why=f"frame {frame}: {facts_now.get('why', '')}")
            if len(clips) < 1 + len(facts['clips']):
                worst.update(ok=False, why=f'clips {list(clips)}')
            worst.update(bones=len(rig.data.bones), clips=len(clips), frames=len(FRAMES), keys=sum(len(o.data.shape_keys.key_blocks) - 1 for o in scene.objects if o.type == 'MESH' and o.data.shape_keys))
            if len(rig.data.bones) != len(facts['joints']):
                worst.update(ok=False, why=f"{len(rig.data.bones)} bones instead of {len(facts['joints'])}")
            return worst
        for file in ('model-motion.glb', 'model.fbx'):
            attempt('Blender', version, subject, file, moving)
    if '--picture' in sys.argv:
        portrait(bpy, fresh, loads)


def portrait(bpy, fresh, loads):
    """The same file, lit and rendered by Blender's Cycles."""
    import mathutils
    for subject in SUBJECTS:
        fresh()
        loads['glb'](str((OUT/subject/'model-motion.glb').resolve()))
        scene = bpy.context.scene
        scene.render.engine = 'CYCLES'
        scene.cycles.samples, scene.cycles.device, scene.cycles.use_denoising = 48, 'CPU', False
        scene.render.resolution_x = scene.render.resolution_y = 720
        # Plain sRGB: Blender's film look would wash out the paint.
        scene.view_settings.view_transform = 'Standard'
        world = bpy.data.worlds.new('Room')
        scene.world = world
        world.use_nodes = True
        world.node_tree.nodes['Background'].inputs[0].default_value = (.9, .92, 1, 1)
        world.node_tree.nodes['Background'].inputs[1].default_value = .8
        for material in bpy.data.materials:
            material.use_backface_culling = False
        time = FRAMES[0]/30*scene.render.fps/scene.render.fps_base
        scene.frame_set(int(time), subframe=time - int(time))
        box = [o.matrix_world @ mathutils.Vector(c) for o in scene.objects if o.type == 'MESH' and not any(c.name.startswith('glTF_not_exported') for c in o.users_collection) for c in o.bound_box]
        low, high = [mathutils.Vector(f(c[k] for c in box) for k in range(3)) for f in (min, max)]
        middle, size = (low + high)/2, max(high - low)
        sun = bpy.data.objects.new('Key', bpy.data.lights.new('Key', 'SUN'))
        sun.data.energy, sun.data.angle, sun.rotation_euler = 3.2, .15, (.75, .25, -.6)
        floor = bpy.data.objects.new('Floor', bpy.data.meshes.new('Floor'))
        r = 40*size
        floor.data.from_pydata([(-r, -r, low.z), (r, -r, low.z), (r, r, low.z), (-r, r, low.z)], [], [(0, 1, 2, 3)])
        scene.collection.objects.link(floor)
        # The same view as ClayMaker's picture: 20 degrees round, 6 above.
        eye = bpy.data.objects.new('Eye', bpy.data.cameras.new('Eye'))
        eye.data.type, eye.data.ortho_scale = 'ORTHO', size*1.12
        eye.location = middle + mathutils.Vector((.34, -.94, .105)).normalized()*size*2.9
        eye.rotation_euler = (middle - eye.location).to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(sun)
        scene.collection.objects.link(eye)
        scene.camera = eye
        scene.render.filepath = str((OUT/subject/'blender.png').resolve())
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    globals()['with_' + sys.argv[1]]()
