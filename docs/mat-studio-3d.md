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

## Atelier v4 — one continuous configurator

- The studio opens on the existing 3D model with a five-tab inspector:
  Forma, Acabado, Grabado, Vista and Pedido. The same WebGL canvas stays mounted
  when switching tabs, including the order panel. There are no external
  mobile wizard steps or duplicated desktop selectors.
- Shape cards show real catalog dimensions; color swatches and all 15 existing
  decorative pattern thumbnails apply directly to the model. The shape catalog,
  dimensions, color palette and pricing constants use the shared mat-config
  module. Switching a finish or shape preserves the current engraving state.
- The user-approved Blender assets, physical PU/rubber normal maps, dark laser
  engraving, material settings and roll animation are unchanged. Existing
  decorative WebP files remain the source of truth (roughly 138–154 × 402–414
  pixels); these are appropriate for the current preview, not print-master files.
- The order tab uses the existing quantity, promotion, payment and WhatsApp
  handlers. The current total is visible in every tab. PNG and PDF exports are
  available in Vista and Pedido. The compact inspector scrolls independently
  in immersive/mobile and desktop layouts; the WebGL fallback still supports
  all configuration and order actions.
- The decorative bitmap loads from the selected finish URL; the print and
  roughness CanvasTextures maintain a fixed GPU allocation when changing
  shapes. This prevents stale colors/patterns after switching between the
  capsule and other models. The 2D export remounts its pattern image by URL.

## Atelier v5 — material inspection and compact order

- The existing Blender meshes retain their dimensions and UV layout. The
  live renderer uses a softer matte PU finish, fine surface grain, darker
  laser artwork and a tileable herringbone rubber relief/albedo. These
  procedural material maps approximate reference photographs; they are not
  calibrated scans of the manufactured material.
- Detail bends the existing layered mesh smoothly to expose the black
  underside and 5 mm edge. Caucho moves the camera closer to the grip
  pattern. Both are live 3D views of the selected shape and finish.
- The order inspector groups quantity, any applicable purchase options,
  savings, delivery and WhatsApp; its persistent footer shows the total and
  purchase button together. Switching from a folded inspection to shape,
  finish or order returns to a full mat view. PNG/PDF remain in Vista.
- Existing prices, promotion thresholds, ordering handlers and decorative
  finishes are retained. Decorative pattern bitmap resolution is unchanged.

## Atelier v6 — photographic studio

- Editorial now uses a warm, neutral cyclorama and a larger virtual softbox.
  The 5 mm laminate sits immediately above the floor (no visible levitation).
  A contour-matched ambient contact shadow follows each of the three shapes,
  while the dynamic PCF shadow handles the actual folded/rolled model.
- The existing neutral catalog-color correction is retained, with restrained
  specular detail and a more neutral response while editing. PU microrelief
  uses the existing seamless normal at a finer physical scale; the rubber
  herringbone has subtle variation and a darker base. The dark laser artwork
  and its roughness mask remain synchronized to Konva; no artwork is changed.
- The optional Pilates lighting preset uses a procedural timber floor with
  varied, staggered boards and a soft sunlight gradient. It is not a full
  architectural room or a photographed studio.
- Vista → Grabado focuses the macro camera on the selected artwork (or the
  first artwork, or the center if none). Detail and Caucho retain the actual
  3D fold. Camera transitions are interruption-safe; the roll easing is
  smoother, and portrait framing is fitted separately for the studio and top
  editing views.
- Device-aware resolution and shadow budgets, cached shadow maps when only
  the camera moves, and on-demand rendering. No new runtime dependency,
  texture download, postprocessing pass, or change in checkout/engraving rules.
- Physical sample calibration and approved higher-resolution decorative
  textures are still needed for exact material/print matching.

Run the rendering regression with `node scripts/test-mat-studio-rendering.cjs`.
It checks shader injection, device budgets, contour distance, macro focus,
full framing for narrow and wide aspect ratios, and deformation/floor
clearance of all three actual GLB models. Continue to run
`node scripts/test-mat-artwork-position.cjs` and
`python scripts/validate_mat_studio_models.py`.
