"""Open ClayMaker's files in another program and compare every corner.

    python tests/programs/check.py trimesh|meshlab|open3d|vtk|assimp|blender|usd|validator|godot PATH|printing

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
from shared import FRAMES, OUT, SUBJECTS, attempt, match, note, ours, part_names, record, same_surface, to_srgb  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]

STILL = ['glb', 'obj', 'ply', 'stl', 'off']
# The USD scene once more, this time played: its skeleton must move its points.
MOVING = 'model.usda in motion'
# The USD package, where the paint is a picture: read under every corner, it must show the color of that corner.
PICTURED = 'model.usdz'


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


def blender_picture(mesh, loops):
    """What the picture of a mesh's material shows under each of these corners, as Blender holds it."""
    images = [node.image for material in mesh.materials if material and material.node_tree for node in material.node_tree.nodes if node.type == 'TEX_IMAGE' and node.image]
    if not images or not mesh.uv_layers:
        return None
    image, layer = images[0], mesh.uv_layers.active or mesh.uv_layers[0]
    width, height = image.size
    dots = np.empty(4*width*height, np.float32)
    image.pixels.foreach_get(dots)
    places = np.empty(2*len(mesh.loops), np.float32)
    (layer.uv if hasattr(layer, 'uv') else layer.data).foreach_get('vector' if hasattr(layer, 'uv') else 'uv', places)
    places = places.reshape(-1, 2)[loops]
    # A place names the middle of a dot. Blender counts its rows from the bottom, as the places do.
    across, up = places[:, 0]*width - .5, places[:, 1]*height - .5
    if np.abs(across - np.rint(across)).max() > 2e-2 or np.abs(up - np.rint(up)).max() > 2e-2:
        raise ValueError('a corner does not point at the middle of a dot of the picture')
    return dots.reshape(height, width, 4)[np.rint(up).astype(int), np.rint(across).astype(int), :3].reshape(-1, 3, 3)


def blender_corners(bpy, upright=True, evaluated=False, pictured=False):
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
        if pictured:
            corners = np.empty(3*len(mesh.loop_triangles), np.int32)
            mesh.loop_triangles.foreach_get('loops', corners)
            shown = blender_picture(mesh, corners)
            if shown is not None:
                colors.append(shown)
        elif mesh.color_attributes and mesh.color_attributes[0].domain == 'POINT':
            values = np.empty(4*len(mesh.vertices), np.float32)
            mesh.color_attributes[0].data.foreach_get('color', values)
            colors.append(values.reshape(-1, 4)[:, :3][faces])
        holder.to_mesh_clear()
    found = np.concatenate(triangles)
    if upright:
        found = np.stack([found[..., 0], found[..., 2], -found[..., 1]], axis=-1)
    return found, np.concatenate(colors) if len(colors) == len(triangles) else None, names


def with_blenderusd():
    """One USD step of Blender, in a process of its own: its USD code can end the whole program.

        check.py blenderusd write SUBJECT TARGET OPTIONS    the GLB again, written as USD
        check.py blenderusd read SUBJECT STORE              ClayMaker's USD, as corners in a file
        check.py blenderusd move SUBJECT STORE              the same, played: corners at three frames
        check.py blenderusd picture SUBJECT STORE           the USD package: corners, and the picture's color under each
    """
    import bpy
    mode, subject, target = sys.argv[2:5]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if mode == 'write':
        bpy.ops.import_scene.gltf(filepath=str((OUT/subject/'model.glb').resolve()))
        bpy.ops.wm.usd_export(filepath=target, **json.loads(sys.argv[5]))
    elif mode == 'move':
        bpy.ops.wm.usd_import(filepath=str((OUT/subject/'model.usda').resolve()))
        scene = bpy.context.scene
        rate = scene.render.fps/scene.render.fps_base
        kept = dict(bones=sum(len(o.data.bones) for o in scene.objects if o.type == 'ARMATURE'), actions=len(bpy.data.actions), rate=rate,
                    keys=sum(len(o.data.shape_keys.key_blocks) - 1 for o in scene.objects if o.type == 'MESH' and o.data.shape_keys))
        for frame in FRAMES:
            # A time code of the file is a frame here. Should Blender have stretched the
            # clip to a rate of its own, the other reading is kept beside it.
            for reading, time in (('plain', frame), ('stretched', frame/30*rate)):
                scene.frame_set(int(time), subframe=time - int(time))
                kept[f'{reading}-{frame}'] = blender_corners(bpy, evaluated=True)[0]
        np.savez(target, **kept)
    elif mode == 'picture':
        bpy.ops.wm.usd_import(filepath=str((OUT/subject/PICTURED).resolve()))
        found, shown, names = blender_corners(bpy, pictured=True)
        sizes = sorted({tuple(image.size) for image in bpy.data.images if image.size[0]})
        # What Blender made of the looks, in a few words, should the picture not be found.
        meshes = [o.data for o in bpy.context.scene.objects if o.type == 'MESH']
        nodes = sorted({node.type for material in bpy.data.materials if material.node_tree for node in material.node_tree.nodes})
        seen = f'{len(bpy.data.images)} images {sizes}, {len(bpy.data.materials)} materials with nodes {nodes}, {sum(bool(m.uv_layers) for m in meshes)} of {len(meshes)} meshes with places'
        np.savez(target, triangles=found, names=np.array(names), pictures=len(sizes), size=np.array(sizes[-1] if sizes else (0, 0)), seen=np.array(seen), **({} if shown is None else dict(shown=shown)))
    else:
        bpy.ops.wm.usd_import(filepath=str((OUT/subject/'model.usda').resolve()))
        found, colors, names = blender_corners(bpy)
        np.savez(target, triangles=found, names=np.array(names), **({} if colors is None else dict(colors=colors)))


def with_blender():
    import bpy
    version = bpy.app.version_string

    def fresh():
        bpy.ops.wm.read_factory_settings(use_empty=True)

    def corners(**how):
        return blender_corners(bpy, **how)

    def alone(*words):
        """A USD step in a process of its own. Returns how it ended and its last words."""
        try:
            run = subprocess.run([sys.executable, __file__, 'blenderusd', *words], capture_output=True, text=True, timeout=900)
        except subprocess.TimeoutExpired:
            return -1, 'no answer within 15 minutes'
        said = [' '.join(line.split()) for line in (run.stderr + run.stdout).splitlines() if line.strip() and 'INFO' not in line]
        # The words that say why: a program that gives up names what it threw. Lines of its log start with a time.
        telling = [line for line in said if 'Error' in line or 'terminate' in line or 'what()' in line] or [line for line in said if not line[:1].isdigit()]
        return run.returncode, (' '.join(telling[-2:]) if telling else 'no message')[:240]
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

        def reads_usd():
            store = (OUT/subject/'blender-usd.npz').resolve()
            code, said = alone('read', subject, str(store))
            if code or not store.exists():
                raise RuntimeError(f'Blender stopped while it read the file (exit {code}): {said}')
            kept = np.load(store)
            colors = kept['colors'] if 'colors' in kept else None
            return dict(match(base, kept['triangles'], paint if colors is not None else None, to_srgb(colors) if colors is not None else None), **named([str(name) for name in kept['names']], subject))
        attempt('Blender', version, subject, 'model.usda', reads_usd)

        def plays_usd():
            store = (OUT/subject/'blender-usd-moving.npz').resolve()
            code, said = alone('move', subject, str(store))
            if code or not store.exists():
                raise RuntimeError(f'Blender stopped while it played the file (exit {code}): {said}')
            kept = np.load(store)
            size = float(np.ptp(base.reshape(-1, 3), axis=0).max())
            worst = dict(ok=True, triangles=0, error=0)
            for frame in FRAMES:
                wanted = ours(subject, f'frame-{frame}.obj')[0]
                now = min((match(wanted, kept[f'{reading}-{frame}']) for reading in ('plain', 'stretched')), key=lambda f: f.get('error', 9))
                worst.update(triangles=now.get('triangles', 0), error=max(worst['error'], now.get('error', 0)))
                # Blender skins in 32 bits, as with the other animated files.
                if now.get('error', 9) > 2e-3*size:
                    worst.update(ok=False, why=f"frame {frame}: {now.get('why', '')}")
            worst.update(bones=int(kept['bones']), clips=int(kept['actions']), frames=len(FRAMES), keys=int(kept['keys']))
            if worst['bones'] != len(facts['joints']):
                worst.update(ok=False, why=f"{worst['bones']} bones instead of {len(facts['joints'])}")
            return worst
        attempt('Blender', version, subject, MOVING, plays_usd)

        def sees_picture():
            store = (OUT/subject/'blender-usdz.npz').resolve()
            code, said = alone('picture', subject, str(store))
            if code or not store.exists():
                raise RuntimeError(f'Blender stopped while it read the package (exit {code}): {said}')
            kept = np.load(store)
            if 'shown' not in kept:
                return dict(ok=False, why=f"Blender found no picture on the model: {kept['seen']}"[:300])
            # Blender hands out the dots of a picture as numbers from 0 to 1. Whether those are the
            # values of the file or of the light they stand for is its own affair: both are read.
            found = min((match(base, kept['triangles'], paint, shown) for shown in (kept['shown'], to_srgb(kept['shown']))), key=lambda f: f.get('color', 9))
            return dict(found, pictures=int(kept['pictures']), dots='{} by {}'.format(*kept['size']), **named([str(name) for name in kept['names']], subject))
        attempt('Blender', version, subject, PICTURED, sees_picture)
        # The way back as USD. Where Blender's writer stops, it gets a plainer task before the file is given up.
        target, failed = (back('Blender', subject)/'model.usda').resolve(), ''
        for options in ({}, dict(export_materials=False), dict(export_materials=False, export_normals=False, export_uvmaps=False)):
            code, said = alone('write', subject, str(target), json.dumps(options))
            print('Blender writes USD:', subject, options or 'as it comes', 'exit', code, '' if not code else said)
            if not code and target.exists() and target.stat().st_size > 2000:
                if options:
                    note(f'Blender {version} could not write the {subject} as USD with its usual settings: its writer stops ("{failed}"). It could with {" and ".join(options)} switched off.')
                # The same again in the forms Blender offers first: binary, and a package.
                for ending in ('.usdc', '.usdz'):
                    other = target.with_suffix(ending)
                    code, said = alone('write', subject, str(other), json.dumps(options))
                    print('Blender writes USD:', subject, ending, 'exit', code, '' if not code else said)
                    if code or not other.exists() or other.stat().st_size < 2000:
                        other.unlink(missing_ok=True)
                        note(f'Blender {version} could not write the {subject} as {ending}: "{said}". So that file could not come back.')
                break
            failed = failed or said
            target.unlink(missing_ok=True)
        else:
            note(f'Blender {version} could not write the {subject} as USD: its own writer stops ("{failed}"). So that file could not come back.')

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


def with_usd():
    """Pixar's own library reads the scene, holds it to its rules and writes it back twice."""
    from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, UsdUtils, Vt
    # Releases are named by year and month: (0, 26, 11) is OpenUSD 26.11.
    version = '.'.join(str(n) for n in Usd.GetVersion()[1:])

    def read(stage, time=Usd.TimeCode.Default()):
        cache, triangles, colors, names, bound, meshes = UsdGeom.XformCache(), [], [], [], 0, []
        for prim in stage.Traverse():
            if not prim.IsA(UsdGeom.Mesh):
                continue
            mesh = UsdGeom.Mesh(prim)
            if (np.array(mesh.GetFaceVertexCountsAttr().Get()) != 3).any():
                raise ValueError('a face is not a triangle')
            faces = np.array(mesh.GetFaceVertexIndicesAttr().Get()).reshape(-1, 3)
            matrix = np.array(cache.GetLocalToWorldTransform(prim))
            local = np.array(mesh.GetPointsAttr().Get(time), float)
            triangles.append((local @ matrix[:3, :3] + matrix[3, :3])[faces])
            color = UsdGeom.PrimvarsAPI(prim).GetPrimvar('displayColor')
            tint = np.array(color.Get(), float) if color and color.GetInterpolation() == UsdGeom.Tokens.vertex else None
            if tint is not None:
                colors.append(tint[faces])
            title = prim.GetAttribute('userProperties:name')
            names.append(title.Get() if title and title.HasValue() else prim.GetName())
            bound += bool(UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()[0])
            meshes.append((prim.GetName(), local, faces, tint))
        return np.concatenate(triangles), np.concatenate(colors) if len(colors) == len(triangles) else None, names, bound, meshes
    for subject in SUBJECTS:
        base, paint = ours(subject)[0], ours(subject, 'model-color.obj')[1]

        def work():
            path = OUT/subject/'model.usda'
            stage = Usd.Stage.Open(str(path))
            found, colors, names, bound, meshes = read(stage)
            facts = match(base, found, paint if colors is not None else None, to_srgb(colors) if colors is not None else None)
            # The rules of the library itself, the ones behind its usdchecker tool.
            problems, rules = validated(stage, path)
            print(subject, rules, problems)
            if UsdGeom.GetStageUpAxis(stage) != UsdGeom.Tokens.y or UsdGeom.GetStageMetersPerUnit(stage) != 1:
                problems.append('the scene is not Y up in meters')
            if bound != len(meshes):
                problems.append(f'{len(meshes) - bound} meshes without a material')
            if problems:
                facts.update(ok=False, why='OpenUSD: ' + '; '.join(str(p) for p in problems)[:260])
            # The same scene in the library's own words.
            stage.Export(str(back('OpenUSD', subject)/'model.usda'))
            # And placed the way other programs place things: Z up, in centimeters, under a
            # group that is moved and turned and a model that is turned, sized and has a pivot.
            # The library itself says where each point then stands, so the points are
            # written such that every corner must land where ClayMaker first put it.
            placed = Usd.Stage.CreateInMemory()
            UsdGeom.SetStageUpAxis(placed, UsdGeom.Tokens.z)
            UsdGeom.SetStageMetersPerUnit(placed, .01)
            group = UsdGeom.Xform.Define(placed, '/Scene')
            group.AddTranslateOp().Set(Gf.Vec3d(120, -40, 15))
            group.AddRotateXYZOp().Set(Gf.Vec3f(20, -35, 70))
            model = UsdGeom.Xform.Define(placed, '/Scene/Model')
            model.AddTranslateOp(opSuffix='pivot').Set(Gf.Vec3d(3, 4, 5))
            model.AddOrientOp().Set(Gf.Quatf(.5, .5, -.5, .5))
            model.AddScaleOp().Set(Gf.Vec3f(2, .5, 1.5))
            model.AddTranslateOp(opSuffix='pivot', isInverseOp=True)
            placed.SetDefaultPrim(group.GetPrim())
            for name, local, faces, tint in meshes:
                mesh = UsdGeom.Mesh.Define(placed, '/Scene/Model/' + name)
                matrix = np.array(UsdGeom.XformCache().GetLocalToWorldTransform(mesh.GetPrim()))
                # ClayMaker's (x, y, z) in meters is (x, -z, y) in a Z-up scene, times 100 for centimeters.
                wanted = np.stack([local[:, 0], -local[:, 2], local[:, 1]], axis=1)*100
                mesh.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(np.ascontiguousarray((wanted - matrix[3, :3]) @ np.linalg.inv(matrix[:3, :3]), np.float32)))
                mesh.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full(len(faces), 3, np.int32)))
                mesh.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(np.ascontiguousarray(faces.reshape(-1), np.int32)))
                mesh.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
                if tint is not None:
                    UsdGeom.PrimvarsAPI(mesh.GetPrim()).CreatePrimvar('displayColor', Sdf.ValueTypeNames.Color3fArray, UsdGeom.Tokens.vertex).Set(Vt.Vec3fArray.FromNumpy(np.ascontiguousarray(tint, np.float32)))
            placed.GetRootLayer().Export(str(back('OpenUSD placed', subject)/'model.usda'))
            # Both once more in the forms most programs write: packed in binary, and as a package of files.
            placed.GetRootLayer().Export(str(back('OpenUSD placed', subject)/'model.usdc'))
            binary = back('OpenUSD', subject)/'model.usdc'
            stage.Export(str(binary))
            if not UsdUtils.CreateNewUsdzPackage(Sdf.AssetPath(str(binary)), str(back('OpenUSD', subject)/'model.usdz')):
                problems.append('the library could not pack the scene as .usdz')
                facts.update(ok=False, why='OpenUSD: ' + '; '.join(str(p) for p in problems)[:260])
            return dict(facts, **named(names, subject), materials=bound, rules=rules)
        attempt('OpenUSD', version, subject, 'model.usda', work)

        def moves():
            from pxr import UsdSkel
            facts = json.loads((OUT/subject/'facts.json').read_text(encoding='utf8'))
            stage = Usd.Stage.Open(str(OUT/subject/'model.usda'))
            # The library itself moves the points: blend shapes first, then the joints.
            # What it works out is kept beside the file, not in it.
            stage.SetEditTarget(stage.GetSessionLayer())
            prims = list(stage.Traverse())
            bones = sum(len(UsdSkel.Skeleton(p).GetJointsAttr().Get()) for p in prims if p.IsA(UsdSkel.Skeleton))
            worst = dict(ok=True, triangles=0, error=0, bones=bones, clips=sum(p.IsA(UsdSkel.Animation) for p in prims), keys=sum(p.IsA(UsdSkel.BlendShape) for p in prims), frames=len(FRAMES))
            for frame in FRAMES:
                # One frame at a time, each from a clean slate: once the library has moved the
                # points it turns the skeleton root into a plain group, so that nothing moves them twice.
                stage.GetSessionLayer().Clear()
                root = UsdSkel.Root(stage.GetDefaultPrim())
                if not root:
                    raise RuntimeError('the scene has no skeleton root')
                if not UsdSkel.BakeSkinning(root, Gf.Interval(frame, frame)):
                    raise RuntimeError(f'the library could not move the points at frame {frame}')
                now = match(ours(subject, f'frame-{frame}.obj')[0], read(stage, Usd.TimeCode(frame))[0])
                worst.update(triangles=now.get('triangles', 0), error=max(worst['error'], now.get('error', 0)), relative=max(worst.get('relative', 0), now.get('relative', 0)))
                if not now['ok']:
                    worst.update(ok=False, why=f"frame {frame}: {now.get('why', '')}")
            if bones != len(facts['joints']) or worst['clips'] != 1 + len(facts['clips']):
                worst.update(ok=False, why=f"{bones} joints and {worst['clips']} animations instead of {len(facts['joints'])} and {1 + len(facts['clips'])}")
            return worst
        attempt('OpenUSD', version, subject, MOVING, moves)

        def pictured():
            import io
            import zipfile
            from PIL import Image
            path = OUT/subject/PICTURED
            stage = Usd.Stage.Open(str(path))
            found, _, names, bound, meshes = read(stage)
            problems, rules = validated(stage, path)
            print(subject, 'package', rules, problems)
            # The package itself, by Pixar's specification: stored, each file at a multiple of 64 bytes, the scene first.
            raw, pack = path.read_bytes(), zipfile.ZipFile(path)
            for info in pack.infolist():
                at = info.header_offset
                start = at + 30 + int.from_bytes(raw[at + 26:at + 28], 'little') + int.from_bytes(raw[at + 28:at + 30], 'little')
                if info.compress_type != zipfile.ZIP_STORED or start % 64:
                    problems.append(f'{info.filename} is packed or begins at byte {start}')
            if not pack.namelist()[0].endswith(('.usda', '.usdc', '.usd')):
                problems.append('the first file of the package is not the scene')
            # The picture, followed from each mesh as a renderer follows it: its look, the surface
            # of that look, the picture behind the color, and the list of places that picture is read by.
            shown, pictures = [], {}
            for prim in stage.Traverse():
                if not prim.IsA(UsdGeom.Mesh):
                    continue
                look = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()[0].GetPrim()
                surface = stage.GetPrimAtPath(look.GetAttribute('outputs:surface').GetConnections()[0].GetPrimPath())
                color = stage.GetPrimAtPath(surface.GetAttribute('inputs:diffuseColor').GetConnections()[0].GetPrimPath())
                if color.GetAttribute('info:id').Get() != 'UsdUVTexture' or color.GetAttribute('inputs:sourceColorSpace').Get() != 'sRGB':
                    raise ValueError(f'the color of {prim.GetName()} is not a picture in screen colors')
                asset = color.GetAttribute('inputs:file').Get()
                if not asset.resolvedPath:
                    raise ValueError(f'the library does not find {asset.path} in the package')
                where = stage.GetPrimAtPath(color.GetAttribute('inputs:st').GetConnections()[0].GetPrimPath())
                places = UsdGeom.PrimvarsAPI(prim).GetPrimvar(where.GetAttribute('inputs:varname').Get())
                if places.GetInterpolation() != UsdGeom.Tokens.faceVarying:
                    raise ValueError(f'the places of {prim.GetName()} are not one per corner')
                if asset.path not in pictures:
                    pictures[asset.path] = np.asarray(Image.open(io.BytesIO(pack.read(asset.path))).convert('RGB'))
                dots = pictures[asset.path]
                st = np.array(places.ComputeFlattened(), float)
                across, down = st[:, 0]*dots.shape[1] - .5, (1 - st[:, 1])*dots.shape[0] - .5
                if np.abs(across - np.rint(across)).max() > 2e-2 or np.abs(down - np.rint(down)).max() > 2e-2:
                    raise ValueError(f'a corner of {prim.GetName()} does not point at the middle of a dot')
                shown.append(dots[np.rint(down).astype(int), np.rint(across).astype(int)].reshape(-1, 3, 3)/255)
            facts = match(base, found, paint, np.concatenate(shown))
            if bound != len(meshes):
                problems.append(f'{len(meshes) - bound} meshes without a material')
            if problems:
                facts.update(ok=False, why='OpenUSD: ' + '; '.join(str(p) for p in problems)[:260])
            size = next(iter(pictures.values())).shape
            return dict(facts, **named(names, subject), materials=bound, rules=rules, pictures=len(pictures), dots=f'{size[1]} by {size[0]}', megabytes=round(len(raw)/1e6, 1))
        attempt('OpenUSD', version, subject, PICTURED, pictured)
    samples(Usd, UsdGeom, version)


def validated(stage, path):
    """What OpenUSD's own validators find wrong with a scene, and how many of them looked."""
    from pxr import UsdUtils
    if hasattr(UsdUtils, 'ComplianceChecker'):
        checker = UsdUtils.ComplianceChecker()
        checker.CheckCompliance(str(path))
        return [*checker.GetErrors(), *checker.GetFailedChecks()], 'usdchecker rules'
    try:
        from pxr import UsdValidation
        registry = UsdValidation.ValidationRegistry()
        validators = registry.GetOrLoadAllValidators()
        found = UsdValidation.ValidationContext(validators).Validate(stage)
        worst = UsdValidation.ValidationErrorType.Error
        for error in found:
            print('  validator', error.GetType(), getattr(error, 'GetName', lambda: '')(), error.GetMessage())
        return [f'{getattr(error, "GetName", lambda: "")()}: {error.GetMessage()}' for error in found if error.GetType() == worst], f'{len(validators)} OpenUSD validators'
    except Exception as error:  # noqa: BLE001 - the log shows what this version offers instead
        try:
            from pxr import UsdValidation
            offered = [name for name in dir(UsdValidation) if not name.startswith('_')]
        except Exception:  # noqa: BLE001
            offered = 'no UsdValidation module'
        print('  validators did not run:', type(error).__name__, error, offered)
        return [], f'validators did not run: {type(error).__name__}'


def samples(Usd, UsdGeom, version):
    """USD files that other programs wrote, opened in ClayMaker and in the library itself.

    The library says where every corner stands, with the scene's units, its up
    axis and every placement applied. ClayMaker must put the same corners there.
    """
    import hashlib
    import posixpath
    import shutil
    from urllib.request import urlopen
    jobs, kept = OUT/'jobs', OUT/'samples'
    kept.mkdir(exist_ok=True)
    server = subprocess.Popen([sys.executable, str(ROOT/'tools'/'clay_mcp.py'), '--workspace', str(jobs)], text=True, encoding='utf8', stdin=subprocess.PIPE, stdout=subprocess.PIPE)

    def call(tool, **arguments):
        print(json.dumps(dict(jsonrpc='2.0', id=1, method='tools/call', params=dict(name=tool, arguments=arguments))), file=server.stdin, flush=True)
        result = json.loads(server.stdout.readline())['result']
        if result.get('isError'):
            raise ValueError(result['content'][0]['text'])
        return json.loads(result['content'][0]['text'])

    def theirs(path):
        stage, when = Usd.Stage.Open(str(path)), Usd.TimeCode.EarliestTime()
        cache, unit, z_up, triangles = UsdGeom.XformCache(when), UsdGeom.GetStageMetersPerUnit(stage), UsdGeom.GetStageUpAxis(stage) == UsdGeom.Tokens.z, []

        def shown(prim):
            look = UsdGeom.Imageable(prim)
            return look.ComputeVisibility(when) != UsdGeom.Tokens.invisible and look.ComputePurpose() not in (UsdGeom.Tokens.guide, UsdGeom.Tokens.proxy)

        def add(prim, matrix):
            mesh = UsdGeom.Mesh(prim)
            points, counts, ids = (attribute.Get(when) for attribute in (mesh.GetPointsAttr(), mesh.GetFaceVertexCountsAttr(), mesh.GetFaceVertexIndicesAttr()))
            points = np.array(points, float) if points is not None else np.zeros(0)
            # A mesh that cannot be drawn is left out on both sides.
            if points.ndim != 2 or len(points) < 3 or counts is None or ids is None:
                return
            counts, ids = np.array(counts), np.array(ids)
            if counts.sum() > len(ids) or (len(ids) and (ids.min() < 0 or ids.max() >= len(points))):
                return
            world = (points @ matrix[:3, :3] + matrix[3, :3])*unit
            if z_up:
                world = np.stack([world[:, 0], world[:, 2], -world[:, 1]], axis=1)
            start = 0
            for count in counts:
                ring = ids[start:start + count]
                start += count
                triangles.extend(world[[ring[0], ring[k], ring[k + 1]]] for k in range(1, count - 1))

        def walk(top, base, depth=0):
            """Every mesh from `top` down. `base` is where `top` itself is put: None for the scene as it stands."""
            def place(prim):
                if base is None:
                    return np.array(cache.GetLocalToWorldTransform(prim))
                return base if prim == top else np.array(cache.ComputeRelativeTransform(prim, top)[0]) @ base
            walker = iter(Usd.PrimRange(top, Usd.TraverseInstanceProxies()))
            for prim in walker:
                if prim.IsA(UsdGeom.PointInstancer):
                    # Scattered copies: the library works out where each one stands, its shape's own placement included.
                    walker.PruneChildren()
                    scatter = UsdGeom.PointInstancer(prim)
                    picks, targets = scatter.GetProtoIndicesAttr().Get(when), scatter.GetPrototypesRel().GetForwardedTargets()
                    if not shown(prim) or picks is None or depth > 8:
                        continue
                    places = scatter.ComputeInstanceTransformsAtTime(when, when, UsdGeom.PointInstancer.IncludeProtoXform, UsdGeom.PointInstancer.IgnoreMask)
                    mask, here = scatter.ComputeMaskAtTime(when), place(prim)
                    for at, (pick, matrix) in enumerate(zip(picks, places)):
                        shape = stage.GetPrimAtPath(targets[pick]) if 0 <= pick < len(targets) else None
                        if shape and (not mask or mask[at]):
                            walk(shape, np.array(matrix) @ here, depth + 1)
                elif prim.IsA(UsdGeom.Mesh) and shown(prim):
                    add(prim, place(prim))
        walk(stage.GetPseudoRoot(), None)
        if not triangles:
            # A layer that only adjusts a scene kept elsewhere: ClayMaker then opens its meshes as they stand.
            for prim in Usd.PrimRange.AllPrims(stage.GetPseudoRoot()):
                if prim.IsA(UsdGeom.Mesh) and prim.IsActive() and not prim.IsAbstract() and shown(prim):
                    add(prim, np.array(cache.GetLocalToWorldTransform(prim)))
        return np.array(triangles)
    for line in (ROOT/'tests'/'usd-models.txt').read_text(encoding='utf8').splitlines():
        entry, *more = line.split('\t')
        digest, path = entry.split()
        # A sample may build on other files, each marked with +. One that has to be refused names the reason.
        others = [field[1:].split() for field in more if field.startswith('+')]
        refusal = next((field for field in more if field and not field.startswith('+')), '')
        fetched, failure = [], None
        try:
            for want, where in [(digest, path), *others]:
                data = urlopen('https://raw.githubusercontent.com/' + where, timeout=120).read()
                if hashlib.sha256(data).hexdigest() != want:
                    raise ValueError(f'the download of {Path(where).name} is not the file that was listed')
                fetched.append((where, data))
        except Exception as error:  # noqa: BLE001 - recorded below as a check that failed
            failure = error
        first = fetched[0][1][:8] if fetched else b''
        kind = 'model.usdz' if first[:2] == b'PK' else 'model.usdc' if first == b'PXR-USDC' else 'model.usda'

        def work():
            if failure:
                raise failure
            # For the library the files lie as they do in their repository. ClayMaker takes them side by side, by name.
            top = posixpath.commonpath([posixpath.dirname(where) for where, _ in fetched])
            folder = kept/(digest[:8] + ('-all' if others else ''))
            for where, data in fetched:
                target = folder/posixpath.relpath(where, top)
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(data)
            scene = folder/posixpath.relpath(path, top)
            if others:
                (jobs/f'job-{digest[:8]}').mkdir(exist_ok=True)
                names = [f'job-{digest[:8]}/{Path(where).name}' for where, _ in fetched]
                for name, (_, data) in zip(names, fetched):
                    (jobs/name).write_bytes(data)
                request = dict(source=names[0], companions=names[1:])
            else:
                request = dict(source=digest[:8] + '-' + Path(path).name)
                (jobs/request['source']).write_bytes(fetched[0][1])
            if refusal:
                try:
                    call('clay_export', formats=['clay'], **request)
                except ValueError as said:
                    return dict(ok=refusal in str(said), files=len(others), refused=str(said)[:200], why='' if refusal in str(said) else f'refused for another reason: {said}'[:200])
                return dict(ok=False, why='opened, but should have been refused: ' + refusal)
            made = call('clay_export', formats=['clay'], joinSeams=False, **request)['files']['model.clay.obj']
            (OUT/'back').mkdir(exist_ok=True)
            shutil.copyfile(jobs/made, OUT/'back'/'model.clay.obj')
            return dict(same_surface(ours('back')[0], theirs(scene)), files=len(others))
        attempt('usd-wg samples → ClayMaker', version, Path(path).name, kind, work)
        if kind != 'model.usda' or others or refusal or failure:
            continue

        def repacked():
            # The same text, packed in binary by the library itself: what it says there must open the same.
            from pxr import Sdf
            packed = kept/(digest[:8] + '-packed.usdc')
            if not Sdf.Layer.FindOrOpen(str(kept/digest[:8]/Path(path).name)).Export(str(packed)):
                raise RuntimeError('the library could not pack the file')
            shutil.copyfile(packed, jobs/packed.name)
            made = call('clay_export', formats=['clay'], joinSeams=False, source=packed.name)['files']['model.clay.obj']
            shutil.copyfile(jobs/made, OUT/'back'/'model.clay.obj')
            return same_surface(ours('back')[0], theirs(packed))
        attempt('usd-wg samples → ClayMaker', version, Path(path).name + ', packed in binary by OpenUSD', 'model.usdc', repacked)
    # ---- USD's own solids have no points: a radius, a size, a height and an axis say it all. ----
    # The library says how much room each one takes. ClayMaker's mesh must fill exactly that
    # room, and hold the volume of the solid itself.
    from pxr import Gf
    SOLIDS = [('Ball', UsdGeom.Sphere, dict(radius=1.5), 1, lambda r=1.5: 4/3*np.pi*r**3),
              ('Crate', UsdGeom.Cube, dict(size=3), 2, lambda: 27.0),
              ('Rod', UsdGeom.Cylinder, dict(height=4, radius=.5, axis='X'), 1, lambda: np.pi*.25*4),
              ('Tip', UsdGeom.Cone, dict(height=3, radius=1, axis='Y'), 1, lambda: np.pi*3/3),
              ('Pill', UsdGeom.Capsule, dict(height=2, radius=.5), 3, lambda: np.pi*.25*2 + 4/3*np.pi*.125),
              ('Plain', UsdGeom.Sphere, {}, 1, lambda: 4/3*np.pi)]
    for ending in ('.usda', '.usdc'):
        def work():
            path = kept/('solids' + ending)
            path.unlink(missing_ok=True)
            stage = Usd.Stage.CreateNew(str(path))
            UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.z)
            UsdGeom.SetStageMetersPerUnit(stage, 1)
            for at, (name, kind, sizes, grow, _) in enumerate(SOLIDS):
                shape = kind.Define(stage, '/' + name)
                for key, value in sizes.items():
                    getattr(shape, f'Create{key.capitalize()}Attr')(value)
                place = UsdGeom.XformCommonAPI(shape.GetPrim())
                place.SetTranslate(Gf.Vec3d(20*at, 3, -2))
                place.SetScale(Gf.Vec3f(grow, grow, grow))
            stage.GetRootLayer().Save()
            shutil.copyfile(path, jobs/path.name)
            made = call('clay_export', formats=['clay'], joinSeams=False, source=path.name)['files']['model.clay.obj']
            (OUT/'back').mkdir(exist_ok=True)
            shutil.copyfile(jobs/made, OUT/'back'/'model.clay.obj')
            mine = np.asarray(ours('back')[0], float)
            worst, size = 0.0, 0.0
            for name, kind, sizes, grow, volume in SOLIDS:
                # The room a solid takes, worked out by the library from its sizes, then put where the solid stands.
                prim = stage.GetPrimAtPath('/' + name)
                room = UsdGeom.Boundable.ComputeExtentFromPlugins(UsdGeom.Boundable(prim), Usd.TimeCode.Default())
                matrix = np.array(UsdGeom.XformCache().GetLocalToWorldTransform(prim))
                ends = np.array([list(room[0]), list(room[1])], float) @ matrix[:3, :3] + matrix[3, :3]
                low, high = ends.min(axis=0), ends.max(axis=0)
                # Z is up in the scene and Y in ClayMaker: (x, y, z) stands at (x, z, -y).
                low, high = np.array([low[0], low[2], -high[1]]), np.array([high[0], high[2], -low[1]])
                own = mine[(mine[:, :, 0].min(axis=1) > low[0] - 1) & (mine[:, :, 0].max(axis=1) < high[0] + 1)]
                if not len(own):
                    return dict(ok=False, why=f'{name} did not open')
                corners = own.reshape(-1, 3)
                off = float(max(np.abs(corners.min(axis=0) - low).max(), np.abs(corners.max(axis=0) - high).max()))
                middle = (low + high)/2
                held = float(np.einsum('ij,ij->i', own[:, 0] - middle, np.cross(own[:, 1] - middle, own[:, 2] - middle)).sum()/6)
                wanted = volume()*grow**3
                print(f'  {name}: room off by {off:.2e}, volume {held:.4f} for {wanted:.4f}')
                if off > 2e-5*float((high - low).max()) or abs(held - wanted) > .01*wanted:
                    return dict(ok=False, why=f'{name}: its room is off by {off:.3g}, its volume is {held:.5g} for {wanted:.5g}')
                worst, size = max(worst, off), max(size, float((high - low).max()))
            return dict(ok=True, triangles=len(mine), error=worst, relative=worst/size)
        attempt('OpenUSD solids → ClayMaker', version, 'six solids', 'model' + ending, work)
    server.stdin.close()
    server.wait(30)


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
