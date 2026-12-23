// 맵 "소금나루"의 면 나누기, 빛 지도 배치, 장식. 빛을 굽는 도구(tools/bake.mjs)와 게임이 함께 씁니다.
import * as THREE from '../lib/three.module.js';
import * as map from './map.js';
import { Build } from './build.js';
const { W, D, H, M, MAT, TINT } = map, at = (i, j) => j * W + i, PI = Math.PI, H2 = PI / 2;
export const LM = { w: 2048, h: 1024, top: 14, side: 12, range: 3.2 };
export const SUN = (() => { const v = [-42, 50, 34], l = Math.hypot(...v); return v.map((q) => q / l); })();
export const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const TINTS = ['#f6ecdc', '#eda678', '#8c9cc9'];
const hh = (i, j) => (i < 0 || j < 0 || i >= W || j >= D ? 5 : H[at(i, j)]), mm = (i, j) => (i < 0 || j < 0 || i >= W || j >= D ? MAT.wall : M[at(i, j)]);
const kindOf = (m) => ['floor', 'wall', 'wood', 'stone', 'wood'][m];
function colorOf(i, j) {
  const k = at(i, j), m = M[k], h = H[k]; if (m === MAT.wall) return TINTS[TINT[k]]; if (m === MAT.crate) return '#e2a873'; if (m === MAT.boat) return '#6fb3bf'; if (m === MAT.stone) return '#e6dfd8';
  if (h < -.2) return '#9db1b1'; if (h > .2) return '#f7f1e6'; if (i > 28 && i < 43 && j > 23 && j < 40) return '#dcc3a6'; return '#e6d5bb';
}
// 면 목록: o(원점) u v(축) n(법선) 칸 크기, 빛 지도 안의 자리 px
export function faces() {
  const out = []; let sx = W * LM.top + 6, sy = 0, sh = 0;
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    if (M[at(i, j)] === MAT.wall) continue; let e = i + 1; const c = colorOf(i, j), h = H[at(i, j)], m = M[at(i, j)]; while (e < W && M[at(e, j)] === m && H[at(e, j)] === h && colorOf(e, j) === c && e - i < 8) e++;
    out.push({ top: true, kind: kindOf(m), c, o: [i, h, j], u: [e - i, 0, 0], v: [0, 0, 1], n: [0, 1, 0], px: [i * LM.top, j * LM.top, (e - i) * LM.top, LM.top] }); i = e - 1;
  }
  const S = [];
  for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const outer = a ? W : D, inner = a ? D : W, get = (o, n) => { const i = a ? o : n, j = a ? n : o, h = hh(i, j), l = hh(i + a, j + b); return l < h && i + a >= 0 && j + b >= 0 && i + a < W && j + b < D ? [h, l, mm(i, j), colorOf(i, j)].join() : null; };
    for (let o = 0; o < outer; o++) for (let n = 0; n < inner; n++) { const k = get(o, n); if (!k) continue; let e = n + 1; while (e < inner && get(o, e) === k && e - n < 40) e++; const [h, l, m, c] = k.split(','), f = o + (a + b > 0 ? 1 : 0), len = e - n, rev = a ? a > 0 : b < 0;
      const o3 = a ? [f, +l, rev ? e : n] : [rev ? e : n, +l, f], u = a ? [0, 0, rev ? -len : len] : [rev ? -len : len, 0, 0]; S.push({ kind: +m === MAT.floor ? 'stone' : kindOf(+m), c: +m === MAT.floor ? '#e9e0d0' : c, o: o3, u, v: [0, h - l, 0], n: [a, 0, b], len, hgt: h - l, run: { a, b, o, s: n, e, h: +h, l: +l, wall: +m === MAT.wall, t: TINT[a ? at(o, n) : at(n, o)] } }); n = e - 1; }
  }
  S.sort((p, q) => q.hgt - p.hgt);
  for (const f of S) { const w = Math.ceil(f.len * LM.side), h = Math.max(2, Math.ceil(f.hgt * LM.side)); if (sx + w + 4 > LM.w) { sx = W * LM.top + 6; sy += sh + 4; sh = 0; } f.px = [sx + 2, sy + 2, w, h]; sx += w + 4; sh = Math.max(sh, h); out.push(f); }
  if (sy + sh > LM.h) throw Error('빛 지도가 모자람 ' + (sy + sh)); return out;
}
export function worldGeo(list) {
  const o = {}; const c = new THREE.Color();
  for (const f of list) {
    const g = (o[f.kind] ||= { p: [], n: [], u: [], l: [], c: [] }), T = f.kind === 'floor' ? .25 : f.kind === 'wall' ? .2 : .5, P = [[0, 0], [1, 0], [1, 1], [0, 1]]; c.set(f.c);
    const order = f.top ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
    for (const k of order) { const [s, t] = P[k], p = [0, 1, 2].map((q) => f.o[q] + f.u[q] * s + f.v[q] * t); g.p.push(...p); g.n.push(...f.n); g.c.push(c.r, c.g, c.b); if (f.top) g.u.push(p[0] * T, p[2] * T); else g.u.push((f.n[0] ? p[2] : p[0]) * T, p[1] * T); const [x, y, w, h] = f.px, e = f.top ? 0 : .5; g.l.push((x + e + s * (w - 2 * e)) / LM.w, 1 - (y + (f.top ? t * h : h - e - t * (h - 2 * e))) / LM.h); }
  }
  return Object.fromEntries(Object.entries(o).map(([k, g]) => { const b = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', g.p, 3], ['normal', g.n, 3], ['uv', g.u, 2], ['uv1', g.l, 2], ['color', g.c, 3]]) b.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); return [k, b]; }));
}
// 장식. 뼈 번호 9는 스스로 빛나는 조각이라는 표시. occ: 그림자를 드리우는 상자들 [최소, 최대], lamps: 등불 위치
export function decor(list) {
  const b = new Build(), occ = [], lamps = [], blk = (x, y, z, w, h, d) => occ.push([x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2]), RED = '#a5472c', DK = '#5b3a2a', IR = '#3a3d49';
  for (const f of list) {
    const r = f.run; if (!r?.wall || r.l > 3.5) continue; const F = r.o + (r.a + r.b > 0 ? 1 : 0), sg = r.a + r.b, len = r.e - r.s, mid = (r.s + r.e) / 2;
    const P = (along, y, off) => (r.a ? [F + sg * off, y, along] : [along, y, F + sg * off]), put = (c, w, h, d, y, off, al = mid) => (r.a ? b.box(c, d, h, w, ...P(al, y, off)) : b.box(c, w, h, d, ...P(al, y, off)));
    const roof = ['#4a5575', '#5d4450', '#3b4666'][r.t], tilt = .32, ry = r.a ? (sg > 0 ? H2 : -H2) : sg > 0 ? 0 : PI;
    // 기와 처마
    put(roof, len + .7, .1, .9, r.h + .1, .2); put(DK, len + .3, .16, .14, r.h - .1, .1); put('#7d5138', len + .5, .1, .1, r.h - .02, .55); { const p = P(mid, r.h, .3); r.a ? blk(...p, .9, .25, len + .7) : blk(...p, len + .7, .25, .9); }
    const tile = new THREE.CylinderGeometry(.1, .11, 1.02, 5, 1, true, -H2, PI).rotateX(H2).rotateX(tilt).translate(0, .2, .2), end = new THREE.CircleGeometry(.1, 6).rotateX(tilt * .5).translate(0, .06, .69);
    for (let k = .15; k < len; k += .36) { const p = P(r.s + k, r.h, 0); b.add(tile, hash(k + r.o) < .5 ? roof : ['#556187', '#6a4e5c', '#465277'][r.t], ...p, 0, ry); b.add(end, '#8a93b5', ...p, 0, ry); } for (let k = .4; k < len; k += .8) put('#8a5a3e', .1, .12, .5, r.h - .1, .3, r.s + k);
    // 걸레받이와 기둥
    put(['#b09c80', '#96543d', '#4e5c87'][r.t], len, .36, .05, r.l + .18, .02); put(['#c9b597', '#ab664c', '#6272a3'][r.t], len, .05, .08, r.l + .38, .03);
    if (r.h > 4.9 && r.l < .6) for (let k = 0; k <= len; k += Math.max(2.5, len / Math.max(1, Math.round(len / 4.6)))) put(DK, .17, r.h - r.l - .1, .09, (r.h + r.l) / 2 - .05, .03, Math.min(r.e - .09, Math.max(r.s + .09, r.s + k)));
    if (len >= 4 && r.h > 4.9 && r.l < .6) put(DK, len, .12, .07, 2.55 + r.l, .02);
    if (len >= 4 && r.l < .6) for (let k = 2.1; k < len - 1; k += 3.4) {
      const v = hash(r.o * 91 + r.s * 7 + k * 3.3 + r.a * 5), x = r.s + k;
      if (v < .55 && r.h > 4.9) { const lit = v < .3, y = 3.45; put(DK, 1.24, 1.2, .12, y, .02, x); b.bone = lit ? 9 : 0; put(lit ? '#ffd58c' : '#55607f', 1.04, 1, .14, y, .02, x); b.bone = 0; for (let q = -2; q <= 2; q++) put('#6e4732', .035, 1, .17, y, .02, x + q * .2); for (const q of [-.25, 0, .25]) put('#6e4732', 1.04, .035, .17, y + q, .02, x); put('#7d5138', 1.4, .07, .24, y - .64, .05, x); if (v < .2) { put(['#d9652b', '#2f8f9d', '#ede3cf'][Math.floor(v * 15)], 1.5, .05, .75, y + .78, .36, x); const p = P(x, y + .78, .36); r.a ? blk(...p, .75, .05, 1.5) : blk(...p, 1.5, .05, .75); } }
      else if (v > .74) { const y = r.l + 1.1; put(DK, 1.4, 2.3, .1, y + .02, .02, x); put('#8f5f41', 1.16, 2.1, .13, y - .03, .02, x); for (const q of [-.39, -.13, .13, .39]) put('#6a432e', .02, 2.1, .15, y - .03, .02, x + q); for (const q of [-.65, .55]) put(IR, 1.16, .07, .16, y + q, .02, x); { const p = P(x + .4, y - .05, .12); b.add(new THREE.TorusGeometry(.06, .014, 5, 10), '#d3a146', ...p, 0, ry); } }
      else if (v > .62) { for (let q = 0; q < 3; q++) { const p = P(x + q * .34 - .34, 1.9 + r.l + (q % 2) * .16, .13); b.ball(['#e2552c', '#f3ead8', '#2f8f9d'][q], .15, ...p, 1, 1.15, 1, 9); b.cyl(IR, .012, .012, .5, p[0], p[1] + .3, p[2], 0, 0, 0, 4); } put(DK, 1.2, .06, .06, 2.45 + r.l, .06, x); }
    }
    if (len >= 3 && r.h > 4.9 && hash(r.o + r.s * 3.1) > .4) { const p = P(r.s + .9, 2.95 + r.l, .5); lamps.push(p); b.cyl(IR, .012, .012, .3, p[0], p[1] + .37, p[2], 0, 0, 0, 4); put(IR, .05, .05, .62, 3.45 + r.l, .26, r.s + .9); b.bone = 9; b.loft('#ffb75a', [[p[0], p[1] - .2, p[2], .08, .08, '#ff9a3c'], [p[0], p[1] - .12, p[2], .15, .15], [p[0], p[1] + .02, p[2], .18, .18, '#ffd993'], [p[0], p[1] + .15, p[2], .14, .14], [p[0], p[1] + .22, p[2], .08, .08, '#ff9a3c']], 9); b.bone = 0; b.cyl(IR, .09, .09, .04, p[0], p[1] + .23, p[2]); b.cyl(IR, .08, .08, .04, p[0], p[1] - .21, p[2]); b.cyl('#d9652b', .015, .03, .18, p[0], p[1] - .32, p[2], 0, 0, 0, 5); }
    // 벽 밑 옹기와 갈대
    if (len >= 5 && r.l < .6) for (let k = .5; k < len - .3; k += 1.7) { const v = hash(r.o * 13 + r.s + k * 7.7); if (v > .3) continue; const s = .6 + v * 1.6, p = P(r.s + k, r.l, .24 * s + .05); if (v < .2) jar(b, p[0], p[1], p[2], s, v); else for (let q = 0; q < 9; q++) { const a = q * 2.4, h = .5 + hash(q + k) * .6; b.add(new THREE.ConeGeometry(.025, h, 3), hash(q * k) < .5 ? '#a5a45a' : '#c9b06a', p[0] + Math.cos(a) * .1, p[1] + h / 2, p[2] + Math.sin(a) * .1, Math.sin(a) * .28, 0, -Math.cos(a) * .28); } }
  }
  function jar(q, x, y, z, s, v) { const c = v < .1 ? '#7c4430' : '#8f5a3c', d = '#5a2f22'; q.loft(c, [[x, y, z, .13 * s, .13 * s, d], [x, y + .12 * s, z, .2 * s, .2 * s], [x, y + .3 * s, z, .25 * s, .25 * s], [x, y + .33 * s, z, .255 * s, .255 * s, '#a87450'], [x, y + .48 * s, z, .2 * s, .2 * s], [x, y + .55 * s, z, .14 * s, .14 * s, d], [x, y + .6 * s, z, .17 * s, .17 * s, d]], 10); q.loft(d, [[x, y + .6 * s, z, .19 * s, .19 * s], [x, y + .67 * s, z, .06 * s, .06 * s]], 10); }
  // 만국기
  const flags = (x0, z0, x1, z1, y, cols) => { const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / .5), ay = Math.atan2(-(z1 - z0), x1 - x0), sag = (t) => Math.sin(t * PI) * .8; for (let i = 0; i < n; i++) { const t = (i + .5) / n, px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t, py = y - sag(t), dx = Math.cos(ay) * .17, dz = -Math.sin(ay) * .17, sw = (hash(i + x0) - .5) * .16; for (const s of [1, -1]) b.tri(cols[i % cols.length], [px - dx * s, py, pz - dz * s], [px + sw * dz * 4, py - .44, pz + sw * dx * 4], [px + dx * s, py, pz + dz * s]); b.box('#4a3b33', .52, .014, .014, px, py, pz, 0, ay); } };
  const F = ['#f26a2e', '#f7f2e6', '#3f52a0', '#e8b83c', '#2f9aa8']; flags(29, 26, 43, 38, 5.8, F); flags(29, 38, 43, 27, 6, F); flags(6, 30, 11, 33, 5, F); flags(56, 41, 66, 46, 5.4, F); flags(6, 47, 17, 50, 5.4, F); flags(28, 5, 44, 9, 5.6, F); flags(27, 53, 45, 56, 5.4, F); flags(5, 21, 24, 22, 5.9, F); flags(48, 22, 67, 21, 5.8, F);
  // 차양: 가운데가 처진 천
  const sail = (x, z, w, d, y, c, c2) => { const nx = 10, nz = 5, P = (i, j) => { const s = i / nx, t = j / nz; return [x - w / 2 + w * s, y - Math.sin(s * PI) * .28 * Math.sin(t * PI) + (t - .5) * .25, z - d / 2 + d * t]; }; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const q = i % 2 ? c : c2, a = P(i, j), e = P(i + 1, j), f = P(i + 1, j + 1), g = P(i, j + 1); b.quad(q, a, g, f, e); b.quad(q, a, e, f, g); } for (const t of [0, 1]) b.cyl(DK, .045, .045, w + .4, x, y + (t - .5) * .25, z + (t - .5) * d, 0, 0, H2, 6); blk(x, y - .1, z, w, .08, d); };
  sail(8.5, 34, 5.4, 2.8, 4.5, '#d9652b', '#f3e8d2'); sail(59.5, 27, 5.4, 3, 4.7, '#f3e8d2', '#c9b48a'); sail(36.5, 18, 5.4, 2.8, 4.7, '#d9652b', '#f3e8d2'); sail(20.5, 29, 5.4, 2.4, 4.5, '#2f8f9d', '#e4efe9'); sail(51.5, 29, 5.4, 2.6, 4.5, '#e3b23c', '#f3e8d2'); sail(63, 53.5, 5, 3.5, 4.5, '#2f8f9d', '#e4efe9');
  // 배: 판재 난간, 뱃머리, 돛
  { const x = 56.5, z = 16; for (const [w, h, d, y, c] of [[3.24, .13, 6.24, .7, '#f0e6d2'], [3.3, .1, 6.3, .38, '#c4552d'], [3.26, .08, 6.26, 0, '#e9dfc9'], [3.22, .3, 6.22, -.85, '#3e6d79']]) b.box(c, w, h, d, x, y, z); for (const s of [-1, 1]) { b.quad('#5c94a0', [x - 1.6, -1, z + s * 3.02], [x + 1.6, -1, z + s * 3.02], [x + 1.6, .7, z + s * 3.02], [x - 1.6, .7, z + s * 3.02]); for (let k = -1; k <= 1; k++) b.box(DK, .1, .34, .1, x + s * 1.5, .92, z + k * 2.4); b.box(DK, .08, .08, 5.6, x + s * 1.5, 1.08, z); }
    b.cyl('#7d5138', .08, .13, 7, x, 4, z - .6, 0, 0, 0, 8); b.box('#7d5138', 3.8, .09, .09, x, 6.2, z - .6); b.box('#7d5138', 3.6, .09, .09, x, 3.5, z - .55); for (let i = 0; i < 8; i++) for (const s of [0, 1]) { const u = (k) => x - 1.7 + 3.4 * k / 8, w = (k) => z - .5 + Math.sin(k / 8 * PI) * .35, c = i % 3 === 1 ? '#f26a2e' : '#f3e8d2', q = [[u(i), 3.55, w(i)], [u(i + 1), 3.55, w(i + 1)], [u(i + 1), 6.15, w(i + 1) - .1], [u(i), 6.15, w(i) - .1]]; s ? b.quad(c, ...q) : b.quad(c, ...[...q].reverse()); } blk(x, 4.8, z - .4, 3.4, 2.6, .15); jar(b, x - 1, .77, z + 2.1, 1, .05); }
  // 상자 틀, 돌담 덮개, 위에 쌓인 소금
  for (const [x, z, w, d, h, m] of map.PROPS) {
    let y0 = 9; for (let j = z - 1; j <= z + d; j++) for (let i = x - 1; i <= x + w; i++) if (M[at(i, j)] === MAT.floor) y0 = Math.min(y0, H[at(i, j)]); const cx = x + w / 2, cz = z + d / 2, hg = h - y0, my = (h + y0) / 2, t = .1;
    if (m === 'crate') { for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('#8a5a3a', t, hg, t, cx + sx * (w / 2 - .04), my, cz + sz * (d / 2 - .04)); for (const y of [y0 + .06, h - .05]) { for (const s of [-1, 1]) { b.box('#9a6644', w, t, t, cx, y, cz + s * (d / 2 - .03)); b.box('#9a6644', t, t, d, cx + s * (w / 2 - .03), y, cz); } } for (const s of [-1, 1]) { b.box('#8a5a3a', Math.hypot(w, hg) - .2, .09, .04, cx, my, cz + s * (d / 2 + .01), 0, 0, Math.atan2(hg, w) * s); b.box('#8a5a3a', .04, .09, Math.hypot(d, hg) - .2, cx + s * (w / 2 + .01), my, cz, Math.atan2(hg, d) * s, 0, 0); } if (hash(x + z) > .45 && w > 1 && d > 1) { b.loft('#ffffff', [[cx, h, cz, .8, .8, '#e9e4dc'], [cx, h + .25, cz, .5, .5], [cx, h + .46, cz, .16, .16], [cx, h + .52, cz, .04, .04]], 12); b.box('#8a5a3a', .06, .05, 1.1, cx + .5, h + .18, cz + .3, .3, .5); } }
    if (m === 'stone') { b.box('#cfc7bd', w + .1, .12, d + .1, cx, h - .04, cz); }
  }
  // 밧줄 타래
  for (const [x, z, y] of [[52.2, 21.6, 0], [31.5, 36.4, 0], [16.2, 50, 0], [44.6, 13.3, 0], [23, 14.6, 0], [64.8, 43, 0]]) for (let i = 0; i < 3; i++) b.add(new THREE.TorusGeometry(.26 - i * .03, .045, 5, 14), i % 2 ? '#c2a878' : '#d6bd8c', x, y + .05 + i * .08, z, H2);
  // 북쪽 등대
  b.loft('#f7f1e6', [[36, -3, -16, 4.4, 4.4, '#d9cbb8'], [36, 3, -16, 3.95, 3.95], [36, 3.01, -16, 3.95, 3.95, '#f26a2e'], [36, 7, -16, 3.65, 3.65, '#f26a2e'], [36, 7.01, -16, 3.65, 3.65], [36, 13, -16, 3.25, 3.25], [36, 13.01, -16, 3.25, 3.25, '#f26a2e'], [36, 17, -16, 3, 3, '#f26a2e'], [36, 17.01, -16, 3, 3], [36, 24, -16, 2.6, 2.6]], 24); b.cyl('#2b3350', 3.7, 3.4, .5, 36, 24.2, -16, 0, 0, 0, 24); for (let i = 0; i < 20; i++) b.box('#2b3350', .07, 1.1, .07, 36 + Math.cos(i * PI / 10) * 3.5, 25, -16 + Math.sin(i * PI / 10) * 3.5); b.add(new THREE.TorusGeometry(3.5, .06, 5, 28), '#2b3350', 36, 25.5, -16, H2); b.bone = 9; b.cyl('#ffe2a0', 1.9, 1.9, 3, 36, 26, -16, 0, 0, 0, 16); b.bone = 0; b.loft('#2b3350', [[36, 27.5, -16, 2.7, 2.7], [36, 28.6, -16, 1.8, 1.8], [36, 29.6, -16, .5, .5], [36, 30.2, -16, .1, .1]], 16);
  return { build: b, occ, lamps };
}
