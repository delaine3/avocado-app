# Sunpatch Juicery · Matte artwork replacement

This is a visual-only replacement for the juicery, preserving the existing color-sorting puzzle. The approved concept is in `reference/approved-matte-concept.webp`. The primary full-resolution 1536×1024 scene is `scene/shop-background.webp`. It already contains both the back shelf and front worktable; do not draw the optional table on top of it unless intentionally using another layout. The optional isolated table and six finished bottle samples are extracted at their original resolution, for reference or secondary UI only.

## Dynamic glass
The glass, liquid clip mask and cork share the same 115×192 native pixel bounds. They are intentionally NOT upscaled or baked with a fixed liquid color. Keep the existing liquid segment colors, capacity, order, selection, symbols and pour animation. Draw liquid segments bottom-up and clip to `liquid-mask.png` (Canvas destination-in on an offscreen surface). Overlay the glass, then the cork only when sealed. Rotate/translate all layers together during pouring, anchored to the bottle mouth. Preserve the existing hit regions, hint highlighting and accessibility labels. Do not use the static optional full-color sprites for mixed puzzle bottles. The glass cutout is derived from the approved-style illustration, not a physically accurate optical glass render.

## Performance and preservation
Use WebP assets from this pack; load the background independently of gameplay, decode only necessary images and keep the existing renderer as a fallback. Do not block the juicery on optional art. Keep gameplay, saves, stock accounting, staffing, training, upgrades, batch options, hints, undo, symbols and existing timing. No audio, music, effects or sound toggle. Test real tablet portrait and landscape sizes, mixed colors, pouring, sealing, undo, and save restoration. Keep UI text dynamic, not baked into artwork.

The main room is full native resolution; the bottle and optional table crops have lower native resolution. Do not describe them as newly generated HD individual sprites.
