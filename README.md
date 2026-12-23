**164 of 171 checks pass.** 107,740,080 triangle corners compared, largest difference 2.9e-06 of the model size.

| Opened in | GLB | Animated GLB | Animated FBX | OBJ | OBJ + color | PLY | STL | OFF |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Khronos glTF Validator 2.0.0-dev.3.10 | ❌ figurine, fox, snow | ❌ figurine |  |  |  |  |  |  |
| Blender 5.3.1 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |  |
| Godot 4.8.stable | ✅ | ✅ | ✅ |  |  |  |  |  |
| Assimp 1.2.0 | ✅ |  | ✅ | ✅ |  | ✅ | ✅ | ✅ |
| MeshLab 2025.7.post1 | ✅ |  |  | ✅ | ✅ | ✅ | ✅ | ✅ |
| Open3D 0.20.0 | ✅ |  |  | ✅ |  | ✅ | ✅ | ✅ |
| ParaView (VTK) 9.7.3 | ✅ |  |  | ✅ |  | ✅ | ✅ | ✅ |
| trimesh 5.2.6 | ✅ |  |  | ✅ |  | ✅ | ✅ | ✅ |
| Manifold (3D printing) 4.0.0 |  |  |  |  |  |  | ✅ |  |

| Written by, opened in ClayMaker | GLB | OBJ | PLY | STL | OFF |
|---|:-:|:-:|:-:|:-:|:-:|
| Blender | ✅ | ✅ | ✅ | ✅ |  |
| MeshLab |  | ✅ | ✅ | ✅ | ❌ figurine, fox, snow |
| Open3D | ✅ | ✅ | ✅ |  | ✅ |
| trimesh | ✅ | ✅ | ✅ | ✅ | ✅ |

Blender plays the animation and lands every corner where ClayMaker does:

- fox, GLB: 26 bones, 3 clips, 2 shape keys, 3 frames compared, largest difference 4.7e-07
- fox, FBX: 26 bones, 5 clips, 2 shape keys, 3 frames compared, largest difference 6.8e-07
- figurine, GLB: 47 bones, 2 clips, 5 shape keys, 3 frames compared, largest difference 3.2e-07
- figurine, FBX: 47 bones, 4 clips, 5 shape keys, 3 frames compared, largest difference 3.8e-07
- snow, GLB: 4 bones, 1 clips, 0 shape keys, 3 frames compared, largest difference 2.3e-07
- snow, FBX: 4 bones, 1 clips, 0 shape keys, 3 frames compared, largest difference 3.0e-07

What does not match:

- Khronos glTF Validator fox model.glb: MESH_PRIMITIVE_ACCESSOR_WITHOUT_BYTESTRIDE /meshes/1/primitives/0/attributes/POSITION
- Khronos glTF Validator figurine model.glb: MESH_PRIMITIVE_ACCESSOR_WITHOUT_BYTESTRIDE /meshes/1/primitives/0/attributes/POSITION
- Khronos glTF Validator figurine model-motion.glb: BUFFER_VIEW_TARGET_MISSING /meshes/0/primitives/0/attributes/JOINTS_0
- Khronos glTF Validator snow model.glb: MESH_PRIMITIVE_ACCESSOR_WITHOUT_BYTESTRIDE /meshes/1/primitives/0/attributes/POSITION
- MeshLab → ClayMaker figurine model.off: ValueError: Expected an ASCII OFF file.
- MeshLab → ClayMaker fox model.off: ValueError: Expected an ASCII OFF file.
- MeshLab → ClayMaker snow model.off: ValueError: Expected an ASCII OFF file.

One animated GLB, drawn by ClayMaker (left) and by Blender (right):

![fox](fox.jpg)
![figurine](figurine.jpg)
![snow](snow.jpg)
