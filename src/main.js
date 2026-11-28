// Entry point: sets up WebGL, loads textures and runs the render loop.
//
// The scene is two layers drawn with the same mesh and shaders:
//   1. the card (flat, slightly behind);
//   2. the sticker on top, which can curl up from the bottom-left corner.

import * as settings from './settings.js';
import { createProgram, getUniformLocations, createTexture, loadImage, loadText } from './webgl.js';
import { createPlaneMesh, bindPlaneMesh } from './geometry.js';
import { perspective, cameraAt, rotationXY, mat3ToMat4, normalize2 } from './math.js';
import { drawCardArt, drawTextLayer } from './textures.js';
import { createSliders, createOffsetPad, createAutoButton, trackTilt } from './controls.js';

const TEXTURE_UNIT = { normalMap: 0, cardArt: 1, textLayer: 2 };

const CAMERA_FOV = (32 * Math.PI) / 180;
const CAMERA_MARGIN = 1.3;   // how much empty space to keep around the card
const TILT_SMOOTHING = 6;    // higher = card follows the pointer faster

// The peel starts at the bottom-left corner and moves diagonally inward.
const PEEL_CORNER = [-settings.CARD_WIDTH / 2, -settings.CARD_HEIGHT / 2];
const PEEL_DIRECTION = normalize2(1, 1.1);

const $ = (id) => document.getElementById(id);

async function main() {
  const canvas = $('scene');
  const stage = $('stage');

  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) throw new Error('WebGL is not supported in this browser.');
  gl.getExtension('OES_standard_derivatives'); // for fwidth() in the fragment shader

  // --- State shared with the UI --------------------------------------------
  const state = {
    ...Object.fromEntries(settings.SLIDERS.map((s) => [s.key, s.value])),
    textureOffset: { ...settings.DEFAULT_TEXTURE_OFFSET },
    auto: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    tilt: { x: 0, y: 0 },        // current card rotation, radians
    targetTilt: { x: 0, y: 0 },  // where the pointer wants it to be
    pointerActive: false,
  };

  createAutoButton($('auto'), state);
  const showSliderValue = createSliders($('sliders'), state);
  createOffsetPad($('pad'), $('pad-dot'), $('pad-value'), state);
  trackTilt(stage, state);

  // --- Shaders and mesh ----------------------------------------------------
  const [vertexSource, fragmentSource] = await Promise.all([
    loadText('src/shaders/sticker.vert'),
    loadText('src/shaders/sticker.frag'),
  ]);
  const program = createProgram(gl, vertexSource, fragmentSource);
  gl.useProgram(program);
  const uniforms = getUniformLocations(gl, program);

  const mesh = createPlaneMesh(gl, {
    width: settings.CARD_WIDTH,
    height: settings.CARD_HEIGHT,
    segmentsX: settings.MESH_SEGMENTS_X,
    segmentsY: settings.MESH_SEGMENTS_Y,
  });
  bindPlaneMesh(gl, program, mesh);

  // --- Textures ------------------------------------------------------------
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  // Keep raw bytes: the text layer stores data (height), not colours.
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);

  const [normalMap] = await Promise.all([loadImage('normal.jpg'), document.fonts.ready]);
  createTexture(gl, TEXTURE_UNIT.normalMap, normalMap, { repeat: true });
  createTexture(gl, TEXTURE_UNIT.cardArt, drawCardArt());
  createTexture(gl, TEXTURE_UNIT.textLayer, drawTextLayer());

  // --- Uniforms that never change -----------------------------------------
  gl.uniform1i(uniforms.uNormalMap, TEXTURE_UNIT.normalMap);
  gl.uniform1i(uniforms.uCardArt, TEXTURE_UNIT.cardArt);
  gl.uniform1i(uniforms.uTextLayer, TEXTURE_UNIT.textLayer);
  gl.uniform2f(uniforms.uCardSize, settings.CARD_WIDTH, settings.CARD_HEIGHT);
  gl.uniform1f(uniforms.uCornerRadius, settings.CORNER_RADIUS);
  gl.uniform2f(uniforms.uPeelCorner, ...PEEL_CORNER);
  gl.uniform2f(uniforms.uPeelDirection, ...PEEL_DIRECTION);
  gl.uniform1f(uniforms.uCurlRadius, settings.CURL_RADIUS);
  gl.uniform1f(uniforms.uMaxCurlAngle, settings.MAX_CURL_ANGLE);
  gl.uniform2f(uniforms.uTextTexelSize, 1 / settings.ART_WIDTH, 1 / settings.ART_HEIGHT);

  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); // premultiplied alpha
  gl.clearColor(0, 0, 0, 0);

  // --- Canvas size ---------------------------------------------------------
  function resize() {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(stage.clientWidth * pixelRatio);
    canvas.height = Math.round(stage.clientHeight * pixelRatio);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  // --- Render loop ---------------------------------------------------------
  const startTime = performance.now();
  let lastTime = startTime;

  function updateAnimation(time, deltaTime) {
    // Target tilt: pointer if it is over the card, otherwise a slow idle sway.
    let target = state.targetTilt;
    if (!state.pointerActive) {
      target = state.auto
        ? { x: Math.sin(time * 0.7) * 0.18, y: Math.sin(time * 0.5 + 1) * 0.3 }
        : { x: 0, y: 0 };
    }
    // Ease towards the target, independent of frame rate.
    const ease = 1 - Math.exp(-deltaTime * TILT_SMOOTHING);
    state.tilt.x += (target.x - state.tilt.x) * ease;
    state.tilt.y += (target.y - state.tilt.y) * ease;

    if (state.auto) {
      state.peel = 0.42 * (0.5 - 0.5 * Math.cos(time * 0.6));
      showSliderValue('peel', state.peel);
    }
  }

  function updateCamera() {
    const aspect = canvas.width / canvas.height;
    // Pull the camera back until the whole card fits, on wide and tall screens.
    const fitSize = Math.max(settings.CARD_HEIGHT * CAMERA_MARGIN, (settings.CARD_WIDTH * CAMERA_MARGIN) / aspect);
    const distance = fitSize / (2 * Math.tan(CAMERA_FOV / 2));

    const projectionView = cameraAt(perspective(CAMERA_FOV, aspect, 0.1, 20), distance);
    const rotation = rotationXY(state.tilt.x, state.tilt.y);

    gl.uniformMatrix4fv(uniforms.uProjectionView, false, projectionView);
    gl.uniformMatrix4fv(uniforms.uModel, false, mat3ToMat4(rotation));
    gl.uniformMatrix3fv(uniforms.uModelRotation, false, rotation);
    gl.uniform3f(uniforms.uCameraPosition, 0, 0, distance);
  }

  function updateSettingsUniforms(time) {
    gl.uniform1f(uniforms.uTime, time);
    gl.uniform1f(uniforms.uPeelDistance, state.peel * settings.MAX_PEEL_DISTANCE);
    gl.uniform1f(uniforms.uWrinkleDepth, state.wrinkleDepth);
    gl.uniform1f(uniforms.uTextureScale, state.textureScale);
    gl.uniform2f(uniforms.uTextureOffset, state.textureOffset.x, state.textureOffset.y);
    gl.uniform1f(uniforms.uMetalness, state.metalness);
    gl.uniform1f(uniforms.uIridescence, state.iridescence);
    gl.uniform1f(uniforms.uTextEmboss, state.textEmboss);
    gl.uniform1f(uniforms.uTextMatte, state.textMatte);
    gl.uniform1f(uniforms.uBacksideWrinkle, state.backsideWrinkle);
  }

  function frame(now) {
    const time = (now - startTime) / 1000;
    const deltaTime = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    updateAnimation(time, deltaTime);
    updateCamera();
    updateSettingsUniforms(time);

    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.uniform1f(uniforms.uIsCard, 1);
    gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0);

    gl.uniform1f(uniforms.uIsCard, 0);
    gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0);

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

main().catch((error) => {
  console.error(error);
  const message = $('error');
  message.textContent = `WebGL error: ${error.message}`;
  message.hidden = false;
});
