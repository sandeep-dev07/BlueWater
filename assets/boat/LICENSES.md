# BLUEWATER S76 asset manifest

| Item | Origin | License and attribution |
| --- | --- | --- |
| `S76.glb` | Original indexed geometry, vertex shading, finishes and four-second animation cycles generated for BLUEWATER | Local project asset. No third-party art attribution is required. No separate public license is granted here. |
| `../../tools/boat/*.mjs` | Original mesh, occlusion and glTF writer source for this project | Local project source under the same terms as the asset. |
| `../../src/boat/lighting.ts` | Original procedural lighting lookup generated in the browser | Local project source. No downloaded environment or image data. |

The model contains no imported meshes, fonts, logos, external textures, or linked files. The S76 lettering uses original geometry. Paint, rubber, tinted glass, metal, teak and upholstery are glTF metallic-roughness materials. The mesh stores local occlusion in vertex colours. No image maps or KTX2 conversion are necessary.

The browser viewer uses the project's existing Three.js package, including its loader and controls, under the [Three.js MIT license](../../node_modules/three/LICENSE). The package is separate from the GLB. No third-party runtime code is embedded in the model.
