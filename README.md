**178 of 180 checks pass.** 109,259,907 triangle corners compared, largest difference 2.9e-06 of the model size.

| Opened in | GLB | Animated GLB | FBX | USD | OBJ | OBJ + color | PLY | STL | OFF |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Khronos glTF Validator 2.0.0-dev.3.10 | ✅ | ✅ |  |  |  |  |  |  |  |
| Blender 5.3.1 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |  |
| OpenUSD 0.26.11 |  |  |  | ✅ |  |  |  |  |  |
| Godot 4.8.stable | ✅ | ✅ | ✅ |  |  |  |  |  |  |
| Assimp 1.2.0 | ✅ |  | ✅ |  | ✅ |  | ✅ | ✅ | ✅ |
| MeshLab 2025.7.post1 | ✅ |  |  |  | ✅ | ✅ | ✅ | ✅ | ✅ |
| Open3D 0.20.0 | ✅ |  |  |  | ✅ |  | ✅ | ✅ | ✅ |
| ParaView (VTK) 9.7.3 | ✅ |  |  |  | ✅ |  | ✅ | ✅ | ✅ |
| trimesh 5.2.6 | ✅ |  |  |  | ✅ |  | ✅ | ✅ | ✅ |
| Manifold (3D printing) 4.0.0 |  |  |  |  |  |  |  | ✅ |  |

| Written by, opened in ClayMaker | GLB | FBX | USD | OBJ | PLY | STL | OFF |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Blender | ✅ | ✅ | ❌ figurine | ✅ | ✅ | ✅ |  |
| MeshLab |  |  |  | ✅ | ✅ | ✅ | ✅ |
| Open3D | ✅ |  |  | ✅ | ✅ |  | ✅ |
| OpenUSD placed |  |  | ✅ |  |  |  |  |
| OpenUSD |  |  | ✅ |  |  |  |  |
| trimesh | ✅ |  |  | ✅ | ✅ | ✅ | ✅ |
| usd-wg samples |  |  | ❌ geo.usda |  |  |  |  |

USD files that other programs wrote, from the [usd-wg asset library](https://github.com/usd-wg/assets). OpenUSD 0.26.11 says where each corner stands. ClayMaker must agree, or refuse the file with the right reason:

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
- ❌ `geo.usda`: corners off by 0.212 at size 1.63, area 10.1385 for 4.6188, 76 triangles for 28

Blender plays the animation and lands every corner where ClayMaker does:

- fox, GLB: 26 bones, 3 actions, 2 shape keys, 3 frames compared, largest difference 4.7e-07
- fox, FBX: 26 bones, 5 actions, 2 shape keys, 3 frames compared, largest difference 6.8e-07

Blender counts actions. From an FBX it makes one for the bones and one for the shape keys of each clip.

What does not match:

- usd-wg samples → ClayMaker geo.usda model.usda: corners off by 0.212 at size 1.63, area 10.1385 for 4.6188, 76 triangles for 28
- Blender → ClayMaker figurine model.usda: ValueError: No USD mesh found.
