# Load one glTF file with Godot's own importer and print what arrived.
extends SceneTree

func _init() -> void:
	var path: String = OS.get_cmdline_user_args()[0]
	var document := GLTFDocument.new()
	var state := GLTFState.new()
	if document.append_from_file(path, state) != OK:
		print("Godot could not read the file")
		quit(1)
		return
	var root: Node = document.generate_scene(state)
	var corners := PackedFloat32Array()
	var bones: Array = []
	var clips: Array = []
	var waiting: Array = [[root, Transform3D.IDENTITY]]
	while not waiting.is_empty():
		var entry: Array = waiting.pop_front()
		var node: Node = entry[0]
		var place: Transform3D = entry[1]
		if node is Node3D:
			place = place * node.transform
		if node is MeshInstance3D or node.get_class() == "ImporterMeshInstance3D":
			var mesh = node.mesh
			for surface in mesh.get_surface_count():
				var arrays: Array = mesh.surface_get_arrays(surface) if mesh is ArrayMesh else mesh.get_surface_arrays(surface)
				var points: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
				# Godot winds front faces clockwise. Turn each triangle back.
				var order: PackedInt32Array = arrays[Mesh.ARRAY_INDEX]
				for i in range(0, order.size(), 3):
					for k in [0, 2, 1]:
						# A skinned mesh ignores the place of its node.
						var p: Vector3 = points[order[i + k]] if node.skin else place * points[order[i + k]]
						corners.append_array([p.x, p.y, p.z])
		if node is Skeleton3D:
			for i in node.get_bone_count():
				bones.append(node.get_bone_name(i))
		if node is AnimationPlayer:
			for clip in node.get_animation_list():
				clips.append(String(clip))
		for child in node.get_children():
			waiting.append([child, place])
	print("FOUND " + JSON.stringify({"corners": Array(corners), "bones": bones, "clips": clips}, "", true, true))
	quit()
