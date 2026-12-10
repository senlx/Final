// Bézier 曲线的两种求值方式：几何递推与 Bernstein 基函数。

export function lerpPoint(a, b, t) {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  };
}

export function deCasteljau(points, t) {
  if (points.length < 2) throw new Error('一条曲线至少需要两个控制点');

  const work = points.map((point) => ({ ...point }));
  for (let level = points.length - 1; level > 0; level -= 1) {
    for (let i = 0; i < level; i += 1) {
      work[i] = lerpPoint(work[i], work[i + 1], t);
    }
  }
  return work[0];
}

function binomial(n, k) {
  let result = 1;
  for (let i = 1; i <= k; i += 1) {
    result = (result * (n - k + i)) / i;
  }
  return result;
}

export function bernstein(points, t) {
  if (points.length < 2) throw new Error('一条曲线至少需要两个控制点');

  const n = points.length - 1;
  let x = 0;
  let y = 0;

  for (let i = 0; i <= n; i += 1) {
    const weight = binomial(n, i) * t ** i * (1 - t) ** (n - i);
    x += weight * points[i].x;
    y += weight * points[i].y;
  }
  return { x, y };
}

export function evaluateSegment(points, subdivisions, method = deCasteljau) {
  const samples = [];
  for (let i = 0; i <= subdivisions; i += 1) {
    samples.push(method(points, i / subdivisions));
  }
  return samples;
}

export function evaluateProfile(segments, subdivisions, method = deCasteljau) {
  const profile = [];
  segments.forEach((points, segmentIndex) => {
    const samples = evaluateSegment(points, subdivisions, method);
    // 两段共享接缝点，第二段去掉重复的首点。
    profile.push(...(segmentIndex === 0 ? samples : samples.slice(1)));
  });
  return profile;
}

export function compareMethods(segments, subdivisions) {
  let maxError = 0;
  for (const points of segments) {
    for (let i = 0; i <= subdivisions; i += 1) {
      const t = i / subdivisions;
      const a = deCasteljau(points, t);
      const b = bernstein(points, t);
      maxError = Math.max(maxError, Math.hypot(a.x - b.x, a.y - b.y));
    }
  }
  return maxError;
}

export function isC1Continuous(first, second, epsilon = 1e-4) {
  const firstEnd = first.at(-1);
  const secondStart = second[0];
  const positionError = Math.hypot(firstEnd.x - secondStart.x, firstEnd.y - secondStart.y);
  if (positionError > epsilon) return false;

  // 首段终点导数 = n(Pn-Pn-1)，次段起点导数 = m(P1-P0)。
  const n = first.length - 1;
  const m = second.length - 1;
  const endDerivative = {
    x: n * (firstEnd.x - first.at(-2).x),
    y: n * (firstEnd.y - first.at(-2).y),
  };
  const startDerivative = {
    x: m * (second[1].x - secondStart.x),
    y: m * (second[1].y - secondStart.y),
  };

  return Math.hypot(
    endDerivative.x - startDerivative.x,
    endDerivative.y - startDerivative.y,
  ) <= epsilon;
}

export function enforceC1(first, second) {
  const join = first.at(-1);
  const beforeJoin = first.at(-2);
  const n = first.length - 1;
  const m = second.length - 1;

  // 令 n(join-beforeJoin) = m(second[1]-join)。
  second[1].x = join.x + (n / m) * (join.x - beforeJoin.x);
  second[1].y = join.y + (n / m) * (join.y - beforeJoin.y);
}
