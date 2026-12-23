// 만조 - 3D 화면: 하늘, 맵, 인물, 1인칭 무기, 효과
import * as THREE from '../lib/three.module.js';
import * as map from './map.js';
import { Figure, viewGun, coreGeo, vmat, gunGeo, gunMatOf, skinTime, TEAM } from './models.js';
import { Build } from './build.js';
import { faces, worldGeo, decor, LM, SUN, hash as hsh } from './world.js';
import { WEAPONS } from './data.js';

const { W, D, H, M } = map, hash = hsh;
function tex(size, draw) { const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const asset = (n) => new URL('../img/' + n + '.webp', import.meta.url).href;
// 빛은 미리 구워 둔 그림(img/light.webp)에서 읽으므로 실시간 그림자 계산이 없습니다.
export async function loadWorld(onStep) {
  const L = new THREE.TextureLoader(); let n = 0; const get = async (k) => { const t = await L.loadAsync(asset(k)); t.colorSpace = THREE.SRGBColorSpace; onStep(++n / 6); return t; };
  const [floor, wall, wood, stone, light, sky] = await Promise.all(['floor', 'wall', 'wood', 'stone', 'light', 'sky'].map(get)); for (const t of [floor, wall, wood, stone]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; } light.channel = 1; light.generateMipmaps = false; light.minFilter = THREE.LinearFilter; light.colorSpace = THREE.NoColorSpace; return { floor, wall, wood, stone, light, sky };
}
function buildWorld(T) {
  const g = new THREE.Group(), list = faces(), geo = worldGeo(list);
  for (const k in geo) { const m = new THREE.MeshBasicMaterial({ map: T[k], lightMap: T.light, lightMapIntensity: Math.PI, vertexColors: true }); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', '#include <map_pars_fragment>').replace('void main() {', `vec3 lmDecode(vec3 c){return pow(c,vec3(2.2))*${LM.range.toFixed(2)};}\nvoid main() {`).replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse=lmDecode(lightMapTexel.rgb);'); }; m.customProgramCacheKey = () => 'baked'; const o = new THREE.Mesh(geo[k], m); o.matrixAutoUpdate = false; g.add(o); }
  // 장식: 꼭짓점마다 빛을 계산해 두고, 구획별로 나눠 안 보이는 곳은 그리지 않음
  const { build: b, lamps } = decor(list), n = b.p.length / 9, bins = new Map();
  for (let t = 0; t < n; t++) { const c = t * 9, x = (b.p[c] + b.p[c + 3] + b.p[c + 6]) / 3, y = (b.p[c + 1] + b.p[c + 4] + b.p[c + 7]) / 3, z = (b.p[c + 2] + b.p[c + 5] + b.p[c + 8]) / 3, nx = b.n[c], ny = b.n[c + 1], nz = b.n[c + 2], glow = b.w[c] === 9, d = nx * SUN[0] + ny * SUN[1] + nz * SUN[2], sun = d > 0 && !glow && !map.cast(x + nx * .06, y + ny * .06, z + nz * .06, ...SUN, 60).hit;
    for (let v = 0; v < 3; v++) { const q = c + v * 3, dd = Math.max(0, b.n[q] * SUN[0] + b.n[q + 1] * SUN[1] + b.n[q + 2] * SUN[2]) * (sun ? 1 : 0), up = .5 + .5 * b.n[q + 1], l = glow ? [2.4, 2.1, 1.8] : [.36 + .3 * up + 2.7 * dd, .3 + .29 * up + 1.8 * dd, .33 + .36 * up + 1.05 * dd]; for (let i = 0; i < 3; i++) b.c[q + i] *= l[i]; }
    const k = Math.floor(x / 18) + ',' + Math.floor(z / 15); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(t); }
  const bm = new THREE.MeshBasicMaterial({ vertexColors: true }); for (const L of bins.values()) { const P = new Float32Array(L.length * 9), C = new Float32Array(L.length * 9); L.forEach((t, i) => { for (let q = 0; q < 9; q++) { P[i * 9 + q] = b.p[t * 9 + q]; C[i * 9 + q] = b.c[t * 9 + q]; } }); const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.BufferAttribute(P, 3)); e.setAttribute('color', new THREE.BufferAttribute(C, 3)); const o = new THREE.Mesh(e, bm); o.matrixAutoUpdate = false; g.add(o); }
  // 등불 번짐
  const gt = tex(64, (q) => { const m = q.createRadialGradient(32, 32, 0, 32, 32, 32); m.addColorStop(0, 'rgba(255,190,100,.85)'); m.addColorStop(.25, 'rgba(255,150,70,.35)'); m.addColorStop(1, 'rgba(255,130,50,0)'); q.fillStyle = m; q.fillRect(0, 0, 64, 64); }), pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute([...lamps.flat(), 36, 26, -13.8], 3)); g.add(new THREE.Points(pg, new THREE.PointsMaterial({ map: gt, size: 2.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
  // 표지판
  const sign = (t, sub, x, y, z, ry, s) => { const c = document.createElement('canvas'); c.width = 256; c.height = 160; const q = c.getContext('2d'); q.fillStyle = '#1d2450'; q.beginPath(); q.roundRect(4, 4, 248, 152, 18); q.fill(); q.strokeStyle = '#f4efe4'; q.lineWidth = 5; q.beginPath(); q.roundRect(13, 13, 230, 134, 12); q.stroke(); q.fillStyle = '#f26a2e'; q.textAlign = 'center'; q.font = '800 96px Archivo, "Noto Sans KR", sans-serif'; q.fillText(t, 128, 96); q.fillStyle = '#f4efe4'; q.font = '700 28px Archivo, "Noto Sans KR", sans-serif'; q.fillText(sub, 128, 132); const e = new THREE.CanvasTexture(c); e.colorSpace = THREE.SRGBColorSpace; const p = new THREE.Mesh(new THREE.PlaneGeometry(s, s * .625), new THREE.MeshBasicMaterial({ map: e, transparent: true, alphaTest: .4, color: '#e8dccb' })); p.position.set(x, y, z); p.rotation.y = ry; g.add(p); }, H2 = Math.PI / 2;
  sign('A', 'SITE', 14, 4.6, 8.2, 0, 2.6); sign('B', 'SITE', 60.2, 4.6, 8.2, 0, 2.6); sign('A', 'SHORT', 29.14, 3.9, 26, H2, 1.7); sign('B', 'SHORT', 42.86, 3.9, 30.4, -H2, 1.7); sign('A', 'MAIN', 13.5, 3.9, 40.14, 0, 1.9); sign('B', 'MAIN', 57.6, 3.9, 38.14, 0, 1.9); sign('MID', 'COURTYARD', 36, 4.6, 34.14, 0, 2);
  for (const s of map.SITES) { const y = (s.name === 'A' ? 1 : -1) + .015, w = s.x1 - s.x0 - .4, d = s.z1 - s.z0 - .4, e = new THREE.MeshBasicMaterial({ color: '#f26a2e', transparent: true, opacity: .75, polygonOffset: true, polygonOffsetFactor: -1 }); for (const [x, z, ww, dd] of [[s.x0 + .2 + w / 2, s.z0 + .2, w, .08], [s.x0 + .2 + w / 2, s.z1 - .2, w, .08], [s.x0 + .2, s.z0 + .2 + d / 2, .08, d], [s.x1 - .2, s.z0 + .2 + d / 2, .08, d]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(ww, dd).rotateX(-H2), e); m.position.set(x, y, z); g.add(m); } }
  // 선거 바닥에 고인 물: 하늘을 비춤
  const wt = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, sky: { value: T.sky } }, vertexShader: 'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}', fragmentShader: `varying vec3 p;uniform float t;uniform sampler2D sky;void main(){vec3 v=normalize(p-cameraPosition);vec2 w=vec2(sin(p.x*5.+t*1.3+sin(p.z*3.))+sin(p.z*9.-t),cos(p.z*6.-t*1.1+sin(p.x*4.))+sin(p.x*8.+t))*.012;vec3 r=normalize(reflect(v,normalize(vec3(w.x,1.,w.y))));vec2 u=vec2(atan(r.z,-r.x)/6.28318,1.-acos(clamp(r.y,-1.,1.))/3.14159);u.x=fract(u.x+1.);vec3 c=pow(textureLod(sky,u,0.).rgb,vec3(1.));float f=.18+.8*pow(1.-max(0.,-v.y),3.);float m=smoothstep(.35,.62,.5+.28*sin(p.x*.9+1.)*cos(p.z*.8)+.2*sin(p.x*.37-p.z*.5));gl_FragColor=vec4(c*1.05,f*m);\n#include <colorspace_fragment>\n}` });
  const wm = new THREE.Mesh(new THREE.PlaneGeometry(10, 8).rotateX(-H2), wt); wm.position.set(58, -.975, 16); g.add(wm); g.water = wt; return g;
}

export class View {
  constructor(canvas, T, o) {
    this.mobile = o.mobile; this.r = new THREE.WebGLRenderer({ canvas, antialias: !o.mobile && !o.low, powerPreference: 'high-performance', stencil: false }); this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.02; this.r.autoClear = false;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.Fog('#c98f83', 40, 210); this.cam = new THREE.PerspectiveCamera(74, 1, .05, 600); this.cam.rotation.order = 'YXZ';
    this.vs = new THREE.Scene(); this.vcam = new THREE.PerspectiveCamera(54, 1, .01, 10); this.vm = new THREE.Group(); this.vm.scale.setScalar(.84); this.vs.add(this.vm);
    const lights = (s, k) => { s.add(new THREE.HemisphereLight('#c9c8f2', '#a5735a', 1.9 * k)); const d = new THREE.DirectionalLight('#ffd0a0', 2.9 * k); d.position.set(SUN[0] * 40, SUN[1] * 40, SUN[2] * 40); s.add(d); return d; };
    lights(this.scene, 1); lights(this.vs, .85).position.set(-3, 4, 2.5); const rimL = new THREE.DirectionalLight('#9fb0ff', 1.3); rimL.position.set(3, 1.5, -2); this.vs.add(rimL);
    this.world = buildWorld(T); this.scene.add(this.world); this.sky(T.sky); this.dynamic(); this.figs = new Map(); this.fx = new Map(); this.thrown = new Map(); this.guns = new Map(); this.kick = 0; this.bob = 0; this.vmKey = ''; this.sway = { x: 0, y: 0 }; this.drawT = 0; this.w = innerWidth; this.h = innerHeight; this.scale = 1; this.ft = 16; this.good = 0; this.quality(0); this.warm();
  }
  warm() { // 처음 보는 순간 멈칫하지 않도록 미리 준비
    const f = new Figure(0, 'enemy'); f.root.position.set(36, 0, 30); this.scene.add(f.root); this.cam.position.set(36, 1.6, 34); this.r.compile(this.scene, this.cam); this.r.compile(this.vs, this.vcam); this.scene.remove(f.root);
  }
  // 0 자동, 1 가볍게, 2 선명하게
  quality(q) { this.q = q; const d = devicePixelRatio || 1; this.max = q === 1 ? .75 : Math.min(d, q === 2 ? 2 : this.mobile ? 1.5 : 1.5); this.scale = Math.min(this.max, q === 0 ? (this.mobile ? 1.1 : 1) : this.max); this.good = 0; this.size(); }
  size(w = this.w, h = this.h) { this.w = w; this.h = h; this.r.setPixelRatio(this.scale); this.r.setSize(w, h, false); this.cam.aspect = this.vcam.aspect = w / h; this.cam.updateProjectionMatrix(); this.vcam.updateProjectionMatrix(); }
  // 프레임이 느리면 해상도를 낮추고, 여유가 있으면 천천히 올림
  adapt(ms) {
    if (ms > 250) return; this.ft += (ms - this.ft) * .06; if ((this.an = (this.an || 0) + 1) < 45) return; this.an = 0;
    const lo = this.mobile ? .6 : .5, hi = this.q === 0 ? Math.min(this.max, this.cap || 9) : this.max;
    if (this.ft > 19.5 && this.scale > lo) { if (this.rose) { this.cap = this.scale * .97; this.rose = false; } this.scale = Math.max(lo, this.scale * (this.ft > 30 ? .75 : .87)); this.good = 0; this.size(); } else if (this.ft < 17.4 && this.scale < hi - .02) { if (++this.good >= 5) { this.good = 0; this.rose = true; this.scale = Math.min(hi, this.scale * 1.12); this.size(); } } else this.rose = false;
  }
  sky(T) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(480, 40, 24), new THREE.MeshBasicMaterial({ map: T, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false })); s.position.set(W / 2, 0, D / 2); s.renderOrder = -1; this.scene.add(s);
    const sea = new THREE.Mesh(new THREE.CircleGeometry(470, 40), new THREE.MeshBasicMaterial({ color: '#7d6f8e' })); sea.rotation.x = -Math.PI / 2; sea.position.set(W / 2, -3, D / 2); this.scene.add(sea);
    const b = new Build(); for (let i = 0; i < 18; i++) { const a = i / 18 * 6.28 + hash(i), r = 180 + hash(i + 9) * 170, w = 26 + hash(i + 3) * 44, x = 36 + Math.cos(a) * r, z = 30 + Math.sin(a) * r; b.loft(i % 2 ? '#8d6f8c' : '#a07a86', [[x, -4, z, w, w * .8], [x + w * .1, w * .16, z, w * .62, w * .5], [x + w * .05, w * .3, z, w * .3, w * .24], [x, w * .37, z, w * .06, w * .05]], 9); } this.scene.add(new THREE.Mesh(b.geo(), vmat));
    const n = 160, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = Math.random() * 24; p[i * 3 + 1] = Math.random() * 7; p[i * 3 + 2] = Math.random() * 24; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); this.dust = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffdcae', size: .028, transparent: true, opacity: .55, depthWrite: false })); this.dust.frustumCulled = false; this.scene.add(this.dust);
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
  gunPoint(a) { const f = this.figs.get(a.id); if (!f) return [a.x, a.y + 1.4, a.z]; const v = new THREE.Vector3(0, .05, gunGeo(f.w, f.k).muzzle); f.gun.updateWorldMatrix(true, false); v.applyMatrix4(f.gun.matrixWorld); return [v.x, v.y, v.z]; }
  myMuzzle() { const c = this.cam, v = new THREE.Vector3(.16, -.13, -.8).applyQuaternion(c.quaternion).add(c.position); return [v.x, v.y, v.z]; }
  fired(k) { this.kick = Math.min(1.4, this.kick + .4 + k * 9); this.mf.visible = true; this.mfT = .04; }
  throwObj(id, kind, x, y, z, vx, vy, vz) { const c = { smoke: '#cfc8e8', fog: '#cfc8e8', flash: '#fff2c0', mud: '#5b4636', fire: '#ff8a3c', ping: '#ffd76a', kiln: '#8c4a32' }[kind]; const m = new THREE.Mesh(new THREE.SphereGeometry(kind === 'kiln' ? .22 : .11, 12, 8), new THREE.MeshBasicMaterial({ color: c })); m.position.set(x, y, z); this.scene.add(m); this.thrown.set(id, { m, vx, vy, vz, t: 0, kind }); }
  landObj(id) { const o = this.thrown.get(id); if (o) { this.scene.remove(o.m); this.thrown.delete(id); } }

  mkFx(f, ally) {
    const g = new THREE.Group(), ring = (r, c) => { const m = new THREE.Mesh(new THREE.RingGeometry(r - .1, r, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .8, depthWrite: false })); m.position.y = .06; g.add(m); return m; }, disc = (r, c, o) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.position.y = .04; g.add(m); return m; };
    g.position.set(f.x, f.y, f.z);
    if (f.k === 'smoke' || f.k === 'fog') { g.ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), this.smokeM(f.k === 'fog' ? '#8a80b8' : '#b9b2cf')); g.add(g.ball); }
    if (f.k === 'mud') { disc(f.r, '#4a3628', .9); ring(f.r, ally ? TEAM.ally : TEAM.enemy); }
    if (f.k === 'fire') { disc(f.r, '#e2491c', .55); ring(f.r, ally ? TEAM.ally : TEAM.enemy); }
    if (f.k === 'heal') { disc(f.r, '#7fd6a2', .22); ring(f.r, '#a8f0c4'); const b = new Build(); b.cyl('#7a4a34', .16, .12, .26, 0, .15, 0); b.cyl('#c9a27a', .1, .12, .06, 0, .3, 0); g.add(new THREE.Mesh(b.geo(), vmat)); }
    if (f.k === 'ping') { g.ring = ring(1, '#ffd76a'); }
    if (f.k === 'kiln') { ring(f.r, '#ff5a1f'); disc(f.r, '#ff5a1f', .2); const b = new Build(); b.loft('#9c5236', [[0, 0, 0, .3, .3], [0, .3, 0, .5, .5], [0, .6, 0, .4, .4], [0, .8, 0, .22, .22], [0, .86, 0, .27, .27]], 14); b.box('#ffb04a', .3, .2, .1, 0, .35, -.46); g.add(new THREE.Mesh(b.geo(), vmat)); }
    if (f.k === 'wall') { const b = new Build(); for (const k of f.cells || []) { const i = k % W, j = (k / W) | 0, h = H[k]; b.box('#f7f3ea', 1.02, 2.3, 1.02, i + .5 - f.x, h + 1.15 - f.y, j + .5 - f.z); for (let q = 0; q < 5; q++) b.box(q % 2 ? '#ffffff' : '#e3dccd', .5, .3, .5, i + .5 - f.x + (hash(k + q) - .5) * .9, h + .2 + q * .5 - f.y, j + .5 - f.z + (hash(k * 3 + q) - .5) * .9, hash(q), hash(k)); } g.add(new THREE.Mesh(b.geo(), vmat)); g.wall = true; g.born = 0; }
    g.f = f; this.scene.add(g); return g;
  }
  viewWeapon(w, char, skin) { const k = w + ':' + char + ':' + skin; if (k === this.vmKey) return; this.vmKey = k; this.vm.clear(); this.gun = viewGun(w, char, skin); this.vm.add(this.gun); this.drawT = .3; }

  // S: 상태, me: 내가 보는 인물(1인칭), opt: {fp, zoom, scope, speed, side}
  frame(dt, S, me, opt) {
    this.t = (this.t || 0) + dt; skinTime.value = this.t; this.world.water.uniforms.t.value = this.t; { const c = this.cam.position, p = this.dust.geometry.attributes.position, A = p.array; for (let i = 0; i < A.length; i += 3) { A[i] += dt * .16; A[i + 1] += Math.sin(this.t * .5 + i) * dt * .05; A[i] = c.x - 12 + ((A[i] - c.x + 12) % 24 + 24) % 24; A[i + 2] = c.z - 12 + ((A[i + 2] - c.z + 12) % 24 + 24) % 24; } p.needsUpdate = true; } const vis = new Set();
    for (const a of S.actors) {
      vis.add(a.id); const side = opt.team === undefined ? null : a.team === opt.team ? 'ally' : 'enemy'; let f = this.figs.get(a.id);
      if (!f || f.char !== a.char || f.side !== side) { if (f) { this.scene.remove(f.root, f.blob); f.dispose(); } f = new Figure(a.char, side); f.blob = new THREE.Mesh(this.blobG, this.blobM); this.scene.add(f.root, f.blob); this.figs.set(a.id, f); f.x = a.x; f.y = a.y; f.z = a.z; f.yaw = a.yaw; }
      const far = Math.hypot(a.x - f.x, a.z - f.z) > 4, k = far ? 1 : Math.min(1, dt * 16), px = f.x, pz = f.z; f.x += (a.x - f.x) * k; f.y += (a.y - f.y) * k; f.z += (a.z - f.z) * k; let dy = (a.yaw - f.yaw) % 6.28319; if (dy > 3.14159) dy -= 6.28319; if (dy < -3.14159) dy += 6.28319; f.yaw += dy * k;
      const sp = far ? 0 : Math.hypot(f.x - px, f.z - pz) / Math.max(dt, .001); f.sp = (f.sp || 0) + (sp - (f.sp || 0)) * Math.min(1, dt * 12);
      f.root.position.set(f.x, f.y, f.z); f.root.rotation.y = f.yaw; f.setGun(a.cur, +a.sk?.[a.cur] || 0); if ((f.lt = (f.lt || 0) - dt) <= 0) { f.lt = .12; f.lv = map.cast(f.x, f.y + 1.2, f.z, ...SUN, 40).hit ? .62 : 1.08; } f.lit(f.lv, dt); f.pose(dt, a, a.alive ? f.sp : 0, -(Math.sin(f.yaw) * (f.x - px) + Math.cos(f.yaw) * (f.z - pz)));
      const self = opt.fp && me && a.id === me.id; f.root.visible = !self && !(a.alive === false && f.dead >= 1 && S.phase === 'buy') && a.shown !== false; f.blob.visible = f.root.visible; f.blob.position.set(f.x, map.hAt(f.x, f.z) + .03, f.z); if (map.hAt(f.x, f.z) > f.y + 1) f.blob.visible = false;
      f.reveal(side === 'enemy' && a.alive && a.rev > 0);
    }
    for (const [id, f] of this.figs) if (!vis.has(id)) { this.scene.remove(f.root, f.blob); f.dispose(); this.figs.delete(id); }
    // 바닥에 떨어진 총
    const gv = new Set(); for (const d of S.drops || []) { gv.add(d.id); let g = this.guns.get(d.id); if (!g) { g = new THREE.Group(); const m = new THREE.Mesh(gunGeo(d.w, d.s).geo, gunMatOf(d.s)); m.rotation.set(0, d.r, Math.PI / 2); m.position.y = .07; m.scale.setScalar(1.15); const r = new THREE.Mesh(new THREE.RingGeometry(.42, .47, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd257', transparent: true, opacity: .7, depthWrite: false })); r.position.y = .03; g.add(m, r); g.position.set(d.x, d.y, d.z); this.scene.add(g); this.guns.set(d.id, g); } }
    for (const [id, g] of this.guns) if (!gv.has(id)) { this.scene.remove(g); this.guns.delete(id); }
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
    if (fp) { this.viewWeapon(me.cur, me.char, +me.sk?.[me.cur] || 0); const sp = opt.speed || 0; this.bob += dt * (2 + sp * 1.9); const z = opt.zoom || 0, b = Math.min(1, sp / 5) * (1 - z * .8), long = this.gun.userData.long, u = opt.reload || 0, rl = Math.sin(Math.min(1, u) * Math.PI);
      this.sway.x += (0 - this.sway.x) * Math.min(1, dt * 9); this.sway.y += (0 - this.sway.y) * Math.min(1, dt * 9);
      this.vm.position.set((long ? .17 : .15) * (1 - z) + Math.cos(this.bob) * .008 * b + this.sway.x, -.19 + z * (.19 - .84 * this.gun.userData.sight) - Math.abs(Math.sin(this.bob)) * .011 * b - this.drawT * .7 - rl * .1 + this.sway.y, -.5 + this.kick * .055 + z * .06); this.vm.rotation.set(this.kick * .07 + rl * .45 - this.drawT * 1.5 + (me.cur === 0 ? -this.kick * 1.2 : 0), .03 * (1 - z) + (me.cur === 0 ? this.kick * .8 : 0), rl * .5); if (this.mf.visible) { this.mf.position.set(this.vm.position.x, this.vm.position.y + .05, this.vm.position.z + (this.gun.userData.muzzle - .05) * .82); this.mf.rotation.z = Math.random() * 6; this.mf.scale.setScalar(me.cur === 7 || me.cur === 4 ? 1.6 : 1); if (me.cur === 0) this.mf.visible = false; } }
    const R = this.r; R.clear(); R.render(this.scene, this.cam); if (fp) { R.clearDepth(); R.render(this.vs, this.vcam); }
  }
  // 상점과 인물 고르기에 쓰는 그림
  snap(obj, w, h, setup) {
    const s = new THREE.Scene(); s.add(new THREE.HemisphereLight('#ffffff', '#c89a80', 2.2)); const d = new THREE.DirectionalLight('#fff0d8', 3); d.position.set(-2, 3, -3); s.add(d); const e = new THREE.DirectionalLight('#8fa0ff', 1.2); e.position.set(3, 1, 3); s.add(e); s.add(obj); const c = new THREE.PerspectiveCamera(24, w / h, .1, 20); setup(c);
    const t = new THREE.WebGLRenderTarget(w * 2, h * 2, { samples: 4, colorSpace: THREE.SRGBColorSpace }), R = this.r, a = R.getClearAlpha(); R.setRenderTarget(t); R.setClearColor(0, 0); R.clear(); R.render(s, c); const px = new Uint8Array(w * h * 16); R.readRenderTargetPixels(t, 0, 0, w * 2, h * 2, px); R.setRenderTarget(null); t.dispose();
    const cv = document.createElement('canvas'); cv.width = w * 2; cv.height = h * 2; const g = cv.getContext('2d'), im = g.createImageData(w * 2, h * 2);
    for (let y = 0; y < h * 2; y++) for (let x = 0; x < w * 2; x++) { const i = (y * w * 2 + x) * 4, j = ((h * 2 - 1 - y) * w * 2 + x) * 4; for (let k = 0; k < 3; k++) im.data[i + k] = px[j + k]; im.data[i + 3] = px[j + 3]; } g.putImageData(im, 0, 0); return cv.toDataURL();
  }
  gunPic(i, skin = 0) { const G = gunGeo(i, skin), m = new THREE.Mesh(G.geo, gunMatOf(skin)); G.geo.computeBoundingBox(); const b = G.geo.boundingBox, cz = (b.min.z + b.max.z) / 2, cy = (b.min.y + b.max.y) / 2, l = Math.max(.42, b.max.z - b.min.z); return this.snap(m, 180, 72, (c) => { c.position.set(-l * 1.12, cy + .06, cz - .08); c.lookAt(0, cy, cz); }); }
  charPic(i) { const f = new Figure(i, null); f.pose(.01, { alive: true, ground: true, pitch: 0 }, 0, 0); return this.snap(f.root, 150, 170, (c) => { c.position.set(-.62, 1.66, -1.75); c.lookAt(.0, 1.5, 0); }); }
}
