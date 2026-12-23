// 색이 입혀진 조각을 모아 메시 하나로 합치는 도구
import * as THREE from '../lib/three.module.js';
const H2 = Math.PI / 2, M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), N3 = new THREE.Matrix3(), C = new THREE.Color();

// 모서리를 깎은 상자
export const chamfer = (w, h, d, c) => { const g = chamferBox(w, h, d, c); g.userData.box = [w, h, d]; return g; };
function chamferBox(w, h, d, cc) {
  const c = cc || Math.min(.012, Math.min(w, h, d) * .28), x = w / 2, y = h / 2, z = d / 2, P = [], N = [];
  const E = []; const face = (pts, e = 0) => { const a = new THREE.Vector3(...pts[0]), n = new THREE.Vector3(...pts[1]).sub(a).cross(new THREE.Vector3(...pts[2]).sub(a)).normalize(), mid = pts.reduce((s, p) => s.add(new THREE.Vector3(...p)), new THREE.Vector3()); if (n.dot(mid) < 0) { pts.reverse(); n.negate(); } for (let i = 1; i < pts.length - 1; i++) for (const p of [pts[0], pts[i], pts[i + 1]]) { P.push(...p); N.push(n.x, n.y, n.z); E.push(e); } };
  for (const s of [1, -1]) {
    face([[s * x, y - c, z - c], [s * x, -y + c, z - c], [s * x, -y + c, -z + c], [s * x, y - c, -z + c]]);
    face([[x - c, s * y, z - c], [-x + c, s * y, z - c], [-x + c, s * y, -z + c], [x - c, s * y, -z + c]]);
    face([[x - c, y - c, s * z], [-x + c, y - c, s * z], [-x + c, -y + c, s * z], [x - c, -y + c, s * z]]);
    for (const t of [1, -1]) {
      face([[s * x, t * (y - c), z - c], [s * x, t * (y - c), -z + c], [s * (x - c), t * y, -z + c], [s * (x - c), t * y, z - c]], 1);
      face([[s * x, y - c, t * (z - c)], [s * x, -y + c, t * (z - c)], [s * (x - c), -y + c, t * z], [s * (x - c), y - c, t * z]], 1);
      face([[x - c, s * y, t * (z - c)], [-x + c, s * y, t * (z - c)], [-x + c, s * (y - c), t * z], [x - c, s * (y - c), t * z]], 1);
      for (const u of [1, -1]) face([[s * x, t * (y - c), u * (z - c)], [s * (x - c), t * y, u * (z - c)], [s * (x - c), t * (y - c), u * z]], 1);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('edge', new THREE.Float32BufferAttribute(E, 1)); return g;
}
export class Build {
  constructor(fine) { this.p = []; this.n = []; this.c = []; this.w = []; this.e = []; this.fine = fine; this.bone = 0; }
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    if (this.lo && geo.userData.box) geo = new THREE.BoxGeometry(...geo.userData.box); if (this.lo && geo.type === 'TorusGeometry') { const t = geo.parameters; geo = new THREE.TorusGeometry(t.radius, t.tube, 3, Math.max(6, t.tubularSegments * .45 | 0), t.arc); } const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, ed = g.attributes.edge; C.set(this.pal?.[color] || color); const r = C.r, gg = C.g, bb = C.b;
    M4.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz)); N3.getNormalMatrix(M4);
    for (let i = 0; i < P.count; i++) {
      V.fromBufferAttribute(P, i).applyMatrix4(M4); this.p.push(V.x, V.y, V.z);
      V.fromBufferAttribute(N, i).applyMatrix3(N3).normalize(); this.n.push(V.x, V.y, V.z); this.c.push(r, gg, bb); this.w.push(this.bone, this.bone, 1); this.e.push(ed ? ed.getX(i) : this.det || 0);
    }
    return this;
  }
  box(color, w, h, d, x, y, z, rx, ry, rz) { return this.add(this.fine && !this.lo ? chamferBox(w, h, d) : new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
  cyl(color, r1, r2, h, x, y, z, rx, ry, rz, seg = 10) { if (this.lo) seg = Math.max(5, seg * .5 | 0); return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), color, x, y, z, rx, ry, rz); }
  ball(color, r, x, y, z, sx = 1, sy = 1, sz = 1, seg = 14) { if (this.lo) seg = Math.max(5, seg * .5 | 0); return this.add(new THREE.SphereGeometry(r, seg, Math.max(6, seg * .7 | 0)), color, x, y, z, 0, 0, 0, sx, sy, sz); }
  // 넘치지 않는 3차 곡선으로 고리를 촘촘하게
  fill(rings, step) {
    const n = rings.length, D = []; for (let i = 0; i < n - 1; i++) D.push(Math.hypot(rings[i + 1][0] - rings[i][0], rings[i + 1][1] - rings[i][1], rings[i + 1][2] - rings[i][2]) || 1e-5);
    const M = rings.map((r, i) => [0, 1, 2, 3, 4].map((c) => { if (i === 0) return (rings[1][c] - r[c]) / D[0]; if (i === n - 1) return (r[c] - rings[i - 1][c]) / D[i - 1]; const a = (r[c] - rings[i - 1][c]) / D[i - 1], b = (rings[i + 1][c] - r[c]) / D[i]; return a * b <= 0 ? 0 : 2 * a * b / (a + b); })), out = [];
    for (let i = 0; i < n - 1; i++) { const a = rings[i], b = rings[i + 1], h = D[i], k = Math.max(1, Math.min(9, Math.round(h / step))); for (let j = 0; j < k; j++) { const t = j / k, t2 = t * t, t3 = t2 * t, o = [0, 1, 2, 3, 4].map((c) => (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * h * M[i][c] + (3 * t2 - 2 * t3) * b[c] + (t3 - t2) * h * M[i + 1][c]); o[5] = t < .5 ? a[5] : b[5]; if (j && a[5] !== b[5]) o.mix = [a[5], b[5], t]; if (a[6] !== undefined || b[6] !== undefined) { const wa = a[6] === undefined ? [this.bone, this.bone, 1] : a.slice(6, 9), wb = b[6] === undefined ? [this.bone, this.bone, 1] : b.slice(6, 9); const w = {}; for (const [w3, s] of [[wa, 1 - t], [wb, t]]) { w[w3[0]] = (w[w3[0]] || 0) + w3[2] * s; w[w3[1]] = (w[w3[1]] || 0) + (1 - w3[2]) * s; } const e = Object.entries(w).sort((x, y) => y[1] - x[1]).slice(0, 2); o[6] = +e[0][0]; o[7] = +(e[1] || e[0])[0]; o[8] = e[1] ? e[0][1] / (e[0][1] + e[1][1]) : 1; } out.push(o); } }
    out.push(rings[n - 1]); return out;
  }
  // 단면을 이어 붙인 매끈한 덩어리. rings: [x, y, z, rx, rz, 색?, 뼈A, 뼈B, 비율A]
  loft(color, rings, seg = 12, cap = true) {
    if (this.lo) seg = Math.max(5, Math.ceil(seg * .42));
    if (this.round && cap && rings.length > 1) { const end = (a, c) => { const r = Math.min(a[3], a[4]), l = Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]) || 1; if (r < .009 || Math.max(a[3], a[4]) > .1) return null; const o = [...a]; for (let i = 0; i < 3; i++) o[i] += (a[i] - c[i]) / l * r * .3; o[3] *= .68; o[4] *= .68; return o; }, h = end(rings[0], rings[1]), t = end(rings[rings.length - 1], rings[rings.length - 2]); rings = [...(h ? [h] : []), ...rings, ...(t ? [t] : [])]; }
    // 가까이서 볼 사람: 고리 사이를 부드럽게 채우고, 천에는 주름을, 머리카락에는 결을 넣음
    const org = this.org && !this.lo ? this.org(color) : null; if (org) { rings = this.fill(rings, org.step || .028); seg = Math.max(seg, org.seg || 26); }
    let pd = null, pq = null, sg = 1; const R = rings.map((r, k) => {
      const a = rings[Math.max(0, k - 1)], b = rings[Math.min(rings.length - 1, k + 1)], d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); if (!pd) { sg = d.y < 0 ? -1 : 1; } d.multiplyScalar(sg);
      // 앞 고리의 방향을 이어받아 꺾이는 곳에서 비틀리지 않게 함
      const q = pd ? new THREE.Quaternion().setFromUnitVectors(pd, d).multiply(pq) : new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); pd = d; pq = q; C.set(this.pal?.[r[5] || color] || r[5] || color); if (r.mix) { const a = C.set(r.mix[0] || color).toArray(), b = C.set(r.mix[1] || color).toArray(); C.setRGB(...a.map((q, i) => q + (b[i] - q) * r.mix[2])); } const col = [C.r, C.g, C.b];
      return { col, w: r[6] === undefined ? [this.bone, this.bone, 1] : [r[6], r[7], r[8]], v: Array.from({ length: seg }, (_, i) => { const t = i / seg * Math.PI * 2; const f = org?.f ? org.f(r, t, k / (rings.length - 1)) : 0; return new THREE.Vector3(Math.cos(t) * (r[3] + f), 0, Math.sin(t) * (r[4] + f)).applyQuaternion(q).add(new THREE.Vector3(r[0], r[1], r[2])); }) };
    });
    const nr = R.map((r, k) => r.v.map((p, i) => { const a = R[Math.max(0, k - 1)].v[i], b = R[Math.min(R.length - 1, k + 1)].v[i], c = r.v[(i + seg - 1) % seg], d = r.v[(i + 1) % seg]; const n = b.clone().sub(a).cross(d.clone().sub(c)); const ctr = new THREE.Vector3(rings[k][0], rings[k][1], rings[k][2]); if (n.dot(p.clone().sub(ctr)) < 0) n.negate(); return n.lengthSq() > 1e-12 ? n.normalize() : p.clone().sub(ctr).normalize(); }));
    const flip = rings[rings.length - 1][1] < rings[0][1] || (rings[rings.length - 1][1] === rings[0][1]);
    const put = (k, i) => { const p = R[k].v[i], n = nr[k][i]; this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(...R[k].col); this.w.push(...R[k].w); this.e.push(this.det || 0); };
    const tri = (a, b, c) => { // 바깥을 향하도록 방향 맞춤
      const A = R[a[0]].v[a[1]], B = R[b[0]].v[b[1]], D = R[c[0]].v[c[1]], n = B.clone().sub(A).cross(D.clone().sub(A)), m = nr[a[0]][a[1]].clone().add(nr[b[0]][b[1]]).add(nr[c[0]][c[1]]); const o = n.dot(m) < 0 ? [a, c, b] : [a, b, c]; for (const [k, i] of o) put(k, i); };
    for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; tri([k, i], [k + 1, i], [k + 1, j]); tri([k, i], [k + 1, j], [k, j]); }
    if (cap) for (const k of [0, R.length - 1]) { const o = R[k === 0 ? 0 : k], n = new THREE.Vector3(rings[k][0], rings[k][1], rings[k][2]).sub(new THREE.Vector3(...rings[k === 0 ? 1 : k - 1].slice(0, 3))).normalize(); for (let i = 1; i < seg - 1; i++) { const t = [o.v[0], o.v[i], o.v[i + 1]], f = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])).dot(n) < 0; if (f) t.reverse(); for (const p of t) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(...o.col); this.w.push(...o.w); this.e.push(this.det || 0); } } }
    return this;
  }
  // 옆모습(z, y, 모서리 둥글기)을 폭 w로 밀어내고 가장자리를 깎음. 총과 장비의 기본 덩어리
  prof(color, w, pts, o = {}) {
    const path = (P, T) => { const n = P.length, L = (i) => P[(i + n) % n], cut = (i, j) => { const a = L(i), c = L(j), d = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, r = Math.min(a[2] || 0, d * .48); return [a[0] + (c[0] - a[0]) / d * r, a[1] + (c[1] - a[1]) / d * r]; }; T.moveTo(...cut(0, 1)); for (let i = 1; i <= n; i++) { const a = L(i); if (a[2]) { T.lineTo(...cut(i, i - 1)); T.quadraticCurveTo(a[0], a[1], ...cut(i, i + 1)); } else T.lineTo(a[0], a[1]); } return T; };
    const bv = Math.min(o.bv ?? .003, w * .45), s = path(pts, new THREE.Shape()); for (const h of o.holes || []) s.holes.push(path(h, new THREE.Path()));
    const g = new THREE.ExtrudeGeometry(s, { depth: this.lo ? w : w - bv * 2, bevelEnabled: bv > 0 && !this.lo, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: this.lo ? 1 : o.seg || (bv > .005 ? 3 : 1), curveSegments: this.lo ? 2 : o.curve || 4 }), q = g.index ? g.toNonIndexed() : g; q.translate(0, 0, -(this.lo ? w : w - bv * 2) / 2).rotateY(-Math.PI / 2);
    const p = q.attributes.position, N = q.attributes.normal, n = p.count, E = new Float32Array(n), acc = new Map(), K = (i) => p.getX(i).toFixed(4) + p.getY(i).toFixed(4) + p.getZ(i).toFixed(4), F = []; for (let i = 0; i < n; i++) { const v = [N.getX(i), N.getY(i), N.getZ(i)], k = K(i); F.push(v); if (!acc.has(k)) acc.set(k, []); acc.get(k).push(v); const ax = Math.abs(v[0]); E[i] = ax > .15 && ax < .93 ? 1 : 0; }
    const lim = o.smooth ?? .72; for (let i = 0; i < n; i++) { const v = F[i]; let x = 0, y = 0, z = 0; for (const u of acc.get(K(i))) if (u[0] * v[0] + u[1] * v[1] + u[2] * v[2] > lim) { x += u[0]; y += u[1]; z += u[2]; } const l = Math.hypot(x, y, z) || 1; N.setXYZ(i, x / l, y / l, z / l); }
    q.setAttribute('edge', new THREE.BufferAttribute(E, 1)); if (o.turn !== undefined) { q.rotateY(H2); return this.add(q, color, o.x || 0, o.y || 0, o.turn); } return this.add(q, color, o.x || 0, o.y || 0, o.z || 0, 0, 0, o.rz || 0);
  }
  tri(color, a, b, c) { C.set(this.pal?.[color] || color); const n = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).cross(new THREE.Vector3(...c).sub(new THREE.Vector3(...a))).normalize(); for (const p of [a, b, c]) { this.p.push(...p); this.n.push(n.x, n.y, n.z); this.c.push(C.r, C.g, C.b); this.w.push(this.bone, this.bone, 1); this.e.push(this.det || 0); } return this; }
  quad(color, a, b, c, d) { return this.tri(color, a, b, c).tri(color, a, c, d); }
  // 재질: mats(색 문자열이 아니라 선형 색 -> [금속, 거칠기])로 꼭짓점마다 금속성과 거칠기를 넣고, 모서리는 닳아 밝게, 틈은 어둡게
  finish(cell, near, rule) {
    const n = this.p.length / 3, mr = new Float32Array(n * 2), P = this.p, N = this.n, occ = new Set(), K = (x, y, z) => (Math.round(x / cell) + 512) * 1048576 + (Math.round(y / cell) + 512) * 1024 + Math.round(z / cell) + 512;
    for (let t = 0; t < n; t += 3) { const a = t * 3, L = Math.max(Math.hypot(P[a] - P[a + 3], P[a + 1] - P[a + 4], P[a + 2] - P[a + 5]), Math.hypot(P[a] - P[a + 6], P[a + 1] - P[a + 7], P[a + 2] - P[a + 8]), Math.hypot(P[a + 3] - P[a + 6], P[a + 4] - P[a + 7], P[a + 5] - P[a + 8])), k = Math.min(24, Math.ceil(L / cell)); for (let i = 0; i <= k; i++) for (let j = 0; j <= k - i; j++) { const u = i / k, v = j / k, w = 1 - u - v; occ.add(K(P[a] * w + P[a + 3] * u + P[a + 6] * v, P[a + 1] * w + P[a + 4] * u + P[a + 7] * v, P[a + 2] * w + P[a + 5] * u + P[a + 8] * v)); } }
    const D = Array.from({ length: 16 }, (_, i) => { const y = 1 - (i + .5) / 8, r = Math.sqrt(1 - y * y), q = i * 2.39996; return [Math.cos(q) * r, y, Math.sin(q) * r]; }), memo = new Map();
    for (let i = 0; i < n; i++) {
      const c = i * 3, x = P[c], y = P[c + 1], z = P[c + 2], nx = N[c], ny = N[c + 1], nz = N[c + 2], key = K(x, y, z) + ':' + Math.round(nx * 3) + Math.round(ny * 3) + Math.round(nz * 3); let ao = memo.get(key);
      if (ao === undefined) { let s = 0, w = 0; for (const d of D) { const q = d[0] * nx + d[1] * ny + d[2] * nz; if (q < .2) continue; w += q; let hit = 0; for (let k = 2.3; k <= near; k += 1) if (occ.has(K(x + nx * cell * 1.2 + d[0] * cell * k, y + ny * cell * 1.2 + d[1] * cell * k, z + nz * cell * 1.2 + d[2] * cell * k))) { hit = 1 - k / (near * 1.3); break; } s += hit * q; } ao = 1 - .85 * s / (w || 1); memo.set(key, ao); }
      const face = this.e[i] < 0; if (face) this.e[i] = 0; const [m, rg, wear] = face ? [0, .5, 0] : rule(this.c[c], this.c[c + 1], this.c[c + 2]); mr[i * 2] = m; mr[i * 2 + 1] = rg - this.e[i] * .12; const l = (m === 0 && rg === .5 ? ao * .22 + .78 : ao) * (1 + this.e[i] * wear); for (let k = 0; k < 3; k++) this.c[c + k] = this.c[c + k] * l + this.e[i] * wear * .02;
    }
    this.mr = mr; return this;
  }
  geo(skin) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.mr) g.setAttribute('mr', new THREE.BufferAttribute(this.mr, 2));
    if (skin) { const n = this.w.length / 3, I = new Uint16Array(n * 4), W = new Float32Array(n * 4); for (let i = 0; i < n; i++) { I[i * 4] = this.w[i * 3]; I[i * 4 + 1] = this.w[i * 3 + 1]; W[i * 4] = this.w[i * 3 + 2]; W[i * 4 + 1] = 1 - this.w[i * 3 + 2]; } g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); }
    return g;
  }
}
