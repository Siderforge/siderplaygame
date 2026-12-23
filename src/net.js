// 만조 - 친구와 연결. 방장이 경기를 계산하고, 모두가 '지금 상태'를 계속 알립니다.
// claude.ai 페이지에서는 room 기능을, 다른 웹호스팅에서는 PeerJS(WebRTC)를 씁니다.
const PRE = 'manjo-'; const ALPHA = '0123456789'; // 한글 입력 상태에서도 칠 수 있게 숫자만
export const makeCode = () => Array.from({ length: 4 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');
let roomNs; // undefined: 확인 전, null: 없음
const inClaude = () => typeof window.claude?.use === 'function';
if (inClaude()) window.claude.use('room').then((r) => { roomNs = r; }, () => { roomNs = null; }); else roomNs = null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function ns() { for (let i = 0; i < 80 && roomNs === undefined; i++) await sleep(100); if (roomNs) for (let i = 0; i < 50 && !roomNs.connected(); i++) await sleep(100); return roomNs; }
export const mode = () => (inClaude() ? 'room' : 'peer');
function script(src) { return new Promise((ok, no) => { if (window.Peer) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('연결 도구를 불러오지 못했어요.')); document.head.append(s); }); }

// cb: {onPeer(id, msg), onLeave(id), onSnap(msg), onLost()}
export async function host(cb) {
  if (inClaude()) {
    const n = await ns(); if (!n || !n.connected()) throw new Error('이 화면에서는 친구와 연결할 수 없어요. claude.ai에 로그인한 상태로 열어 주세요.');
    const code = makeCode(), R = await n.join(PRE + code.toLowerCase()), known = new Set(), last = new Map(); let lastSend = Promise.resolve();
    return {
      code, count: () => known.size,
      send: (m) => { lastSend = R.presence({ h: m }).catch(() => {}); },
      poll() { const now = new Set(); for (const p of R.peers()) { if (p.sameTab || !p.presence.c) continue; now.add(p.peer); if (last.get(p.peer) !== p.presence) { last.set(p.peer, p.presence); known.add(p.peer); cb.onPeer(p.peer, p.presence.c); } } for (const k of known) if (!now.has(k)) { known.delete(k); last.delete(k); cb.onLeave(k); } },
      close: () => R.leave().catch(() => {}),
    };
  }
  await script('lib/peerjs.min.js');
  for (let tries = 0; tries < 4; tries++) {
    const code = makeCode(), peer = new window.Peer(PRE + code.toLowerCase()), conns = new Map();
    const ok = await new Promise((r) => { peer.on('open', () => r(true)); peer.on('error', () => r(false)); setTimeout(() => r(false), 12000); });
    if (!ok) { peer.destroy(); continue; }
    peer.on('connection', (c) => { c.on('open', () => conns.set(c.peer, c)); c.on('data', (d) => cb.onPeer(c.peer, d)); const bye = () => { if (conns.delete(c.peer)) cb.onLeave(c.peer); }; c.on('close', bye); c.on('error', bye); });
    return { code, count: () => conns.size, send: (m) => { for (const c of conns.values()) if (c.open && (c.dataChannel?.bufferedAmount || 0) < 60000) c.send(m); }, poll() {}, close: () => peer.destroy() };
  }
  throw new Error('연결 서버에 닿지 못했어요. 잠시 뒤 다시 시도해 주세요.');
}
export async function join(code, cb) {
  code = code.toLowerCase();
  if (inClaude()) {
    const n = await ns(); if (!n || !n.connected()) throw new Error('이 화면에서는 친구와 연결할 수 없어요. claude.ai에 로그인한 상태로 열어 주세요.');
    const R = await n.join(PRE + code); let H = null; for (let i = 0; i < 60 && !H; i++) { H = R.peers().find((p) => p.presence.h && !p.sameTab)?.peer; if (!H) await sleep(100); }
    if (!H) { R.leave().catch(() => {}); throw new Error('그 코드의 방이 없어요.'); }
    let last = null, gone = 0;
    return { me: () => R.peers().find((p) => p.sameTab)?.peer, send: (m) => R.presence({ c: m }).catch(() => {}), poll() { const p = R.peers().find((q) => q.peer === H); if (!p || !p.presence.h) { if (++gone === 180) cb.onLost(); return; } gone = 0; if (p.presence !== last) { last = p.presence; cb.onSnap(p.presence.h); } }, close: () => R.leave().catch(() => {}) };
  }
  await script('lib/peerjs.min.js'); const peer = new window.Peer();
  const conn = await new Promise((ok, no) => { peer.on('open', () => { const c = peer.connect(PRE + code, { serialization: 'json', reliable: true }); c.on('open', () => ok(c)); }); peer.on('error', (e) => { peer.destroy(); no(new Error(e.type === 'peer-unavailable' ? '그 코드의 방이 없어요.' : '연결하지 못했어요. (' + e.type + ')')); }); setTimeout(() => no(new Error('응답이 없어요. 코드를 확인해 주세요.')), 15000); });
  conn.on('data', cb.onSnap); conn.on('close', cb.onLost);
  return { me: () => peer.id, send: (m) => conn.open && conn.send(m), poll() {}, close: () => peer.destroy() };
}

// ---------- 상태 압축 (한 번에 4KB 이하) ----------
const PH = ['lobby', 'buy', 'live', 'planted', 'end', 'over', 'pick'], FX = ['smoke', 'fog', 'mud', 'fire', 'heal', 'ping', 'kiln', 'wall'], CS = ['none', 'held', 'drop', 'set', 'safe', 'boom'];
const c2 = (v) => Math.round(v * 100), d1 = (v) => Math.ceil(v * 10);
export function pack(S, ring, ids, extra) {
  const A = S.actors.map((a) => [a.id, a.name, a.team, a.char, (a.bot ? 1 : 0) | (a.alive ? 2 : 0) | (a.crouch ? 4 : 0) | (a.walk ? 8 : 0) | (a.ground ? 16 : 0) | (a.lock ? 32 : 0), c2(a.x), c2(a.y), c2(a.z), c2(a.yaw), c2(a.pitch), Math.ceil(a.hp), Math.ceil(a.sh), a.money, a.prim, a.sec, a.cur, a.k, a.d, a.a, a.q, a.e, a.u, a.tp, c2(a.prog), d1(a.slow), d1(a.stun), d1(a.rev), d1(a.rush), Math.ceil(a.guard), a.seen > 0 ? 1 : 0, a.sk, a.tk || 0]);
  const m = { s: [PH.indexOf(S.phase), c2(S.t), S.round, S.score[0], S.score[1], S.atk, S.target, S.win, S.level], w: S.why, a: A, c: [CS.indexOf(S.core.st), c2(S.core.x), c2(S.core.y), c2(S.core.z), S.core.by, S.core.site], f: S.fx.map((f) => [f.id, FX.indexOf(f.k), c2(f.x), c2(f.y), c2(f.z), d1(f.r), c2(f.t), f.team, f.by, ...(f.cells || [])]), g: (S.drops || []).map((g) => [g.id, g.w, g.s, c2(g.x), c2(g.y), c2(g.z), d1(g.r)]), i: ids, ...extra, e: ring };
  return fit(m);
}
const enc = new TextEncoder();
export function fit(m, max = 3950) { let list = m.e; while (list.length && enc.encode(JSON.stringify(m)).length > max) { let k = list.findIndex((e) => e[1] === 'shot'); if (k < 0) k = 0; list = list.filter((_, i) => i !== k); m.e = list; } return m; }
export function unpack(m, old) {
  const s = m.s, S = { phase: PH[s[0]], t: s[1] / 100, round: s[2], score: [s[3], s[4]], atk: s[5], target: s[6], win: s[7], level: s[8], why: m.w };
  S.actors = m.a.map((v) => { const f = v[4], o = old?.actors.find((a) => a.id === v[0]) || { vx: 0, vz: 0 }; return Object.assign(o, { id: v[0], name: String(v[1]), team: v[2], char: v[3], bot: !!(f & 1), alive: !!(f & 2), crouch: !!(f & 4), walk: !!(f & 8), ground: !!(f & 16), x: v[5] / 100, y: v[6] / 100, z: v[7] / 100, yaw: v[8] / 100, pitch: v[9] / 100, hp: v[10], sh: v[11], money: v[12], prim: v[13], sec: v[14], cur: v[15], k: v[16], d: v[17], a: v[18], q: v[19], e: v[20], u: v[21], tp: v[22], prog: v[23] / 100, slow: v[24] / 10, stun: v[25] / 10, rev: v[26] / 10, rush: v[27] / 10, guard: v[28], seen: v[29], sk: String(v[30] || '00000000'), tk: v[31] || 0, lock: !!(f & 32) }); });
  S.core = { st: CS[m.c[0]], x: m.c[1] / 100, y: m.c[2] / 100, z: m.c[3] / 100, by: m.c[4], site: m.c[5] };
  S.fx = m.f.map((v) => ({ id: v[0], k: FX[v[1]], x: v[2] / 100, y: v[3] / 100, z: v[4] / 100, r: v[5] / 10, t: v[6] / 100, team: v[7], by: v[8], cells: v.slice(9) })); S.drops = (m.g || []).map((v) => ({ id: v[0], w: v[1], s: v[2], x: v[3] / 100, y: v[4] / 100, z: v[5] / 100, r: v[6] / 10 })); return S;
}
