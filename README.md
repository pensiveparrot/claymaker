**174 of 174 checks pass.** 114,696,888 triangle corners compared, largest difference 2.9e-06 of the model size.

| Opened in | GLB | Animated GLB | FBX | OBJ | OBJ + color | PLY | STL | OFF |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Khronos glTF Validator 2.0.0-dev.3.10 | ✅ | ✅ |  |  |  |  |  |  |
| Blender 5.3.1 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |  |
| Godot 4.8.stable | ✅ | ✅ | ✅ |  |  |  |  |  |
| Assimp 1.2.0 | ✅ |  | ✅ | ✅ |  | ✅ | ✅ | ✅ |
| MeshLab 2025.7.post1 | ✅ |  |  | ✅ | ✅ | ✅ | ✅ | ✅ |
| Open3D 0.20.0 | ✅ |  |  | ✅ |  | ✅ | ✅ | ✅ |
| ParaView (VTK) 9.7.3 | ✅ |  |  | ✅ |  | ✅ | ✅ | ✅ |
| trimesh 5.2.6 | ✅ |  |  | ✅ |  | ✅ | ✅ | ✅ |
| Manifold (3D printing) 4.0.0 |  |  |  |  |  |  | ✅ |  |

| Written by, opened in ClayMaker | GLB | FBX | OBJ | PLY | STL | OFF |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| Blender | ✅ | ✅ | ✅ | ✅ | ✅ |  |
| MeshLab |  |  | ✅ | ✅ | ✅ | ✅ |
| Open3D | ✅ |  | ✅ | ✅ |  | ✅ |
| trimesh | ✅ |  | ✅ | ✅ | ✅ | ✅ |

Blender plays the animation and lands every corner where ClayMaker does:

- fox, GLB: 26 bones, 3 actions, 2 shape keys, 3 frames compared, largest difference 4.7e-07
- fox, FBX: 26 bones, 5 actions, 2 shape keys, 3 frames compared, largest difference 6.8e-07
- figurine, GLB: 47 bones, 2 actions, 5 shape keys, 3 frames compared, largest difference 3.2e-07
- figurine, FBX: 47 bones, 4 actions, 5 shape keys, 3 frames compared, largest difference 3.8e-07
- snow, GLB: 4 bones, 1 actions, 0 shape keys, 3 frames compared, largest difference 2.3e-07
- snow, FBX: 4 bones, 1 actions, 0 shape keys, 3 frames compared, largest difference 3.0e-07

Blender counts actions. From an FBX it makes one for the bones and one for the shape keys of each clip.

One animated GLB, drawn by ClayMaker (left) and by Blender (right):

![fox](fox.jpg)
![figurine](figurine.jpg)
![snow](snow.jpg)
