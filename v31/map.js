// 만조 - 맵 "소금나루". 1m 칸마다 높이 하나를 갖는 높이맵이라 충돌, 사선, 길찾기가 모두 같은 데이터를 씁니다.
export const W = 72, D = 60;
export const STEP = 0.55; // 이 높이까지는 걸어서 올라감
export const MAT = { floor: 0, wall: 1, crate: 2, stone: 3, boat: 4 };

export const H = new Float32Array(W * D).fill(5);      // 고정 지형
export const HD = new Float32Array(W * D);             // 지형 + 소금벽 + 구매 시간 그물
export const M = new Uint8Array(W * D).fill(MAT.wall);
export const TINT = new Uint8Array(W * D);             // 건물 벽 색 번호
const at = (i, j) => j * W + i;

function rect(x, z, w, d, fn) {
  for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < W && j < D) fn(at(i, j), i, j);
}
// 건물 높이와 벽 색 [x, z, 폭, 깊이, 높이, 색]
const BUILDINGS = [
  [0, 0, 28, 9, 7, 1], [44, 0, 28, 9, 6, 2], [24, 15, 11, 14, 8, 0], [38, 15, 11, 18, 6.5, 1],
  [11, 24, 8, 17, 6, 2], [16, 32, 14, 21, 7.5, 0], [42, 36, 15, 17, 7, 2], [54, 24, 7, 15, 8.5, 1],
  [0, 24, 6, 36, 6, 0], [66, 0, 6, 60, 7, 0], [0, 56, 72, 4, 6, 1], [34, 29, 4, 5, 6.5, 2],
];
for (const [x, z, w, d, h, c] of BUILDINGS) rect(x, z, w, d, (k) => { H[k] = h; TINT[k] = c; });

// 걸어 다니는 바닥 [x, z, 폭, 깊이, 높이]
const FLOORS = [
  [26, 52, 20, 7, 0], [6, 52, 20, 5, 0], [6, 40, 11, 17, 0], [6, 23, 5, 17, 0],        // 공격 출발, 서쪽 길
  [33, 39, 6, 13, 0], [29, 24, 14, 16, 0], [20, 28, 10, 4, 0], [18, 23, 5, 9, 0],      // 가운데 마당, 가 샛길
  [46, 52, 20, 5, 0], [56, 38, 10, 19, 0], [60, 30, 5, 8, 0], [57, 22, 5, 10, 0],      // 동쪽 길
  [42, 32, 12, 4, 0], [49, 23, 5, 13, 0], [34, 14, 5, 10, 0],                          // 나 샛길, 가운데 윗길
  [28, 2, 16, 9, 0], [22, 10, 28, 5, 0], [5, 8, 19, 16, 0], [48, 8, 19, 16, 0],        // 수비 출발, 두 구역
  [8, 9, 11, 10, 0.5], [9, 10, 9, 8, 1],                                              // 가: 한 단 높은 소금 마루
  [52, 11, 12, 10, -0.5], [53, 12, 10, 8, -1],                                        // 나: 물 빠진 선거
];
for (const [x, z, w, d, h] of FLOORS) rect(x, z, w, d, (k) => { H[k] = h; M[k] = MAT.floor; });
rect(34, 29, 4, 5, (k) => { H[k] = 6.5; M[k] = MAT.wall; TINT[k] = 2; });

export const PROPS = [
  [10, 11, 2, 2, 2.5, 'crate'], [15, 15, 2, 2, 3.3, 'crate'], [12, 16, 2, 1, 2.2, 'stone'],
  [20, 12, 2, 2, 1.4, 'crate'], [6, 20, 2, 2, 2.3, 'crate'], [21, 19, 2, 2, 1.4, 'stone'],
  [55, 13, 3, 6, 0.7, 'boat'], [60, 12, 2, 2, 0.5, 'crate'], [60, 17, 2, 1, 1.3, 'crate'],
  [50, 9, 2, 2, 1.4, 'stone'], [65, 16, 2, 2, 2.3, 'crate'], [50, 21, 2, 1, 1.3, 'stone'],
  [30, 37, 2, 2, 1.4, 'crate'], [41, 26, 2, 2, 2.4, 'crate'], [30, 25, 1, 2, 1.3, 'stone'],
  [10, 31, 1, 2, 1.4, 'crate'], [13, 46, 2, 2, 2.4, 'crate'], [7, 43, 2, 1, 1.3, 'stone'],
  [58, 44, 2, 2, 2.4, 'crate'], [64, 48, 2, 3, 1.4, 'stone'], [60, 34, 1, 1, 1.4, 'crate'],
  [30, 13, 2, 1, 1.3, 'stone'], [42, 11, 2, 2, 2.2, 'crate'], [51, 30, 1, 1, 1.4, 'crate'], [24, 28, 1, 1, 1.4, 'crate'],
];
for (const [x, z, w, d, h, m] of PROPS) rect(x, z, w, d, (k) => { H[k] = h; M[k] = MAT[m]; });

// 구매 시간에 길을 막는 그물
export const GATES = [
  [6, 39, 5, 1], [33, 42, 6, 1], [60, 37, 5, 1],
  [6, 25, 5, 1], [18, 26, 5, 1], [34, 21, 5, 1], [49, 26, 5, 1], [57, 25, 5, 1],
];
export const SITES = [
  { name: 'A', label: 'Site', x0: 9, z0: 10, x1: 18, z1: 18, cx: 13.5, cz: 14 },
  { name: 'B', label: 'Site', x0: 53, z0: 12, x1: 63, z1: 20, cx: 58.8, cz: 16 },
];
export const SPAWNS = {
  atk: [[31, 56], [34, 57], [37, 57], [40, 56], [36, 54.5]],
  def: [[31, 5], [34, 4], [37, 4], [40, 5], [36, 7]],
};
// 봇이 쓰는 자리. look은 바라볼 곳
export const HOLDS = {
  0: [[7, 10, 8, 24], [22, 9.5, 21, 24], [19.5, 15.5, 20, 27], [8.5, 19.5, 8, 30], [11, 13.6, 20, 23], [17.5, 13.5, 8.5, 24]],
  1: [[49.5, 12, 51, 25], [65.5, 10, 59, 24], [62.5, 15, 59, 25], [53.5, 9.5, 58, 24], [64, 18.6, 59, 28], [59, 14.5, 51, 24]],
  2: [[36, 12, 36.5, 26], [35, 16, 36.5, 28], [32.5, 11.5, 36, 24]],
};
export const LANES = {
  0: [{ stage: [[8.5, 41.5], [9.5, 44.5], [14, 43.5]], via: [[8.5, 28]] }, { stage: [[35, 44], [37, 46]], via: [[25, 30], [20.5, 27]] }],
  1: [{ stage: [[62, 40.5], [61, 43], [64, 44]], via: [[62, 34], [59.5, 27]] }, { stage: [[36, 44], [34, 46]], via: [[47, 34], [51.5, 28]] }],
};
export const PLANTS = { 0: [[13.5, 13], [14, 11.5], [10.5, 15]], 1: [[59.3, 15.5], [59.5, 18.5], [54.2, 14]] };
export const AFTER = {
  0: [[20, 15.5], [7, 11], [8.5, 27], [20.5, 27], [22, 10.5], [11.5, 21]],
  1: [[49.5, 18], [65.5, 12], [59.5, 27], [51.5, 28], [64, 21.5], [50, 13]],
};

export function placeName(x, z) {
  if (x < 24.5 && z < 24) return 'A Site';
  if (x > 47.5 && z < 24) return 'B Site';
  if (x < 17 && z < 40) return 'A Main';
  if (x < 29 && z > 23 && z < 33) return 'A Short';
  if (x > 43 && x < 55 && z < 37 && z > 22) return 'B Short';
  if (x > 55 && z < 38 && z > 21) return 'B Main';
  if (z < 15) return 'Defender Side';
  if (z > 51) return 'Attacker Side';
  if (x < 20) return 'A Lobby';
  if (x > 54) return 'B Lobby';
  return 'Mid';
}

HD.set(H);
export const hAt = (x, z) => { const i = Math.floor(x), j = Math.floor(z); return i < 0 || j < 0 || i >= W || j >= D ? 50 : HD[at(i, j)]; };

// 소금벽과 그물 반영
export function applyDynamic(gatesOn, walls) {
  HD.set(H);
  if (gatesOn) for (const [x, z, w, d] of GATES) rect(x, z, w, d, (k) => { HD[k] = Math.max(HD[k], 4.5); });
  for (const cells of walls) for (const k of cells) if (H[k] < 3) HD[k] = Math.max(H[k] + 2.3, HD[k]);
}

// 광선 검사: 가장 먼저 닿는 지형까지의 거리와 면 방향
const hit = { t: 0, nx: 0, ny: 0, nz: 0, hit: false };
export function cast(ox, oy, oz, dx, dy, dz, max) {
  let i = Math.floor(ox), j = Math.floor(oz), t = 0, nx = 0, nz = 0;
  const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
  const ddx = dx ? Math.abs(1 / dx) : Infinity, ddz = dz ? Math.abs(1 / dz) : Infinity;
  let tx = dx ? ((dx > 0 ? i + 1 - ox : ox - i) * ddx) : Infinity;
  let tz = dz ? ((dz > 0 ? j + 1 - oz : oz - j) * ddz) : Infinity;
  hit.hit = false; hit.t = max; hit.nx = hit.nz = 0; hit.ny = 1;
  while (t < max) {
    if (i < 0 || j < 0 || i >= W || j >= D) return hit;
    const h = HD[at(i, j)];
    if (oy + dy * t < h) { hit.hit = true; hit.t = t; hit.nx = nx; hit.nz = nz; hit.ny = nx || nz ? 0 : 1; return hit; }
    const t1 = Math.min(tx, tz, max);
    if (oy + dy * t1 < h) { hit.hit = true; hit.t = (h - oy) / dy; hit.nx = hit.nz = 0; hit.ny = 1; return hit; }
    if (tx < tz) { t = tx; tx += ddx; i += si; nx = -si; nz = 0; } else { t = tz; tz += ddz; j += sj; nx = 0; nz = -sj; }
  }
  return hit;
}
export function clear(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1e-6;
  return !cast(ax, ay, az, dx / l, dy / l, dz / l, l).hit;
}

// 사람 몸통(반지름 r)의 발밑 높이와 막힘
export function footing(x, z, r, y, step) {
  let g = -9;
  for (const px of [x - r, x + r]) for (const pz of [z - r, z + r]) { const h = hAt(px, pz); if (h > y + step) return null; if (h > g) g = h; }
  return g;
}
const R = 0.34;
export function moveBody(b, dt) { // b: x y z vx vy vz ground
  const steps = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vz) * dt / 0.3)), s = dt / steps;
  for (let n = 0; n < steps; n++) {
    const st = b.ground ? STEP : 0.2;
    if (footing(b.x + b.vx * s, b.z, R, b.y, st) !== null) b.x += b.vx * s; else b.vx = 0;
    if (footing(b.x, b.z + b.vz * s, R, b.y, st) !== null) b.z += b.vz * s; else b.vz = 0;
  }
  let g = footing(b.x, b.z, R - 0.06, b.y, STEP);
  if (g === null) { // 벽이 솟아 끼인 경우 가까운 빈 곳으로
    for (let r = 0.3; r < 3 && g === null; r += 0.3) for (let a = 0; a < 12 && g === null; a++) {
      const x = b.x + Math.cos(a * Math.PI / 6) * r, z = b.z + Math.sin(a * Math.PI / 6) * r;
      g = footing(x, z, R, b.y, STEP); if (g !== null) { b.x = x; b.z = z; }
    }
    if (g === null) g = b.y;
  }
  if (b.ground && b.vy <= 0) {
    if (b.y - g <= STEP + 0.02) { b.y = g; b.vy = 0; } else b.ground = false;
  }
  if (!b.ground || b.vy > 0) {
    b.vy -= 17 * dt; b.y += b.vy * dt; b.ground = false;
    if (b.y <= g && b.vy <= 0) { b.y = g; b.vy = 0; b.ground = true; }
  }
}

// ---------- 길찾기 ----------
export const reach = new Uint8Array(W * D);
{
  const q = [at(36, 55)]; reach[q[0]] = 1;
  while (q.length) {
    const k = q.pop(), i = k % W, j = (k / W) | 0;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = at(i + a, j + b);
      if (i + a < 0 || j + b < 0 || i + a >= W || j + b >= D || reach[n]) continue;
      if (Math.abs(H[n] - H[k]) <= STEP) { reach[n] = 1; q.push(n); }
    }
  }
}
const near = new Uint8Array(W * D);
for (let j = 1; j < D - 1; j++) for (let i = 1; i < W - 1; i++) {
  let n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (!reach[at(i + a, j + b)]) n++;
  near[at(i, j)] = n;
}
const open = (k) => reach[k] && HD[k] - H[k] < 0.5;
export function snap(x, z) {
  let best = -1, bd = 1e9; const ci = Math.floor(x), cj = Math.floor(z);
  if (ci >= 0 && cj >= 0 && ci < W && cj < D && open(at(ci, cj))) return at(ci, cj);
  for (let j = Math.max(0, cj - 4); j < Math.min(D, cj + 5); j++) for (let i = Math.max(0, ci - 4); i < Math.min(W, ci + 5); i++) {
    if (!open(at(i, j))) continue; const d = (i - x + .5) ** 2 + (j - z + .5) ** 2; if (d < bd) { bd = d; best = at(i, j); }
  }
  return best;
}
const gS = new Float32Array(W * D), from = new Int32Array(W * D);
export function walkLine(ax, az, bx, bz) {
  const l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / 0.3); let y = hAt(ax, az);
  for (let s = 1; s <= n; s++) {
    const g = footing(ax + (bx - ax) * s / n, az + (bz - az) * s / n, 0.4, y, STEP);
    if (g === null) return false; y = g;
  }
  return true;
}
export function findPath(ax, az, bx, bz, jitter = 0) {
  const s = snap(ax, az), e = snap(bx, bz); if (s < 0 || e < 0) return null;
  gS.fill(Infinity); gS[s] = 0; from[s] = -1;
  const ei = e % W, ej = (e / W) | 0, heap = [[0, s]];
  const push = (n) => { let i = heap.length; heap.push(n); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= n[0]) break; heap[i] = heap[p]; i = p; } heap[i] = n; };
  const pop = () => { const top = heap[0], n = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= n[0]) break; heap[i] = heap[c]; i = c; } heap[i] = n; } return top; };
  let found = false;
  while (heap.length) {
    const [, k] = pop(); if (k === e) { found = true; break; }
    const i = k % W, j = (k / W) | 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      if (!a && !b) continue; const ni = i + a, nj = j + b; if (ni < 0 || nj < 0 || ni >= W || nj >= D) continue;
      const n = at(ni, nj); if (!open(n)) continue;
      if (a && b && (!open(at(i + a, j)) || !open(at(i, j + b)))) continue;
      const c = gS[k] + (a && b ? 1.414 : 1) * (1 + near[n] * 0.12 + (jitter ? ((n * 7919 + jitter) % 13) * 0.03 : 0));
      if (c < gS[n]) { gS[n] = c; from[n] = k; push([c + Math.hypot(ni - ei, nj - ej), n]); }
    }
  }
  if (!found) return null;
  const pts = []; for (let k = e; k >= 0; k = from[k]) pts.push([(k % W) + .5, ((k / W) | 0) + .5]);
  pts.reverse(); pts[0] = [ax, az];
  const out = []; let c = 0;
  while (c < pts.length - 1) { let n = Math.min(pts.length - 1, c + 14); while (n > c + 1 && !walkLine(pts[c][0], pts[c][1], pts[n][0], pts[n][1])) n--; out.push(pts[n]); c = n; }
  return out;
}
