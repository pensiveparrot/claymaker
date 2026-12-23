**92 of 123 checks pass.** 59,490,132 triangle corners compared, largest difference 2.9e-07 of the model size.

| Opened in | GLB | Animated GLB | OBJ | OBJ + color | PLY | STL | OFF |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Khronos glTF Validator 2.0.0-dev.3.10 | ❌ figurine, fox, snow | ❌ figurine, fox, snow |  |  |  |  |  |
| Blender 5.3.1 | ✅ | ❌ figurine, fox, snow | ✅ | ✅ | ✅ | ❌ figurine, fox |  |
| Godot 4.8.stable | ✅ | ❌ fox, snow |  |  |  |  |  |
| Assimp 1.2.0 | ✅ |  | ✅ |  | ✅ | ✅ | ✅ |
| MeshLab 2025.7.post1 | ✅ |  | ❌ figurine, fox, snow | ❌ figurine, fox, snow | ❌ figurine, fox, snow | ❌ figurine, fox, snow | ❌ figurine, fox, snow |
| ParaView (VTK) 9.7.3 | ✅ |  | ✅ |  | ✅ | ❌ figurine | ✅ |
| trimesh 5.2.6 | ✅ |  | ✅ |  | ✅ | ✅ | ✅ |
| Manifold (3D printing) 4.0.0 |  |  |  |  |  | ✅ |  |

| Written by, opened in ClayMaker | GLB | OBJ | PLY | STL | OFF |
|---|:-:|:-:|:-:|:-:|:-:|
| Blender | ✅ | ✅ | ✅ | ❌ figurine |  |
| trimesh | ✅ | ✅ | ✅ | ❌ figurine | ✅ |

Blender plays the animation and lands every corner where ClayMaker does:

- fox: 26 bones, 3 clips, 2 shape keys, 3 frames compared, largest difference 0.0e+00
- figurine: 47 bones, 2 clips, 5 shape keys, 3 frames compared, largest difference 0.0e+00
- snow: 4 bones, 1 clips, 0 shape keys, 3 frames compared, largest difference 0.0e+00

What does not match:

- Khronos glTF Validator fox model.glb: [Errno 2] No such file or directory: 'out/fox/model.report.json'
- Khronos glTF Validator fox model-motion.glb: [Errno 2] No such file or directory: 'out/fox/model-motion.report.json'
- Khronos glTF Validator figurine model.glb: [Errno 2] No such file or directory: 'out/figurine/model.report.json'
- Khronos glTF Validator figurine model-motion.glb: [Errno 2] No such file or directory: 'out/figurine/model-motion.report.json'
- Khronos glTF Validator snow model.glb: [Errno 2] No such file or directory: 'out/snow/model.report.json'
- Khronos glTF Validator snow model-motion.glb: [Errno 2] No such file or directory: 'out/snow/model-motion.report.json'
- Blender fox model.stl: 242,540 triangles instead of 242,580
- Blender fox model-motion.glb: frame 88: 242,660 triangles instead of 242,580
- MeshLab fox model.obj: PyMeshLabException: Unknown format for load: obj
- MeshLab fox model-color.obj: PyMeshLabException: Unknown format for load: obj
- MeshLab fox model.ply: PyMeshLabException: Unknown format for load: ply
- MeshLab fox model.stl: PyMeshLabException: Unknown format for load: stl
- MeshLab fox model.off: PyMeshLabException: Unknown format for load: off
- Blender figurine model.stl: 341,220 triangles instead of 341,360
- MeshLab figurine model.obj: PyMeshLabException: Unknown format for load: obj
- MeshLab figurine model-color.obj: PyMeshLabException: Unknown format for load: obj
- MeshLab figurine model.ply: PyMeshLabException: Unknown format for load: ply
- MeshLab figurine model.stl: PyMeshLabException: Unknown format for load: stl
- MeshLab figurine model.off: PyMeshLabException: Unknown format for load: off
- MeshLab snow model.obj: PyMeshLabException: Unknown format for load: obj
- MeshLab snow model-color.obj: PyMeshLabException: Unknown format for load: obj
- MeshLab snow model.ply: PyMeshLabException: Unknown format for load: ply
- MeshLab snow model.stl: PyMeshLabException: Unknown format for load: stl
- MeshLab snow model.off: PyMeshLabException: Unknown format for load: off
- Blender figurine model-motion.glb: frame 88: 341,440 triangles instead of 341,360
- Blender snow model-motion.glb: frame 88: 75,412 triangles instead of 75,332
- ParaView (VTK) figurine model.stl: 341,220 triangles instead of 341,360
- Godot fox model-motion.glb: a corner is off by 1.02 at size 2.12
- Godot snow model-motion.glb: a corner is off by 0.78 at size 1.74
- Blender → ClayMaker figurine model.stl: 341,220 triangles instead of 341,360
- trimesh → ClayMaker figurine model.stl: 341,220 triangles instead of 341,360

One animated GLB, drawn by ClayMaker (left) and by Blender (right):

![fox](fox.jpg)
![figurine](figurine.jpg)
![snow](snow.jpg)
