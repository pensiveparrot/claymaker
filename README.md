**205 of 205 checks pass.** 124,712,055 triangle corners compared, largest difference 2.9e-06 of the model size.

| Opened in | GLB | Animated GLB | FBX | USD | OBJ | OBJ + color | PLY | STL | OFF |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Khronos glTF Validator 2.0.0-dev.3.10 | ✅ | ✅ |  |  |  |  |  |  |  |
| Blender 5.3.1 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |  |
| OpenUSD 26.11 |  |  |  | ✅ |  |  |  |  |  |
| Godot 4.8.stable | ✅ | ✅ | ✅ |  |  |  |  |  |  |
| Assimp 1.2.0 | ✅ |  | ✅ |  | ✅ |  | ✅ | ✅ | ✅ |
| MeshLab 2025.7.post1 | ✅ |  |  |  | ✅ | ✅ | ✅ | ✅ | ✅ |
| Open3D 0.20.0 | ✅ |  |  |  | ✅ |  | ✅ | ✅ | ✅ |
| ParaView (VTK) 9.7.3 | ✅ |  |  |  | ✅ |  | ✅ | ✅ | ✅ |
| trimesh 5.2.6 | ✅ |  |  |  | ✅ |  | ✅ | ✅ | ✅ |
| Manifold (3D printing) 4.0.0 |  |  |  |  |  |  |  | ✅ |  |

| Written by, opened in ClayMaker | GLB | FBX | USD | OBJ | PLY | STL | OFF |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Blender | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |  |
| MeshLab |  |  |  | ✅ | ✅ | ✅ | ✅ |
| Open3D | ✅ |  |  | ✅ | ✅ |  | ✅ |
| OpenUSD placed |  |  | ✅ |  |  |  |  |
| OpenUSD |  |  | ✅ |  |  |  |  |
| trimesh | ✅ |  |  | ✅ | ✅ | ✅ | ✅ |
| usd-wg samples |  |  | ✅ |  |  |  |  |

OpenUSD 26.11 also held each of ClayMaker's USD scenes to its own rules (30 OpenUSD validators): no errors.

USD files that other programs wrote, from the [usd-wg asset library](https://github.com/usd-wg/assets). OpenUSD 26.11 says where each corner stands. ClayMaker must agree, or refuse the file with the right reason:

- ✅ `primvar_interpolation.usda`: 28 triangles, largest difference 2.1e-08
- ✅ `McUsd.usda`: 880 triangles, largest difference 1.3e-08
- ✅ `McUsd_10cm.usda`: 880 triangles, largest difference 1.3e-08
- ✅ `subdiv.usda`: 11,676 triangles, largest difference 4.6e-08
- ✅ `UtahTeapot.usd`: 2,472 triangles, largest difference 3.1e-08
- ✅ `formulaGeo.usda`: 268 triangles, largest difference 3.6e-08
- ✅ `sedanGeo.usda`: 415 triangles, largest difference 2.9e-08
- ✅ `wheelNormalGeo.usda`: 236 triangles, largest difference 3.8e-08
- ✅ `NormalsTextureBiasAndScale.usda`: 36 triangles, largest difference 3.1e-17
- ✅ `TextureCoordinateTest.usda`: 10 triangles, largest difference 2.1e-08
- ✅ `teapot.usda`: 25,200 triangles, largest difference 2.8e-08
- ✅ `normalsTypes.usda`: 204 triangles, largest difference 1.7e-16
- ✅ `pointsTypes.usda`: 96 triangles, largest difference 1.0e-08
- ✅ `Rook_geom.usd`: refused: This is a binary USD file (.usdc). Save it as text (.usda), for example with Blender or usdcat, and open that.
- ✅ `AlphaBlendSortTest.usda`: refused: This USD file holds no mesh of its own. It points to other files, or only adjusts them.
- ✅ `geo.usda`: 28 triangles, largest difference 2.0e-08

Blender plays the animation and lands every corner where ClayMaker does:

- fox, GLB: 26 bones, 3 actions, 2 shape keys, 3 frames compared, largest difference 4.7e-07
- fox, FBX: 26 bones, 5 actions, 2 shape keys, 3 frames compared, largest difference 6.8e-07
- figurine, GLB: 47 bones, 2 actions, 5 shape keys, 3 frames compared, largest difference 3.2e-07
- figurine, FBX: 47 bones, 4 actions, 5 shape keys, 3 frames compared, largest difference 3.8e-07
- snow, GLB: 4 bones, 1 actions, 0 shape keys, 3 frames compared, largest difference 2.3e-07
- snow, FBX: 4 bones, 1 actions, 0 shape keys, 3 frames compared, largest difference 3.0e-07

Blender counts actions. From an FBX it makes one for the bones and one for the shape keys of each clip.

Also seen in this run:

- Blender 5.3.1 could not write the figurine as USD with its usual settings: its writer stops ("terminate called after throwing an instance of 'pxrBlender_v26_08__pxrReserved__::UsdExpiredPrimAccessError' what(): Used null prim"). It could with export_materials switched off.

One animated GLB, drawn by ClayMaker (left) and by Blender (right):

![fox](fox.jpg)
![figurine](figurine.jpg)
![snow](snow.jpg)
