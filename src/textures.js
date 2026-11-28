// Textures drawn at runtime with Canvas 2D:
//   - the card art that is revealed when the sticker peels;
//   - the text layer printed on the sticker (mask + height map for the emboss).

import { ART_WIDTH as WIDTH, ART_HEIGHT as HEIGHT } from './settings.js';

function createCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  return canvas;
}

function roundedRectPath(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

// ---------------------------------------------------------------------------
// Card art: a music track card with an abstract cover.
// ---------------------------------------------------------------------------

export function drawCardArt() {
  const canvas = createCanvas();
  const ctx = canvas.getContext('2d');

  const background = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  background.addColorStop(0, '#2a1a3a');
  background.addColorStop(1, '#120b1a');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Cover: a few blurry colour blobs inside a rounded square.
  const cover = { x: 88, y: 88, size: 848 };
  ctx.save();
  roundedRectPath(ctx, cover.x, cover.y, cover.size, cover.size, 48);
  ctx.clip();
  ctx.fillStyle = '#1d2a4a';
  ctx.fillRect(cover.x, cover.y, cover.size, cover.size);

  const blobs = [
    { x: 300, y: 300, radius: 520, color: 'rgba(255,143,163,.9)' },
    { x: 760, y: 420, radius: 480, color: 'rgba(143,122,168,.9)' },
    { x: 520, y: 820, radius: 520, color: 'rgba(80,200,210,.75)' },
  ];
  for (const blob of blobs) {
    const gradient = ctx.createRadialGradient(blob.x, blob.y, 0, blob.x, blob.y, blob.radius);
    gradient.addColorStop(0, blob.color);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(cover.x, cover.y, cover.size, cover.size);
  }
  ctx.restore();

  ctx.fillStyle = '#f6f0f8';
  ctx.font = '600 78px "Inter Tight", sans-serif';
  ctx.fillText('Midnight Tide', 96, 1040);

  ctx.fillStyle = '#b7a6c2';
  ctx.font = '400 40px Inter, sans-serif';
  ctx.fillText('chill lo-fi · 2:48', 98, 1100);

  roundedRectPath(ctx, 96, 1146, 210, 72, 36);
  ctx.fillStyle = '#2f2140';
  ctx.fill();
  ctx.fillStyle = '#ff8fa3';
  ctx.font = '500 38px Inter, sans-serif';
  ctx.fillText('♥ 2.4k', 128, 1195);

  return canvas;
}

// ---------------------------------------------------------------------------
// Text layer.
//   R channel: sharp text mask (where the matte ink goes).
//   G + B:     blurred text as a height map for the emboss, 16-bit precision
//              (G = high byte, B = low byte; the shader reads G + B / 255).
// ---------------------------------------------------------------------------

function drawTextMask() {
  const canvas = createCanvas();
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = '800 170px "Inter Tight", sans-serif';
  ctx.fillText('LIMITED', WIDTH / 2, 600);
  ctx.fillText('EDITION', WIDTH / 2, 770);

  ctx.font = '600 44px "Inter Tight", sans-serif';
  ctx.fillText('№ 0427 / 1000', WIDTH / 2, 1170);

  return canvas;
}

/**
 * Approximate Gaussian blur: three passes of a box blur, done separately
 * along X and Y. Works on a Float32Array in place, so there is no 8-bit banding.
 */
function blur(values, width, height, radius) {
  const temp = new Float32Array(values.length);
  const windowSize = 2 * radius + 1;
  const at = (x, max) => Math.min(max - 1, Math.max(0, x)); // clamp to edge

  for (let pass = 0; pass < 3; pass++) {
    // Horizontal: running sum over a sliding window.
    for (let y = 0; y < height; y++) {
      const row = y * width;
      let sum = 0;
      for (let x = -radius; x <= radius; x++) sum += values[row + at(x, width)];
      for (let x = 0; x < width; x++) {
        temp[row + x] = sum / windowSize;
        sum += values[row + at(x + radius + 1, width)] - values[row + at(x - radius, width)];
      }
    }
    // Vertical.
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let y = -radius; y <= radius; y++) sum += temp[at(y, height) * width + x];
      for (let y = 0; y < height; y++) {
        values[y * width + x] = sum / windowSize;
        sum += temp[at(y + radius + 1, height) * width + x] - temp[at(y - radius, height) * width + x];
      }
    }
  }
  return values;
}

export function drawTextLayer() {
  const canvas = drawTextMask();
  const ctx = canvas.getContext('2d');
  const image = ctx.getImageData(0, 0, WIDTH, HEIGHT);
  const pixels = image.data;

  const mask = new Float32Array(WIDTH * HEIGHT);
  for (let i = 0; i < mask.length; i++) mask[i] = pixels[i * 4] / 255;

  // Two blur radii: a narrow one for a crisp edge, a wide one for a soft shoulder.
  const narrow = blur(mask.slice(), WIDTH, HEIGHT, 2);
  const wide = blur(mask.slice(), WIDTH, HEIGHT, 8);

  for (let i = 0; i < mask.length; i++) {
    const height = Math.min(1, 0.55 * narrow[i] + 0.45 * wide[i]) * 255;
    const highByte = Math.floor(height);
    const lowByte = Math.round((height - highByte) * 255);
    pixels[i * 4 + 1] = highByte;
    pixels[i * 4 + 2] = lowByte;
    pixels[i * 4 + 3] = 255;
  }

  ctx.putImageData(image, 0, 0);
  return canvas;
}
