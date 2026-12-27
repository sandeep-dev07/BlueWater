# BLUEWATER environment sources

All landforms, lighthouse geometry, the rock bridge, vegetation, shore rocks and navigation floats are original procedural BLUEWATER assets. The editable generators are [WorldSeed](../../src/world/WorldSeed.ts) and [Geometry](../../src/world/Geometry.ts). No third-party meshes, photographs, logos or imported terrain data are used.

[grain.webp](grain.webp) is the original 512 × 512 WebP material atlas. Red carries fractured rock detail, green carries sand grain and blue carries a broad mottled pattern. Run `pnpm world:atlas` to regenerate it locally with the [atlas generator](../../tools/world/atlas.mjs) and Chrome’s built-in WebP encoder. The generated depth texture is an in-memory single-channel 603 × 201 atlas built directly from the three terrain grids.

These assets remain part of the local BLUEWATER project. No separate third-party asset license applies.
