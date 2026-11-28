// UI: sliders, the 2D texture-offset pad, the Auto toggle and tilt by pointer.
// Everything writes into one shared `state` object that the render loop reads.

import { SLIDERS } from './settings.js';
import { clamp } from './math.js';

export function createSliders(container, state) {
  const outputs = {};

  for (const slider of SLIDERS) {
    const label = document.createElement('label');
    label.innerHTML = `
      <span class="row">${slider.label}<output></output></span>
      <input type="range" min="${slider.min}" max="${slider.max}" step="${slider.step}">
    `;
    const input = label.querySelector('input');
    const output = label.querySelector('output');
    input.id = slider.key;
    input.value = slider.value;
    output.textContent = slider.value.toFixed(slider.digits);

    input.addEventListener('input', () => {
      state[slider.key] = Number(input.value);
      output.textContent = state[slider.key].toFixed(slider.digits);
      // Moving the peel slider by hand stops the animation.
      if (slider.key === 'peel') state.setAuto(false);
    });

    outputs[slider.key] = { input, output, digits: slider.digits };
    container.appendChild(label);
  }

  // Lets the render loop push values back (used by the Auto animation).
  return function showValue(key, value) {
    const { input, output, digits } = outputs[key];
    input.value = value;
    output.textContent = value.toFixed(digits);
  };
}

/** A square pad that sets two values at once: state.textureOffset.x / .y. */
export function createOffsetPad(pad, dot, output, state) {
  const step = 0.02;

  function setOffset(x, y) {
    state.textureOffset.x = clamp(x, -0.5, 0.5);
    state.textureOffset.y = clamp(y, -0.5, 0.5);

    dot.style.left = `${(state.textureOffset.x + 0.5) * 100}%`;
    dot.style.top = `${(0.5 - state.textureOffset.y) * 100}%`;

    const text = `${state.textureOffset.x.toFixed(2)} · ${state.textureOffset.y.toFixed(2)}`;
    output.textContent = text;
    pad.setAttribute('aria-valuetext', text);
  }

  function setFromPointer(event) {
    const rect = pad.getBoundingClientRect();
    setOffset(
      (event.clientX - rect.left) / rect.width - 0.5,
      0.5 - (event.clientY - rect.top) / rect.height,
    );
  }

  pad.addEventListener('pointerdown', (event) => {
    pad.setPointerCapture(event.pointerId);
    setFromPointer(event);
  });
  pad.addEventListener('pointermove', (event) => {
    if (pad.hasPointerCapture(event.pointerId)) setFromPointer(event);
  });
  pad.addEventListener('dblclick', () => setOffset(0, 0));
  pad.addEventListener('keydown', (event) => {
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const direction = arrows[event.key];
    if (!direction) return;
    event.preventDefault();
    setOffset(state.textureOffset.x + direction[0] * step, state.textureOffset.y + direction[1] * step);
  });

  setOffset(state.textureOffset.x, state.textureOffset.y);
}

export function createAutoButton(button, state) {
  state.setAuto = (enabled) => {
    state.auto = enabled;
    button.setAttribute('aria-pressed', String(enabled));
  };
  button.addEventListener('click', () => state.setAuto(!state.auto));
  state.setAuto(state.auto);
}

/** Pointer position over the stage becomes the target tilt of the card. */
export function trackTilt(stage, state) {
  const MAX_TILT_X = 0.45; // radians, forward/back
  const MAX_TILT_Y = 0.55; // radians, left/right

  stage.addEventListener('pointermove', (event) => {
    const rect = stage.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;  // -0.5..0.5
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    state.targetTilt.y = x * 2 * MAX_TILT_Y;
    state.targetTilt.x = -y * 2 * MAX_TILT_X;
    state.pointerActive = true;
  });
  stage.addEventListener('pointerleave', () => { state.pointerActive = false; });
  stage.addEventListener('pointerup', (event) => {
    // On touch screens there is no hover, so let go when the finger lifts.
    if (event.pointerType !== 'mouse') state.pointerActive = false;
  });
}
