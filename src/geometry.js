// A flat rectangle split into a grid of triangles.
// The grid needs many segments because the vertex shader bends it
// when the sticker is peeled.

export function createPlaneMesh(gl, { width, height, segmentsX, segmentsY }) {
  const vertices = []; // x, y, u, v per vertex
  const indices = [];

  for (let row = 0; row <= segmentsY; row++) {
    for (let col = 0; col <= segmentsX; col++) {
      const u = col / segmentsX;
      const v = row / segmentsY;
      vertices.push(-width / 2 + width * u, -height / 2 + height * v, u, v);
    }
  }

  const rowLength = segmentsX + 1;
  for (let row = 0; row < segmentsY; row++) {
    for (let col = 0; col < segmentsX; col++) {
      const bottomLeft = row * rowLength + col;
      const bottomRight = bottomLeft + 1;
      const topLeft = bottomLeft + rowLength;
      const topRight = topLeft + 1;
      indices.push(bottomLeft, bottomRight, topLeft);
      indices.push(bottomRight, topRight, topLeft);
    }
  }

  const vertexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);

  const indexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);

  return { vertexBuffer, indexBuffer, indexCount: indices.length };
}

// Binds the mesh buffers to the program's aPosition / aUv attributes.
export function bindPlaneMesh(gl, program, mesh) {
  const stride = 4 * Float32Array.BYTES_PER_ELEMENT;
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vertexBuffer);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indexBuffer);

  const position = gl.getAttribLocation(program, 'aPosition');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, stride, 0);

  const uv = gl.getAttribLocation(program, 'aUv');
  gl.enableVertexAttribArray(uv);
  gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, stride, 2 * Float32Array.BYTES_PER_ELEMENT);
}
