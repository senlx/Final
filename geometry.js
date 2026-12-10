// 将二维轮廓 (r, y) 绕 Y 轴旋转，生成位置和法线交错的三角网格。
export function buildSurfaceOfRevolution(profile, radialSegments = 64) {
  if (profile.length < 2) throw new Error('旋转曲面至少需要两个轮廓采样点');
  if (radialSegments < 3) throw new Error('旋转分段数至少为 3');

  const positions = [];
  const indices = [];
  const wireIndices = [];
  const rows = profile.length;

  for (let i = 0; i < rows; i += 1) {
    const { x: radius, y } = profile[i];
    for (let j = 0; j < radialSegments; j += 1) {
      const theta = (j / radialSegments) * Math.PI * 2;
      positions.push(radius * Math.cos(theta), y, radius * Math.sin(theta));
    }
  }

  for (let i = 0; i < rows - 1; i += 1) {
    for (let j = 0; j < radialSegments; j += 1) {
      const next = (j + 1) % radialSegments;
      const p00 = i * radialSegments + j;
      const p01 = i * radialSegments + next;
      const p10 = (i + 1) * radialSegments + j;
      const p11 = (i + 1) * radialSegments + next;

      // 索引顺序保证圆柱侧面的法线朝外；轴心处的退化三角形不绘制。
      if (Math.abs(profile[i].x) > 1e-7) indices.push(p00, p10, p01);
      if (Math.abs(profile[i + 1].x) > 1e-7) indices.push(p01, p10, p11);

      wireIndices.push(p00, p01, p00, p10);
      if (i === rows - 2) wireIndices.push(p10, p11);
    }
  }

  const normals = computeVertexNormals(positions, indices);
  mergeAxisNormals(positions, normals, radialSegments);

  const positionData = new Float32Array(positions);
  const interleaved = new Float32Array((rows * radialSegments) * 6);
  for (let i = 0; i < rows * radialSegments; i += 1) {
    interleaved.set(positionData.subarray(i * 3, i * 3 + 3), i * 6);
    interleaved.set(normals.subarray(i * 3, i * 3 + 3), i * 6 + 3);
  }

  return {
    vertices: interleaved,
    indices: new Uint32Array(indices),
    wireIndices: new Uint32Array(wireIndices),
    vertexCount: rows * radialSegments,
    triangleCount: indices.length / 3,
  };
}

function computeVertexNormals(positions, indices) {
  const normals = new Float32Array(positions.length);

  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3;
    const b = indices[i + 1] * 3;
    const c = indices[i + 2] * 3;

    const ab = [positions[b] - positions[a], positions[b + 1] - positions[a + 1], positions[b + 2] - positions[a + 2]];
    const ac = [positions[c] - positions[a], positions[c + 1] - positions[a + 1], positions[c + 2] - positions[a + 2]];
    const normal = [
      ab[1] * ac[2] - ab[2] * ac[1],
      ab[2] * ac[0] - ab[0] * ac[2],
      ab[0] * ac[1] - ab[1] * ac[0],
    ];

    for (const offset of [a, b, c]) {
      normals[offset] += normal[0];
      normals[offset + 1] += normal[1];
      normals[offset + 2] += normal[2];
    }
  }

  for (let i = 0; i < normals.length; i += 3) {
    const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= length;
    normals[i + 1] /= length;
    normals[i + 2] /= length;
  }
  return normals;
}

// 同一高度且位于轴心的顶点重合，平均其法线可避免瓶底出现放射状明暗。
function mergeAxisNormals(positions, normals, radialSegments) {
  for (let offset = 0; offset < positions.length; offset += radialSegments * 3) {
    if (Math.hypot(positions[offset], positions[offset + 2]) > 1e-7) continue;

    let x = 0;
    let y = 0;
    let z = 0;
    for (let j = 0; j < radialSegments; j += 1) {
      const index = offset + j * 3;
      x += normals[index];
      y += normals[index + 1];
      z += normals[index + 2];
    }
    const length = Math.hypot(x, y, z) || 1;
    for (let j = 0; j < radialSegments; j += 1) {
      const index = offset + j * 3;
      normals[index] = x / length;
      normals[index + 1] = y / length;
      normals[index + 2] = z / length;
    }
  }
}
