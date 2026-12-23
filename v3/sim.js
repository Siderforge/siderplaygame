// 만조 - 경기 규칙과 봇. 화면 코드가 없어 방장 브라우저에서도, Node 테스트에서도 그대로 돕니다.
import * as map from './map.js';
import { WEAPONS, ARMOR, CHARS, BOT_NAMES, RULES, EYE, EYE_C } from './data.js';

const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export const eyeOf = (a) => a.y + (a.crouch ? EYE_C : EYE);
export const dirOf = (yaw, pitch) => { const c = Math.cos(pitch); return [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c]; };
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const LEVELS = [
  { react: .62, turn: 4.2, err: .062, head: .1, burst: .55, fov: .75 },
  { react: .4, turn: 6.5, err: .037, head: .26, burst: .75, fov: .9 },
  { react: .25, turn: 10, err: .021, head: .45, burst: .95, fov: 1.05 },
];

export function newState() {
  return { phase: 'lobby', t: 0, round: 0, score: [0, 0], atk: 0, loss: [0, 0], target: 5, level: 1, actors: [], core: { st: 'none', x: 0, y: 0, z: 0, by: -1, t: 0, site: -1 }, fx: [], drops: [], win: -1, why: '' };
}

// 광선과 사람: 0 머리 1 몸 2 다리, 없으면 null
export function rayActor(ox, oy, oz, dx, dy, dz, a) {
  const c = a.crouch ? .5 : 0, hy = a.y + 1.62 - c, px = a.x - ox, pz = a.z - oz;
  { // 머리 (얼굴이 향한 쪽으로 조금 앞)
    const hx = px - Math.sin(a.yaw) * .04, hz = pz - Math.cos(a.yaw) * .04, y = hy - oy, b = hx * dx + y * dy + hz * dz;
    const d2 = hx * hx + y * y + hz * hz - b * b; if (b > 0 && d2 < .19 * .19) return { t: b - Math.sqrt(.19 * .19 - d2), part: 0 };
  }
  const A = dx * dx + dz * dz; if (A < 1e-8) return null;
  const B = px * dx + pz * dz, C = px * px + pz * pz - .32 * .32, q = B * B - A * C; if (q < 0) return null;
  const t = (B - Math.sqrt(q)) / A; if (t < 0) return null;
  const y = oy + dy * t; if (y < a.y || y > hy - .12) return null;
  return { t, part: y < a.y + .8 - c * .6 ? 2 : 1 };
}
export function shoot(S, me, ox, oy, oz, d, max = 90) {
  const w = map.cast(ox, oy, oz, d[0], d[1], d[2], max); let best = w.t, res = { t: w.t, hit: w.hit, nx: w.nx, ny: w.ny, nz: w.nz, target: null, part: 1 };
  for (const a of S.actors) {
    if (!a.alive || a.id === me.id || a.team === me.team) continue;
    const h = rayActor(ox, oy, oz, d[0], d[1], d[2], a);
    if (h && h.t < best) { best = h.t; res = { t: h.t, hit: true, nx: 0, ny: 0, nz: 0, target: a, part: h.part }; }
  }
  return res;
}
export function smokeBlocks(S, ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1;
  for (const f of S.fx) {
    if (f.k !== 'smoke' && f.k !== 'fog') continue;
    const r = f.r, t = clamp(((f.x - ax) * dx + (f.y - ay) * dy + (f.z - az) * dz) / (l * l), 0, 1);
    const d = Math.hypot(ax + dx * t - f.x, (ay + dy * t - f.y) * (f.k === 'fog' ? 1.6 : 1), az + dz * t - f.z);
    if (d < r * .86) return true;
  }
  return false;
}

export class Sim {
  constructor() { this.S = newState(); this.ev = []; this.nextId = 1; this.fxId = 1; this.proj = []; this.senseT = 0; this.brains = new Map(); this.dynKey = ''; this.vis = new Map(); }
  emit(...e) { this.ev.push(e); }
  drain() { const e = this.ev; this.ev = []; return e; }
  get(id) { return this.S.actors.find((a) => a.id === id); }

  addActor(name, team, char, bot) {
    const a = {
      id: this.nextId++, name, team, char, bot, x: 36, y: 0, z: 30, vx: 0, vy: 0, vz: 0, ground: true, yaw: 0, pitch: 0, crouch: false, walk: false, use: false,
      hp: 100, sh: 0, alive: false, money: RULES.startMoney, prim: 0, sec: 1, cur: 1, armor: 0, k: 0, d: 0, a: 0, q: 0, e: 0, u: 0, tp: 0, prog: 0,
      slow: 0, stun: 0, rev: 0, rush: 0, guard: 0, guardT: 0, seen: 0, blind: 0, hurtBy: {}, noDrop: 0, lock: false, sk: '00000000',
    };
    this.S.actors.push(a); return a;
  }
  smallTeam() { const n = [0, 0]; for (const a of this.S.actors) if (!a.bot) n[a.team]++; return n[1] < n[0] ? 1 : 0; }
  // 사람이 들어오면 봇 자리를 이어받음
  join(name, char, team) {
    const S = this.S; if (team === undefined) team = this.smallTeam();
    if (S.phase !== 'lobby') {
      const b = S.actors.find((a) => a.bot && a.team === team) || S.actors.find((a) => a.bot);
      if (!b) return null;
      b.bot = false; b.name = name; b.tp++; this.brains.delete(b.id); return b;
    }
    if (S.actors.filter((a) => a.team === team).length >= 5) team = 1 - team;
    if (S.actors.filter((a) => a.team === team).length >= 5) return null;
    return this.addActor(name, team, char, false);
  }
  leave(id) {
    const a = this.get(id); if (!a) return;
    if (this.S.phase === 'lobby') this.S.actors = this.S.actors.filter((b) => b !== a);
    else { a.bot = true; a.name = pick(BOT_NAMES); a.use = false; a.vx = a.vz = 0; }
  }
  start() {
    const S = this.S; S.actors = S.actors.filter((a) => !a.bot);
    const names = [...BOT_NAMES].sort(() => Math.random() - .5);
    for (const team of [0, 1]) {
      const used = new Set(S.actors.filter((a) => a.team === team).map((a) => a.char));
      while (S.actors.filter((a) => a.team === team).length < 5) {
        const free = CHARS.map((_, i) => i).filter((i) => !used.has(i)), c = free.length ? pick(free) : 0; used.add(c);
        this.addActor(names.pop(), team, c, true);
      }
    }
    for (const a of S.actors) Object.assign(a, { k: 0, d: 0, a: 0, u: 0, alive: false, lock: a.bot });
    S.score = [0, 0]; S.loss = [0, 0]; S.round = 0; S.fx = []; S.drops = []; S.atk = Math.random() < .5 ? 0 : 1; this.freshEconomy();
    if (S.actors.some((a) => !a.bot)) { S.phase = 'pick'; S.t = RULES.pick; this.emit('pick'); } else this.startRound();
  }
  // 요원 확정: 같은 편과 겹치면 봇이나 아직 고르는 사람이 비켜 줌
  lockIn(a) {
    const mates = this.S.actors.filter((b) => b.team === a.team && b !== a); if (mates.some((b) => !b.bot && b.lock && b.char === a.char)) return; a.lock = true;
    for (const b of mates) if (b.char === a.char) { const used = new Set(this.S.actors.filter((o) => o.team === a.team && o !== b).map((o) => o.char)), free = CHARS.map((_, i) => i).filter((i) => !used.has(i)); if (free.length) b.char = pick(free); }
    this.emit('lock', a.id); if (this.S.actors.every((b) => b.lock)) this.S.t = Math.min(this.S.t, 2.5);
  }
  freshEconomy() { for (const a of this.S.actors) { a.money = RULES.startMoney; a.prim = 0; a.sec = 1; a.armor = a.sh = 0; a.alive = false; } }
  startRound() {
    const S = this.S; S.round++; S.fx = []; S.drops = []; this.proj = []; S.win = -1; S.why = '';
    const half = S.target - 1;
    if (S.round === half + 1) { S.atk = 1 - S.atk; S.loss = [0, 0]; this.freshEconomy(); this.emit('half'); }
    const n = { atk: 0, def: 0 };
    for (const a of S.actors) {
      if (!a.alive) { a.prim = 0; a.sec = 1; a.sh = 0; }
      const side = a.team === S.atk ? 'atk' : 'def', p = map.SPAWNS[side][n[side]++ % 5];
      Object.assign(a, {
        x: p[0], z: p[1], y: 0, vx: 0, vy: 0, vz: 0, ground: true, yaw: side === 'atk' ? 0 : Math.PI, pitch: 0, hp: 100, alive: true, crouch: false, use: false, prog: 0,
        q: CHARS[a.char].q.n, e: CHARS[a.char].e.n, slow: 0, stun: 0, rev: 0, rush: 0, guard: 0, guardT: 0, seen: 0, blind: 0, hurtBy: {}, cur: a.prim || a.sec, noDrop: 0,
      });
      a.tp++;
    }
    const atk = S.actors.filter((a) => a.team === S.atk), human = atk.filter((a) => !a.bot), c = human.length ? pick(human) : pick(atk);
    S.core = { st: 'held', x: 0, y: 0, z: 0, by: c.id, t: 0, site: -1 };
    S.phase = 'buy'; S.t = RULES.buy; this.planTeams();
    for (const a of S.actors) if (a.bot) this.botBuy(a);
    this.emit('round', S.round);
  }
  endRound(win, why) {
    const S = this.S; if (S.phase === 'end' || S.phase === 'over') return;
    S.phase = 'end'; S.t = RULES.end; S.win = win; S.why = why; S.score[win]++;
    for (const a of S.actors) {
      a.prog = 0; const w = a.team === win;
      a.money = Math.min(RULES.maxMoney, a.money + (w ? RULES.win : RULES.loss + Math.min(S.loss[a.team], 2) * RULES.lossStep));
    }
    S.loss[win] = 0; S.loss[1 - win]++;
    this.emit('end', win, why);
  }

  // 사람과 봇이 똑같이 쓰는 행동
  act(id, m) {
    const S = this.S, a = this.get(id); if (!a || !Array.isArray(m)) return;
    const live = a.alive && S.phase !== 'lobby';
    switch (m[0]) {
      case 'mv': if (live) { [, a.x, a.y, a.z, a.yaw, a.pitch] = m; const f = m[6]; a.crouch = !!(f & 1); a.walk = !!(f & 2); a.use = !!(f & 4); a.ground = !(f & 8); a.vx = m[7] || 0; a.vz = m[8] || 0; } break;
      case 'shot': if (live && S.phase !== 'buy') { this.emit('shot', a.id, m[1], ...m[2]); this.noise(a, 38); } break;
      case 'swing': if (live) this.emit('swing', a.id); break;
      case 'hit': { const b = this.get(m[1]); if (live && b && b.team !== a.team) this.weaponHit(a, b, m[2], m[3], m[4] || 1); break; }
      case 'rel': if (live) this.emit('rel', a.id); break;
      case 'sw': if (live && [0, a.prim, a.sec].includes(m[1])) a.cur = m[1]; break;
      case 'buy': this.buy(a, m[1], m[2]); break;
      case 'ab': if (live) this.ability(a, m[1], m[2]); break;
      case 'drop': if (!live) break; if (S.core.st === 'held' && S.core.by === a.id && !a.cur) this.dropCore(a, true); else if (a.cur && a.cur === a.prim) { this.dropGun(a, true); a.cur = a.sec; } else if (S.core.st === 'held' && S.core.by === a.id) this.dropCore(a, true); break;
      case 'char': if ((S.phase === 'lobby' || S.phase === 'pick') && CHARS[m[1]] && !a.lock) a.char = m[1]; break;
      case 'lock': if (S.phase === 'pick' && !a.lock) this.lockIn(a); break;
      case 'skin': if (/^[0-9]{8}$/.test(m[1])) a.sk = a.sk0 = m[1]; break;
      case 'take': if (live) this.take(a, m[1]); break;
      case 'team': if (S.phase === 'lobby' && S.actors.filter((b) => b.team === 1 - a.team).length < 5) a.team = 1 - a.team; break;
      case 'say': this.emit('say', a.id, String(m[1]).slice(0, 60)); break;
    }
  }
  buy(a, what, i) {
    const S = this.S; if (S.phase !== 'buy' || !a.alive) return;
    if (what === 'w') {
      const w = WEAPONS[i]; if (!w || w.slot === 3) return; const key = w.slot === 1 ? 'prim' : 'sec', old = a[key]; if (old === i) return;
      const cash = a.money + (a.bought?.[key] === S.round ? WEAPONS[old]?.price || 0 : 0); if (cash < w.price) return;
      a.money = cash - w.price; a[key] = i; this.wear(a, i, +(a.sk0 || '00000000')[i]); a.cur = i; (a.bought ||= {})[key] = S.round;
    } else if (what === 'a') { const r = ARMOR[i]; if (!r || a.sh >= r.v || a.money < r.price) return; a.money -= r.price; a.sh = r.v; }
    this.emit('buy', a.id);
  }
  dropGun(a, thrown) {
    const w = a.prim || (a.sec !== 1 ? a.sec : 0); if (!w) return; const d = thrown ? 1.5 : .3; let x = a.x - Math.sin(a.yaw) * d, z = a.z - Math.cos(a.yaw) * d; if (map.hAt(x, z) > a.y + .6) { x = a.x; z = a.z; }
    this.S.drops.push({ id: this.fxId++, w, s: +a.sk?.[w] || 0, x, y: map.hAt(x, z), z, r: rnd(6) }); if (this.S.drops.length > 14) this.S.drops.shift(); if (a.prim) a.prim = 0; else a.sec = 1; this.emit('gun', a.id);
  }
  // 주운 총은 원래 주인의 스킨을 유지하고, 새로 산 총은 내 스킨으로 돌아온다
  wear(a, w, s) { a.sk = [...(a.sk || '00000000')].map((v, i) => (i === w ? s : v)).join(''); }
  take(a, id) {
    const i = this.S.drops.findIndex((g) => g.id === id && Math.hypot(g.x - a.x, g.z - a.z) < 2.2 && Math.abs(g.y - a.y) < 1.5); if (i < 0) return; const g = this.S.drops[i], W = WEAPONS[g.w], key = W.slot === 1 ? 'prim' : 'sec';
    this.S.drops.splice(i, 1); if (a[key] && a[key] !== 1) this.S.drops.push({ ...g, id: this.fxId++, w: a[key], s: +a.sk[a[key]] || 0 }); a[key] = g.w; this.wear(a, g.w, g.s); a.cur = g.w; a.tk = (a.tk || 0) + 1; const br = this.brains.get(a.id); if (br) br.ammo = W.mag; this.emit('take', a.id, g.w);
  }
  dropCore(a, thrown) {
    const S = this.S, d = thrown ? 1.6 : 0; let x = a.x - Math.sin(a.yaw) * d, z = a.z - Math.cos(a.yaw) * d;
    if (map.hAt(x, z) > a.y + .6) { x = a.x; z = a.z; }
    Object.assign(S.core, { st: 'drop', x, z, y: map.hAt(x, z), by: -1 }); a.noDrop = 1.5; this.emit('core', 'drop');
  }
  weaponHit(a, b, part, w, n) {
    const W = WEAPONS[w]; if (!W || this.S.phase === 'buy') return;
    const d = Math.hypot(a.x - b.x, a.z - b.z), f = w === 0 ? 1 : d > W.fall ? Math.max(.6, 1 - (d - W.fall) / 60) : 1;
    let dmg = W.dmg[part] * f * n;
    if (w === 0) { const back = Math.cos(a.yaw - b.yaw) > .5; dmg = back ? 110 : 55; }
    this.damage(b, dmg, a, w, part === 0);
  }
  damage(b, dmg, a, w, head) {
    if (!b.alive || this.S.phase === 'end' || this.S.phase === 'over' || this.S.phase === 'buy') return;
    if (b.guard > 0) { const g = Math.min(b.guard, dmg); b.guard -= g; dmg -= g; }
    const s = Math.min(b.sh, dmg * .66); b.sh -= s; b.hp -= dmg - s; b.hurtAt = this.time;
    if (a && a !== b) b.hurtBy[a.id] = (b.hurtBy[a.id] || 0) + dmg;
    this.emit('hurt', b.id, a ? a.id : -1, Math.round(dmg), head ? 1 : 0);
    const br = this.brains.get(b.id); if (br && a && a.team !== b.team) br.alert = { x: a.x, y: a.y, z: a.z, t: this.time };
    if (b.hp > 0) return;
    b.hp = 0; b.alive = false; b.d++; b.prog = 0; b.u = Math.min(b.u + 1, CHARS[b.char].x.cost); b.deathAt = this.time;
    if (a && a.team !== b.team) { a.k++; a.money = Math.min(RULES.maxMoney, a.money + RULES.kill); a.u = Math.min(a.u + 1, CHARS[a.char].x.cost); if (a.rush > 0) a.hp = Math.min(100, a.hp + 50); }
    for (const id in b.hurtBy) { const h = this.get(+id); if (h && h !== a && h.team !== b.team && b.hurtBy[id] >= 30) h.a++; }
    this.emit('kill', a ? a.id : -1, b.id, w, head ? 1 : 0);
    if (this.S.core.st === 'held' && this.S.core.by === b.id) this.dropCore(b); if (b.prim || b.sec !== 1) this.dropGun(b);
    const br2 = this.intel[b.team]; if (br2) br2.push({ x: b.x, z: b.z, t: this.time, w: 2 });
  }
  noise(a, r) { for (const b of this.S.actors) if (b.bot && b.alive && b.team !== a.team && dist2(a, b) < r) { const br = this.brains.get(b.id); if (br && !(br.alert?.t > this.time - .3)) br.alert = { x: a.x + rnd(-2, 2), y: a.y, z: a.z + rnd(-2, 2), t: this.time }; } }

  ability(a, slot, d) {
    const S = this.S, A = CHARS[a.char][slot]; if (!A || a.stun > 0) return;
    if (S.phase === 'buy' && ['leap', 'push', 'toll', 'flash', 'fire', 'kiln', 'ping', 'beacon', 'rush', 'guard'].includes(A.act)) return;
    if (S.phase === 'end' || S.phase === 'over') return;
    if (slot === 'x' ? a.u < A.cost : a[slot] <= 0) return;
    if (!Array.isArray(d)) d = dirOf(a.yaw, a.pitch);
    if (slot === 'x') a.u = 0; else a[slot]--;
    const throwIt = (kind, v) => {
      const p = { id: this.fxId++, kind, x: a.x + d[0] * .5, y: eyeOf(a) - .1, z: a.z + d[2] * .5, vx: d[0] * v, vy: d[1] * v + 2.4, vz: d[2] * v, t: 0, by: a.id, team: a.team, b: 0 };
      this.proj.push(p); this.emit('thr', p.id, kind, p.x, p.y, p.z, p.vx, p.vy, p.vz);
    };
    this.emit('cast', a.id, slot);
    switch (A.act) {
      case 'leap': { const l = Math.hypot(d[0], d[2]) || 1; this.push(a, d[0] / l * 15, 3.6, d[2] / l * 15); break; }
      case 'flash': throwIt('flash', 15); break;
      case 'rush': a.rush = 8; break;
      case 'smoke': throwIt('smoke', 19); break;
      case 'mud': throwIt('mud', 16); break;
      case 'fog': throwIt('fog', 22); break;
      case 'wall': this.wall(a, d); break;
      case 'heal': this.addFx('heal', a.x, a.y, a.z, 4, 6, a); break;
      case 'beacon': for (const b of S.actors) if (b.team !== a.team && b.alive) b.rev = 5; break;
      case 'ping': throwIt('ping', 18); break;
      case 'push': case 'toll': {
        const far = A.act === 'toll' ? 30 : 9, cone = A.act === 'toll' ? .93 : .6;
        for (const b of S.actors) if (b.alive && b.team !== a.team) {
          const x = b.x - a.x, z = b.z - a.z, l = Math.hypot(x, z) || 1, h = Math.hypot(d[0], d[2]) || 1;
          if (l > far || (x * d[0] + z * d[2]) / l / h < cone) continue;
          if (A.act === 'toll') { b.stun = 3; b.slow = 3; } else { b.slow = 2.5; this.push(b, x / l * 11, 4, z / l * 11); }
        }
        break;
      }
      case 'fire': throwIt('fire', 15); break;
      case 'guard': a.guard = 40; a.guardT = 7; break;
      case 'kiln': throwIt('kiln', 17); break;
    }
  }
  push(a, vx, vy, vz) { if (a.bot) { a.kvx = vx; a.kvz = vz; a.vy = vy; a.ground = false; } this.emit('kb', a.id, vx, vy, vz); }
  addFx(k, x, y, z, r, t, a, cells) { this.S.fx.push({ id: this.fxId++, k, x, y, z, r, t, team: a.team, by: a.id, cells: cells || null }); }
  wall(a, d) {
    const along = Math.abs(d[0]) > Math.abs(d[2]), s = along ? [Math.sign(d[0]), 0] : [0, Math.sign(d[2])];
    const ci = Math.floor(a.x + s[0] * 2.4), cj = Math.floor(a.z + s[1] * 2.4), cells = [];
    for (let n = -2; n <= 2; n++) {
      const i = ci + (along ? 0 : n), j = cj + (along ? n : 0), k = j * map.W + i;
      if (i < 0 || j < 0 || i >= map.W || j >= map.D || map.H[k] > 2.5) continue;
      if (this.S.actors.some((b) => b.alive && Math.abs(b.x - i - .5) < .85 && Math.abs(b.z - j - .5) < .85)) continue;
      cells.push(k);
    }
    this.addFx('wall', ci + .5, map.hAt(a.x, a.z), cj + .5, 0, 12, a, cells);
  }
  land(p) {
    const a = this.get(p.by) || p, g = Math.max(-1, Math.min(4, map.hAt(p.x, p.z)));
    if (p.kind === 'smoke') this.addFx('smoke', p.x, g + 1.5, p.z, 3.7, 14, a);
    if (p.kind === 'fog') this.addFx('fog', p.x, g + 1.5, p.z, 9, 12, a);
    if (p.kind === 'mud') this.addFx('mud', p.x, g, p.z, 4.2, 11, a);
    if (p.kind === 'fire') this.addFx('fire', p.x, g, p.z, 3.1, 7, a);
    if (p.kind === 'ping') { this.addFx('ping', p.x, g, p.z, 13, 1.2, a); for (const b of this.S.actors) if (b.alive && b.team !== p.team && dist2(b, p) < 13) b.rev = Math.max(b.rev, 2.6); }
    if (p.kind === 'kiln') this.addFx('kiln', p.x, g, p.z, 6.5, 1.3, a);
    if (p.kind === 'flash') {
      for (const b of this.S.actors) if (b.bot && b.alive && b.team !== p.team) {
        const ey = eyeOf(b), d = Math.hypot(p.x - b.x, p.z - b.z); if (d > 32 || !map.clear(b.x, ey, b.z, p.x, p.y, p.z)) continue;
        const f = Math.abs(angDiff(Math.atan2(-(p.x - b.x), -(p.z - b.z)), b.yaw)); b.blind = f < 1 ? 2 : f < 1.7 ? .8 : .2;
      }
    }
    this.emit('land', p.id, p.kind, p.x, p.y, p.z, p.by);
  }

  time = 0; intel = [[], []];
  step(dt) {
    const S = this.S; this.time += dt; if (S.phase === 'lobby' || S.phase === 'over') return;
    S.t -= dt;
    if (S.phase === 'pick') { if (S.t <= 0) { for (const a of S.actors) if (!a.lock) this.lockIn(a); this.startRound(); } return; }
    const key = (S.phase === 'buy' ? 'g' : '') + S.fx.filter((f) => f.k === 'wall').map((f) => f.id).join();
    if (key !== this.dynKey) { this.dynKey = key; map.applyDynamic(S.phase === 'buy', S.fx.filter((f) => f.k === 'wall').map((f) => f.cells)); }
    for (const a of S.actors) {
      for (const k of ['slow', 'stun', 'rev', 'rush', 'guardT', 'blind', 'seen', 'noDrop']) if (a[k] > 0) a[k] = Math.max(0, a[k] - dt);
      if (a.guardT <= 0) a.guard = 0;
    }
    for (const p of this.proj) {
      p.t += dt; const l = Math.hypot(p.vx, p.vy, p.vz), h = map.cast(p.x, p.y, p.z, p.vx / l, p.vy / l, p.vz / l, l * dt);
      if (h.hit && h.t <= l * dt) {
        const t = Math.max(0, h.t - .05) / l; p.x += p.vx * t; p.y += p.vy * t; p.z += p.vz * t;
        if (p.kind !== 'flash' && h.ny) { p.done = true; } else {
          const k = p.kind === 'flash' ? .55 : .25; if (h.nx) p.vx *= -k; if (h.nz) p.vz *= -k; if (h.ny) { p.vy *= -k; p.vx *= .7; p.vz *= .7; }
        }
      } else { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
      p.vy -= 13 * dt; if (p.kind === 'flash' ? p.t > .85 : p.t > 4) p.done = true;
      if (p.done) this.land(p);
    }
    this.proj = this.proj.filter((p) => !p.done);
    for (const f of S.fx) {
      f.t -= dt; const by = this.get(f.by) || null;
      if (f.k === 'kiln' && f.t <= 0) {
        this.emit('boom', f.x, f.y, f.z, 1);
        for (const b of S.actors) { const d = Math.hypot(b.x - f.x, b.z - f.z); if (b.alive && b.team !== f.team && d < f.r && map.clear(f.x, f.y + .7, f.z, b.x, b.y + 1, b.z)) this.damage(b, 135 * (1 - d / f.r * .65), by, 21, false); }
      }
      if (f.k === 'fire' || f.k === 'mud' || f.k === 'heal' || f.k === 'fog') for (const b of S.actors) {
        if (!b.alive || Math.hypot(b.x - f.x, b.z - f.z) > f.r) continue; const en = b.team !== f.team;
        if (f.k === 'heal' && !en) b.hp = Math.min(100, b.hp + 13 * dt);
        if (f.k === 'mud' && en && b.y - f.y < .8) b.slow = Math.max(b.slow, .25);
        if (f.k === 'fog' && en) b.rev = Math.max(b.rev, .3);
        if (f.k === 'fire' && en && b.y - f.y < .9) { b.burn = (b.burn || 0) + dt; if (b.burn > .3) { b.burn = 0; this.damage(b, 11, by, 20, false); } }
      }
    }
    S.fx = S.fx.filter((f) => f.t > 0);
    if ((this.senseT -= dt) <= 0) { this.senseT = .1; this.sense(); }
    for (const a of S.actors) if (a.bot && a.alive) this.think(a, dt);
    this.objective(dt);
    if (S.phase === 'buy' && S.t <= 0) { S.phase = 'live'; S.t = RULES.live; this.emit('go'); }
    else if (S.phase === 'live' && S.t <= 0) this.endRound(1 - S.atk, '시간 종료');
    else if (S.phase === 'end' && S.t <= 0) { if (Math.max(...S.score) >= S.target) { S.phase = 'over'; this.emit('over', S.score[0] > S.score[1] ? 0 : 1); } else this.startRound(); }
  }
  objective(dt) {
    const S = this.S, C = S.core, alive = [0, 1].map((t) => S.actors.filter((a) => a.team === t && a.alive).length), atk = S.atk, def = 1 - atk;
    if (C.st === 'held') { const a = this.get(C.by); if (a) { C.x = a.x; C.y = a.y; C.z = a.z; } }
    if (C.st === 'drop' && S.phase !== 'end') for (const a of S.actors) if (a.alive && a.team === atk && !a.noDrop && dist2(a, C) < 1.1) { C.st = 'held'; C.by = a.id; this.emit('core', 'take'); break; }
    if (S.phase === 'live') {
      for (const a of S.actors) if (a.alive && a.team === atk) {
        const site = map.SITES.findIndex((s) => a.x > s.x0 && a.x < s.x1 && a.z > s.z0 && a.z < s.z1);
        if (a.use && C.st === 'held' && C.by === a.id && site >= 0 && a.ground) {
          if (!a.prog) this.emit('planting', a.id); a.prog += dt / RULES.plant;
          if (a.prog >= 1) {
            a.prog = 0; Object.assign(C, { st: 'set', x: a.x - Math.sin(a.yaw) * .5, z: a.z - Math.cos(a.yaw) * .5, by: -1, site, half: 0 });
            if (map.hAt(C.x, C.z) > a.y + .6) { C.x = a.x; C.z = a.z; } C.y = map.hAt(C.x, C.z);
            S.phase = 'planted'; S.t = RULES.core; a.u = Math.min(a.u + 1, CHARS[a.char].x.cost);
            for (const b of S.actors) if (b.team === atk) b.money = Math.min(RULES.maxMoney, b.money + RULES.plantPay); this.emit('planted', site); break;
          }
        } else a.prog = 0;
      }
    } else if (S.phase === 'planted') {
      let busy = false;
      for (const a of S.actors) if (a.alive && a.team === def) {
        if (a.use && !busy && dist2(a, C) < 1.7 && Math.abs(a.y - C.y) < 1.2) {
          busy = true; if (!a.prog) { a.prog = C.half ? .5 : .001; this.emit('defusing', a.id); } a.prog += dt / RULES.defuse; if (a.prog >= .5) C.half = 1;
          if (a.prog >= 1) { C.st = 'safe'; a.u = Math.min(a.u + 1, CHARS[a.char].x.cost); this.emit('defused'); this.endRound(def, 'Tide Core 해제'); return; }
        } else a.prog = 0;
      }
      if (S.t <= 0) {
        this.emit('boom', C.x, C.y, C.z, 3); C.st = 'boom';
        for (const b of S.actors) if (b.alive && dist2(b, C) < RULES.blast) this.damage(b, 260 * (1 - dist2(b, C) / RULES.blast) + 10, null, 22, false);
        this.endRound(atk, 'Tide Core 폭발'); return;
      }
    }
    if (S.phase === 'live' || S.phase === 'planted') {
      if (!alive[def]) this.endRound(atk, '수비 전멸'); else if (!alive[atk] && S.phase === 'live') this.endRound(def, '공격 전멸');
    }
  }

  // ---------- 봇 ----------
  brain(a) { let b = this.brains.get(a.id); if (!b) this.brains.set(a.id, b = { mem: {}, path: null }); return b; }
  sense() { // 누가 누구를 보고 있는지
    const S = this.S, L = LEVELS[S.level]; if (S.phase === 'end') return;
    for (const a of S.actors) if (a.alive) {
      const ey = eyeOf(a), br = a.bot ? this.brain(a) : null;
      for (const b of S.actors) if (b.alive && b.team !== a.team) {
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), off = Math.abs(angDiff(Math.atan2(-dx, -dz), a.yaw));
        let see = false;
        if (d < 75 && !(a.blind > 0) && (off < (a.bot ? L.fov : .85) || d < 1.8)) {
          const hy = b.y + (b.crouch ? 1.12 : 1.62);
          see = (map.clear(a.x, ey, a.z, b.x, hy, b.z) || map.clear(a.x, ey, a.z, b.x, b.y + .9, b.z)) && !smokeBlocks(S, a.x, ey, a.z, b.x, b.y + 1.2, b.z);
        }
        if (see) { b.seen = .8; if (b.lastIntel === undefined || this.time - b.lastIntel > 1) { b.lastIntel = this.time; this.intel[a.team].push({ x: b.x, z: b.z, t: this.time, w: 1 }); } }
        if (!br) continue;
        const m = br.mem[b.id] ||= { vis: false, since: 0, t: -99 };
        if (see) { if (!m.vis) { m.since = this.time - (this.time - m.t < 1.5 ? .15 : 0); } m.vis = true; } else m.vis = false;
        if (see || b.rev > 0) { m.t = this.time; m.x = b.x; m.y = b.y; m.z = b.z; }
        const run = Math.hypot(b.vx, b.vz) > 3.6 && !b.walk;
        if (!see && run && d < 13 && S.phase !== 'buy' && (!br.alert || this.time - br.alert.t > .6)) br.alert = { x: b.x + rnd(-1.5, 1.5), y: b.y, z: b.z + rnd(-1.5, 1.5), t: this.time };
      }
    }
    for (const t of [0, 1]) this.intel[t] = this.intel[t].filter((i) => this.time - i.t < 9);
  }
  botBuy(a) {
    const S = this.S, rich = a.money, first = S.round === 1 || S.round === S.target;
    const armor = (i) => this.buy(a, 'a', i), gun = (i) => this.buy(a, 'w', i);
    if (first) { Math.random() < .5 ? armor(1) : gun(2); return; }
    if (a.prim >= 5) { armor(2); armor(1); return; }
    if (rich >= 5400 && Math.random() < .25) { gun(7); armor(2); } else if (rich >= 3800) { gun(Math.random() < .8 ? 6 : 5); armor(2); armor(1); } else if (rich >= 3200) { gun(6); armor(1); }
    else if (rich >= 2700) { gun(5); armor(1); } else if (rich >= 2500 || S.score[1 - a.team] === S.target - 1) { gun(Math.random() < .7 ? 3 : 4); armor(1); } else if (rich > 2100 && Math.random() < .4) { gun(3); armor(1); }
    else if (Math.random() < .3) gun(2);
  }
  planTeams() {
    const S = this.S; this.intel = [[], []]; const site = Math.random() < .5 ? 0 : 1;
    this.plan = { site, go: false, goAt: RULES.live - rnd(9, 26), split: Math.random() < .55, usedSmoke: 0 };
    let i = 0, j = 0; const order = [0, 1, 0, 1, 2].sort(() => Math.random() - .5); if (Math.random() < .25) order[order.indexOf(2)] = pick([0, 1]);
    for (const a of S.actors) {
      const b = { mem: {}, path: null, ammo: WEAPONS[a.prim || a.sec].mag, lane: 0, jit: 1 + Math.floor(rnd(9)), strafe: 1, strafeT: 0, burst: 0, cool: 0, errT: 0, ex: 0, ey: 0, abT: rnd(2, 6), repath: 0, retry: 0, stuck: 0, lx: a.x, lz: a.z };
      if (a.team === S.atk) { b.lane = this.plan.split && i % 5 >= 3 ? 1 : 0; b.slot = i++; } else { b.post = order[j++ % 5]; b.hold = pick(map.HOLDS[b.post]); b.holdT = rnd(12, 30); }
      this.brains.set(a.id, b);
    }
    const seen = new Set(); for (const a of S.actors) { const b = this.brains.get(a.id); if (!b.hold) continue; for (let n = 0; n < 8 && seen.has(b.hold); n++) b.hold = pick(map.HOLDS[b.post]); seen.add(b.hold); }
  }
  goal(a, b) { // 지금 가야 할 곳 [x, z, 바라볼 x, z, 단계]
    const S = this.S, P = this.plan, C = S.core, T = map.SITES[P.site];
    if (S.phase === 'end') return null;
    if (a.team === S.atk) {
      if (S.phase === 'planted') { if (!b.after || b.afterSite !== C.site) { b.afterSite = C.site; b.after = map.AFTER[C.site][(b.slot + b.jit) % 6]; } return [b.after[0], b.after[1], C.x, C.z, 'after']; }
      const L = map.LANES[P.site][b.lane];
      if (C.st === 'drop' && !S.actors.some((o) => o !== a && o.bot && o.alive && o.team === a.team && dist2(o, C) < dist2(a, C))) return [C.x, C.z, C.x, C.z, 'core'];
      if (!P.go || S.phase === 'buy') { const s = L.stage[b.slot % L.stage.length]; return [s[0], s[1], L.via[0][0], L.via[0][1], 'stage']; }
      if (b.via === undefined) b.via = 0;
      if (b.via < L.via.length) { const v = L.via[b.via]; if (Math.hypot(a.x - v[0], a.z - v[1]) < 3) b.via++; return [v[0] + (b.slot % 3 - 1) * .9, v[1], T.cx, T.cz, 'push']; }
      if (C.st === 'held' && C.by === a.id) { b.pl ||= pick(map.PLANTS[P.site]); return [b.pl[0], b.pl[1], b.pl[0] + 1, b.pl[1] - 3, 'plant']; }
      b.in ||= pick([...map.AFTER[P.site].slice(0, 2), ...map.PLANTS[P.site], map.HOLDS[P.site][4]]); return [b.in[0], b.in[1], T.cx + (b.slot - 2) * 3, T.z0 - 1, 'site'];
    }
    if (S.phase === 'planted') {
      const near = S.actors.filter((o) => o.alive && o.bot && o.team === a.team).sort((p, q) => dist2(p, C) - dist2(q, C)), humanOn = S.actors.some((o) => !o.bot && o.alive && o.team === a.team && o.prog > 0);
      if (near[0] === a && !humanOn) return [C.x + .6, C.z + .4, C.x, C.z, 'defuse'];
      b.cov ||= [rnd(-4, 4), rnd(-4, 4)]; return [C.x + b.cov[0], C.z + b.cov[1], C.x + b.cov[0] * 5, C.z + b.cov[1] * 5 + 4, 'cover'];
    }
    // 수비: 적이 몰린 쪽으로 지원
    const heat = [0, 0]; for (const i of this.intel[a.team]) { if (i.z < 36 && i.x < 25) heat[0] += i.w; if (i.z < 36 && i.x > 43) heat[1] += i.w; }
    const hot = heat[0] > heat[1] ? 0 : 1;
    if (heat[hot] >= 3 && b.post !== hot && heat[hot] > heat[1 - hot] * 1.8 && !b.moved) { if (b.post === 2 || Math.random() < .02) { b.post = hot; b.hold = pick(map.HOLDS[hot]); b.moved = true; } }
    if (S.phase === 'live' && (b.holdT -= .1 / 6) <= 0) { b.holdT = rnd(14, 34); b.hold = pick(map.HOLDS[b.post]); }
    return [b.hold[0], b.hold[1], b.hold[2], b.hold[3], 'hold'];
  }
  lob(a, x, y, z, v) { // 던져서 맞히는 방향
    const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz) || 1, ey = eyeOf(a) - .1; let best = null, be = 1e9;
    for (let p = -.5; p < 1.1; p += .04) { const vh = Math.cos(p) * v, t = d / vh, h = ey + (Math.sin(p) * v + 2.4) * t - 6.5 * t * t, e = Math.abs(h - y); if (e < be) { be = e; best = p; } }
    const c = Math.cos(best); return be < 2 ? [dx / d * c, Math.sin(best), dz / d * c] : null;
  }
  botAbility(a, b, tgt, gtype) {
    const S = this.S, P = this.plan, C = CHARS[a.char], T = map.SITES[P.site];
    const use = (s, d) => { this.act(a.id, ['ab', s, d]); b.abT = rnd(4, 9); };
    const canX = a.u >= C.x.cost, ex = tgt ? this.get(tgt) : null;
    const dirTo = (o) => { const l = Math.hypot(o.x - a.x, o.z - a.z) || 1; return [(o.x - a.x) / l, 0, (o.z - a.z) / l]; };
    const push = a.team === S.atk && P.go && S.phase === 'live' && b.via >= 1, toSite = Math.hypot(a.x - T.cx, a.z - T.cz);
    const recent = Object.values(b.mem).filter((m) => this.time - m.t < 3 && m.t > 0 && !m.vis)[0];
    const throwAt = (s, o, v, y = 0) => { const d = this.lob(a, o.x, (o.y || 0) + y, o.z, v); if (d) use(s, d); };
    switch (a.char) {
      case 0: if (canX && ex) use('x'); else if (a.e && (recent || (push && toSite < 17 && toSite > 8))) throwAt('e', recent || { x: T.cx, z: T.cz }, 15, 2); else if (a.q && a.hp < 45 && ex) use('q', dirTo(ex).map((v) => -v)); break;
      case 1: if (canX && push && toSite < 22) throwAt('x', { x: T.cx, z: T.cz }, 22); else if (a.q && push && toSite < 26) { const s = pick([[T.cx, T.z0 - 1], [T.x1 + 3, T.cz], [T.x0 - 2, T.z0]]); throwAt('q', { x: s[0], z: s[1] }, 19); } else if (a.q && gtype === 'defuse' && dist2(a, S.core) < 8) throwAt('q', S.core, 19); else if (a.e && a.team !== S.atk && recent) throwAt('e', recent, 16); break;
      case 2: if (canX && (push || S.phase === 'planted')) use('x'); else if (a.e && a.hp < 60 && !ex) use('e'); else if (a.q && a.team !== S.atk && recent && dist2(a, recent) > 6) use('q', dirTo(recent)); break;
      case 3: if (canX && ex) use('x', dirTo(ex)); else if (a.q && push && toSite < 24) throwAt('q', { x: T.cx, z: T.cz }, 18); else if (a.q && recent) throwAt('q', recent, 18); else if (a.e && ex && dist2(a, ex) < 8) use('e', dirTo(ex)); break;
      case 4: if (canX && (recent || ex)) throwAt('x', recent || ex, 17); else if (a.e && ex) use('e'); else if (a.q && recent) throwAt('q', recent, 15); else if (a.q && S.phase === 'planted' && a.team === S.atk && S.t < 14 && dist2(a, S.core) < 22) throwAt('q', S.core, 15); break;
    }
  }
  think(a, dt) {
    const S = this.S, b = this.brain(a), L = LEVELS[S.level], P = this.plan, now = this.time;
    a.use = false; let mvx = 0, mvz = 0, want = a.yaw, wantP = 0, speed = 5.2;
    const W = WEAPONS[a.cur = a.prim || a.sec];
    // 팀 작전
    if (a.team === S.atk && S.phase === 'live' && !P.go) {
      const human = this.get(S.core.by), site = human && !human.bot ? map.SITES.findIndex((s) => Math.hypot(human.x - s.cx, human.z - s.cz) < 16) : -1;
      if (site >= 0) { P.site = site; P.go = true; } else if (S.t < P.goAt) P.go = true;
    } else if (a.team === S.atk && P.go && S.phase === 'live') {
      const c = this.get(S.core.by); if (c && !c.bot) { const site = map.SITES.findIndex((s) => Math.hypot(c.x - s.cx, c.z - s.cz) < 13); if (site >= 0 && site !== P.site) { P.site = site; for (const o of S.actors) { const q = this.brains.get(o.id); if (q) { q.in = q.pl = null; q.via = 0; q.path = null; } } } }
    }
    if (!a.prim && S.drops.length && S.phase !== 'buy') { const g = S.drops.find((q) => WEAPONS[q.w].slot === 1 && Math.hypot(q.x - a.x, q.z - a.z) < 1.8); if (g) this.take(a, g.id); }
    // 표적 고르기
    let tgt = null, bs = 1e9;
    if (S.phase !== 'buy' && S.phase !== 'end') for (const id in b.mem) { const m = b.mem[id], o = this.get(+id); if (!m.vis || !o?.alive) continue; const s = dist2(a, o) + (b.tgt === +id ? -6 : 0); if (s < bs) { bs = s; tgt = o; } }
    b.tgt = tgt ? tgt.id : 0;
    const g = this.goal(a, b), gtype = g ? g[4] : ''; b.cool -= dt;
    if (S.phase === 'live' || S.phase === 'planted') if ((b.abT -= dt) <= 0) { b.abT = .5; this.botAbility(a, b, b.tgt, gtype); }
    if (b.rel > 0) { b.rel -= dt; if (b.rel <= 0) b.ammo = W.mag; }
    if (tgt) {
      const m = b.mem[tgt.id], d = Math.max(1, dist2(a, tgt)), seenFor = now - m.since;
      if ((b.errT -= dt) <= 0) { b.errT = rnd(.18, .35); const k = L.err * (1 + 1.5 * Math.exp(-seenFor * 1.6)) * (a.stun > 0 ? 3 : 1); b.ex = rnd(-k, k); b.ey = rnd(-k, k) * .55; if (b.lastT !== tgt.id) { b.lastT = tgt.id; b.head = Math.random() < L.head; } }
      const ty = tgt.y + (tgt.crouch ? -.45 : 0) + (b.head ? 1.6 : 1.2);
      want = Math.atan2(-(tgt.x - a.x), -(tgt.z - a.z)) + b.ex; wantP = Math.atan2(ty - eyeOf(a), d) + b.ey;
      // 움직임: 좌우로 흔들다가 쏠 때 멈춤
      if ((b.strafeT -= dt) <= 0) { b.strafeT = rnd(.35, .9); b.strafe = b.burst > 0 ? 0 : pick([-1, 1, 1, -1, 0]); }
      const close = W.id === 4 ? 7 : W.id === 3 ? 12 : 0, fx = (tgt.x - a.x) / d, fz = (tgt.z - a.z) / d;
      mvx = -fz * b.strafe; mvz = fx * b.strafe; if (close && d > close) { mvx += fx; mvz += fz; } speed = 4;
      const off = Math.hypot(angDiff(want - b.ex, a.yaw), wantP - b.ey - a.pitch);
      if (seenFor > L.react && !(b.rel > 0) && !(a.blind > 0) && b.ammo > 0 && b.cool <= 0 && (off < Math.max(.05, .5 / d) + L.err)) {
        mvx = mvz = 0; this.botFire(a, b, W, L, d);
      }
      if (gtype === 'plant' && d > 25) { mvx = mvz = 0; }
    }
    if (b.ammo <= 0 && !(b.rel > 0)) { b.rel = W.reload; this.act(a.id, ['rel']); }
    if (!tgt || (b.rel > 0 && tgt)) {
      if (!tgt && b.ammo < W.mag * .45 && !(b.rel > 0)) { b.rel = W.reload; this.act(a.id, ['rel']); }
      if (!tgt) b.burst = 0;
      if (g) {
        const gd = Math.hypot(g[0] - a.x, g[1] - a.z);
        if (gd > .8) {
          if (b.path === undefined || Math.hypot(b.gx - g[0], b.gz - g[1]) > 1.2 || (b.repath -= dt) < 0 && b.path !== null || b.path === null && (b.retry -= dt) < 0) { b.retry = .6; b.path = map.findPath(a.x, a.z, g[0], g[1], b.jit); b.gx = g[0]; b.gz = g[1]; b.repath = rnd(3, 5); }
          while (b.path?.length && Math.hypot(b.path[0][0] - a.x, b.path[0][1] - a.z) < .45) b.path.shift();
          const n = b.path?.[0]; if (n) { const l = Math.hypot(n[0] - a.x, n[1] - a.z); mvx = (n[0] - a.x) / l; mvz = (n[1] - a.z) / l; if (!tgt) { const look = b.path[1] && l < 3 ? b.path[1] : n; want = Math.atan2(-(look[0] - a.x), -(look[1] - a.z)); } }
        } else {
          b.path = null; if (!tgt) { want = Math.atan2(-(g[2] - a.x), -(g[3] - a.z)) + Math.sin(now * .7 + a.id) * .22; }
          if (gtype === 'plant' && S.core.by === a.id && !tgt) { a.use = true; }
          if (gtype === 'hold' && S.phase === 'live') a.crouch = a.id % 3 === 0;
        }
        if (gtype === 'defuse' && dist2(a, S.core) < 1.6 && (!tgt || S.t < 9)) { mvx = mvz = 0; a.use = true; want = Math.atan2(-(S.core.x - a.x), -(S.core.z - a.z)); wantP = -.9; }
        if (gtype === 'stage' || gtype === 'hold' && gd < 6) speed = 3.4;
      }
      if (!tgt) { // 소리나 마지막으로 본 자리를 확인
        let al = b.alert && now - b.alert.t < 2.2 ? b.alert : null; if (!al) for (const id in b.mem) { const m = b.mem[id]; if (now - m.t < 1.8 && this.get(+id)?.alive) al = m; }
        if (al && !a.use) { want = Math.atan2(-(al.x - a.x), -(al.z - a.z)); if (gtype === 'hold' || gtype === 'after' || gtype === 'cover') { mvx = mvz = 0; } }
      }
    }
    if (!(gtype === 'hold') || tgt) a.crouch = false;
    const turn = (tgt ? L.turn : 5) * dt, dy = angDiff(want, a.yaw), k = tgt ? Math.min(1, dt * L.turn * 1.6) : Math.min(1, dt * 6);
    a.yaw = angDiff(a.yaw + clamp(dy * k, -turn, turn), 0); a.pitch += clamp((wantP - a.pitch) * k, -turn, turn);
    if (a.slow > 0) speed *= .5; if (a.rush > 0) speed *= 1.35; if (a.crouch) speed *= .45; speed *= W.speed || 1;
    const l = Math.hypot(mvx, mvz) || 1, acc = Math.min(1, dt * 11);
    a.vx += (mvx / l * speed * (mvx || mvz ? 1 : 0) - a.vx) * acc; a.vz += (mvz / l * speed * (mvx || mvz ? 1 : 0) - a.vz) * acc;
    if (a.kvx || a.kvz) { a.vx = a.kvx; a.vz = a.kvz; const f = Math.exp(-dt * 3); a.kvx *= f; a.kvz *= f; if (Math.hypot(a.kvx, a.kvz) < 4) a.kvx = a.kvz = 0; }
    if (S.phase === 'end') a.vx = a.vz = 0;
    map.moveBody(a, dt);
    if ((mvx || mvz) && !a.use && (b.stuck += dt) > 1) { if (Math.hypot(a.x - b.lx, a.z - b.lz) < .35) { b.path = null; b.jit = 1 + Math.floor(rnd(12)); a.vx = rnd(-4, 4); a.vz = rnd(-4, 4); } b.stuck = 0; b.lx = a.x; b.lz = a.z; }
  }
  botFire(a, b, W, L, d) {
    b.cool = 1 / W.rate; b.ammo--; b.burst++;
    const far = d > 18, len = W.burst || (W.auto ? (far ? 4 : 9) : 1);
    if (b.burst >= len) { b.burst = 0; b.cool = W.burst ? W.burstGap : W.auto ? (far ? .32 : .16) / L.burst : 1 / W.rate + rnd(.05, .25) / L.burst; }
    const o = [a.x, eyeOf(a), a.z], ends = [], hits = new Map();
    for (let n = 0; n < (W.pellets || 1); n++) {
      const s = (W.scoped || W.spread) + b.burst * W.kick * .22 + Math.hypot(a.vx, a.vz) * .004 * (W.runAcc || 1), r = Math.sqrt(Math.random()) * s, q = rnd(Math.PI * 2);
      const dir = dirOf(a.yaw + Math.cos(q) * r, a.pitch + Math.sin(q) * r), h = shoot(this.S, a, ...o, dir);
      if (n < 4) ends.push(o[0] + dir[0] * h.t, o[1] + dir[1] * h.t, o[2] + dir[2] * h.t);
      if (h.target) { const key = h.target.id + ':' + h.part; hits.set(key, (hits.get(key) || 0) + 1); }
    }
    this.act(a.id, ['shot', W.id, ends]);
    for (const [key, n] of hits) { const [t, p] = key.split(':'); this.act(a.id, ['hit', +t, +p, W.id, n]); }
  }
}
