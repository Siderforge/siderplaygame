// 만조 - 3D 화면: 하늘, 맵, 인물, 1인칭 무기, 효과
import * as THREE from '../lib/three.module.js';
import * as map from './map.js';
import { Figure, viewGun, coreGeo, vmat, gunGeo, TEAM, Build } from './models.js';
import { WEAPONS } from './data.js';

const { W, D, H, M, MAT } = map, at = (i, j) => j * W + i;
const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
function tex(size, draw) { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const grain = (g, s, n, a) => { for (let i = 0; i < n; i++) { const v = Math.random() < .5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${Math.random() * a})`; const r = 1 + Math.random() * 3; g.fillRect(Math.random() * s, Math.random() * s, r, r); } };
const TEX = {
  floor: () => tex(512, (g, s) => { // 염전 타일 바닥
    g.fillStyle = '#e8e3da'; g.fillRect(0, 0, s, s); const n = 4, q = s / n;
    for (let j = 0; j < n; j++) for (let i = -1; i < n; i++) { const o = j % 2 ? q / 2 : 0, v = 205 + Math.random() * 40; g.fillStyle = `rgb(${v},${v - 4},${v - 12})`; g.fillRect(i * q + o + 2, j * q + 2, q - 4, q - 4); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(i * q + o + 2, j * q + 2, q - 4, 3); }
    grain(g, s, 5000, .09); for (let i = 0; i < 14; i++) { const x = Math.random() * s, y = Math.random() * s, r = 20 + Math.random() * 60, m = g.createRadialGradient(x, y, 0, x, y, r); m.addColorStop(0, 'rgba(90,80,90,.16)'); m.addColorStop(1, 'rgba(90,80,90,0)'); g.fillStyle = m; g.fillRect(x - r, y - r, r * 2, r * 2); } }),
  wall: () => tex(512, (g, s) => { // 회벽
    g.fillStyle = '#ece8e1'; g.fillRect(0, 0, s, s); grain(g, s, 7000, .07);
    for (let i = 0; i < 26; i++) { const x = Math.random() * s, w = 6 + Math.random() * 30, h = 60 + Math.random() * 260, m = g.createLinearGradient(0, 0, 0, h); m.addColorStop(0, 'rgba(80,60,60,.13)'); m.addColorStop(1, 'rgba(80,60,60,0)'); g.fillStyle = m; g.fillRect(x, 0, w, h); }
    for (let i = 0; i < 9; i++) { const x = Math.random() * s, y = Math.random() * s; g.fillStyle = 'rgba(150,95,70,.35)'; for (let k = 0; k < 9; k++) g.fillRect(x + (k % 3) * 24 + (k > 2 && k < 6 ? 10 : 0), y + Math.floor(k / 3) * 12, 21, 9); } }),
  crate: () => tex(256, (g, s) => { g.fillStyle = '#d8b98c'; g.fillRect(0, 0, s, s); for (let i = 0; i < 4; i++) { const v = 180 + Math.random() * 50; g.fillStyle = `rgb(${v},${v * .82},${v * .6})`; g.fillRect(0, i * 64 + 2, s, 60); g.strokeStyle = 'rgba(80,45,20,.28)'; for (let k = 0; k < 7; k++) { const y = i * 64 + 6 + Math.random() * 52; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + 5, 160, y - 5, s, y); g.stroke(); } } g.fillStyle = 'rgba(70,40,25,.85)'; g.fillRect(0, 0, 12, s); g.fillRect(s - 12, 0, 12, s); grain(g, s, 1200, .1); }),
  stone: () => tex(256, (g, s) => { g.fillStyle = '#8f8b92'; g.fillRect(0, 0, s, s); for (let j = 0; j < 4; j++) for (let i = -1; i < 3; i++) { const v = 175 + Math.random() * 55; g.fillStyle = `rgb(${v},${v},${v + 6})`; g.beginPath(); g.roundRect(i * 100 + (j % 2) * 50 + 3, j * 64 + 3, 94, 58, 10); g.fill(); } grain(g, s, 2500, .12); }),
};
const TINTS = [['#f3e9d8', '#e9dcc4'], ['#e7a071', '#d98e60'], ['#7f8fb8', '#6f7fab']];

function buildWorld() {
  const out = {}; for (const k of ['floor', 'wall', 'crate', 'stone']) out[k] = { p: [], n: [], u: [], c: [] };
  const col = new THREE.Color();
  const quad = (o, P, n, uv, C) => { for (const i of [0, 1, 2, 0, 2, 3]) { o.p.push(...P[i]); o.n.push(...n); o.u.push(...uv[i]); o.c.push(...C[i]); } };
  const hh = (i, j) => i < 0 || j < 0 || i >= W || j >= D ? 5 : H[at(i, j)];
  const shade = (hex, k) => { col.set(hex); return [col.r * k, col.g * k, col.b * k]; };
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const k = at(i, j), h = H[k], m = M[k], kind = m === MAT.floor ? 'floor' : m === MAT.wall ? 'wall' : m === MAT.stone ? 'stone' : 'crate';
    let base = m === MAT.wall ? TINTS[map.TINT[k]][0] : m === MAT.crate ? '#efb98a' : m === MAT.boat ? '#8fd0e0' : m === MAT.stone ? '#d9d3cf' : '#d9c7ad';
    if (m === MAT.floor) { if (h < -.2) base = '#8fa3a3'; else if (h > .2) base = '#f4efe6'; else if (i > 28 && i < 43 && j > 23 && j < 40) base = '#cdb79f'; }
    // 윗면: 이웃이 높으면 모서리를 어둡게
    const ao = (x, z) => { let s = 0; for (const [a, b] of [[x - 1, z - 1], [x, z - 1], [x - 1, z], [x, z]]) if (hh(a, b) > h + .3) s++; return 1 - s * .17; };
    const o = out[kind], T = m === MAT.floor ? .25 : m === MAT.wall ? .2 : .5;
    if (m !== MAT.wall) quad(o, [[i, h, j], [i, h, j + 1], [i + 1, h, j + 1], [i + 1, h, j]], [0, 1, 0], [[i * T, j * T], [i * T, (j + 1) * T], [(i + 1) * T, (j + 1) * T], [(i + 1) * T, j * T]], [ao(i, j), ao(i, j + 1), ao(i + 1, j + 1), ao(i + 1, j)].map((v) => shade(base, v)));
    for (const [a, b, x0, z0, x1, z1] of [[0, 1, i, j + 1, i + 1, j + 1], [0, -1, i + 1, j, i, j], [1, 0, i + 1, j + 1, i + 1, j], [-1, 0, i, j, i, j + 1]]) {
      const l = hh(i + a, j + b); if (l >= h) continue; const q = a ? 1 : 0, ua = (q ? z0 : x0) * T, ub = (q ? z1 : x1) * T;
      const cuts = [l, ...(h - l > 1.4 ? [l + .9] : []), h];
      for (let c = 0; c < cuts.length - 1; c++) { const y0 = cuts[c], y1 = cuts[c + 1], sh = (y) => shade(m === MAT.floor ? '#c9bfae' : base, y - l < .05 ? .55 : 1); quad(o, [[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]], [a, 0, b], [[ua, y0 * T], [ub, y0 * T], [ub, y1 * T], [ua, y1 * T]], [sh(y0), sh(y0), sh(y1), sh(y1)]); }
    }
  }
  const g = new THREE.Group();
  for (const k in out) { const o = out[k], b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); b.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); const m = new THREE.Mesh(b, new THREE.MeshLambertMaterial({ map: TEX[k](), vertexColors: true })); m.castShadow = m.receiveShadow = true; g.add(m); }
  g.add(decor(hh)); return g;
}
function decor(hh) { // 처마, 걸레받이, 창, 등, 천, 깃발
  const b = new Build(), runs = [];
  for (const [a, bz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const outer = a ? W : D, inner = a ? D : W;
    for (let o = 0; o < outer; o++) { let s = -1; for (let n = 0; n <= inner; n++) {
      const i = a ? o : n, j = a ? n : o, wall = n < inner && M[at(i, j)] === MAT.wall && hh(i + a, j + bz) < 3.5 && i + a >= 0 && i + a < W && j + bz >= 0 && j + bz < D; const same = wall && s >= 0 && H[at(i, j)] === H[a ? at(o, s) : at(s, o)];
      if (s >= 0 && !same) { runs.push({ a, b: bz, o, s, e: n, h: H[a ? at(o, s) : at(s, o)], t: map.TINT[a ? at(o, s) : at(s, o)] }); s = wall ? n : -1; } else if (wall && s < 0) s = n;
    } }
  }
  const lights = [];
  for (const r of runs) {
    const len = r.e - r.s, mid = (r.s + r.e) / 2, f = r.o + (r.a + r.b > 0 ? 1 : 0), sgn = r.a + r.b, put = (c, w, h, d, y, off, along = mid) => r.a ? b.box(c, d, h, w, f + sgn * off, y, along) : b.box(c, w, h, d, along, y, f + sgn * off);
    const roof = ['#39435f', '#5a3a36', '#2f3a52'][r.t]; put(roof, len + .5, .16, .8, r.h + .06, .12); put('#7b4d33', len + .1, .14, .16, r.h - .16, .08); for (let k = .5; k < len; k += 1) put(roof, .16, .1, .86, r.h + .17, .13, r.s + k);
    // 걸레받이는 바닥 높이가 바뀔 때마다 끊어서, 상자 앞에서는 상자 뒤로 이어지게
    const floorAt = (n) => { const i = r.a ? r.o + r.a : n, j = r.a ? n : r.o + r.b; return M[at(i, j)] === MAT.floor ? hh(i, j) : null; };
    let ps = r.s, ph = floorAt(r.s);
    for (let n = r.s + 1; n <= r.e; n++) { const v = n < r.e ? floorAt(n) : NaN; if (v !== ph) { if (ph !== null) put(['#a89478', '#8d4e38', '#48557d'][r.t], n - ps, .42, .06, ph + .21, .02, (ps + n) / 2); ps = n; ph = v; } }
    const lo = floorAt(Math.floor(mid)) ?? 0;
    if (len >= 4) for (let k = 2; k < len - 1; k += 3.5) { const v = hash(r.o * 91 + r.s * 7 + k * 3.3 + r.a * 5), x = r.s + k; if (v < .5 && r.h > 4.9) { put('#5f4030', 1.05, 1.15, .1, 3.3, .02, x); put(v < .18 ? '#ffcf73' : '#26314f', .85, .95, .13, 3.3, .02, x); put('#5f4030', .05, .95, .15, 3.3, .02, x); put('#5f4030', .85, .05, .15, 3.3, .02, x); if (v < .3) { put(['#c4552d', '#2f8f9d', '#ede3cf'][Math.floor(v * 10)], 1.35, .05, .6, 4.05, .3, x); } } else if (v > .8) { put('#4b3226', 1.2, 2.15, .08, lo + 1.07, .02, x); put('#d3a146', .06, .16, .14, lo + 1.05, .03, x + .4); } }
    if (len >= 3 && hash(r.o + r.s * 3.1) > .45) lights.push([r.a ? f + sgn * .45 : r.s + .8, 2.9, r.a ? r.s + .8 : f + sgn * .45]);
  }
  for (const [x, y, z] of lights) { b.cyl('#2b2f3c', .03, .03, .16, x, y + .28, z); b.ball('#ffc45e', .17, x, y, z, 1, 1.25, 1); b.cyl('#2b2f3c', .1, .1, .04, x, y + .2, z); }
  // 길 위로 늘어진 천과 만국기
  const cloth = (x0, z0, x1, z1, y, cols) => { const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / .55); for (let i = 0; i < n; i++) { const t = (i + .5) / n, s = Math.sin(t * Math.PI) * .7; b.add(new THREE.ConeGeometry(.17, .42, 3), cols[i % cols.length], x0 + (x1 - x0) * t, y - s - .2, z0 + (z1 - z0) * t, Math.PI, 0, 0, 1, 1, .15); b.box('#4a3b33', .5, .015, .015, x0 + (x1 - x0) * t, y - s, z0 + (z1 - z0) * t, 0, Math.atan2(-(z1 - z0), x1 - x0)); } };
  const F = ['#f26a2e', '#f4efe4', '#3c4c86', '#e3b23c', '#2f8f9d']; cloth(29, 26, 43, 38, 5.6, F); cloth(29, 38, 43, 27, 5.8, F); cloth(6, 30, 11, 33, 4.9, F); cloth(56, 41, 66, 46, 5.2, F); cloth(6, 47, 17, 50, 5.2, F); cloth(28, 5, 44, 9, 5.4, F); cloth(27, 53, 45, 56, 5.2, F);
  const sail = (x, z, w, d, y, c) => { b.box(c, w, .04, d, x, y, z, .1, 0, .06); b.cyl('#6b4a33', .04, .04, w + .4, x, y + .06, z - d / 2, 0, 0, H2); b.cyl('#6b4a33', .04, .04, w + .4, x, y - .06, z + d / 2, 0, 0, H2); }; const H2 = Math.PI / 2;
  sail(8.5, 34, 5.4, 2.6, 4.4, '#d9652b'); sail(59.5, 27, 5.4, 3, 4.6, '#efe6d4'); sail(36.5, 18, 5.4, 2.6, 4.6, '#d9652b'); sail(20.5, 29, 5.4, 2.4, 4.4, '#2f8f9d'); sail(51.5, 29, 5.4, 2.4, 4.4, '#e3b23c');
  // 배와 돛대, 소금 더미, 부표
  b.cyl('#6b4a33', .09, .12, 6.4, 56.5, 3.6, 15.4); b.box('#6b4a33', 3.6, .08, .08, 56.5, 5.7, 15.4); b.box('#efe6d4', 3.3, 2.1, .04, 56.5, 4.6, 15.45); b.box('#f26a2e', 3.3, .35, .05, 56.5, 4.1, 15.45); b.box('#efe6d4', 3.2, .14, 6.2, 56.5, .72, 16); b.box('#6b4a33', 3.3, .12, 6.3, 56.5, .2, 16);
  for (const [x, z, y] of [[11, 12, 2.5], [14, 47, 2.4], [59, 45, 2.4], [42, 27, 2.4], [43, 12, 2.2]]) { b.box('#5c3b26', 2.04, .1, 2.04, x, y - .02, z); for (const [p, q] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box('#5c3b26', .14, y, .14, x + p * .96, y / 2, z + q * .96); b.add(new THREE.ConeGeometry(.7, .6, 14), '#ffffff', x, y + .3, z); }
  const m = new THREE.Mesh(b.geo(), vmat); m.castShadow = m.receiveShadow = true;
  const g = new THREE.Group(); g.add(m);
  // 구역 표지
  const sign = (txt, sub, x, y, z, ry, s = 2.6) => { const c = document.createElement('canvas'); c.width = c.height = 256; const q = c.getContext('2d'); q.fillStyle = '#f4efe4'; q.beginPath(); q.arc(128, 128, 124, 0, 7); q.fill(); q.strokeStyle = '#f26a2e'; q.lineWidth = 12; q.beginPath(); q.arc(128, 128, 110, 0, 7); q.stroke(); q.fillStyle = '#1d2450'; q.textAlign = 'center'; q.font = '120px "Do Hyeon", sans-serif'; q.fillText(txt, 128, 158); q.font = '30px "Do Hyeon", sans-serif'; q.fillText(sub, 128, 202); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const p = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshLambertMaterial({ map: t, transparent: true, alphaTest: .4 })); p.position.set(x, y, z); p.rotation.y = ry; g.add(p); };
  sign('가', '소금 마루', 14, 3.9, 8.12, 0); sign('나', '마른 선거', 58, 3.9, 8.12, 0); sign('가', '← 이쪽', 11.4, 3.6, 40.95 - .82, Math.PI, 0); 
  sign('가', '큰길', 13.5, 3.2, 41.1 - 1.03, 0, 1.6); sign('나', '큰길', 57.5, 3.4, 38.12, 0, 1.6); sign('가', '샛길', 28.88 + .15, 3.4, 26, H2, 1.5); sign('나', '샛길', 42.96, 3.4, 30.4, -H2, 1.5);
  // 가/나 바닥 설치 구역
  for (const s of map.SITES) { const y = s.name === '가' ? 1.02 : -.98, c = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[s.x0 + .15, s.z0 + .15], [s.x1 - .15, s.z0 + .15], [s.x1 - .15, s.z1 - .15], [s.x0 + .15, s.z1 - .15]].map(([x, z]) => new THREE.Vector3(x, y, z))), new THREE.LineBasicMaterial({ color: '#f26a2e' })); g.add(c); }
  return g;
}

export class View {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap; this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.12; this.r.autoClear = false;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.Fog('#e9a27f', 45, 190); this.cam = new THREE.PerspectiveCamera(74, 1, .05, 600); this.cam.rotation.order = 'YXZ';
    this.vs = new THREE.Scene(); this.vcam = new THREE.PerspectiveCamera(58, 1, .01, 10); this.vm = new THREE.Group(); this.vm.scale.setScalar(.82); this.vs.add(this.vm);
    const lights = (s, k) => { s.add(new THREE.HemisphereLight('#d3d3f6', '#d09a78', 2.3 * k)); const d = new THREE.DirectionalLight('#ffd2a0', 3.1 * k); d.position.set(-34, 46, 62); s.add(d); return d; };
    const sun = lights(this.scene, 1); lights(this.vs, .95); sun.position.set(W / 2 - 42, 58, D / 2 + 34); sun.target.position.set(W / 2, 0, D / 2); this.scene.add(sun.target); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -52, right: 52, top: 44, bottom: -44, near: 5, far: 150 }); sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04; this.sun = sun;
    this.scene.add(buildWorld()); this.sky(); this.dynamic(); this.figs = new Map(); this.fx = new Map(); this.thrown = new Map(); this.kick = 0; this.bob = 0; this.vmKey = ''; this.sway = { x: 0, y: 0 }; this.relT = 0; this.drawT = 0;
    this.r.shadowMap.autoUpdate = false; this.r.shadowMap.needsUpdate = true; this.quality(2); this.size();
  }
  quality(q) { this.q = q; this.r.setPixelRatio([.7, 1, Math.min(devicePixelRatio, 1.5)][q]); }
  size() { const w = innerWidth, h = innerHeight; this.r.setSize(w, h, false); this.cam.aspect = this.vcam.aspect = w / h; this.cam.updateProjectionMatrix(); this.vcam.updateProjectionMatrix(); }
  sky() {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;uniform float t;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 a=vec3(.98,.55,.3),b=vec3(.86,.5,.55),c=vec3(.25,.28,.55);vec3 col=mix(a,b,smoothstep(0.,.22,y));col=mix(col,c,smoothstep(.15,.75,y));vec3 s=normalize(vec3(-.55,.3,.45));float k=max(dot(v,s),0.);col+=vec3(1.,.7,.35)*(pow(k,9.)*.35+pow(k,900.)*3.);
      vec2 p=v.xz/(v.y+.12)*1.4+t*.006;float cl=n(p*1.2)*.55+n(p*2.7)*.3+n(p*6.)*.15;cl=smoothstep(.52,.78,cl)*smoothstep(.02,.2,v.y);col=mix(col,mix(vec3(1.,.8,.66),vec3(.62,.45,.6),smoothstep(.1,.7,y)),cl*.75);gl_FragColor=vec4(col*col*1.05,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
    this.skyM = m; const s = new THREE.Mesh(new THREE.SphereGeometry(480, 32, 20), m); s.position.set(W / 2, 0, D / 2); this.scene.add(s);
    const sea = new THREE.Mesh(new THREE.CircleGeometry(470, 48), new THREE.MeshLambertMaterial({ color: '#5a6f95' })); sea.rotation.x = -Math.PI / 2; sea.position.set(W / 2, -3, D / 2); this.scene.add(sea);
    const b = new Build(); // 북쪽 등대와 먼 섬, 돛단배
    b.cyl('#f4efe4', 2.6, 4.2, 26, 36, 11, -16, 0, 0, 0, 20); b.cyl('#f26a2e', 3.05, 3.3, 4, 36, 14, -16, 0, 0, 0, 20); b.cyl('#f26a2e', 3.7, 3.85, 4, 36, 4, -16, 0, 0, 0, 20); b.cyl('#2b3350', 3.6, 3.6, .5, 36, 24.2, -16, 0, 0, 0, 20); b.cyl('#ffd98a', 1.9, 1.9, 3, 36, 26, -16, 0, 0, 0, 14); b.add(new THREE.ConeGeometry(2.8, 2.4, 16), '#2b3350', 36, 28.6, -16);
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28 + hash(i), r = 170 + hash(i + 9) * 160, s2 = 18 + hash(i + 3) * 34; b.add(new THREE.ConeGeometry(s2, s2 * .55, 7), i % 2 ? '#7b6c94' : '#8f7391', 36 + Math.cos(a) * r, s2 * .2 - 4, 30 + Math.sin(a) * r); }
    for (let i = 0; i < 9; i++) { const a = i * .7, r = 90 + hash(i) * 50, x = 36 + Math.cos(a) * r, z = 30 + Math.sin(a) * r; b.box('#5c3a24', 6, 1.4, 2, x, -2.2, z); b.add(new THREE.ConeGeometry(2.4, 7, 3), '#f4efe4', x, 2.4, z, 0, a, 0, 1, 1, .15); }
    this.scene.add(new THREE.Mesh(b.geo(), vmat)); this.lamp = new THREE.PointLight('#ffd98a', 0); 
  }
  dynamic() {
    const s = this.scene; this.core = new THREE.Group(); const cm = new THREE.Mesh(coreGeo(), vmat), orb = this.orb = new THREE.Mesh(new THREE.SphereGeometry(.15, 16, 12), new THREE.MeshBasicMaterial({ color: '#58e0d8' })); orb.position.y = .3; this.core.add(cm, orb); s.add(this.core);
    // 그물 문
    const net = tex(128, (g) => { g.clearRect(0, 0, 128, 128); g.strokeStyle = '#ffe2ae'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, 0); g.lineTo(128, 128); g.moveTo(128, 0); g.lineTo(0, 128); g.stroke(); }); this.gates = new THREE.Group(); for (const [x, z, w, d] of map.GATES) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 4.5), new THREE.MeshBasicMaterial({ map: net.clone(), transparent: true, opacity: .8, side: THREE.DoubleSide, depthWrite: false })); m.material.map.repeat.set(w * 1.5, 6.75); m.position.set(x + w / 2, 2.25, z + d / 2); this.gates.add(m); } s.add(this.gates);
    this.parts = []; const PN = 420; this.pg = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), PN); this.pg.frustumCulled = false; this.pg.instanceMatrix.setUsage(THREE.DynamicDrawUsage); s.add(this.pg); for (let i = 0; i < PN; i++) { this.parts.push({ t: 0 }); this.pg.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); this.pg.setColorAt(i, new THREE.Color('#fff')); } this.pi = 0;
    this.trail = Array.from({ length: 48 }, () => { const m = new THREE.Mesh(new THREE.BoxGeometry(.018, .018, 1), new THREE.MeshBasicMaterial({ color: '#ffe6b0', transparent: true, depthWrite: false })); m.visible = false; m.t = 0; s.add(m); return m; }); this.ti = 0;
    this.holes = new THREE.InstancedMesh(new THREE.CircleGeometry(.045, 8), new THREE.MeshBasicMaterial({ color: '#2a2230', polygonOffset: true, polygonOffsetFactor: -2 }), 160); this.holes.frustumCulled = false; this.hi = 0; for (let i = 0; i < 160; i++) this.holes.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); s.add(this.holes);
    const ft = tex(64, (g) => { g.clearRect(0, 0, 64, 64); g.fillStyle = '#fff3c4'; g.beginPath(); for (let i = 0; i < 14; i++) { const r = i % 2 ? 8 : 31, a = i / 14 * 6.283; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } g.fill(); }); this.mf = new THREE.Mesh(new THREE.PlaneGeometry(.3, .3), new THREE.MeshBasicMaterial({ map: ft, transparent: true, depthWrite: false, depthTest: false })); this.mf.visible = false; this.vs.add(this.mf);
    this.flares = Array.from({ length: 8 }, () => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: ft, transparent: true, depthWrite: false })); m.visible = false; m.t = 0; s.add(m); return m; }); this.fi = 0;
    const bt = tex(64, (g) => { const m = g.createRadialGradient(32, 32, 0, 32, 32, 32); m.addColorStop(0, 'rgba(30,20,40,.55)'); m.addColorStop(1, 'rgba(30,20,40,0)'); g.fillStyle = m; g.clearRect(0, 0, 64, 64); g.fillRect(0, 0, 64, 64); }); this.blobM = new THREE.MeshBasicMaterial({ map: bt, transparent: true, depthWrite: false }); this.blobG = new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2);
    this.smokeM = (tint) => new THREE.ShaderMaterial({ transparent: true, depthWrite: true, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, a: { value: 1 }, c: { value: new THREE.Color(tint) } }, vertexShader: 'varying vec3 p,n,v;uniform float t;void main(){p=position;n=normalize(normalMatrix*normal);vec3 q=position*(1.+.05*sin(position.y*5.+t*1.3)*sin(position.x*4.-t));vec4 m=modelViewMatrix*vec4(q,1.);v=-normalize(m.xyz);gl_Position=projectionMatrix*m;}', fragmentShader: `varying vec3 p,n,v;uniform float t,a;uniform vec3 c;float h(vec3 q){return fract(sin(dot(q,vec3(127.1,311.7,74.7)))*43758.5);}float ns(vec3 q){vec3 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
      void main(){float k=ns(p*3.+t*.25)*.6+ns(p*7.-t*.3)*.4;float r=abs(dot(normalize(n),v));float e=smoothstep(.02,.3,r+k*.12-.06);gl_FragColor=vec4(c*(.72+.4*k+.12*p.y),a*e);
      #include <colorspace_fragment>
      }` });
  }
  // ---------- 효과 ----------
  puff(x, y, z, n, col, sp = 3, size = .06, life = .5, up = 1, grav = 9) { const c = new THREE.Color(col); for (let i = 0; i < n; i++) { const k = this.pi = (this.pi + 1) % this.parts.length; Object.assign(this.parts[k], { x, y, z, vx: (Math.random() - .5) * sp, vy: Math.random() * sp * .7 * up, vz: (Math.random() - .5) * sp, t: life * (.6 + Math.random() * .6), l: life, s: size * (.6 + Math.random()), g: grav }); this.pg.setColorAt(k, c); } this.pg.instanceColor.needsUpdate = true; }
  tracer(ax, ay, az, bx, by, bz) { const m = this.trail[this.ti = (this.ti + 1) % this.trail.length], l = Math.hypot(bx - ax, by - ay, bz - az); if (l < 1) return; m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); m.scale.set(1, 1, l); m.lookAt(bx, by, bz); m.visible = true; m.t = .09; }
  hole(x, y, z, nx, ny, nz) { const o = this._o ||= new THREE.Object3D(); o.position.set(x + nx * .01, y + ny * .01, z + nz * .01); o.lookAt(x + nx, y + ny, z + nz); o.updateMatrix(); this.holes.setMatrixAt(this.hi = (this.hi + 1) % 160, o.matrix); this.holes.instanceMatrix.needsUpdate = true; this.puff(x, y, z, 5, '#efe3cf', 2.2, .035, .35); }
  flare(x, y, z, s, t = .06) { const m = this.flares[this.fi = (this.fi + 1) % 8]; m.position.set(x, y, z); m.scale.setScalar(s); m.material.rotation = Math.random() * 6; m.visible = true; m.t = t; }
  gunPoint(a) { const f = this.figs.get(a.id); if (!f) return [a.x, a.y + 1.4, a.z]; const v = new THREE.Vector3(0, .05, gunGeo(f.w).muzzle); f.gun.updateWorldMatrix(true, false); v.applyMatrix4(f.gun.matrixWorld); return [v.x, v.y, v.z]; }
  myMuzzle() { const c = this.cam, v = new THREE.Vector3(.16, -.13, -.8).applyQuaternion(c.quaternion).add(c.position); return [v.x, v.y, v.z]; }
  fired(k) { this.kick = Math.min(1.4, this.kick + .4 + k * 9); this.mf.visible = true; this.mfT = .04; }
  throwObj(id, kind, x, y, z, vx, vy, vz) { const c = { smoke: '#cfc8e8', fog: '#cfc8e8', flash: '#fff2c0', mud: '#5b4636', fire: '#ff8a3c', ping: '#ffd76a', kiln: '#8c4a32' }[kind]; const m = new THREE.Mesh(new THREE.SphereGeometry(kind === 'kiln' ? .22 : .11, 12, 8), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, y, z); this.scene.add(m); this.thrown.set(id, { m, vx, vy, vz, t: 0, kind }); }
  landObj(id) { const o = this.thrown.get(id); if (o) { this.scene.remove(o.m); this.thrown.delete(id); } }

  mkFx(f, ally) {
    const g = new THREE.Group(), ring = (r, c) => { const m = new THREE.Mesh(new THREE.RingGeometry(r - .1, r, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .8, depthWrite: false })); m.position.y = .06; g.add(m); return m; }, disc = (r, c, o) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.position.y = .04; g.add(m); return m; };
    g.position.set(f.x, f.y, f.z);
    if (f.k === 'smoke' || f.k === 'fog') { g.ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 5), this.smokeM(f.k === 'fog' ? '#8a80b8' : '#b9b2cf')); g.add(g.ball); }
    if (f.k === 'mud') { disc(f.r, '#4a3628', .9); ring(f.r, ally ? TEAM.ally : TEAM.enemy); }
    if (f.k === 'fire') { disc(f.r, '#e2491c', .55); ring(f.r, ally ? TEAM.ally : TEAM.enemy); }
    if (f.k === 'heal') { disc(f.r, '#7fd6a2', .22); ring(f.r, '#a8f0c4'); const b = new Build(); b.cyl('#7a4a34', .16, .12, .26, 0, .15, 0); b.cyl('#c9a27a', .1, .12, .06, 0, .3, 0); g.add(new THREE.Mesh(b.geo(), vmat)); }
    if (f.k === 'ping') { g.ring = ring(1, '#ffd76a'); }
    if (f.k === 'kiln') { ring(f.r, '#ff5a1f'); disc(f.r, '#ff5a1f', .2); const b = new Build(); b.ball('#8c4a32', .5, 0, .4, 0, 1, .9, 1); b.box('#ffb04a', .3, .2, .1, 0, .35, -.46); g.add(new THREE.Mesh(b.geo(), vmat)); }
    if (f.k === 'wall') { const b = new Build(); for (const k of f.cells || []) { const i = k % W, j = (k / W) | 0, h = H[k]; b.box('#f7f3ea', 1.02, 2.3, 1.02, i + .5 - f.x, h + 1.15 - f.y, j + .5 - f.z); for (let q = 0; q < 5; q++) b.box(q % 2 ? '#ffffff' : '#e3dccd', .5, .3, .5, i + .5 - f.x + (hash(k + q) - .5) * .9, h + .2 + q * .5 - f.y, j + .5 - f.z + (hash(k * 3 + q) - .5) * .9, hash(q), hash(k)); } g.add(new THREE.Mesh(b.geo(), vmat)); g.wall = true; g.born = 0; }
    g.f = f; this.scene.add(g); return g;
  }
  viewWeapon(w, char) { const k = w + ':' + char; if (k === this.vmKey) return; this.vmKey = k; this.vm.clear(); this.gun = viewGun(w, char); this.vm.add(this.gun); this.drawT = .3; }

  // S: 상태, me: 내가 보는 인물(1인칭), opt: {fp, zoom, scope, speed, side}
  frame(dt, S, me, opt) {
    this.t = (this.t || 0) + dt; this.skyM.uniforms.t.value = this.t; const vis = new Set();
    for (const a of S.actors) {
      vis.add(a.id); const side = opt.team === undefined ? null : a.team === opt.team ? 'ally' : 'enemy'; let f = this.figs.get(a.id);
      if (!f || f.char !== a.char || f.side !== side) { if (f) this.scene.remove(f.root); f = new Figure(a.char, side); f.blob = new THREE.Mesh(this.blobG, this.blobM); this.scene.add(f.root, f.blob); this.figs.set(a.id, f); f.x = a.x; f.y = a.y; f.z = a.z; f.yaw = a.yaw; }
      const far = Math.hypot(a.x - f.x, a.z - f.z) > 4, k = far ? 1 : Math.min(1, dt * 16), px = f.x, pz = f.z; f.x += (a.x - f.x) * k; f.y += (a.y - f.y) * k; f.z += (a.z - f.z) * k; let dy = (a.yaw - f.yaw) % 6.28319; if (dy > 3.14159) dy -= 6.28319; if (dy < -3.14159) dy += 6.28319; f.yaw += dy * k;
      const sp = far ? 0 : Math.hypot(f.x - px, f.z - pz) / Math.max(dt, .001); f.sp = (f.sp || 0) + (sp - (f.sp || 0)) * Math.min(1, dt * 12);
      f.root.position.set(f.x, f.y, f.z); f.root.rotation.y = f.yaw; f.setGun(a.cur); f.pose(dt, a, a.alive ? f.sp : 0, -(Math.sin(f.yaw) * (f.x - px) + Math.cos(f.yaw) * (f.z - pz)));
      const self = opt.fp && me && a.id === me.id; f.root.visible = !self && !(a.alive === false && f.dead >= 1 && S.phase === 'buy') && a.shown !== false; f.blob.visible = f.root.visible; f.blob.position.set(f.x, map.hAt(f.x, f.z) + .03, f.z); if (map.hAt(f.x, f.z) > f.y + 1) f.blob.visible = false;
      f.reveal(side === 'enemy' && a.alive && a.rev > 0);
    }
    for (const [id, f] of this.figs) if (!vis.has(id)) { this.scene.remove(f.root, f.blob); this.figs.delete(id); }
    // 지속 효과
    const fv = new Set(); let inSmoke = 0; const cp = this.cam.position;
    for (const f of S.fx) { fv.add(f.id); let g = this.fx.get(f.id); if (!g) this.fx.set(f.id, g = this.mkFx(f, f.team === opt.team)); g.age = (g.age || 0) + dt;
      if (g.ball) { const s = f.r * Math.min(1, g.age * 2.2) * Math.min(1, .5 + f.t); g.ball.scale.set(s, s * (f.k === 'fog' ? .55 : 1), s); g.ball.material.uniforms.t.value = this.t; g.ball.material.uniforms.a.value = Math.min(1, f.t * 1.5); const d = Math.hypot(cp.x - f.x, (cp.y - f.y) * (f.k === 'fog' ? 1.8 : 1), cp.z - f.z); if (d < s) inSmoke = Math.max(inSmoke, Math.min(1, (s - d) * 1.5) * Math.min(1, f.t * 1.5)); }
      if (g.ring) { const s = Math.min(1, g.age / .7) * f.r; g.ring.scale.set(s, 1, s); g.ring.material.opacity = Math.max(0, 1 - g.age); }
      if (g.wall) g.scale.y = Math.min(1, g.age * 5) * Math.min(1, f.t * 3 + .01);
      if (f.k === 'fire' && Math.random() < dt * 60) { const a = Math.random() * 6.3, r = Math.sqrt(Math.random()) * f.r; this.puff(f.x + Math.cos(a) * r, f.y + .1, f.z + Math.sin(a) * r, 1, Math.random() < .5 ? '#ffb23c' : '#ff5a1f', 1, .2, .7, 3, -2); }
      if (f.k === 'heal' && Math.random() < dt * 14) { const a = Math.random() * 6.3, r = Math.random() * f.r; this.puff(f.x + Math.cos(a) * r, f.y + .1, f.z + Math.sin(a) * r, 1, '#a8f0c4', .4, .06, 1, 2, -1.5); }
    }
    for (const [id, g] of this.fx) if (!fv.has(id)) { this.scene.remove(g); this.fx.delete(id); }
    this.inSmoke = inSmoke;
    for (const [id, o] of this.thrown) { o.t += dt; const l = Math.hypot(o.vx, o.vy, o.vz) || 1, p = o.m.position, h = map.cast(p.x, p.y, p.z, o.vx / l, o.vy / l, o.vz / l, l * dt); if (h.hit && h.t <= l * dt) { const k = o.kind === 'flash' ? .55 : .25; if (h.nx) o.vx *= -k; if (h.nz) o.vz *= -k; if (h.ny) { o.vy *= -k; o.vx *= .7; o.vz *= .7; } } else { p.x += o.vx * dt; p.y += o.vy * dt; p.z += o.vz * dt; } o.vy -= 13 * dt; if (o.t > 5) this.landObj(id); }
    // 조수핵
    const C = S.core; this.core.visible = C.st === 'drop' || C.st === 'set' || C.st === 'safe'; if (this.core.visible) { this.core.position.set(C.x, C.y, C.z); this.core.rotation.y = this.t * .6; const hot = C.st === 'set'; this.orb.material.color.set(hot ? (Math.sin(this.t * (S.t < 10 ? 18 : 7)) > 0 ? '#ff5a2a' : '#ffd257') : '#58e0d8'); this.core.scale.setScalar(C.st === 'drop' ? .8 : 1.15); }
    this.gates.visible = S.phase === 'buy';
    // 입자
    const m4 = this._m ||= new THREE.Matrix4(); this.parts.forEach((p, i) => { if (p.t <= 0) return; p.t -= dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const s = p.t > 0 ? p.s * Math.min(1, p.t / p.l * 2) : 0; m4.makeScale(s, s, s); m4.setPosition(p.x, p.y, p.z); this.pg.setMatrixAt(i, m4); }); this.pg.instanceMatrix.needsUpdate = true;
    for (const m of this.trail) if (m.visible) { m.t -= dt; m.material.opacity = Math.max(0, m.t * 8); if (m.t <= 0) m.visible = false; } for (const m of this.flares) if (m.visible && (m.t -= dt) <= 0) m.visible = false;
    // 1인칭 무기
    this.kick *= Math.exp(-dt * 13); this.drawT = Math.max(0, this.drawT - dt); if (this.mf.visible && (this.mfT -= dt) <= 0) this.mf.visible = false;
    const fp = opt.fp && me && me.alive && !opt.scope; this.vm.visible = !!fp;
    if (fp) { this.viewWeapon(me.cur, me.char); const sp = opt.speed || 0; this.bob += dt * (2 + sp * 1.9); const z = opt.zoom || 0, b = Math.min(1, sp / 5) * (1 - z * .8), long = this.gun.userData.long, u = opt.reload || 0, rl = Math.sin(Math.min(1, u) * Math.PI);
      this.sway.x += (0 - this.sway.x) * Math.min(1, dt * 9); this.sway.y += (0 - this.sway.y) * Math.min(1, dt * 9);
      this.vm.position.set((long ? .17 : .15) * (1 - z * .95) + Math.cos(this.bob) * .008 * b + this.sway.x, -.195 + z * .085 - Math.abs(Math.sin(this.bob)) * .011 * b - this.drawT * .7 - rl * .1 + this.sway.y, -.5 + this.kick * .055 + z * .06); this.vm.rotation.set(this.kick * .07 + rl * .45 - this.drawT * 1.5 + (me.cur === 0 ? -this.kick * 1.2 : 0), .03 * (1 - z) + (me.cur === 0 ? this.kick * .8 : 0), rl * .5); if (this.mf.visible) { this.mf.position.set(this.vm.position.x, this.vm.position.y + .05, this.vm.position.z + (this.gun.userData.muzzle - .05) * .82); this.mf.rotation.z = Math.random() * 6; this.mf.scale.setScalar(me.cur === 7 || me.cur === 4 ? 1.6 : 1); if (me.cur === 0) this.mf.visible = false; } }
    const R = this.r; R.clear(); R.render(this.scene, this.cam); if (fp) { R.clearDepth(); R.render(this.vs, this.vcam); }
  }
  // 상점과 인물 고르기에 쓰는 그림
  snap(obj, w, h, setup) {
    const s = new THREE.Scene(); s.add(new THREE.HemisphereLight('#ffffff', '#c89a80', 2.2)); const d = new THREE.DirectionalLight('#fff0d8', 3); d.position.set(-2, 3, -3); s.add(d); const e = new THREE.DirectionalLight('#8fa0ff', 1.2); e.position.set(3, 1, 3); s.add(e); s.add(obj); const c = new THREE.PerspectiveCamera(24, w / h, .1, 20); setup(c);
    const t = new THREE.WebGLRenderTarget(w * 2, h * 2, { samples: 4, colorSpace: THREE.SRGBColorSpace }), R = this.r, a = R.getClearAlpha(); R.setRenderTarget(t); R.setClearColor(0, 0); R.clear(); R.render(s, c); const px = new Uint8Array(w * h * 16); R.readRenderTargetPixels(t, 0, 0, w * 2, h * 2, px); R.setRenderTarget(null); t.dispose();
    const cv = document.createElement('canvas'); cv.width = w * 2; cv.height = h * 2; const g = cv.getContext('2d'), im = g.createImageData(w * 2, h * 2); const enc = (v) => { v /= 255; return 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055); };
    for (let y = 0; y < h * 2; y++) for (let x = 0; x < w * 2; x++) { const i = (y * w * 2 + x) * 4, j = ((h * 2 - 1 - y) * w * 2 + x) * 4; for (let k = 0; k < 3; k++) im.data[i + k] = enc(px[j + k]); im.data[i + 3] = px[j + 3]; } g.putImageData(im, 0, 0); return cv.toDataURL();
  }
  gunPic(i) { const G = gunGeo(i), m = new THREE.Mesh(G.geo, vmat); G.geo.computeBoundingBox(); const b = G.geo.boundingBox, cz = (b.min.z + b.max.z) / 2, cy = (b.min.y + b.max.y) / 2, l = Math.max(.42, b.max.z - b.min.z); return this.snap(m, 180, 72, (c) => { c.position.set(-l * 1.12, cy + .06, cz - .08); c.lookAt(0, cy, cz); }); }
  charPic(i) { const f = new Figure(i, null); f.pose(.01, { alive: true, ground: true, pitch: 0 }, 0, 0); return this.snap(f.root, 150, 170, (c) => { c.position.set(-.75, 1.62, -2.05); c.lookAt(.02, 1.42, 0); }); }
}
