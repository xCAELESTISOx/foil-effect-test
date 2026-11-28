# Holographic Foil Sticker

A peelable holographic sticker rendered with plain WebGL: wrinkled metallic foil with iridescent reflections, embossed text, and a curled corner that shows a creased paper back. No libraries, no build step.

**Live demo:** https://xcaelestisox.github.io/foil-effect-test/

## Run locally

The page loads shaders and textures with `fetch`, so open it through any local server rather than `file://`:

```bash
npx serve .
# or
python3 -m http.server
```

## Project structure

```
index.html              markup; sliders are generated from settings.js
styles.css              page styles
normal.jpg              tileable normal map of the wrinkles (512×512)
src/
  main.js               entry point: WebGL setup, textures, render loop
  settings.js           all tweakable values and slider defaults
  controls.js           sliders, 2D offset pad, Auto toggle, pointer tilt
  textures.js           card art and text layer drawn with Canvas 2D
  geometry.js           subdivided plane mesh
  math.js               perspective / rotation matrices
  webgl.js              shader, uniform and texture helpers
  shaders/
    sticker.vert        peel / curl geometry
    sticker.frag        foil, paper back and card shading
```

Start with `src/shaders/sticker.frag` and `src/shaders/sticker.vert`: that is where the effect lives. The JS is mostly plumbing.

## How it works

**1. Two layers, one mesh.** The card and the sticker are the same subdivided plane drawn twice. `uIsCard` switches between them: the card stays flat and slightly behind, the sticker can curl.

**2. Peeling (vertex shader).** A fold line moves from the bottom-left corner into the sticker. Every vertex past the line wraps around a cylinder of radius `r` lying on the line. A vertex at distance `a` past the line ends up at angle `θ = a / r`. After `θmax` the flap continues as a straight sheet. The tangent frame (T, B, N) is bent the same way, so the normal map still lines up on the curled part.

**3. Wrinkles.** A tangent-space normal map, scaled by *Wrinkle depth*, tiled by *Texture scale* and shifted by *Texture offset*.

**4. Foil (fragment shader).** Metal has no colour of its own, it only reflects its surroundings. The reflected view vector samples a fake photo studio: a dark room, three softboxes and a horizon line. A cheap thin-film rainbow, `0.5 + 0.5·cos(2π(t + [0, .33, .67]))`, tints those reflections. Its phase depends on the viewing angle and the normal, so every wrinkle has its own colour. *Metalness* blends between this mirror foil and a flat pastel hologram, *Iridescence* controls how strong the tint is.

**5. Embossed text.** The text is drawn into a canvas, blurred in JS with two radii (crisp edge plus soft shoulder) and stored as a 16-bit height map: high byte in G, low byte in B. 8 bits would show visible steps. The shader takes the slope of this height map and adds it to the wrinkle normal. The letters are part of the foil, and wrinkles run across them. Negative *Text emboss* presses the text in instead of raising it. *Text matte ink* adds diffuse ink on top, lit by the same normal.

**6. Paper back.** Back faces (`!gl_FrontFacing`) are matte paper with the same normals, flipped. A ridge on the front becomes a groove on the back, so the creases match on both sides. *Backside wrinkles* softens them, since paper is thicker than foil.

**7. Details.** Rounded corners come from a signed distance function, anti-aliased with `fwidth`. The card gets a soft shadow next to the fold line. Output uses premultiplied alpha, so the CSS drop shadow works on the transparent canvas.

## Using your own normal map

Replace `normal.jpg`. In WebGL 1 a tiling texture must have power-of-two sides (512, 1024, 2048). PNG avoids JPEG block artefacts, which become visible at high *Wrinkle depth*. Search for "cling film", "plastic wrap" or "wrinkled plastic" normal maps: "foil" usually returns crumpled sheets, which are too rough for a sticker.

## Credits

The track and cover art on the card are made up for the demo.
