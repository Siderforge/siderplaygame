// 색이 입혀진 조각을 모아 메시 하나로 합치는 도구
import * as THREE from '../lib/three.module.js';
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), N3 = new THREE.Matrix3(), C = new THREE.Color();

// 모서리를 깎은 상자
function chamferBox(w, h, d) {
  const c = Math.min(.012, Math.min(w, h, d) * .28), x = w / 2, y = h / 2, z = d / 2, P = [], N = [];
  const face = (pts) => { const a = new THREE.Vector3(...pts[0]), n = new THREE.Vector3(...pts[1]).sub(a).cross(new THREE.Vector3(...pts[2]).sub(a)).normalize(), mid = pts.reduce((s, p) => s.add(new THREE.Vector3(...p)), new THREE.Vector3()); if (n.dot(mid) < 0) { pts.reverse(); n.negate(); } for (let i = 1; i < pts.length - 1; i++) for (const p of [pts[0], pts[i], pts[i + 1]]) { P.push(...p); N.push(n.x, n.y, n.z); } };
  for (const s of [1, -1]) {
    face([[s * x, y - c, z - c], [s * x, -y + c, z - c], [s * x, -y + c, -z + c], [s * x, y - c, -z + c]]);
    face([[x - c, s * y, z - c], [-x + c, s * y, z - c], [-x + c, s * y, -z + c], [x - c, s * y, -z + c]]);
    face([[x - c, y - c, s * z], [-x + c, y - c, s * z], [-x + c, -y + c, s * z], [x - c, -y + c, s * z]]);
    for (const t of [1, -1]) {
      face([[s * x, t * (y - c), z - c], [s * x, t * (y - c), -z + c], [s * (x - c), t * y, -z + c], [s * (x - c), t * y, z - c]]);
      face([[s * x, y - c, t * (z - c)], [s * x, -y + c, t * (z - c)], [s * (x - c), -y + c, t * z], [s * (x - c), y - c, t * z]]);
      face([[x - c, s * y, t * (z - c)], [-x + c, s * y, t * (z - c)], [-x + c, s * (y - c), t * z], [x - c, s * (y - c), t * z]]);
      for (const u of [1, -1]) face([[s * x, t * (y - c), u * (z - c)], [s * (x - c), t * y, u * (z - c)], [s * (x - c), t * (y - c), u * z]]);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g;
}
export class Build {
  constructor(fine) { this.p = []; this.n = []; this.c = []; this.w = []; this.fine = fine; this.bone = 0; }
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal; C.set(this.pal?.[color] || color); const r = C.r, gg = C.g, bb = C.b;
    M4.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz)); N3.getNormalMatrix(M4);
    for (let i = 0; i < P.count; i++) {
      V.fromBufferAttribute(P, i).applyMatrix4(M4); this.p.push(V.x, V.y, V.z);
      V.fromBufferAttribute(N, i).applyMatrix3(N3).normalize(); this.n.push(V.x, V.y, V.z); this.c.push(r, gg, bb); this.w.push(this.bone, this.bone, 1);
    }
    return this;
  }
  box(color, w, h, d, x, y, z, rx, ry, rz) { return this.add(this.fine ? chamferBox(w, h, d) : new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
  cyl(color, r1, r2, h, x, y, z, rx, ry, rz, seg = 10) { return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), color, x, y, z, rx, ry, rz); }
  ball(color, r, x, y, z, sx = 1, sy = 1, sz = 1, seg = 14) { return this.add(new THREE.SphereGeometry(r, seg, Math.max(6, seg * .7 | 0)), color, x, y, z, 0, 0, 0, sx, sy, sz); }
  // 단면을 이어 붙인 매끈한 덩어리. rings: [x, y, z, rx, rz, 색?, 뼈A, 뼈B, 비율A]
  loft(color, rings, seg = 12, cap = true) {
    const R = rings.map((r, k) => {
      const a = rings[Math.max(0, k - 1)], b = rings[Math.min(rings.length - 1, k + 1)], d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); if (d.y < 0) d.negate();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); C.set(this.pal?.[r[5] || color] || r[5] || color); const col = [C.r, C.g, C.b];
      return { col, w: r[6] === undefined ? [this.bone, this.bone, 1] : [r[6], r[7], r[8]], v: Array.from({ length: seg }, (_, i) => { const t = i / seg * Math.PI * 2; return new THREE.Vector3(Math.cos(t) * r[3], 0, Math.sin(t) * r[4]).applyQuaternion(q).add(new THREE.Vector3(r[0], r[1], r[2])); }) };
    });
    const nr = R.map((r, k) => r.v.map((p, i) => { const a = R[Math.max(0, k - 1)].v[i], b = R[Math.min(R.length - 1, k + 1)].v[i], c = r.v[(i + seg - 1) % seg], d = r.v[(i + 1) % seg]; const n = b.clone().sub(a).cross(d.clone().sub(c)); const ctr = new THREE.Vector3(rings[k][0], rings[k][1], rings[k][2]); if (n.dot(p.clone().sub(ctr)) < 0) n.negate(); return n.lengthSq() > 1e-12 ? n.normalize() : p.clone().sub(ctr).normalize(); }));
    const flip = rings[rings.length - 1][1] < rings[0][1] || (rings[rings.length - 1][1] === rings[0][1]);
    const put = (k, i) => { const p = R[k].v[i], n = nr[k][i]; this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(...R[k].col); this.w.push(...R[k].w); };
    const tri = (a, b, c) => { // 바깥을 향하도록 방향 맞춤
      const A = R[a[0]].v[a[1]], B = R[b[0]].v[b[1]], D = R[c[0]].v[c[1]], n = B.clone().sub(A).cross(D.clone().sub(A)), m = nr[a[0]][a[1]].clone().add(nr[b[0]][b[1]]).add(nr[c[0]][c[1]]); const o = n.dot(m) < 0 ? [a, c, b] : [a, b, c]; for (const [k, i] of o) put(k, i); };
    for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; tri([k, i], [k + 1, i], [k + 1, j]); tri([k, i], [k + 1, j], [k, j]); }
    if (cap) for (const k of [0, R.length - 1]) { const o = R[k === 0 ? 0 : k], n = new THREE.Vector3(rings[k][0], rings[k][1], rings[k][2]).sub(new THREE.Vector3(...rings[k === 0 ? 1 : k - 1].slice(0, 3))).normalize(); for (let i = 1; i < seg - 1; i++) { const t = [o.v[0], o.v[i], o.v[i + 1]], f = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])).dot(n) < 0; if (f) t.reverse(); for (const p of t) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(...o.col); this.w.push(...o.w); } } }
    return this;
  }
  tri(color, a, b, c) { C.set(this.pal?.[color] || color); const n = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).cross(new THREE.Vector3(...c).sub(new THREE.Vector3(...a))).normalize(); for (const p of [a, b, c]) { this.p.push(...p); this.n.push(n.x, n.y, n.z); this.c.push(C.r, C.g, C.b); this.w.push(this.bone, this.bone, 1); } return this; }
  quad(color, a, b, c, d) { return this.tri(color, a, b, c).tri(color, a, c, d); }
  geo(skin) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (skin) { const n = this.w.length / 3, I = new Uint16Array(n * 4), W = new Float32Array(n * 4); for (let i = 0; i < n; i++) { I[i * 4] = this.w[i * 3]; I[i * 4 + 1] = this.w[i * 3 + 1]; W[i * 4] = this.w[i * 3 + 2]; W[i * 4 + 1] = 1 - this.w[i * 3 + 2]; } g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); }
    return g;
  }
}
