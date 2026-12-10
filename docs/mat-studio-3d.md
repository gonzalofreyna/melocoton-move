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
