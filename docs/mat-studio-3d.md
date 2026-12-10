# Mat Studio 3D — Crea tu Mat

A web-native interactive product studio, not a rendered video. Three.js loads
the three real-scale GLB meshes and changes the finish and engraving in real
time. The existing customizer retains ownership of the design and checkout.

## Stack and assets

- Blender 4.3+: script-generated physical mesh, editable in
  `assets/mat-studio/mat-models.blend`. Each shape has separate polyurethane surface,
  edge, and natural rubber materials. The source file is not in the web public directory.
- Python/bpy: regenerate using
  `blender -b -t 2 --python scripts/build_mat_studio_models.py`.
- glTF 2.0 binary: `public/models/mat-studio/{bala,capsula,clasico}.glb`, each
  roughly 55 KiB, no external textures or decoders.
- Three.js renderer: orthographic orbital camera, PBR materials, procedural micro-grain,
  soft studio lights, studio platform and three animated camera presets;
  WebGL fallback, reduced-motion preferences, device pixel ratio cap,
  and rendering only when requested and visible.
- Konva remains the editable/printable 2D design. The renderer exports only the
  finish image and engraving nodes into a UV-mapped canvas texture, avoiding
  UI controls, selection handles, and background shadow.

## Dimensions and assumptions

The product dimensions are the existing catalog values: classic and bala
182 × 69 cm; capsule 181 × 68 cm. Each mesh is 5 mm thick in aggregate.
The edge radii for the lower bala corners (2 cm), classic (2.5 cm), and the
layer split (4 mm rubber + 1 mm PU including the edge bevel) are working visual
assumptions, not confirmed manufacturing tolerances. Verify with sample photos
and a ruler. The color is illustrative under lighting; samples and calibration
would improve the material match.

## QA checklist

- Verify the three models and all finish types, including texture 1–15.
- Change text size, multiple lines, location, rotation and shape; compare 2D and top 3D.
- Upload SVG and supported raster logo via the existing tracing API; verify position,
  rotation, scaling and size across viewport changes.
- Test camera views, zoom, rotation buttons, mouse drag and pinch gestures.
- Test mobile quantity → shape → finish → design → preview → checkout, and desktop.
- Test PNG/PDF exports, WhatsApp flow and Stripe checkout in test mode before merging.
- Test on real iOS/Safari and Android devices, plus a WebGL-disabled browser.
  In the latter, 2D editing remains available.
- No price, promotion, checkout API, or production configuration changes required.

## Atelier v2 — visual upgrade

- Procedural HDR softbox rig (PMREM) and three interactive lighting presets:
  Editorial, natural daylight and grazing/raking light for material inspection.
- Perspective camera and a seamless gradient floor, with a soft contact-shadow
  layer plus the actual dynamic shadow. No oversized platform behind the mat.
- The regenerated, closed Blender solid has longitudinal cuts every ≤12 mm,
  separate PU surface, PU edge, rubber bottom and rubber edge. The 5 mm total
  thickness, catalog bounding dimensions and original print UVs are preserved.
- Two seamless normal maps are procedurally created by the Blender/Python script
  and packed into the editable .blend. The web viewer loads them separately
  rather than duplicating them inside each GLB. These are approximations, not
  scans of Melocotón's actual material.
- Text and logos keep the authoritative Konva design; an alpha-derived
  roughness mask approximates the more matte optical response of laser engraving.
  Color/texture changes crossfade only once the new image has loaded.
- The roll animation bends the actual mesh with an Archimedean spiral and
  5.5 mm spacing between turns, preserving UVs and the laminate thickness.
  It is an illustrative product animation, not a material stress simulation.
  Reduced-motion users see the final state immediately.
- First model load plays one brief unrolling reveal. Shape, camera and lighting
  changes use short finite transitions; no perpetual animation loop.

Regenerate all source assets with Blender (see stack above) and verify via
`python scripts/validate_mat_studio_models.py`. Original finish patterns in
`public/images/mat_textures` remain low resolution and should eventually be
replaced with the approved high-resolution patterns.

## Atelier v3 — single-view engraving editor

- Three.js is the only normal design view. Selecting **Personalizar** unrolls
  the mat and aligns the camera from above without switching renderers. The
  previous 2D canvas is kept internal for texture generation and exports, with
  a visible 2D fallback only if WebGL cannot load.
- Tap an existing text/logo to select it, then drag it along the surface. Tap
  an empty spot to move the selected element there. An outline marks selection
  without affecting the printable design.
- Each element has size, top/center/bottom alignment, rotation and removal
  controls; fine horizontal/vertical adjustments and precise rotation are
  collapsed by default. Logo width is shown in physical centimeters. Its
  aspect ratio and rotated bounding box are constrained to the printable area.
- Engraving uses a darker tone for both logos and text to approximate laser
  darkening, rather than a bright printed color. Actual contrast still depends
  on the finish and laser settings.
- Desktop immersive editing uses a side panel; mobile uses a compact drawer.
  Finish, quantity, shape, prices, checkout, and artwork exports retain the
  existing customizer flow.
