// Minimal matrix math. All matrices are column-major arrays, as WebGL expects.

export function perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  return [
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) / (near - far), -1,
    0, 0, (2 * far * near) / (near - far), 0,
  ];
}

// projection * translate(0, 0, -distance): a camera looking down -Z from `distance`.
export function cameraAt(projection, distance) {
  const result = projection.slice();
  for (let i = 0; i < 4; i++) {
    result[12 + i] = projection[8 + i] * -distance + projection[12 + i];
  }
  return result;
}

// Rotation around X (tilt forward/back), then around Y (tilt left/right).
export function rotationXY(angleX, angleY) {
  const cx = Math.cos(angleX), sx = Math.sin(angleX);
  const cy = Math.cos(angleY), sy = Math.sin(angleY);
  return [
    cy, 0, -sy,
    sy * sx, cx, cy * sx,
    sy * cx, -sx, cy * cx,
  ];
}

export function mat3ToMat4(m) {
  return [
    m[0], m[1], m[2], 0,
    m[3], m[4], m[5], 0,
    m[6], m[7], m[8], 0,
    0, 0, 0, 1,
  ];
}

export function normalize2(x, y) {
  const length = Math.hypot(x, y);
  return [x / length, y / length];
}

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
