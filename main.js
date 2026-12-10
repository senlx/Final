import {
  bernstein,
  compareMethods,
  deCasteljau,
  enforceC1,
  evaluateProfile,
  evaluateSegment,
  isC1Continuous,
} from './bezier.js';
import { VaseRenderer } from './renderer.js';

const profileCanvas = document.querySelector('#profile-canvas');
const context = profileCanvas.getContext('2d');
const glCanvas = document.querySelector('#gl-canvas');
const subdivisionInput = document.querySelector('#subdivisions');
const addButton = document.querySelector('#add-point');
const removeButton = document.querySelector('#remove-point');
const segmentButtons = [document.querySelector('#segment-a'), document.querySelector('#segment-b')];
const colors = ['#ffb66e', '#63d9c7'];

let renderer;
try {
  renderer = new VaseRenderer(glCanvas);
} catch (error) {
  console.error(error);
  document.querySelector('#webgl-error').hidden = false;
  document.querySelector('#geometry-status').textContent = 'WebGL 未启动';
  document.querySelector('#auto-rotate').disabled = true;
  document.querySelector('#wireframe').disabled = true;
}

function createVaseProfile() {
  const join = { x: 0.52, y: 0.04 };
  return [
    [
      { x: 0, y: -1.22 },
      { x: 0.72, y: -1.23 },
      { x: 0.93, y: -0.4 },
      join,
    ],
    [
      join,
      { x: 0.32, y: 0.38 },
      { x: 0.56, y: 0.94 },
      { x: 0.48, y: 1.24 },
    ],
  ];
}

let segments = createVaseProfile();
let activeSegment = 0;
let selectedPoint = null;
let draggedPoint = null;
let methodMode = 'compare';
let subdivisions = Number(subdivisionInput.value);
profileCanvas.tabIndex = 0;

const methodDescriptions = {
  deCasteljau: '反复在相邻点之间线性插值，层层缩减，最后得到曲线上的一个点。',
  bernstein: '将各控制点按 Bernstein 基函数加权求和，用多项式直接计算曲线。',
  compare: '同时绘制两种结果；虚线重合且误差接近零，可相互验证实现。',
};

function currentMethod() {
  return methodMode === 'bernstein' ? bernstein : deCasteljau;
}

function refresh() {
  const profile = evaluateProfile(segments, subdivisions, currentMethod());
  if (renderer) {
    const geometry = renderer.updateProfile(profile);
    document.querySelector('#vertex-count').textContent = geometry.vertexCount.toLocaleString();
    document.querySelector('#triangle-count').textContent = geometry.triangleCount.toLocaleString();
  }

  const error = compareMethods(segments, subdivisions);
  document.querySelector('#error-value').textContent = error === 0 ? '0' : error.toExponential(2);
  const validation = document.querySelector('.validation-ok');
  const valid = error < 1e-6;
  validation.classList.toggle('invalid', !valid);
  validation.innerHTML = `<i></i>${valid ? '结果一致' : '请检查实现'}`;

  const smooth = isC1Continuous(segments[0], segments[1]);
  const continuity = document.querySelector('#continuity-badge');
  continuity.textContent = smooth ? '接缝：C0 + C1 平滑' : '接缝：仅 C0';
  continuity.classList.toggle('smooth', smooth);

  updateEditorUI();
  drawEditor();
}

function updateEditorUI() {
  segmentButtons.forEach((button, index) => button.classList.toggle('active', index === activeSegment));
  document.querySelector('#selection-info').textContent = `当前：曲线 ${activeSegment === 0 ? 'A' : 'B'} · ${segments[activeSegment].length} 个控制点`;

  const selectedPoints = selectedPoint ? segments[selectedPoint.segment] : null;
  const isEndpoint = selectedPoint && (selectedPoint.index === 0 || selectedPoint.index === selectedPoints.length - 1);
  removeButton.disabled = !selectedPoint || isEndpoint || selectedPoints.length <= 2;
  removeButton.title = isEndpoint ? '端点用于固定轮廓和连接两段曲线，不能删除' : '';
}

function setActiveSegment(index) {
  activeSegment = index;
  selectedPoint = null;
  updateEditorUI();
  drawEditor();
}

segmentButtons.forEach((button, index) => button.addEventListener('click', () => setActiveSegment(index)));

addButton.addEventListener('click', () => {
  const points = segments[activeSegment];
  const index = points.length - 1;
  const previous = points[index - 1];
  const end = points[index];
  const point = { x: (previous.x + end.x) / 2, y: (previous.y + end.y) / 2 };
  points.splice(index, 0, point);
  selectedPoint = { segment: activeSegment, index };
  refresh();
});

function removeSelectedPoint() {
  if (removeButton.disabled || !selectedPoint) return;
  segments[selectedPoint.segment].splice(selectedPoint.index, 1);
  selectedPoint = null;
  refresh();
}
removeButton.addEventListener('click', removeSelectedPoint);
profileCanvas.addEventListener('keydown', (event) => {
  if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault();
    removeSelectedPoint();
  }
});

document.querySelector('#make-c1').addEventListener('click', () => {
  enforceC1(segments[0], segments[1]);
  activeSegment = 1;
  selectedPoint = { segment: 1, index: 1 };
  refresh();
});

document.querySelector('#reset-button').addEventListener('click', () => {
  segments = createVaseProfile();
  activeSegment = 0;
  selectedPoint = null;
  draggedPoint = null;
  refresh();
});

document.querySelectorAll('.method-button').forEach((button) => {
  button.addEventListener('click', () => {
    methodMode = button.dataset.method;
    document.querySelectorAll('.method-button').forEach((item) => item.classList.toggle('active', item === button));
    document.querySelector('#algorithm-description').textContent = methodDescriptions[methodMode];
    refresh();
  });
});

subdivisionInput.addEventListener('input', () => {
  subdivisions = Number(subdivisionInput.value);
  document.querySelector('#subdivision-value').textContent = `${subdivisions} 段`;
  const percentage = ((subdivisions - 4) / 60) * 100;
  subdivisionInput.style.background = `linear-gradient(to right, var(--orange) 0%, var(--orange) ${percentage}%, #344159 ${percentage}%, #344159 100%)`;
  refresh();
});

document.querySelector('#auto-rotate').addEventListener('change', (event) => {
  if (renderer) renderer.autoRotate = event.target.checked;
});
document.querySelector('#wireframe').addEventListener('change', (event) => {
  if (renderer) renderer.wireframe = event.target.checked;
});

function resizeProfileCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.round(profileCanvas.clientWidth * dpr));
  const height = Math.max(1, Math.round(profileCanvas.clientHeight * dpr));
  if (profileCanvas.width !== width || profileCanvas.height !== height) {
    profileCanvas.width = width;
    profileCanvas.height = height;
  }
  drawEditor();
}
new ResizeObserver(resizeProfileCanvas).observe(profileCanvas);

function plotTransform() {
  const width = profileCanvas.clientWidth;
  const height = profileCanvas.clientHeight;
  const margin = { left: 48, right: 26, top: 28, bottom: 42 };
  return {
    toScreen(point) {
      return {
        x: margin.left + (point.x / 1.25) * (width - margin.left - margin.right),
        y: margin.top + ((1.4 - point.y) / 2.8) * (height - margin.top - margin.bottom),
      };
    },
    toModel(point) {
      return {
        x: ((point.x - margin.left) / (width - margin.left - margin.right)) * 1.25,
        y: 1.4 - ((point.y - margin.top) / (height - margin.top - margin.bottom)) * 2.8,
      };
    },
  };
}

function drawEditor() {
  const width = profileCanvas.clientWidth;
  const height = profileCanvas.clientHeight;
  if (!width || !height) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, width, height);
  const transform = plotTransform();

  drawGrid(transform, width, height);
  segments.forEach((points, index) => drawControlPolygon(points, index, transform));

  if (methodMode === 'compare') {
    segments.forEach((points, index) => {
      drawCurve(evaluateSegment(points, subdivisions, deCasteljau), colors[index], 3, [], transform);
      drawCurve(evaluateSegment(points, subdivisions, bernstein), '#edf3ff', 1.2, [4, 5], transform);
    });
  } else {
    segments.forEach((points, index) => {
      const method = methodMode === 'bernstein' ? bernstein : deCasteljau;
      drawCurve(evaluateSegment(points, subdivisions, method), colors[index], 3, [], transform);
    });
  }

  if (subdivisions <= 16) drawSamples(transform);
  drawControlPoints(transform);
}

function drawGrid(transform, width, height) {
  context.save();
  context.font = '9px "DM Mono", monospace';
  context.fillStyle = '#4e607c';
  context.lineWidth = 1;

  for (let r = 0; r <= 1.251; r += 0.25) {
    const x = transform.toScreen({ x: r, y: 0 }).x;
    context.strokeStyle = r === 0 ? '#40516d' : '#1d2b41';
    context.beginPath();
    context.moveTo(x, 20);
    context.lineTo(x, height - 34);
    context.stroke();
    context.fillText(r.toFixed(r % 1 === 0 ? 0 : 2), x - 7, height - 24);
  }

  for (let y = -1; y <= 1.001; y += 0.5) {
    const screenY = transform.toScreen({ x: 0, y }).y;
    context.strokeStyle = y === 0 ? '#34445f' : '#1d2b41';
    context.beginPath();
    context.moveTo(38, screenY);
    context.lineTo(width - 20, screenY);
    context.stroke();
    context.fillText(y.toFixed(1), 10, screenY + 3);
  }
  context.restore();
}

function drawControlPolygon(points, segmentIndex, transform) {
  context.save();
  context.strokeStyle = `${colors[segmentIndex]}${activeSegment === segmentIndex ? '66' : '30'}`;
  context.lineWidth = activeSegment === segmentIndex ? 1.3 : 1;
  context.setLineDash([4, 5]);
  context.beginPath();
  points.forEach((point, index) => {
    const screen = transform.toScreen(point);
    if (index === 0) context.moveTo(screen.x, screen.y);
    else context.lineTo(screen.x, screen.y);
  });
  context.stroke();
  context.restore();
}

function drawCurve(points, color, lineWidth, dash, transform) {
  context.save();
  context.strokeStyle = color;
  context.lineWidth = lineWidth;
  context.lineJoin = 'round';
  context.lineCap = 'round';
  context.setLineDash(dash);
  context.beginPath();
  points.forEach((point, index) => {
    const screen = transform.toScreen(point);
    if (index === 0) context.moveTo(screen.x, screen.y);
    else context.lineTo(screen.x, screen.y);
  });
  context.stroke();
  context.restore();
}

function drawSamples(transform) {
  context.save();
  context.fillStyle = '#dce7f6';
  segments.forEach((points) => {
    const samples = evaluateSegment(points, subdivisions, currentMethod());
    samples.forEach((point) => {
      const screen = transform.toScreen(point);
      context.beginPath();
      context.arc(screen.x, screen.y, 1.6, 0, Math.PI * 2);
      context.fill();
    });
  });
  context.restore();
}

function drawControlPoints(transform) {
  segments.forEach((points, segmentIndex) => {
    points.forEach((point, pointIndex) => {
      if (segmentIndex === 1 && pointIndex === 0) return;
      const screen = transform.toScreen(point);
      const selected = selectedPoint?.segment === segmentIndex && selectedPoint?.index === pointIndex;
      const active = activeSegment === segmentIndex;

      context.save();
      context.globalAlpha = active ? 1 : 0.55;
      context.fillStyle = selected ? colors[segmentIndex] : '#101a2a';
      context.strokeStyle = colors[segmentIndex];
      context.lineWidth = selected ? 2.5 : 1.8;
      context.beginPath();
      context.arc(screen.x, screen.y, selected ? 7 : 5.5, 0, Math.PI * 2);
      context.fill();
      context.stroke();

      const isJoin = segmentIndex === 0 && pointIndex === points.length - 1;
      const label = isJoin ? 'A3 / B0' : `${segmentIndex === 0 ? 'A' : 'B'}${pointIndex}`;
      context.font = `${selected ? '500' : '400'} 9px "DM Mono", monospace`;
      context.fillStyle = selected ? '#f3f7ff' : '#8190a8';
      context.fillText(label, screen.x + 10, screen.y - 9);
      context.restore();
    });
  });
}

function canvasPosition(event) {
  const rect = profileCanvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function hitControlPoint(position) {
  const transform = plotTransform();
  let nearest = null;
  let nearestDistance = 16;
  segments.forEach((points, segmentIndex) => {
    points.forEach((point, pointIndex) => {
      if (segmentIndex === 1 && pointIndex === 0) return;
      const screen = transform.toScreen(point);
      const distance = Math.hypot(position.x - screen.x, position.y - screen.y);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = { segment: segmentIndex, index: pointIndex };
      }
    });
  });
  return nearest;
}

profileCanvas.addEventListener('pointerdown', (event) => {
  const hit = hitControlPoint(canvasPosition(event));
  selectedPoint = hit;
  draggedPoint = hit;
  if (hit) {
    activeSegment = hit.segment;
    profileCanvas.setPointerCapture(event.pointerId);
    profileCanvas.style.cursor = 'grabbing';
  }
  refresh();
});

profileCanvas.addEventListener('pointermove', (event) => {
  const position = canvasPosition(event);
  if (!draggedPoint) {
    profileCanvas.style.cursor = hitControlPoint(position) ? 'grab' : 'crosshair';
    return;
  }

  const point = plotTransform().toModel(position);
  const target = segments[draggedPoint.segment][draggedPoint.index];
  target.x = Math.max(0, Math.min(1.25, point.x));
  target.y = Math.max(-1.35, Math.min(1.35, point.y));
  refresh();
});

function stopDragging() {
  draggedPoint = null;
  profileCanvas.style.cursor = 'crosshair';
}
profileCanvas.addEventListener('pointerup', stopDragging);
profileCanvas.addEventListener('pointercancel', stopDragging);

refresh();
