// 만조 - 코드로 빚은 3D 모형 (무기, 인물). 외부 모델 파일은 쓰지 않습니다.
import * as THREE from '../lib/three.module.js';
import { CHARS } from './data.js';

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), SC = new THREE.Vector3(), N3 = new THREE.Matrix3();
// 색이 입혀진 조각을 모아 메시 하나로 합침
export class Build {
  constructor() { this.p = []; this.n = []; this.c = []; }
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, c = new THREE.Color(color);
    M4.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), SC.set(sx, sy, sz)); N3.getNormalMatrix(M4);
    for (let i = 0; i < P.count; i++) {
      V.fromBufferAttribute(P, i).applyMatrix4(M4); this.p.push(V.x, V.y, V.z);
      V.fromBufferAttribute(N, i).applyMatrix3(N3).normalize(); this.n.push(V.x, V.y, V.z); this.c.push(c.r, c.g, c.b);
    }
    return this;
  }
  box(color, w, h, d, x, y, z, rx, ry, rz) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
  cyl(color, r1, r2, h, x, y, z, rx, ry, rz, seg = 10) { return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), color, x, y, z, rx, ry, rz); }
  ball(color, r, x, y, z, sx = 1, sy = 1, sz = 1) { return this.add(new THREE.SphereGeometry(r, 14, 10), color, x, y, z, 0, 0, 0, sx, sy, sz); }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
}
const H = Math.PI / 2;
const WOOD = '#8a5a35', DW = '#5c3a24', IRON = '#39404a', BR = '#d3a146', SALT = '#e9e2d3', SEA = '#4f9a94', ROPE = '#c9b48a', INK = '#23283a';

// 총구는 -z 방향, 원점은 손잡이
const GUNS = [
  (b) => { b.box(WOOD, .035, .04, .13, 0, 0, .02); b.box('#dfe3e6', .012, .05, .17, 0, .01, -.12); b.box('#dfe3e6', .012, .035, .08, 0, .03, -.23, .5); b.cyl(BR, .026, .026, .02, 0, 0, -.045, H); return -.25; },
  (b) => { b.box(SALT, .045, .055, .2, 0, .04, -.06); b.box(IRON, .04, .03, .2, 0, .005, -.05); b.box(WOOD, .04, .12, .055, 0, -.06, .03, .22); b.cyl(IRON, .014, .014, .05, 0, .045, -.18, H); b.ball(SEA, .018, .02, .045, .01); b.box(BR, .012, .016, .02, 0, .075, -.145); return -.21; },
  (b) => { b.cyl(IRON, .021, .025, .26, 0, .06, -.19, H); b.cyl(BR, .046, .046, .085, 0, .035, -.02, H, 0, 0, 6); b.box(IRON, .035, .05, .14, 0, .015, -.02); b.box(DW, .042, .14, .06, 0, -.075, .055, .4); b.box(BR, .012, .03, .03, 0, .09, .05, -.4); b.box(BR, .01, .024, .014, 0, .094, -.3); b.cyl(BR, .028, .028, .02, 0, .06, -.31, H); return -.33; },
  (b) => { b.box(SEA, .055, .075, .3, 0, .035, -.07); b.cyl(IRON, .022, .022, .13, 0, .05, -.28, H); b.cyl(BR, .05, .05, .05, 0, -.045, -.12, 0, 0, H, 16); b.cyl(SALT, .035, .035, .055, 0, -.045, -.12, 0, 0, H, 12); b.box(WOOD, .04, .12, .05, 0, -.07, .06, .25); b.box(IRON, .02, .03, .17, 0, .03, .15); b.box(WOOD, .035, .09, .03, 0, .01, .24); b.box(IRON, .014, .03, .05, 0, .09, -.02); return -.35; },
  (b) => { for (const x of [-.022, .022]) b.cyl(IRON, .02, .024, .44, x, .05, -.32, H); b.cyl(BR, .05, .062, .05, 0, .05, -.53, H, 0, 0, 14); b.box(WOOD, .075, .06, .2, 0, .01, -.27); b.box(IRON, .06, .085, .17, 0, .03, -.03); b.box(DW, .045, .09, .26, 0, -.02, .16, -.18); b.box(ROPE, .08, .065, .02, 0, .01, -.2); b.box(ROPE, .08, .065, .02, 0, .01, -.34); b.box(DW, .04, .1, .05, 0, -.055, .04, .35); return -.56; },
  (b) => { b.box(SALT, .05, .07, .34, 0, .035, -.1); for (const [x, y] of [[0, .062], [-.018, .034], [.018, .034]]) b.cyl(IRON, .011, .011, .34, x, y, -.42, H, 0, 0, 8); b.cyl(BR, .034, .034, .025, 0, .044, -.38, H); b.cyl(BR, .034, .034, .025, 0, .044, -.56, H); b.box(SEA, .04, .13, .07, 0, -.06, -.1, -.15); b.box(WOOD, .04, .11, .05, 0, -.055, .05, .3); b.box(WOOD, .042, .08, .22, 0, .01, .18, -.08); b.cyl(IRON, .022, .022, .12, 0, .105, -.05, H); b.box(IRON, .015, .03, .04, 0, .085, -.05); return -.6; },
  (b) => { b.box(INK, .055, .08, .36, 0, .035, -.1); b.box('#c4552d', .058, .03, .3, 0, .06, -.12); b.box(WOOD, .058, .055, .2, 0, .035, -.36); b.cyl(IRON, .015, .015, .24, 0, .045, -.55, H); b.cyl(BR, .024, .019, .06, 0, .045, -.66, H); b.box(IRON, .04, .17, .075, 0, -.08, -.14, -.32); b.box(BR, .042, .02, .08, 0, -.155, -.168, -.32); b.box(DW, .04, .11, .05, 0, -.055, .05, .3); b.box(DW, .042, .1, .2, 0, .005, .2, -.1); b.box(BR, .044, .1, .015, 0, -.005, .305, -.1); b.box(IRON, .012, .04, .02, 0, .095, -.42); b.box(IRON, .03, .03, .06, 0, .09, .02); return -.7; },
  (b) => { b.box(DW, .05, .06, .52, 0, .01, -.12); b.cyl(IRON, .018, .021, .66, 0, .055, -.55, H); b.cyl(BR, .03, .03, .07, 0, .055, -.88, H, 0, 0, 8); b.cyl(BR, .036, .03, .2, 0, .135, -.06, H, 0, 0, 14); b.cyl(BR, .044, .036, .07, 0, .135, -.2, H, 0, 0, 14); b.cyl('#9fe0e0', .038, .038, .006, 0, .135, -.237, H, 0, 0, 14); b.box(IRON, .02, .05, .03, 0, .09, -.12); b.box(IRON, .02, .05, .03, 0, .09, 0); b.box(DW, .045, .12, .24, 0, -.02, .22, -.12); b.box(SALT, .05, .1, .05, 0, -.03, .32, -.12); b.box(WOOD, .04, .1, .05, 0, -.06, .06, .35); b.cyl(IRON, .008, .008, .08, .05, .05, .06, 0, 0, H); b.ball(BR, .017, .09, .05, .06); b.box(IRON, .035, .08, .07, 0, -.05, -.1); return -.92; },
];
export const vmat = new THREE.MeshLambertMaterial({ vertexColors: true });
const cache = [];
export function gunGeo(i) { if (!cache[i]) { const b = new Build(), z = GUNS[i](b); cache[i] = { geo: b.geo(), muzzle: z }; } return cache[i]; }

export function coreGeo() { // 조수핵: 놋쇠 틀에 든 바닷물 구슬
  const b = new Build(); b.cyl(BR, .2, .24, .08, 0, .04, 0); b.cyl(BR, .16, .16, .05, 0, .55, 0);
  for (let i = 0; i < 4; i++) { const a = i * H + .4; b.cyl(BR, .018, .018, .46, Math.cos(a) * .17, .3, Math.sin(a) * .17); }
  b.add(new THREE.TorusGeometry(.06, .014, 6, 14), BR, 0, .63, 0); return b.geo();
}

// ---------- 인물 ----------
const HATS = [
  (b, c) => { // 해루: 물안경과 젖은 머리
    b.ball('#1c1f2b', .165, 0, .03, .015, 1, 1.02, 1.05); b.ball(c.accent, .15, 0, .01, -.03, 1.02, .5, 1); b.box('#0e2a3a', .2, .075, .05, 0, .02, -.135); b.box(c.accent, .23, .02, .04, 0, .065, -.13); b.box(c.accent, .23, .02, .04, 0, -.022, -.13);
    b.cyl('#1c1f2b', .05, .02, .22, 0, .0, .17, .7); },
  (b, c) => { // 소연: 넓은 삿갓과 가리개
    b.add(new THREE.ConeGeometry(.36, .2, 20), '#d9cba6', 0, .15, 0); b.cyl(c.dark, .365, .365, .015, 0, .055, 0, 0, 0, 0, 20); b.cyl(c.accent, .15, .19, .2, 0, -.06, -.01); b.ball(c.dark, .03, 0, .26, 0); },
  (b, c) => { // 도담: 두건과 수염
    b.ball(c.accent, .172, 0, .05, 0, 1.02, .82, 1.04); b.box(c.accent, .3, .055, .3, 0, .035, .01); b.cyl(c.accent, .02, .05, .2, .08, -.03, .19, .5, 0, .4); b.ball('#4a3426', .11, 0, -.1, -.08, 1.15, 1, .9); },
  (b, c) => { // 라온: 상투와 방울 귀고리
    b.ball('#3b1f19', .168, 0, .04, .02, 1.02, 1, 1.03); b.ball('#3b1f19', .075, 0, .23, .03); b.cyl(c.accent, .055, .06, .035, 0, .18, .03); b.box(c.color, .3, .04, .3, 0, .075, 0); for (const x of [-.17, .17]) { b.cyl(c.accent, .018, .042, .07, x, -.09, 0); b.ball(c.accent, .016, x, -.135, 0); } },
  (b, c) => { // 불무: 가마 탈과 두건
    b.ball(c.dark, .19, 0, .015, .03, 1.02, 1.12, 1.05); b.cyl('#8c4a32', .12, .13, .26, 0, -.02, -.08, 0, 0, 0, 8); for (const x of [-.05, .05]) b.box(c.accent, .045, .022, .02, x, .02, -.197); b.box(c.accent, .09, .012, .02, 0, -.07, -.2); b.cyl('#8c4a32', .035, .045, .12, .09, .19, .02); },
];
const SKIN = ['#d9a27c', '#f0cdb0', '#b97f58', '#e3b08a', '#c48e68'];
function body(i) {
  const c = CHARS[i], b = new Build(), big = i === 2 ? 1.16 : 1; // 원점 = 골반
  b.add(new THREE.CylinderGeometry(.17 * big, .18 * big, .2, 10), c.dark, 0, .02, 0, 0, 0, 0, 1, 1, .68); b.add(new THREE.CylinderGeometry(.215 * big, .165 * big, .38, 10), c.color, 0, .3, 0, 0, 0, 0, 1, 1, .66); b.add(new THREE.SphereGeometry(.215 * big, 12, 8), c.color, 0, .48, 0, 0, 0, 0, 1, .42, .66); b.cyl(SKIN[i], .055, .065, .1, 0, .6, 0);
  b.add(new THREE.CylinderGeometry(.19 * big, .185 * big, .06, 10), '#efe7d6', 0, .12, 0, 0, 0, 0, 1, 1, .72); b.box(c.accent, .07, .07, .02, .08, .12, -.13);
  if (i === 0) { b.cyl('#e0b040', .075, .075, .38, -.09, .33, .17); b.cyl('#e0b040', .075, .075, .38, .09, .33, .17); b.box(c.dark, .3, .3, .02, 0, .32, -.115); }
  if (i === 1) { b.cyl(c.color, .2, .34, .42, 0, -.12, .01, 0, 0, 0, 12); b.box(c.accent, .08, .36, .02, .03, .36, -.125, 0, 0, .3); b.cyl('#7c6b58', .07, .09, .16, -.24, .02, .05); }
  if (i === 2) { b.box('#eeeae0', .34, .32, .2, 0, .36, .21); b.box('#d6cfc0', .2, .12, .18, 0, .58, .2); b.box(c.dark, .06, .42, .02, -.12, .34, -.125); b.box(c.dark, .06, .42, .02, .12, .34, -.125); }
  if (i === 3) { b.cyl(c.dark, .22, .3, .34, 0, -.08, .02, 0, 0, 0, 10); b.box(c.accent, .4, .035, .26, 0, .2, 0); b.box(c.dark, .34, .56, .03, 0, .2, .16, .12); b.cyl(c.accent, .03, .1, .14, .2, 0, .13); }
  if (i === 4) { b.box('#5b3b2c', .34, .62, .03, 0, .12, -.13); b.box(c.dark, .46, .1, .27, 0, .54, 0); b.cyl('#8c4a32', .12, .1, .28, 0, .34, .2); b.cyl(c.accent, .07, .07, .02, 0, .485, .2); }
  return b.geo();
}
function head(i) { const b = new Build(); b.ball(SKIN[i], .15, 0, 0, 0, .95, 1.08, 1); if (i !== 4 && i !== 0) for (const x of [-.052, .052]) b.ball('#22202a', .017, x, .01, -.142); HATS[i](b, CHARS[i]); return b.geo(); }
function leg(i) { const c = CHARS[i], b = new Build(); b.cyl(c.dark, .092, .075, .44, 0, -.2, 0); b.cyl(i === 0 ? c.color : c.dark, .072, .06, .36, 0, -.56, .01); b.box(i === 0 ? c.accent : '#2a2320', .12, .1, .26, 0, -.79, -.03); if (i === 0) b.box(c.accent, .15, .03, .2, 0, -.82, -.2); return b.geo(); }
function arms(i) { // 총을 받쳐 든 두 팔. 원점 = 어깨 중심
  const c = CHARS[i], b = new Build(), w = i === 2 ? .25 : .215;
  const limb = (x0, y0, z0, x1, y1, z1, r, col) => { const d = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0), l = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), e = new THREE.Euler().setFromQuaternion(q); b.cyl(col, r * .85, r, l, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, e.x, e.y, e.z); };
  limb(w, 0, 0, .26, -.22, -.12, .062, c.color); limb(.26, -.22, -.12, .13, -.14, -.34, .05, SKIN[i]); b.ball(c.dark, .055, .12, -.13, -.36);
  limb(-w, 0, 0, -.2, -.2, -.24, .062, c.color); limb(-.2, -.2, -.24, .08, -.1, -.56, .05, SKIN[i]); b.ball(c.dark, .055, .09, -.09, -.58);
  b.ball(c.color, .078, w - .015, -.012, 0); b.ball(c.color, .078, -w + .015, -.012, 0); return b.geo();
}
const parts = [];
const hull = (geo, k) => { // 윤곽선용으로 부풀린 껍질
  const g = geo.clone(), p = g.attributes.position, key = (i) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`, n = g.attributes.normal, acc = new Map();
  for (let i = 0; i < p.count; i++) { const q = key(i), a = acc.get(q) || [0, 0, 0]; a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); acc.set(q, a); }
  const keys = []; for (let i = 0; i < p.count; i++) keys.push(key(i));
  for (let i = 0; i < p.count; i++) { const a = acc.get(keys[i]), l = Math.hypot(...a) || 1; p.setXYZ(i, p.getX(i) + a[0] / l * k, p.getY(i) + a[1] / l * k, p.getZ(i) + a[2] / l * k); }
  return g;
};
const getParts = (i) => parts[i] ||= Object.fromEntries(Object.entries({ body: body(i), head: head(i), leg: leg(i), arms: arms(i) }).flatMap(([k, g]) => [[k, g], [k + 'H', hull(g, .018)]]));

export const TEAM = { ally: '#ffd257', enemy: '#ff2f86' };
const hullMat = (color, through) => new THREE.MeshBasicMaterial({ color, side: through ? THREE.FrontSide : THREE.BackSide, depthTest: !through, transparent: !!through, opacity: through ? .55 : 1, fog: false });
export const hullMats = { ally: hullMat(TEAM.ally), enemy: hullMat(TEAM.enemy), reveal: hullMat(TEAM.enemy, true) };

export class Figure {
  constructor(char, side) {
    this.char = char; const P = getParts(char), g = this.root = new THREE.Group(); this.hulls = [];
    const mk = (n, parent, x, y, z) => { const m = new THREE.Mesh(P[n], vmat); m.castShadow = true; m.position.set(x, y, z); parent.add(m); if (side) { const h = new THREE.Mesh(P[n + 'H'], hullMats[side]); m.add(h); this.hulls.push(h); } return m; };
    this.hip = new THREE.Group(); this.hip.position.y = .86; g.add(this.hip);
    this.body = mk('body', this.hip, 0, 0, 0); this.head = mk('head', this.hip, 0, .76, 0); this.arms = mk('arms', this.hip, 0, .5, 0);
    this.l = mk('leg', g, -.1, .86, 0); this.r = mk('leg', g, .1, .86, 0);
    this.gun = new THREE.Mesh(gunGeo(1).geo, vmat); this.gun.position.set(.12, -.08, -.38); this.arms.add(this.gun);
    this.side = side; this.w = 1; this.phase = 0; this.dead = 0; this.kick = 0; this.rev = false;
  }
  setGun(i) { if (i !== this.w) { this.w = i; this.gun.geometry = gunGeo(i).geo; } }
  reveal(on) { if (on === this.rev || !this.side) return; this.rev = on; for (const h of this.hulls) { h.material = on ? hullMats.reveal : hullMats[this.side]; h.renderOrder = on ? 5 : 0; } }
  pose(dt, a, sp, fwd) { // a: pitch crouch alive ground
    const cr = this.cr = (this.cr || 0) + ((a.crouch ? 1 : 0) - (this.cr || 0)) * Math.min(1, dt * 12);
    this.phase += sp * dt * 2.3; const s = Math.sin(this.phase) * Math.min(1, sp / 4) * .75 * (fwd < -.3 ? -1 : 1), y = .86 - cr * .4;
    if (!a.alive) {
      this.dead = Math.min(1, this.dead + dt * 2.6); const d = 1 - (1 - this.dead) ** 2; this.root.rotation.x = d * 1.5; this.root.position.y += .12 * d; this.arms.rotation.x = d * -1; this.head.rotation.x = d * .5; return;
    }
    this.dead = 0; this.root.rotation.x = 0; this.kick *= Math.exp(-dt * 14);
    this.hip.position.y = y + Math.abs(Math.cos(this.phase)) * .03 * Math.min(1, sp / 4); this.l.position.y = this.r.position.y = y;
    this.l.scale.y = this.r.scale.y = 1 - cr * .465; this.l.rotation.x = s + cr * .2; this.r.rotation.x = -s - cr * .2; if (!a.ground) { this.l.rotation.x = .5; this.r.rotation.x = -.3; }
    this.arms.rotation.x = a.pitch + this.kick * .25; this.head.rotation.x = a.pitch * .7; this.body.rotation.x = -cr * .22 - Math.min(.12, sp * .015); this.hip.rotation.y = -.12;
  }
}

// 1인칭 손과 무기
export function viewGun(w, char) {
  const g = new THREE.Group(), G = gunGeo(w), c = CHARS[char], m = new THREE.Mesh(G.geo, vmat); g.add(m);
  const b = new Build(), long = w >= 3, hz = [0, 0, 0, -.2, -.3, -.3, -.36, -.34][w];
  b.ball(SKIN[char], .036, 0, -.05, .05, .9, 1.2, 1); b.box(SKIN[char], .016, .02, .075, .026, .0, .0); b.cyl(c.color, .042, .058, .34, .03, -.16, .22, 1.0, 0, .12); b.cyl(c.accent, .044, .046, .012, .008, -.088, .093, 1.0, 0, .12);
  if (long) { b.ball(SKIN[char], .038, -.012, -.012, hz, 1.05, .8, 1.3); b.cyl(c.color, .042, .06, .42, -.1, -.13, hz + .17, 1.05, 0, -.45); b.cyl(c.dark, .044, .046, .02, -.03, -.045, hz + .045, 1.05, 0, -.45); }
  else if (w) { b.ball(SKIN[char], .036, -.02, -.075, .04, 1, 1.1, 1); b.cyl(c.color, .042, .058, .34, -.13, -.17, .17, 1.0, 0, -.65); }
  const h = new THREE.Mesh(b.geo(), vmat); g.add(h); g.userData = { muzzle: G.muzzle, long, w }; return g;
}
