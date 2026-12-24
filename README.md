**261 of 261 checks pass.** 147,188,985 triangle corners compared, largest difference 2.9e-06 of the model size.

| Opened in | GLB | Animated GLB | FBX | USD | USD in motion | USDZ, paint as a picture | OBJ | OBJ + color | PLY | STL | OFF |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Khronos glTF Validator 2.0.0-dev.3.10 | ✅ | ✅ |  |  |  |  |  |  |  |  |  |
| Blender 5.3.1 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |  |
| OpenUSD 26.11 |  |  |  | ✅ | ✅ | ✅ |  |  |  |  |  |
| Godot 4.8.stable | ✅ | ✅ | ✅ |  |  |  |  |  |  |  |  |
| Assimp 1.2.0 | ✅ |  | ✅ |  |  |  | ✅ |  | ✅ | ✅ | ✅ |
| MeshLab 2025.7.post1 | ✅ |  |  |  |  |  | ✅ | ✅ | ✅ | ✅ | ✅ |
| Open3D 0.20.0 | ✅ |  |  |  |  |  | ✅ |  | ✅ | ✅ | ✅ |
| ParaView (VTK) 9.7.3 | ✅ |  |  |  |  |  | ✅ |  | ✅ | ✅ | ✅ |
| trimesh 5.2.6 | ✅ |  |  |  |  |  | ✅ |  | ✅ | ✅ | ✅ |
| Manifold (3D printing) 4.0.0 |  |  |  |  |  |  |  |  |  | ✅ |  |

| Written by, opened in ClayMaker | GLB | FBX | USD text | USD binary | USD package | OBJ | PLY | STL | OFF |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Blender | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |  |
| MeshLab |  |  |  |  |  | ✅ | ✅ | ✅ | ✅ |
| Open3D | ✅ |  |  |  |  | ✅ | ✅ |  | ✅ |
| OpenUSD placed |  |  | ✅ | ✅ |  |  |  |  |  |
| OpenUSD solids |  |  | ✅ | ✅ |  |  |  |  |  |
| OpenUSD |  |  | ✅ | ✅ | ✅ |  |  |  |  |
| trimesh | ✅ |  |  |  |  | ✅ | ✅ | ✅ | ✅ |
| usd-wg samples |  |  | ✅ | ✅ | ✅ |  |  |  |  |

OpenUSD 26.11 also held each of ClayMaker's USD scenes to its own rules (30 OpenUSD validators): no errors.

USD files that other programs wrote, from the [usd-wg asset library](https://github.com/usd-wg/assets). OpenUSD 26.11 says where each corner stands. ClayMaker must agree, or refuse the file with the right reason:

- ✅ `primvar_interpolation.usda`: 28 triangles, largest difference 2.1e-08
- ✅ `primvar_interpolation.usda, packed in binary by OpenUSD`: 28 triangles, largest difference 2.1e-08
- ✅ `McUsd.usda`: 880 triangles, largest difference 1.3e-08
- ✅ `McUsd.usda, packed in binary by OpenUSD`: 880 triangles, largest difference 1.3e-08
- ✅ `McUsd_10cm.usda`: 880 triangles, largest difference 1.3e-08
- ✅ `McUsd_10cm.usda, packed in binary by OpenUSD`: 880 triangles, largest difference 1.3e-08
- ✅ `subdiv.usda`: 11,676 triangles, largest difference 4.6e-08
- ✅ `subdiv.usda, packed in binary by OpenUSD`: 11,676 triangles, largest difference 3.4e-08
- ✅ `UtahTeapot.usd`: 2,472 triangles, largest difference 3.1e-08
- ✅ `UtahTeapot.usd, packed in binary by OpenUSD`: 2,472 triangles, largest difference 2.4e-08
- ✅ `formulaGeo.usda`: 268 triangles, largest difference 3.6e-08
- ✅ `formulaGeo.usda, packed in binary by OpenUSD`: 268 triangles, largest difference 3.1e-08
- ✅ `sedanGeo.usda`: 415 triangles, largest difference 2.9e-08
- ✅ `sedanGeo.usda, packed in binary by OpenUSD`: 415 triangles, largest difference 2.2e-08
- ✅ `wheelNormalGeo.usda`: 236 triangles, largest difference 3.8e-08
- ✅ `wheelNormalGeo.usda, packed in binary by OpenUSD`: 236 triangles, largest difference 2.1e-08
- ✅ `NormalsTextureBiasAndScale.usda`: 36 triangles, largest difference 3.1e-17
- ✅ `NormalsTextureBiasAndScale.usda, packed in binary by OpenUSD`: 36 triangles, largest difference 3.1e-17
- ✅ `TextureCoordinateTest.usda`: 10 triangles, largest difference 2.1e-08
- ✅ `TextureCoordinateTest.usda, packed in binary by OpenUSD`: 10 triangles, largest difference 2.0e-08
- ✅ `teapot.usda`: 25,200 triangles, largest difference 2.8e-08
- ✅ `teapot.usda, packed in binary by OpenUSD`: 25,200 triangles, largest difference 2.9e-08
- ✅ `normalsTypes.usda`: 204 triangles, largest difference 1.7e-16
- ✅ `normalsTypes.usda, packed in binary by OpenUSD`: 204 triangles, largest difference 1.7e-16
- ✅ `pointsTypes.usda`: 96 triangles, largest difference 1.0e-08
- ✅ `pointsTypes.usda, packed in binary by OpenUSD`: 96 triangles, largest difference 1.0e-08
- ✅ `Rook_geom.usd`: 30,528 triangles, largest difference 3.1e-08
- ✅ `AlphaBlendSortTest.usda`: refused: This USD file holds no mesh of its own. It builds on Geometry_7.usd, Geometry_8.usd: open those files together with it.
- ✅ `geo.usda`: 28 triangles, largest difference 2.0e-08
- ✅ `geo.usda, packed in binary by OpenUSD`: 28 triangles, largest difference 2.0e-08
- ✅ `AnimatedTriangle.usdz`: 1 triangles, largest difference 0.0e+00
- ✅ `BoxAnimated.usdz`: 254 triangles, largest difference 1.8e-08
- ✅ `RiggedSimple.usdz`: 188 triangles, largest difference 8.1e-09
- ✅ `RiggedFigure.usdz`: 256 triangles, largest difference 1.5e-08
- ✅ `InterpolationTest.usdz`: 110 triangles, largest difference 1.8e-08
- ✅ `CesiumMan.usdz`: 4,672 triangles, largest difference 2.9e-08
- ✅ `RoughnessTest.usdz`: 504 triangles, largest difference 2.7e-08
- ✅ `SoC-ElephantWithMonochord.usdc`: 2,762 triangles, largest difference 3.2e-08
- ✅ `Rook.usd` with 3 files it builds on: 30,528 triangles, largest difference 3.1e-08
- ✅ `Pyramid.usd` with 3 files it builds on: 48 triangles, largest difference 2.6e-08
- ✅ `Teapot.usd` with 5 files it builds on: 2,472 triangles, largest difference 3.1e-08
- ✅ `AlphaBlendSortTest.usda` with 2 files it builds on: 6 triangles, largest difference 2.0e-08
- ✅ `chess_set.usda` with 28 files it builds on: 1,430,784 triangles, largest difference 3.6e-08

Blender plays the animation and lands every corner where ClayMaker does:

- fox, USD: 26 bones, 10 actions, 9 shape keys, 3 frames compared, largest difference 5.8e-07
- fox, GLB: 26 bones, 3 actions, 2 shape keys, 3 frames compared, largest difference 4.7e-07
- fox, FBX: 26 bones, 5 actions, 2 shape keys, 3 frames compared, largest difference 6.8e-07
- figurine, USD: 47 bones, 18 actions, 17 shape keys, 3 frames compared, largest difference 4.2e-07
- figurine, GLB: 47 bones, 2 actions, 5 shape keys, 3 frames compared, largest difference 3.2e-07
- figurine, FBX: 47 bones, 4 actions, 5 shape keys, 3 frames compared, largest difference 3.8e-07
- snow, USD: 4 bones, 1 actions, 0 shape keys, 3 frames compared, largest difference 2.2e-07
- snow, GLB: 4 bones, 1 actions, 0 shape keys, 3 frames compared, largest difference 2.3e-07
- snow, FBX: 4 bones, 1 actions, 0 shape keys, 3 frames compared, largest difference 3.0e-07

Blender counts actions. From an FBX it makes one for the bones and one for the shape keys of each clip. From a USD scene it plays the clip the skeleton is bound to.

OpenUSD moves the points of ClayMaker's USD scenes itself, blend shapes first and then the joints, and lands every corner where ClayMaker does:

- fox: 26 joints, 3 animations, 9 blend shapes, 3 frames compared, largest difference 2.6e-07
- figurine: 47 joints, 2 animations, 17 blend shapes, 3 frames compared, largest difference 2.8e-07
- snow: 4 joints, 1 animations, 0 blend shapes, 3 frames compared, largest difference 2.3e-07

The USDZ package carries the paint as a picture. Each program follows the mesh's material to that picture, reads it where each corner points, and finds the color ClayMaker painted there:

- Blender, fox: 727,500 corners read from a picture of 1024 by 1024 dots, largest difference 0.0 of 255
- Blender, figurine: 1,024,080 corners read from a picture of 2048 by 1024 dots, largest difference 0.0 of 255
- OpenUSD, fox: 727,500 corners read from a picture of 1024 by 1024 dots, largest difference 0.0 of 255, package of 43.7 MB
- OpenUSD, figurine: 1,024,080 corners read from a picture of 2048 by 1024 dots, largest difference 0.0 of 255, package of 63.0 MB
- OpenUSD, snow: 225,996 corners read from a picture of 1024 by 512 dots, largest difference 0.0 of 255, package of 13.7 MB
- Blender, snow: 225,996 corners read from a picture of 1024 by 512 dots, largest difference 0.0 of 255

Also seen in this run:

- Blender 5.3.1 could not write the figurine as USD with its usual settings: its writer stops ("terminate called after throwing an instance of 'pxrBlender_v26_08__pxrReserved__::UsdExpiredPrimAccessError' what(): Used null prim"). It could with export_materials switched off.

One animated GLB, drawn by ClayMaker (left) and by Blender (right):

![fox](fox.jpg)
![figurine](figurine.jpg)
![snow](snow.jpg)
