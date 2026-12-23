# Load one glTF or FBX file with Godot's own importer and print what arrived.
extends SceneTree

func _init() -> void:
	var path: String = OS.get_cmdline_user_args()[0]
	# FBX comes in centimeters and leaves in meters, like everything in Godot.
	var fbx := path.ends_with(".fbx")
	var document: GLTFDocument = FBXDocument.new() if fbx else GLTFDocument.new()
	var state: GLTFState = FBXState.new() if fbx else GLTFState.new()
	if document.append_from_file(path, state) != OK:
		print("Godot could not read the file")
		quit(1)
		return
	var root: Node = document.generate_scene(state)
	var corners := PackedFloat32Array()
	var bones: Array = []
	var clips: Array = []
	var above := {}
	var waiting: Array = [[root, Transform3D.IDENTITY]]
	while not waiting.is_empty():
		var entry: Array = waiting.pop_front()
		var node: Node = entry[0]
		var place: Transform3D = entry[1]
		if node is Node3D:
			place = place * node.transform
			above[node] = place
		if node is MeshInstance3D or node.get_class() == "ImporterMeshInstance3D":
			var mesh = node.mesh
			var stand := place
			if node.skin:
				# Skinned points follow the skeleton, not the place of their node.
				var skeleton: Skeleton3D = node.get_parent()
				var bone: int = node.skin.get_bind_bone(0)
				if bone < 0:
					bone = skeleton.find_bone(node.skin.get_bind_name(0))
				stand = above[skeleton] * skeleton.get_bone_global_rest(bone) * node.skin.get_bind_pose(0)
			for surface in mesh.get_surface_count():
				var arrays: Array = mesh.surface_get_arrays(surface) if mesh is ArrayMesh else mesh.get_surface_arrays(surface)
				var points: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
				# Godot winds front faces clockwise. Turn each triangle back.
				var order: PackedInt32Array = arrays[Mesh.ARRAY_INDEX]
				for i in range(0, order.size(), 3):
					for k in [0, 2, 1]:
						var p: Vector3 = stand * points[order[i + k]]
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
