import { buildSurfaceOfRevolution } from './geometry.js';

const vertexShaderSource = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
uniform mat4 uView;
uniform mat4 uProjection;
out vec3 vPosition;
out vec3 vNormal;
void main() {
  vPosition = aPosition;
  vNormal = aNormal;
  gl_Position = uProjection * uView * vec4(aPosition, 1.0);
}`;

const fragmentShaderSource = `#version 300 es
precision highp float;
in vec3 vPosition;
in vec3 vNormal;
uniform vec3 uLightDirection;
uniform vec3 uCameraPosition;
uniform bool uWireframe;
out vec4 outColor;
void main() {
  if (uWireframe) {
    outColor = vec4(0.39, 0.85, 0.78, 0.9);
    return;
  }

  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 L = normalize(uLightDirection);
  vec3 V = normalize(uCameraPosition - vPosition);
  vec3 H = normalize(L + V);

  float height = smoothstep(-1.35, 1.3, vPosition.y);
  vec3 baseColor = mix(vec3(0.91, 0.38, 0.16), vec3(1.0, 0.74, 0.39), height);
  float diffuse = max(dot(N, L), 0.0);
  float specular = pow(max(dot(N, H), 0.0), 52.0);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 color = baseColor * (0.25 + 0.72 * diffuse);
  color += vec3(1.0, 0.88, 0.68) * specular * 0.65;
  color += vec3(0.16, 0.34, 0.42) * rim * 0.28;
  outColor = vec4(color, 1.0);
}`;

export class VaseRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
    if (!this.gl) throw new Error('WebGL 2.0 unavailable');

    this.yaw = 0.65;
    this.pitch = 0.18;
    this.distance = 4.4;
    this.autoRotate = true;
    this.wireframe = false;
    this.dragging = false;
    this.indexCount = 0;
    this.wireIndexCount = 0;

    this.initializeGL();
    this.bindCameraEvents();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();

    this.lastTime = performance.now();
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  initializeGL() {
    const gl = this.gl;
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertexShaderSource],
      [gl.FRAGMENT_SHADER, fragmentShaderSource],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(shader));
      }
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program));
    }

    this.program = program;
    this.uniforms = {
      view: gl.getUniformLocation(program, 'uView'),
      projection: gl.getUniformLocation(program, 'uProjection'),
      lightDirection: gl.getUniformLocation(program, 'uLightDirection'),
      cameraPosition: gl.getUniformLocation(program, 'uCameraPosition'),
      wireframe: gl.getUniformLocation(program, 'uWireframe'),
    };

    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.vertexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vertexBuffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    this.indexBuffer = gl.createBuffer();
    this.wireIndexBuffer = gl.createBuffer();

    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0.035, 0.059, 0.102, 1);
  }

  updateProfile(profile) {
    const gl = this.gl;
    const geometry = buildSurfaceOfRevolution(profile, 64);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, geometry.vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geometry.indices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.wireIndexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geometry.wireIndices, gl.STATIC_DRAW);
    this.indexCount = geometry.indices.length;
    this.wireIndexCount = geometry.wireIndices.length;
    return geometry;
  }

  bindCameraEvents() {
    let previous = { x: 0, y: 0 };
    this.canvas.addEventListener('pointerdown', (event) => {
      this.dragging = true;
      previous = { x: event.clientX, y: event.clientY };
      this.canvas.setPointerCapture(event.pointerId);
    });
    this.canvas.addEventListener('pointermove', (event) => {
      if (!this.dragging) return;
      this.yaw -= (event.clientX - previous.x) * 0.008;
      this.pitch = clamp(this.pitch + (event.clientY - previous.y) * 0.006, -1.15, 1.15);
      previous = { x: event.clientX, y: event.clientY };
    });
    const stopDragging = () => { this.dragging = false; };
    this.canvas.addEventListener('pointerup', stopDragging);
    this.canvas.addEventListener('pointercancel', stopDragging);
    this.canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      this.distance = clamp(this.distance * Math.exp(event.deltaY * 0.001), 2.8, 8);
    }, { passive: false });
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const height = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.gl.viewport(0, 0, width, height);
  }

  animate(now) {
    const delta = Math.min(now - this.lastTime, 50);
    this.lastTime = now;
    if (this.autoRotate && !this.dragging) this.yaw += delta * 0.00018;
    this.draw();
    requestAnimationFrame(this.animate);
  }

  draw() {
    const gl = this.gl;
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!this.indexCount) return;

    const cameraPosition = [
      this.distance * Math.cos(this.pitch) * Math.sin(this.yaw),
      this.distance * Math.sin(this.pitch),
      this.distance * Math.cos(this.pitch) * Math.cos(this.yaw),
    ];
    const view = lookAt(cameraPosition, [0, 0, 0], [0, 1, 0]);
    const projection = perspective(38 * Math.PI / 180, this.canvas.width / this.canvas.height, 0.1, 100);

    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    gl.uniformMatrix4fv(this.uniforms.view, false, view);
    gl.uniformMatrix4fv(this.uniforms.projection, false, projection);
    gl.uniform3fv(this.uniforms.lightDirection, [2.5, 4, 3]);
    gl.uniform3fv(this.uniforms.cameraPosition, cameraPosition);
    gl.uniform1i(this.uniforms.wireframe, this.wireframe);

    const count = this.wireframe ? this.wireIndexCount : this.indexCount;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.wireframe ? this.wireIndexBuffer : this.indexBuffer);
    gl.drawElements(this.wireframe ? gl.LINES : gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
  }
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  const rangeInverse = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (near + far) * rangeInverse, -1,
    0, 0, near * far * rangeInverse * 2, 0,
  ]);
}

function lookAt(eye, target, up) {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let length = Math.hypot(zx, zy, zz);
  zx /= length; zy /= length; zz /= length;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  length = Math.hypot(xx, xy, xz);
  xx /= length; xy /= length; xz /= length;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ]);
}
