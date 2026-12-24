// 만조 - 조작, 화면 표시, 게임 흐름
import * as THREE from '../lib/three.module.js';
import * as map from './map.js';
import { WEAPONS, ARMOR, CHARS, SKINS, POINTS, RULES, EYE, EYE_C } from './data.js';
import { Sim, shoot, smokeBlocks, dirOf, angDiff, newState } from './sim.js';
import { View, loadWorld } from './view.js';
import { Figure, loadPeople, loadHigh, setSmall } from './models.js';
import { audio, play, setEar } from './audio.js';
import * as net from './net.js';

const $ = (id) => document.getElementById(id), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r1 = (v) => Math.round(v * 100) / 100;
const set = Object.assign({ name: '', char: 0, level: 1, target: 5, sens: 1, vol: .7, gfx: 0, ctl: 0, fov: 74, auto: true, fps: false, pts: 0, own: [0], skin: [0, 0, 0, 0, 0, 0, 0, 0] }, (() => { try { return JSON.parse(localStorage.getItem('manjo')) || {}; } catch { return {}; } })());
for (const w of WEAPONS) if (!set.own.includes(set.skin[w.id])) set.skin[w.id] = 0;
const save = () => { try { localStorage.setItem('manjo', JSON.stringify(set)); } catch { /* 저장이 막힌 브라우저 */ } };

// 휴대폰과 태블릿만 터치 조작을 쓴다. 터치가 되는 노트북은 컴퓨터로 본다
const UA = navigator.userAgent, PHONE = navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod|Mobile/i.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
let view, sim = null, S = newState(), link = null, role = 'none', myId = 0, screen = 'menu', ring = [], seq = 0, lastSeq = 0, peers = new Map(), outQ = [], dynKey = '', locked = false, free = false, touch = false, buyOpen = false, sayT = 0;
const L = { x: 36, y: 0, z: 30, vx: 0, vy: 0, vz: 0, ground: true, yaw: 0, pitch: 0, rp: 0, ry: 0, heat: 0, fireT: 0, burst: 0, ammo: {}, cur: 1, last: 1, prim: -1, sec: -1, tp: -1, rel: 0, relN: 0, zoom: 0, eye: EYE, flash: 0, flashL: 1, step: 0, specId: 0, deadT: 0, kbT: 0, hurt: 0 };
const G = { w: innerWidth, h: innerHeight, rot: false }; // 화면 크기. 휴대폰을 세로로 들고 있으면 화면을 돌려 가로로 씀
// 조작 방식: 0 자동, 1 컴퓨터, 2 모바일. 자동이어도 마우스나 키보드를 쓰는 순간 컴퓨터 조작으로 바꾼다
let sawMouse = false; const wantTouch = () => (set.ctl === 2 ? true : set.ctl === 1 ? false : PHONE && !sawMouse);
function useControls() { const t = wantTouch(); if (t === touch) return; touch = t; keys.clear(); mouse.l = mouse.r = false; if (touch) { $('click').hidden = true; document.exitPointerLock?.(); } else resetTouch(); layout(); if (!touch) needClick(); }
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !sawMouse && (e.movementX || e.movementY)) { sawMouse = true; useControls(); } }, true);
addEventListener('keydown', (e) => { if (!sawMouse && e.isTrusted && /^(Key|Arrow|Shift|Space|Tab)/.test(e.code) && screen === 'game') { sawMouse = true; useControls(); } }, true);
addEventListener('touchstart', () => { if (PHONE && sawMouse) { sawMouse = false; useControls(); } }, { passive: true, capture: true });
const steer = () => locked || free || touch;
const keys = new Set(), mouse = { l: false, r: false, tap: false };
const me = () => S.actors.find((a) => a.id === myId);
const act = (...m) => { if (role === 'host') sim.act(myId, m); else if (role === 'client') outQ.push([++seq, performance.now(), m]); };

// ---------- 메뉴 ----------
let hero, heroChar = -1;
const icon = (src, alt = '') => { const i = el('img'); i.src = src; i.alt = alt; return i; };
function layout() {
  const w = innerWidth, h = innerHeight; G.rot = touch && h > w && (screen === 'game' || screen === 'pick'); G.w = G.rot ? h : w; G.h = G.rot ? w : h;
  G.iw = w; G.ih = h; const k = Math.max(.62, Math.min(1.25, G.h / 370, G.w / 640)), a = $('app'); a.style.setProperty('--u', k.toFixed(3) + 'px'); a.classList.toggle('slim', touch && G.w < 640 * k + 40); // 터치 단추 크기의 기준 칸
  a.classList.toggle('rot', G.rot); a.style.width = G.w + 'px'; a.style.height = G.h + 'px'; document.body.classList.toggle('touch', touch); view?.size(G.w, G.h);
}
addEventListener('resize', layout); addEventListener('orientationchange', () => { scrollTo(0, 0); for (const t of [60, 250, 600]) setTimeout(layout, t); });
// 돌린 뒤 크기가 늦게 바뀌는 휴대폰이 있어 매 장면마다 실제 크기와 맞는지 봄
const checkSize = () => { if (innerWidth !== G.iw || innerHeight !== G.ih) layout(); };
const lens = () => (touch && G.w > G.h * 1.2 ? .64 : 1); // 작은 화면에서는 시야각을 좁혀 사람과 총이 크게 보이게 함
function fullscreen() { if (!touch || document.fullscreenElement) return; const e = document.documentElement; try { (e.requestFullscreen || e.webkitRequestFullscreen)?.call(e)?.then?.(() => window.screen.orientation?.lock?.('landscape').catch(() => {}))?.catch?.(() => {}); } catch { /* 전체 화면을 지원하지 않는 기기 */ } }

// ---------- 요원 선택 ----------
let pickKey = '';
function agentInfo(i) { const c = CHARS[i]; $('cName').textContent = c.name; $('cJob').textContent = `${c.ko} · ${c.job} · ${c.role}`; $('cLine').textContent = c.line; $('cAb').replaceChildren(...[['Q', c.q], ['E', c.e], ['X', c.x]].map(([k, a]) => { const d = el('div', 'ab' + (k === 'X' ? ' ult' : '')), t = el('div'); t.append(el('strong', '', a.name), el('p', '', a.desc)); d.append(el('b', 'key', k), t); return d; })); }
function pickChar(i) { set.char = i; save(); play('ui'); act('char', i); const a = me(); if (a && role === 'client' && !a.lock) a.char = i; pickKey = ''; }
function drawPick() {
  const a = me(); if (!a) return; $('pickT').textContent = Math.max(0, Math.ceil(S.t)); const mates = S.actors.filter((b) => b.team === a.team), k = JSON.stringify(mates.map((b) => [b.name, b.char, b.lock])); if (k === pickKey) return; pickKey = k; const seen = a.lock ? a.char : set.char; if (a.lock) set.char = a.char; agentInfo(seen);
  $('chars').replaceChildren(...CHARS.map((c, i) => { const by = mates.find((b) => b.id !== a.id && b.lock && !b.bot && b.char === i), b = el('button'); b.type = 'button'; b.style.setProperty('--c', c.color); b.append(icon(pics.char[i]), el('span', '', c.name)); if (by) b.append(el('em', '', by.name)); b.disabled = !!by || a.lock; b.setAttribute('aria-pressed', i === seen); b.onclick = () => pickChar(i); return b; }));
  $('mates').replaceChildren(...mates.map((b) => { const d = el('div', 'mate' + (b.lock ? ' ok' : '')); d.append(icon(pics.char[b.char]), el('strong', '', b.name + (b.id === myId ? ' (나)' : '')), el('span', '', b.lock ? CHARS[b.char].name : '고르는 중')); return d; }));
  $('lockBtn').disabled = a.lock; $('lockBtn').textContent = a.lock ? '선택 완료' : `${CHARS[seen].name} 선택`; $('pickSide').textContent = a.team === S.atk ? 'ATTACK · 공격으로 시작' : 'DEFENSE · 수비로 시작';
}
$('lockBtn').onclick = () => { act('char', set.char); act('lock'); play('buy'); if (!touch) cv.requestPointerLock?.()?.catch?.(() => {}); };

// ---------- 스킨 상점 ----------
let shopGun = 6, shopSkin = 0; const bigPics = new Map(), bigPic = (w, k) => { const id = w + ':' + k; if (!bigPics.has(id)) { if (bigPics.size > 12) bigPics.clear(); bigPics.set(id, view.gunPic(w, k, view.mobile ? 420 : 640, view.mobile ? 200 : 304, .42)); view.r.setRenderTarget(null); } return bigPics.get(id); }; const skinPics = new Map(), skinPic = (w, k) => { const id = w + ':' + k; if (!skinPics.has(id)) { skinPics.set(id, view.gunPic(w, k)); view.r.setRenderTarget(null); } return skinPics.get(id); };
const skinStr = () => set.skin.join('');
function wearSkins() { act('skin', skinStr()); }
// 메뉴가 뜬 뒤 짬짬이 총 그림과 가까이 볼 요원 모양을 준비
function prep() { const w = WEAPONS.find((q) => !skinPics.has(q.id + ':0')); if (w) { skinPic(w.id, 0); setTimeout(prep, 90); } else wantHigh(); }
// 자세한 요원은 하나씩 받음. 가볍게 모드에서는 받지 않음
let hiN = 0; async function wantHigh() { if (hiN || !view.lv) return void setTimeout(wantHigh, 4000); hiN = 1; for (const i of [set.char, 0, 1, 2, 3, 4]) { await loadHigh(i); await new Promise((r) => setTimeout(r, 120)); } }
function drawShop() {
  $('pts').textContent = $('menuPts').textContent = set.pts.toLocaleString(); $('shopGuns').replaceChildren(...WEAPONS.map((w) => { const b = el('button', '', w.name); b.type = 'button'; b.setAttribute('aria-pressed', w.id === shopGun); b.onclick = () => { shopGun = w.id; shopSkin = set.skin[w.id]; play('ui'); drawShop(); }; return b; }));
  const k = SKINS[shopSkin], own = set.own.includes(shopSkin), on = set.skin[shopGun] === shopSkin; $('shopBig').src = bigPic(shopGun, shopSkin); $('shopName').textContent = `${k.name} ${WEAPONS[shopGun].name}`; $('shopDesc').textContent = k.desc + (shopSkin ? '. 한 번 사면 모든 무기에 쓸 수 있어요.' : '.');
  const b = $('shopBuy'); b.disabled = on || (!own && set.pts < k.price); b.textContent = on ? '장착 중' : own ? '장착하기' : set.pts < k.price ? `${(k.price - set.pts).toLocaleString()} P 부족` : `${k.price.toLocaleString()} P로 구매`; b.onclick = () => { if (!own) { if (set.pts < k.price) return; set.pts -= k.price; set.own.push(shopSkin); toast(k.name + ' 스킨을 샀어요'); } set.skin[shopGun] = shopSkin; save(); play('buy'); drawShop(); };
  $('shopAll').hidden = !own; $('shopAll').onclick = () => { set.skin = set.skin.map(() => shopSkin); save(); play('buy'); toast('모든 무기에 장착했어요'); drawShop(); };
  $('shopSkins').replaceChildren(...SKINS.map((q, i) => { const c = el('button'); c.type = 'button'; c.setAttribute('aria-pressed', i === shopSkin); c.append(icon(skinPic(shopGun, i)), el('strong', '', q.name), el('span', '', set.skin[shopGun] === i ? '장착 중' : set.own.includes(i) ? '보유' : q.price.toLocaleString() + ' P')); c.onclick = () => { shopSkin = i; play('ui'); drawShop(); }; return c; }));
}
$('shopBtn').onclick = () => { audio.init(); shopSkin = set.skin[shopGun]; drawShop(); $('shop').hidden = false; }; $('shopX').onclick = () => { $('shop').hidden = true; };
function buildMenu() {
  $('name').value = set.name; $('menuPts').textContent = set.pts.toLocaleString();
  for (const [id, key] of [['level', 'level'], ['target', 'target'], ['gfx', 'gfx'], ['ctl', 'ctl'], ['sens', 'sens'], ['vol', 'vol'], ['fov', 'fov']]) for (const e of document.querySelectorAll(`[data-set=${id}]`)) { e.value = set[key]; e.oninput = () => { set[key] = +e.value; save(); document.querySelectorAll(`[data-set=${id}]`).forEach((o) => { o.value = e.value; }); applySet(); }; }
  for (const [id, key] of [['auto', 'auto'], ['fps', 'fps']]) for (const e of document.querySelectorAll(`[data-chk=${id}]`)) { e.checked = set[key]; e.onchange = () => { set[key] = e.checked; save(); document.querySelectorAll(`[data-chk=${id}]`).forEach((o) => { o.checked = e.checked; }); applySet(); }; }
  applySet();
}
function applySet() { audio.volume(set.vol); if (view.q !== set.gfx) { view.quality(set.gfx); setTimeout(prep, 300); } $('fps').hidden = !set.fps; useControls(); document.querySelectorAll('[data-out]').forEach((o) => { const k = o.dataset.out; o.textContent = k === 'vol' ? Math.round(set.vol * 100) + '%' : k === 'sens' ? set.sens.toFixed(2) : set.fov + '°'; }); if (sim && S.phase === 'lobby') { S.level = set.level; S.target = set.target; } }
const nick = () => { set.name = $('name').value.trim().slice(0, 8); save(); return set.name || '나그네'; };
function show(s) { screen = s; document.body.dataset.screen = s; layout(); }
function err(t) { $('err').textContent = t || ''; }
function busy(b) { for (const id of ['solo', 'make', 'enter']) $(id).disabled = b; }

function beginHost() { sim = new Sim(); S = sim.S; role = 'host'; S.level = set.level; S.target = set.target; const a = sim.join(nick(), set.char, 0); myId = a.id; a.sk = a.sk0 = skinStr(); ring = []; seq = 0; peers.clear(); L.tp = -1; }
$('solo').onclick = () => { audio.init(); fullscreen(); beginHost(); sim.start(); enterPick(); };
$('make').onclick = async () => {
  audio.init(); err(''); busy(true); $('make').textContent = '방을 여는 중…';
  try {
    beginHost();
    link = await net.host({
      onPeer(id, m) {
        if (!m || typeof m !== 'object') return; let p = peers.get(id);
        if (!p) { const a = sim.join(String(m.n || '친구').slice(0, 8), CHARS[m.h] ? m.h : 0); if (!a) return; peers.set(id, p = { id: a.id, seq: 0 }); toast(a.name + ' 님이 들어왔어요'); }
        const a = sim.get(p.id); if (a && Array.isArray(m.p) && m.p[9] === a.tp && m.p.every((v) => Number.isFinite(v))) sim.act(p.id, ['mv', ...m.p.slice(0, 5), m.p[5], m.p[6], m.p[7]]);
        for (const e of Array.isArray(m.e) ? m.e : []) if (e[0] > p.seq) { p.seq = e[0]; try { sim.act(p.id, e[2]); } catch (x) { console.warn(x); } }
      },
      onLeave(id) { const p = peers.get(id); if (p) { toast((sim.get(p.id)?.name || '친구') + ' 님이 나갔어요'); sim.leave(p.id); peers.delete(id); } },
    });
    $('code').textContent = link.code; show('room');
  } catch (e) { err(e.message || '방을 만들지 못했어요.'); role = 'none'; sim = null; S = newState(); }
  busy(false); $('make').textContent = '방 만들기';
};
$('enter').onclick = async () => {
  audio.init(); const code = $('joinCode').value.replace(/\D/g, ''); if (code.length !== 4) return err('숫자 네 자리 방 코드를 넣어 주세요.');
  err(''); busy(true); $('enter').textContent = '들어가는 중…'; nick();
  try {
    role = 'client'; myId = 0; S = newState(); outQ = []; seq = 0; lastSeq = -1; L.tp = -1; link = await net.join(code, { onSnap, onLost() { leaveGame(); err('방장이 나가서 경기가 끝났어요.'); } });
    $('code').textContent = code; show('room'); wearSkins();
  } catch (e) { err(e.message || '들어가지 못했어요.'); role = 'none'; }
  busy(false); $('enter').textContent = '들어가기';
};
$('joinCode').onkeydown = (e) => { if (e.key === 'Enter') $('enter').click(); };
$('startBtn').onclick = () => { fullscreen(); sim.start(); enterPick(); };
$('teamBtn').onclick = () => act('team');
$('copyBtn').onclick = () => navigator.clipboard?.writeText($('code').textContent).then(() => toast('코드를 복사했어요'), () => toast('복사가 막혀 있어요. 코드를 직접 알려 주세요'));
for (const b of document.querySelectorAll('.leave')) b.onclick = () => leaveGame();
$('resume').onclick = () => lock(); $('again').onclick = () => { if (role === 'host') { $('over').hidden = true; sim.start(); enterPick(); } };
function leaveGame() { link?.close(); link = null; sim = null; role = 'none'; myId = 0; S = newState(); peers.clear(); closeBuy(); document.exitPointerLock?.(); $('pause').hidden = true; $('over').hidden = true; map.applyDynamic(false, []); dynKey = ''; $('feed').replaceChildren(); show('menu'); }
function enterPick() { pickKey = ''; $('over').hidden = true; $('pause').hidden = true; closeBuy(); document.exitPointerLock?.(); show('pick'); $('click').hidden = true; }
function enterGame() { $('over').hidden = true; if (touch) resetTouch(); show('game'); lock(); }
let roomKey = '';
function drawRoom() {
  const k = JSON.stringify(S.actors.map((a) => [a.name, a.team, a.char, a.id === myId])) + role; if (k === roomKey) return; roomKey = k;
  for (const t of [0, 1]) $('team' + t).replaceChildren(...Array.from({ length: 5 }, (_, i) => { const a = S.actors.filter((b) => b.team === t)[i], d = el('div', 'slot' + (a ? '' : ' empty')); if (a) { const im = el('img'); im.src = pics.char[a.char]; im.alt = ''; d.append(im, el('strong', '', a.name + (a.id === myId ? ' (나)' : '')), el('span', '', CHARS[a.char].name)); } else d.append(el('span', '', '빈자리 · 시작하면 봇')); return d; }));
  $('startBtn').hidden = role !== 'host'; $('waitMsg').hidden = role === 'host';
}

// ---------- 방장이 보낸 상태 ----------
function onSnap(m) {
  if (!m || !Array.isArray(m.s) || !Array.isArray(m.a)) return; const A = me(), keep = A && { x: A.x, y: A.y, z: A.z, yaw: A.yaw, pitch: A.pitch, crouch: A.crouch, walk: A.walk, ground: A.ground, cur: A.cur, tp: A.tp };
  try { S = net.unpack(m, S); } catch { return; } const id = m.i?.[link?.me()]; if (id) myId = id; const B = me();
  if (B && keep && keep.tp === B.tp) Object.assign(B, keep);
  const key = (S.phase === 'buy' ? 'g' : '') + S.fx.filter((f) => f.k === 'wall').map((f) => f.id).join(); if (key !== dynKey) { dynKey = key; map.applyDynamic(S.phase === 'buy', S.fx.filter((f) => f.k === 'wall').map((f) => f.cells)); }
  if (lastSeq < 0) lastSeq = Math.max(0, ...m.e.map((e) => e[0])); else for (const e of m.e) if (e[0] > lastSeq) { lastSeq = e[0]; onEvent(e.slice(1)); }
  if (B && S.phase === 'pick' && screen !== 'pick') enterPick(); else if (B && !['lobby', 'pick', 'over'].includes(S.phase) && screen !== 'game') enterGame();
}
let pubT = 0;
function publish(now) {
  if (!link || now - pubT < 50) return; pubT = now;
  if (role === 'host') { if (!link.count()) { link.send({ s: [0] }); pubT = now + 400; return; } ring = ring.filter((e) => now - e.at < (e[1] === 'shot' ? 500 : 1600)); link.send(net.pack(S, ring.map((e) => [...e]), Object.fromEntries([...peers].map(([k, p]) => [k, p.id])))); } else if (role === 'client') {
    outQ = outQ.filter((e) => now - e[1] < 1800); const a = me(); const m = { n: set.name || '친구', h: set.char, e: outQ.map((e) => [e[0], 0, e[2]]) };
    if (a) m.p = [r1(L.x), r1(L.y), r1(L.z), r1(L.yaw + L.ry), r1(L.pitch + L.rp), (L.crouch ? 1 : 0) | (L.walk ? 2 : 0) | (L.use ? 4 : 0) | (L.ground ? 0 : 8), r1(L.vx), r1(L.vz), 0, L.tp];
    link.send(net.fit(m, 3800));
  }
}

// ---------- 사건 ----------
const nameOf = (id) => S.actors.find((a) => a.id === id)?.name || '';
const mine = (id) => S.actors.find((a) => a.id === id)?.team === me()?.team;
const sndAt = (a) => { const f = view.figs.get(a.id); return { x: f ? f.x : a.x, z: f ? f.z : a.z }; };
const hidden = (p) => !map.clear(view.cam.position.x, view.cam.position.y, view.cam.position.z, p.x, (p.y || 0) + 1.5, p.z);
function onEvent(e) {
  const a = S.actors.find((q) => q.id === e[1]), my = me(); if (!my) return;
  switch (e[0]) {
    case 'shot': if (e[1] === myId || !a) break; { const p = view.gunPoint(a), w = e[2]; if (view.figs.get(a.id)) view.figs.get(a.id).kick = 1; view.flare(...p, .55); for (let i = 3; i + 2 < e.length + 0; i += 3) { view.tracer(...p, e[i], e[i + 1], e[i + 2]); view.puff(e[i], e[i + 1], e[i + 2], 3, '#efe3cf', 2, .035, .3); } const at = sndAt(a); play('shot', { at, arg: w, g: .8, blocked: hidden(at), reach: 1.9 }); } break;
    case 'swing': if (e[1] !== myId && a) play('swing', { at: sndAt(a) }); break;
    case 'rel': if (e[1] !== myId && a) play('reload', { at: sndAt(a), g: .4 }); break;
    case 'hurt': if (e[2] === myId && e[1] !== myId) { mark(e[4]); play('hit', { arg: e[4], g: .8 }); } if (e[1] === myId) { L.hurt = Math.min(1, L.hurt + .25 + e[3] / 90); play('hurt', { g: .8 }); const b = S.actors.find((q) => q.id === e[2]); if (b && b !== a) hurtFrom(b); } if (a && e[1] !== myId) { const f = view.figs.get(a.id); if (f) view.struck(f.x, f.y + (e[4] ? 1.6 : 1.15), f.z, e[4]); } break;
    case 'kill': feed(e); { const f = view.figs.get(e[2]); if (f && e[2] !== myId) view.fell(f.x, f.y, f.z, !mine(e[2])); } if (e[1] === myId && e[2] !== myId) L.punch = 1; if (e[1] === myId && e[2] !== myId) { play('kill'); toastKill(nameOf(e[2]), e[4]); } if (e[2] === myId) { L.deadT = 0; L.specId = 0; closeBuy(); } break;
    case 'thr': view.throwObj(...e.slice(1)); play('throw', { at: { x: e[3], z: e[5] }, g: .5 }); break;
    case 'land': { view.landObj(e[1]); const at = { x: e[3], z: e[5] }, k = e[2]; if (k === 'flash') { play('flash', { at, reach: 2 }); view.flare(e[3], e[4], e[5], 5, .14); view.puff(e[3], e[4], e[5], 20, '#fff7dd', 8, .06, .4); flashMe(e[3], e[4], e[5]); } else play({ smoke: 'smoke', fog: 'smoke', mud: 'mud', fire: 'fire', ping: 'ping', kiln: 'wall' }[k], { at, reach: 1.5 }); break; }
    case 'cast': { const A = CHARS[a.char][e[2]].act, at = e[1] === myId ? null : sndAt(a), n = { push: 'push', toll: 'toll', wall: 'wall', heal: 'heal', rush: 'power', guard: 'power', beacon: 'power', leap: 'throw' }[A]; if (n) play(n, { at, reach: A === 'toll' || A === 'beacon' ? 6 : 1.4, g: .9 }); if (e[2] === 'x') banner(CHARS[a.char].x.name, mine(e[1]) ? `우리 편 ${CHARS[a.char].name}의 궁극기` : `적 ${CHARS[a.char].name}의 궁극기`, 1.8, mine(e[1]) ? '' : 'foe'); break; }
    case 'boom': view.puff(e[1], e[2] + .5, e[3], 90, '#ffb347', e[4] * 9, .3, 1, 1.5, 6); view.puff(e[1], e[2] + .5, e[3], 60, '#f4efe4', e[4] * 12, .2, 1.2, 1.3, 8); view.flare(e[1], e[2] + 1, e[3], e[4] * 7, .22); play('boom', { at: { x: e[1], z: e[3] }, arg: e[4] > 1, reach: 5 }); L.shake = e[4] * .5; break;
    case 'kb': if (e[1] === myId) { L.vx = e[2]; L.vy = e[3]; L.vz = e[4]; L.ground = false; L.kbT = .5; } break;
    case 'lock': play('ui'); break;
    case 'take': if (e[1] === myId) { play('buy'); toast(WEAPONS[e[2]].name + ' 획득'); } break;
    case 'round': { if (screen !== 'game') enterGame(); const atk = my.team === S.atk; banner(`ROUND ${e[1]}`, atk ? 'ATTACK · Tide Core를 설치하세요' : 'DEFENSE · A와 B를 지키세요', 3.2); play('go'); L.specId = 0; break; }
    case 'half': setTimeout(() => toast('공격과 수비가 바뀌었어요. 돈과 장비가 초기화됩니다'), 200); break;
    case 'go': closeBuy(); banner('GO', my.team === S.atk ? '밀고 들어가세요' : '자리를 지키세요', 1.4); play('go'); break;
    case 'planting': play('tick', { at: sndAt(a), arg: 0 }); break;
    case 'planted': banner('CORE PLANTED', `${map.SITES[e[1]].name} Site에 설치됨`, 2.4); play('planted'); break;
    case 'defusing': play('tick', { at: sndAt(a), arg: 1, reach: 1.5 }); break;
    case 'end': { const w = e[1] === my.team; banner(w ? 'ROUND WON' : 'ROUND LOST', e[2], 4.2, w ? 'win' : 'lose'); play(w ? 'win' : 'lose'); break; }
    case 'over': gameOver(e[1]); break;
    case 'buy': if (e[1] === myId) play('buy'); break;
    case 'core': if (e[1] === 'take' && my.team === S.atk) toast(S.core.by === myId ? 'Tide Core를 챙겼어요' : nameOf(S.core.by) + ' 님이 Tide Core를 챙겼어요'); break;
    case 'say': toast(nameOf(e[1]) + ': ' + e[2]); break;
  }
}
function flashMe(x, y, z) { const a = me(); if (!a?.alive) return; const c = view.cam.position, d = Math.hypot(x - c.x, z - c.z); if (d > 34 || !map.clear(c.x, c.y, c.z, x, y, z)) return; const o = Math.abs(angDiff(Math.atan2(-(x - c.x), -(z - c.z)), L.yaw)), v = (o < .9 ? 2.1 : o < 1.6 ? 1 : .3) * (1 - d / 60); if (v > L.flash) { L.flash = v; L.flashL = v; } }
let toastH; function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastH); toastH = setTimeout(() => $('toast').classList.remove('on'), 2600); }
let banH; function banner(t, s, d, c = '') { const b = $('banner'); b.className = c; $('banT').textContent = t; $('banS').textContent = s || ''; void b.offsetWidth; b.classList.add('on'); clearTimeout(banH); banH = setTimeout(() => b.classList.remove('on'), d * 1000); }
let markH; function mark(head) { const m = $('mark'); m.className = head ? 'on head' : 'on'; clearTimeout(markH); markH = setTimeout(() => { m.className = ''; }, 130); }
let tkH; function toastKill(n, head) { $('kill').textContent = (head ? 'HEADSHOT · ' : 'KILL · ') + n; $('kill').classList.add('on'); clearTimeout(tkH); tkH = setTimeout(() => $('kill').classList.remove('on'), 1600); }
function feed([, k, v, w, h]) { const d = el('div', 'fd' + (k === myId || v === myId ? ' me' : '')), side = (id) => (mine(id) ? 'al' : 'en'); if (k >= 0 && k !== v) d.append(el('b', side(k), nameOf(k))); if (w < 8) { const i = el('img'); i.src = skinPic(w, 0); i.alt = WEAPONS[w].name; d.append(i); } else d.append(el('i', '', { 20: 'Ember Bed', 21: 'Kiln Burst', 22: 'Core' }[w] || '')); if (h) d.append(el('i', 'hd', 'HEAD')); d.append(el('b', side(v), nameOf(v))); $('feed').append(d); while ($('feed').children.length > 5) $('feed').firstChild.remove(); setTimeout(() => d.remove(), 6500); }
function hurtFrom(b) { const d = el('div', 'dir'), a = Math.atan2(-(b.x - L.x), -(b.z - L.z)); $('dirs').append(d); const t = setInterval(() => { d.style.transform = `rotate(${-(a - L.yaw)}rad)`; }, 30); d.style.transform = `rotate(${-(a - L.yaw)}rad)`; setTimeout(() => { clearInterval(t); d.remove(); }, 1100); }
function gameOver(w) { const my = me(), win = w === my.team; $('overT').textContent = win ? 'VICTORY' : 'DEFEAT'; const gain = (win ? POINTS.win : POINTS.lose) + my.k * POINTS.kill; set.pts += gain; save(); $('menuPts').textContent = set.pts.toLocaleString(); $('gain').textContent = `+${gain} P · 지금 ${set.pts.toLocaleString()} P`; $('overS').textContent = `${S.score[my.team]} : ${S.score[1 - my.team]}`; $('over').className = win ? 'panel win' : 'panel lose'; $('overB').replaceChildren(board()); $('again').hidden = role !== 'host'; $('over').hidden = false; closeBuy(); document.exitPointerLock?.(); play(win ? 'win' : 'lose'); }
function board() {
  const w = el('div', 'board'), my = me(); for (const t of [my.team, 1 - my.team]) { const b = el('table'), h = el('tr'); h.append(el('th', '', (t === my.team ? '우리 팀' : '상대 팀') + ' · ' + S.score[t]), ...['K', 'D', 'A', 'ULT', t === my.team ? 'Cash' : ''].map((x) => el('th', '', x))); b.className = t === my.team ? 'al' : 'en'; b.append(h);
    for (const a of S.actors.filter((q) => q.team === t).sort((p, q) => q.k - p.k)) { const r = el('tr', (a.alive ? '' : 'dead') + (a.id === myId ? ' me' : '')), n = el('td'), im = el('img'); im.src = pics.char[a.char]; im.alt = ''; n.append(im, a.name, el('small', '', CHARS[a.char].name + (a.bot ? ' · 봇' : ''))); r.append(n, ...[a.k, a.d, a.a, a.u >= CHARS[a.char].x.cost ? 'READY' : a.u + '/' + CHARS[a.char].x.cost, t === my.team ? a.money : ''].map((x) => el('td', '', x))); b.append(r); } w.append(b); } return w;
}

// ---------- 상점 ----------
function openBuy() { const a = me(); if (!a?.alive || S.phase !== 'buy') { toast('구매 시간에만 살 수 있어요'); return; } buyOpen = true; $('buy').hidden = false; drawBuy(); document.exitPointerLock?.(); }
function closeBuy() { if (!buyOpen) return; buyOpen = false; $('buy').hidden = true; if (screen === 'game' && S.phase !== 'over') lock(); }
let buyKey = '';
function drawBuy() {
  const a = me(); if (!a) return; const k = [a.money, a.prim, a.sec, a.sh].join(); $('buyT').textContent = Math.max(0, Math.ceil(S.t)) + '초'; if (k === buyKey && $('buyG').children.length) return; buyKey = k; $('buyM').textContent = '$ ' + a.money.toLocaleString();
  const row = (img, name, kind, desc, price, own, ok, fn) => { const b = el('button', own ? 'own' : ''); b.type = 'button'; b.disabled = own || !ok; if (img) { const i = el('img'); i.src = img; i.alt = ''; b.append(i); } const t = el('div'); t.append(el('strong', '', name), el('small', '', kind), el('p', '', desc)); b.append(t, el('em', '', own ? '가짐' : price ? price.toLocaleString() : '무료')); b.onclick = fn; return b; };
  $('buyG').replaceChildren(...WEAPONS.slice(1).map((w) => row(skinPic(w.id, set.skin[w.id]), w.name, w.kind, `${w.desc}. HEAD ${w.dmg[0]} · BODY ${w.dmg[1]}${w.pellets ? ' × ' + w.pellets : ''}`, w.price, a.prim === w.id || a.sec === w.id, a.money >= w.price, () => act('buy', 'w', w.id))));
  $('buyA').replaceChildren(...ARMOR.slice(1).map((r, i) => row(null, r.name, '방어', `피해를 ${r.v}만큼 나눠 받음`, r.price, a.sh >= r.v, a.money >= r.price, () => act('buy', 'a', i + 1))));
}
$('buyX').onclick = closeBuy;

// ---------- 입력 ----------
const cv = $('cv');
// 마우스 고정은 브라우저가 클릭이나 키 입력 직후에만 허락한다. 그래서 그 순간에만 요청하고, 고정되기 전에는 시점을 돌리지 않는다.
let lockTry = 0, refused = 0;
const gesture = () => navigator.userActivation?.isActive ?? true;
function lock() { $('pause').hidden = true; if (touch || locked) return; if (!gesture()) return needClick(); if (!cv.requestPointerLock) return noLock(); lockTry = performance.now(); const bad = () => { if (locked) return; refused++; if (refused >= 3) noLock(); else needClick(); };
  try { const p = cv.requestPointerLock({ unadjustedMovement: true }); if (p?.catch) p.catch((e) => { if (e?.name !== 'NotSupportedError') return bad(); try { cv.requestPointerLock()?.catch?.(bad); } catch { bad(); } }); else setTimeout(() => { if (!locked) bad(); }, 800); } catch { bad(); } }
function needClick() { if (screen === 'game' && !locked && !free && !touch && !buyOpen && $('pause').hidden && S.phase !== 'over') $('click').hidden = false; }
// 마우스 고정을 아예 막아 둔 창에서만 쓰는 차선책. 커서를 숨기고, 가장자리에 닿으면 계속 돈다
function noLock() { if (free || touch || locked || screen !== 'game') return; free = true; $('click').hidden = true; document.body.classList.add('free'); toast('이 창은 마우스 고정을 막고 있어요. 크롬이나 엣지에서 열면 제대로 돼요'); }
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === cv; if (locked) { free = false; refused = 0; document.body.classList.remove('free'); $('pause').hidden = $('click').hidden = true; } else { mouse.l = mouse.r = false; keys.clear(); if (screen === 'game' && !buyOpen && S.phase !== 'over' && !touch) openPause(); } });
function openPause() { $('pauseMsg').textContent = link ? '친구들의 경기는 계속 진행되고 있어요.' : '경기를 멈춰 두었어요.'; $('pause').hidden = false; mouse.l = mouse.r = false; keys.clear(); }
cv.addEventListener('mousedown', (e) => { if (screen !== 'game' || touch) return; if (!locked && !buyOpen && !free) { lock(); return; } if (e.button === 0) { mouse.l = true; mouse.tap = true; } if (e.button === 2) mouse.r = true; const a = me(); if (a && !a.alive && e.button === 0) nextSpec(); });
function look(mx, my) {
  const z = WEAPONS[L.cur].zoom || 1, k = .0021 * set.sens / (1 + (z - 1) * L.zoom), dx = mx * k; let dy = my * k; L.yaw -= dx; if (dy > 0 && L.rp > 0) { const u = Math.min(L.rp, dy); L.rp -= u; dy -= u; } L.pitch = clamp(L.pitch - dy, -1.5, 1.5); view.sway.x = clamp(view.sway.x - dx * .06, -.03, .03); view.sway.y = clamp(view.sway.y + my * k * .05, -.03, .03);
}
const edge = { x: 0, y: 0 };
addEventListener('mouseup', (e) => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; });
addEventListener('contextmenu', (e) => { if (screen === 'game') e.preventDefault(); });
addEventListener('mousemove', (e) => {
  if (screen !== 'game' || buyOpen || touch || !(locked || free) || !$('pause').hidden) { edge.x = edge.y = 0; return; } if (Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300) return; look(e.movementX, e.movementY);
  if (free) { const u = e.clientX / innerWidth, v = e.clientY / innerHeight; edge.x = u < .06 ? -1 : u > .94 ? 1 : 0; edge.y = v < .05 ? -1 : v > .95 ? 1 : 0; }
});
document.addEventListener('mouseleave', () => { mouse.l = mouse.r = false; });

// ---------- 터치 ----------
const stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 }, looks = new Map(), TP = (e) => (G.rot ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY]); let aimT = null, autoT = 0;
function resetTouch() { stick.id = null; stick.x = stick.y = 0; looks.clear(); keys.clear(); mouse.l = mouse.r = false; $('knob').style.transform = ''; for (const b of document.querySelectorAll('.tb')) b.classList.remove('on'); }
const pad = $('pad');
pad.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse') return; e.preventDefault(); const [x, y] = TP(e), a = me(); try { pad.setPointerCapture(e.pointerId); } catch { /* 합성 이벤트 */ } if (a && !a.alive) nextSpec();
  if (x < G.w * .42 && stick.id === null) { Object.assign(stick, { id: e.pointerId, ox: x, oy: y, x: 0, y: 0 }); const s = $('stick'); s.style.left = x + 'px'; s.style.top = y + 'px'; s.classList.add('on'); } else looks.set(e.pointerId, [x, y]);
});
const moveTouch = (e) => { const [x, y] = TP(e); if (e.pointerId === stick.id) { let dx = x - stick.ox, dy = y - stick.oy; const l = Math.hypot(dx, dy), m = 52; if (l > m) { dx *= m / l; dy *= m / l; } stick.x = dx / m; stick.y = dy / m; $('knob').style.transform = `translate(${dx}px,${dy}px)`; return; } const p = looks.get(e.pointerId); if (!p) return; const k = 2.1 * (aimT ? .55 : 1); look((x - p[0]) * k, (y - p[1]) * k); p[0] = x; p[1] = y; };
const endTouch = (e) => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; $('knob').style.transform = ''; $('stick').classList.remove('on'); } looks.delete(e.pointerId); };
pad.addEventListener('pointermove', moveTouch); pad.addEventListener('pointerup', endTouch); pad.addEventListener('pointercancel', endTouch);
const TB = {
  fire: [() => { mouse.l = mouse.tap = true; }, () => { mouse.l = false; }], jump: [() => keys.add('Space'), () => keys.delete('Space')], use: [() => { const g = nearGun(); if (g) act('take', g.id); keys.add('KeyF'); }, () => keys.delete('KeyF')],
  aim: [(b) => { mouse.r = !mouse.r; b.classList.toggle('on', mouse.r); }], crouch: [(b) => { keys.has('KeyC') ? keys.delete('KeyC') : keys.add('KeyC'); b.classList.toggle('on', keys.has('KeyC')); }], reload: [() => reload()], swap: [() => { const a = me(), o = [a.prim, a.sec, 0].filter((w, i) => w || i === 2); swap(o[(o.indexOf(L.cur) + 1) % o.length]); }],
  shop: [() => (buyOpen ? closeBuy() : openBuy())], menu: [() => openPause()], board: [() => { $('tab').replaceChildren(board()); $('tab').hidden = false; }, () => { $('tab').hidden = true; }],
};
for (const b of document.querySelectorAll('.tb')) { const [down, up] = TB[b.dataset.b]; b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); try { b.setPointerCapture(e.pointerId); } catch { /* 합성 이벤트 */ } if (up) b.classList.add('on'); if (b.dataset.b === 'fire') looks.set(e.pointerId, TP(e)); if (me()) down(b); }); b.addEventListener('pointermove', moveTouch); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, (e) => { looks.delete(e.pointerId); if (up) { b.classList.remove('on'); up(b); } }); b.addEventListener('contextmenu', (e) => e.preventDefault()); }
$('abs').addEventListener('pointerdown', (e) => { const d = e.target.closest('.sk'), a = me(); if (!d || !touch || !a?.alive) return; e.preventDefault(); cast(d.dataset.s, a); });
function touchAim(dt, a) { // 자동 사격과 조준 보조
  if (!touch) return; const W = WEAPONS[L.cur], d = dirOf(L.yaw + L.ry, L.pitch + L.rp), e = [L.x, L.y + L.eye, L.z]; const h = shoot(S, a, ...e, d, 70); aimT = h.target && !smokeBlocks(S, ...e, h.target.x, h.target.y + 1.2, h.target.z) ? h.target : null; if (!set.auto) return;
  if (aimT && S.phase !== 'buy' && (L.cur || h.t < 2.2)) { autoT += dt; if (autoT > .13) { mouse.l = true; mouse.tap = true; mouse.auto = true; } } else { autoT = 0; if (mouse.auto) { mouse.auto = false; if (!document.querySelector('.tb.on[data-b=fire]')) mouse.l = false; } }
}
const nearGun = () => { const a = me(); if (!a?.alive) return null; let b = null, m = 1.7; for (const g of S.drops || []) { const d = Math.hypot(g.x - L.x, g.z - L.z); if (d < m && Math.abs(g.y - L.y) < 1.4) { m = d; b = g; } } return b; };
addEventListener('wheel', (e) => { if (screen === 'game' && locked) { const a = me(), o = [a?.prim, a?.sec, 0].filter((w) => w || w === 0); swap(o[(o.indexOf(L.cur) + (e.deltaY > 0 ? 1 : o.length - 1)) % o.length]); } }, { passive: true });
addEventListener('keydown', (e) => {
  if (screen !== 'game' || e.target.matches?.('input,select')) return; if (['Tab', 'Space', 'KeyF', 'KeyQ', 'KeyE', 'F1'].includes(e.code)) e.preventDefault(); if (e.repeat) return; if (e.code === 'Escape' && !locked && !buyOpen) { $('pause').hidden ? openPause() : lock(); return; } if (!$('pause').hidden) return; if (!locked && !free && !touch && !buyOpen && !TEST) lock(); keys.add(e.code); const a = me(); if (!a) return;
  if (e.code === 'KeyB') return buyOpen ? closeBuy() : openBuy(); if (e.code === 'Tab') { $('tab').replaceChildren(board()); $('tab').hidden = false; } if (e.code === 'Escape' && buyOpen) return closeBuy();
  if (!a.alive) return;
  if (e.code === 'Digit1' && a.prim) swap(a.prim); if (e.code === 'Digit2') swap(a.sec); if (e.code === 'Digit3') swap(0); if (e.code === 'KeyR') reload(); if (e.code === 'KeyG') act('drop'); if (e.code === 'KeyF') { const g = nearGun(); if (g) act('take', g.id); }
  for (const [c, s] of [['KeyQ', 'q'], ['KeyE', 'e'], ['KeyX', 'x']]) if (e.code === c) cast(s, a);
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Tab') $('tab').hidden = true; }); addEventListener('blur', () => { keys.clear(); mouse.l = mouse.r = false; $('tab').hidden = true; });
function cast(s, a) { const c = CHARS[a.char], A = c[s]; if (s === 'x' ? a.u < A.cost : a[s] <= 0) { toast(s === 'x' ? `궁극기 ${a.u}/${A.cost}` : A.name + '을(를) 다 썼어요'); return; } if (S.phase === 'buy' && ['leap', 'push', 'toll', 'flash', 'fire', 'kiln', 'ping', 'beacon', 'rush', 'guard'].includes(A.act)) { toast('라운드가 시작되면 쓸 수 있어요'); return; } let d = dirOf(L.yaw + L.ry, L.pitch + L.rp); if (A.act === 'leap') { const mv = wish(); if (mv[0] || mv[1]) d = [mv[0], 0, mv[1]]; } act('ab', s, d.map((v) => Math.round(v * 1000) / 1000)); }
function swap(w) { if (w === undefined || w === L.cur) return; L.last = L.cur; L.cur = w; L.rel = 0; L.fireT = .3; L.burst = 0; act('sw', w); }
function mag(w) { return L.ammo[w] ||= { m: WEAPONS[w].mag, r: WEAPONS[w].mag * 3 }; }
function reload() { const w = WEAPONS[L.cur], g = mag(L.cur); if (!w.mag || L.rel > 0 || g.m >= w.mag || g.r <= 0) return; L.rel = L.relN = w.reload * (me().rush > 0 ? .6 : 1); L.burst = 0; act('rel'); play('reload', { g: .8, arg: L.relN }); }
function wish() { let f = 0, s = 0; if (keys.has('KeyW')) f++; if (keys.has('KeyS')) f--; if (keys.has('KeyD')) s++; if (keys.has('KeyA')) s--; if (stick.id !== null) { f = -stick.y; s = stick.x; } const l = Math.max(1, Math.hypot(f, s)) * (stick.id !== null ? 1 : 1), c = Math.cos(L.yaw), n = Math.sin(L.yaw); return [(-n * f + c * s) / l, (-c * f - n * s) / l]; }
function nextSpec() { const t = S.actors.filter((a) => a.alive && a.team === me()?.team && a.id !== myId); if (t.length) L.specId = t[(t.findIndex((a) => a.id === L.specId) + 1) % t.length].id; }

// ---------- 내 캐릭터 ----------
function control(dt, a) {
  if (a.tp !== L.tp) { const first = L.tp < 0; L.tp = a.tp; Object.assign(L, { x: a.x, y: a.y, z: a.z, vx: 0, vy: 0, vz: 0, ground: true, yaw: a.yaw, pitch: 0, rp: 0, ry: 0, heat: 0, rel: 0, burst: 0, ammo: {}, prim: a.prim, sec: a.sec, cur: a.prim || a.sec, flash: 0, zoom: 0, kbT: 0 }); if (first) L.eye = EYE; }
  if (a.prim !== L.prim && (a.tk || 0) === (L.tk ?? (a.tk || 0))) { L.prim = a.prim; if (!a.prim && L.cur && WEAPONS[L.cur].slot === 1) { L.cur = a.sec; L.rel = 0; L.burst = 0; } if (a.prim) { delete L.ammo[a.prim]; L.cur = a.prim; L.rel = 0; } } if (a.sec !== L.sec) { L.sec = a.sec; delete L.ammo[a.sec]; if (!a.prim) L.cur = a.sec; }
  if (!a.alive) { L.deadT += dt; return; }
  const W = WEAPONS[L.cur], busyHands = a.prog > 0, over = S.phase === 'end'; L.use = keys.has('KeyF'); L.crouch = keys.has('KeyC') || keys.has('ControlLeft'); L.walk = keys.has('ShiftLeft') || (stick.id !== null && Math.hypot(stick.x, stick.y) < .55 && Math.hypot(stick.x, stick.y) > .05); if (free) look(edge.x * dt * 900, edge.y * dt * 420); touchAim(dt, a); if (S.phase === 'planted' || S.phase === 'live') if (L.use && !busyHands) { /* 방장이 거리와 구역을 판정 */ }
  const tk = a.tk || 0; if (L.tk !== undefined && tk !== L.tk) { const p = a.prim !== L.prim ? a.prim : a.sec; L.prim = a.prim; L.sec = a.sec; if (p) { delete L.ammo[p]; L.cur = p; L.rel = 0; L.fireT = .3; } } L.tk = tk; let mv = busyHands ? [0, 0] : wish(), sp = 5.4 * (W.speed || 1); if (L.walk && stick.id === null) sp *= .52; if (L.crouch) sp *= .45; if (a.slow > 0) sp *= .5; if (a.rush > 0) sp *= 1.35; if (L.zoom > .5) sp *= W.scope ? .5 : .75;
  L.kbT = Math.max(0, L.kbT - dt); const k = L.kbT > 0 ? .8 : L.ground ? 13 : 2.2, f = Math.min(1, dt * k); L.vx += (mv[0] * sp - L.vx) * f; L.vz += (mv[1] * sp - L.vz) * f; if (L.kbT > 0 && L.ground && L.kbT < .3) L.kbT = 0;
  if (keys.has('Space') && L.ground && !busyHands) { L.vy = 5.6; L.ground = false; } const was = L.ground, vy = L.vy; map.moveBody(L, dt); if (!was && L.ground && vy < -4) { play('land', { g: .5 }); view.sway.y = -.02; }
  L.eye += ((L.crouch ? EYE_C : EYE) - L.eye) * Math.min(1, dt * 13); L.sy = L.sy === undefined || Math.abs(L.sy - L.y) > 1.5 ? L.y : L.sy + (L.y - L.sy) * Math.min(1, dt * (L.ground ? 14 : 60));
  const v = Math.hypot(L.vx, L.vz); L.speed = v; if (L.ground && v > 3.7) { L.step += v * dt; if (L.step > 2.3) { L.step = 0; play('step', { g: .35 }); } }
  // 조준과 사격
  L.zoom += ((mouse.r && W.zoom && L.rel <= 0 && !busyHands ? 1 : 0) - L.zoom) * Math.min(1, dt * 16); if (L.zoom < .01) L.zoom = 0;
  L.fireT -= dt; if (L.fireT < -.12) { L.heat = Math.max(0, L.heat - dt * 14); const q = Math.exp(-dt * 9); L.rp *= q; L.ry *= q; }
  if (L.rel > 0 && (L.rel -= dt) <= 0) { const g = mag(L.cur), n = Math.min(W.mag - g.m, g.r); g.m += n; g.r -= n; }
  const can = L.fireT <= 0 && !busyHands && !over && a.stun <= 0 && !buyOpen && (steer() || TEST);
  if (can && L.burst > 0) fire(a, W); else if (can && (W.auto ? mouse.l : mouse.tap)) { if (L.cur === 0) knife(a, W); else if (S.phase === 'buy') { if (mouse.tap) toast('라운드가 시작되면 쏠 수 있어요'); } else if (mag(L.cur).m > 0 && L.rel <= 0) { L.burst = W.burst || 0; fire(a, W); } else if (L.rel <= 0) { if (mouse.tap) play('empty'); reload(); } } if (L.fireT <= 0 || W.auto) mouse.tap = false; else if (L.fireT > .12) mouse.tap = false;
  a.x = L.x; a.y = L.y; a.z = L.z; a.yaw = L.yaw + L.ry; a.pitch = L.pitch + L.rp; a.cur = L.cur; a.crouch = L.crouch; a.walk = L.walk; a.ground = L.ground; if (role === 'host') sim.act(myId, ['mv', L.x, L.y, L.z, a.yaw, a.pitch, (L.crouch ? 1 : 0) | (L.walk ? 2 : 0) | (L.use ? 4 : 0) | (L.ground ? 0 : 8), L.vx, L.vz]);
}
function spreadNow(W) { const base = W.scoped && L.zoom > .85 ? W.scoped : W.spread; return (base + L.speed / 5.4 * .05 * (W.runAcc || 1) * (L.speed < 1 ? 0 : 1) + (L.ground ? 0 : .09) + Math.min(L.heat, 9) * W.kick * .1) * (L.crouch ? .75 : 1) * (W.zoom && !W.scope ? 1 - L.zoom * .25 : 1); }
function fire(a, W) {
  const g = mag(L.cur); if (g.m <= 0) { L.burst = 0; return; } g.m--; L.fireT = 1 / W.rate; if (W.burst && --L.burst <= 0) L.fireT = W.burstGap; const o = [L.x, L.y + L.eye, L.z], ends = [], hits = new Map(), s = spreadNow(W), mz = view.myMuzzle();
  for (let i = 0; i < (W.pellets || 1); i++) { const r = Math.sqrt(Math.random()) * s, q = Math.random() * 6.283, d = dirOf(L.yaw + L.ry + Math.cos(q) * r, L.pitch + L.rp + Math.sin(q) * r), h = shoot(S, a, ...o, d), e = [o[0] + d[0] * h.t, o[1] + d[1] * h.t, o[2] + d[2] * h.t]; if (i < 4) ends.push(...e.map(r1)); view.tracer(...mz, ...e); if (h.target) { const k = h.target.id + ':' + h.part; hits.set(k, (hits.get(k) || 0) + 1); } else if (h.hit) view.hole(...e, h.nx, h.ny, h.nz); }
  act('shot', W.id, ends); for (const [k, n] of hits) { const [t, p] = k.split(':'); act('hit', +t, +p, W.id, n); }
  view.fired(W.kick, W.id); play('shot', { arg: W.id, g: .75 }); L.heat++; const j = L.crouch ? .8 : 1; L.rp = Math.min(.34, L.rp + W.kick * j * (L.heat > 8 ? .35 : 1)); L.ry += W.kick * j * (L.heat > 4 ? Math.sin(L.heat * [0, 1.1, 1, 1.25, 1, .9, .62, 1][W.id] + [0, 0, 0, 1.4, 0, 2.2, -.9, 0][W.id]) * [0, .5, .3, .85, .3, .5, .78, .2][W.id] : (Math.random() - .5) * .35); if (g.m <= 0) setTimeout(() => { if (me()?.alive && mag(L.cur).m <= 0) reload(); }, 250);
}
function knife(a, W) { L.fireT = 1 / W.rate; act('swing'); play('swing'); view.kick = 1.2; const d = dirOf(L.yaw, L.pitch); for (const o of [0, -.18, .18]) { const e = dirOf(L.yaw + o, L.pitch), h = shoot(S, a, L.x, L.y + L.eye, L.z, o ? e : d, W.range); if (h.target) { act('hit', h.target.id, h.part, 0, 1); break; } } }

// ---------- 화면 표시 ----------
const mm = $('mini'), mg = mm.getContext('2d'); let mapImg;
function bakeMini() { mapImg = document.createElement('canvas'); mapImg.width = map.W * 4; mapImg.height = map.D * 4; const g = mapImg.getContext('2d'); for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) { const k = j * map.W + i, w = map.M[k]; if (w === map.MAT.wall) continue; g.fillStyle = w ? '#8c93bd' : map.H[k] > .2 ? '#f7ead0' : map.H[k] < -.2 ? '#b9cfd2' : '#e4dccb'; g.fillRect(i * 4, j * 4, 4, 4); }  }
function minimap(a) {
  const s = mm.width, k = s / 60, flip = a.team !== S.atk; mg.setTransform(1, 0, 0, 1, 0, 0); mg.clearRect(0, 0, s, s); mg.save(); if (flip) { mg.translate(s, s); mg.rotate(Math.PI); } mg.translate(-6 * k, 0); mg.globalAlpha = .92; mg.drawImage(mapImg, 0, 0, 72 * k, 60 * k); mg.globalAlpha = 1;
  const up = (x, z, f) => { mg.save(); mg.translate(x * k, z * k); if (flip) mg.rotate(Math.PI); f(); mg.restore(); }; for (const q of map.SITES) up(q.cx, q.cz, () => { mg.fillStyle = '#f26a2e'; mg.font = `800 ${k * 6}px Archivo, sans-serif`; mg.textAlign = 'center'; mg.textBaseline = 'middle'; mg.fillText(q.name, 0, 0); });
  for (const f of S.fx) { mg.globalAlpha = .5; mg.fillStyle = { smoke: '#8d86c9', fog: '#8d86c9', mud: '#6b4a33', fire: '#f2451e', heal: '#5fc28a', ping: '#ffd257', kiln: '#f2451e' }[f.k] || '#fff'; mg.beginPath(); mg.arc(f.x * k, f.z * k, Math.max(1, f.r) * k, 0, 7); mg.fill(); mg.globalAlpha = 1; }
  if (S.phase === 'buy') { mg.fillStyle = '#f26a2e'; for (const [x, z, w, d] of map.GATES) mg.fillRect(x * k, z * k, w * k, d * k); }
  if (S.core.st === 'set' || (S.core.st === 'drop' && !flip)) { mg.fillStyle = '#12998f'; mg.strokeStyle = '#fff'; mg.lineWidth = k * .4; mg.beginPath(); mg.arc(S.core.x * k, S.core.z * k, k * 1.4, 0, 7); mg.fill(); mg.stroke(); }
  for (const b of S.actors) { if (!b.alive) continue; const al = b.team === a.team; if (!al && !(b.seen > 0) && !(b.rev > 0)) continue; mg.save(); mg.translate(b.x * k, b.z * k); mg.rotate(-b.yaw); mg.fillStyle = b.id === myId ? '#1d2450' : al ? '#e09a00' : '#ff2f86'; mg.strokeStyle = '#fff'; mg.lineWidth = k * .35; mg.beginPath(); mg.moveTo(0, -k * 2.1); mg.lineTo(k * 1.4, k * 1.3); mg.lineTo(-k * 1.4, k * 1.3); mg.closePath(); mg.stroke(); mg.fill(); mg.restore(); } mg.restore();
}
const txt = (id, t) => { const e = $(id); if (e._t !== t) { e._t = t; e.textContent = t; } };
let hudT = 0, abKey = '', topKey = '', beepT = 0;
function hud(dt, a, watch) {
  const W = WEAPONS[L.cur], live = a.alive, w = watch || a; const T = Math.max(0, S.t); txt('time', S.phase === 'planted' ? '' : `${Math.floor(T / 60)}:${String(Math.ceil(T) % 60).padStart(2, '0')}`); const full = { buy: RULES.buy, live: RULES.live, planted: RULES.core, end: RULES.end }[S.phase] || 1; $('tide').style.transform = `scaleY(${clamp(1 - T / full, 0, 1)})`; $('clock').dataset.p = S.phase; txt('phase', { buy: 'BUY PHASE', live: a.team === S.atk ? 'ATTACK' : 'DEFENSE', planted: 'CORE ACTIVE', end: 'ROUND OVER' }[S.phase] || ''); txt('sA', String(S.score[a.team])); txt('sB', String(S.score[1 - a.team]));
  if (S.phase === 'planted' && (beepT -= dt) <= 0) { beepT = clamp(S.t / 22, .13, 1.1); play('tick', { at: S.core, arg: S.t < 10, reach: 2.4 }); }
  if ((hudT -= dt) > 0) { cross(W, live); return; } hudT = .07;
  txt('hp', String(Math.ceil(Math.max(0, w.hp)))); $('hpB').style.transform = `scaleX(${clamp(w.hp / 100, 0, 1)})`; $('hpB').classList.toggle('low', w.hp <= 35); txt('sh', w.guard > 0 ? Math.ceil(w.sh) + ' + ' + Math.ceil(w.guard) : String(Math.ceil(w.sh))); $('shB').style.transform = `scaleX(${clamp(w.sh / 50, 0, 1)})`; txt('cash', '$ ' + a.money.toLocaleString()); const g = W.mag ? mag(L.cur) : null; txt('am', live && g ? String(g.m) : ''); txt('ar', live && g ? '/ ' + g.r : ''); txt('wn', live ? W.name + (L.rel > 0 ? ' · RELOADING' : '') : ''); $('am').classList.toggle('low', !!g && g.m <= W.mag * .25);
  const c = CHARS[a.char], k = [a.char, a.q, a.e, a.u].join(); if (k !== abKey) { abKey = k; $('abs').replaceChildren(...['q', 'e', 'x'].map((s) => { const A = c[s], ready = s === 'x' ? a.u >= A.cost : a[s] > 0, d = el('div', 'sk' + (ready ? ' on' : '') + (s === 'x' ? ' ult' : '')); d.dataset.s = s; d.append(el('b', 'key', s.toUpperCase()), el('span', '', A.name)); const p = el('i'); for (let i = 0; i < (s === 'x' ? A.cost : A.n); i++) p.append(el('u', i < (s === 'x' ? a.u : a[s]) ? 'f' : '')); d.append(p); return d; })); }
  const tk = S.actors.map((b) => b.id + (b.alive ? 'o' : 'x') + b.team + b.char).join() + a.team; if (tk !== topKey) { topKey = tk; for (const [id, t] of [['pA', a.team], ['pB', 1 - a.team]]) $(id).replaceChildren(...S.actors.filter((b) => b.team === t).map((b) => { const i = el('img', b.alive ? '' : 'dead'); i.src = pics.char[b.char]; i.alt = b.name; return i; })); }
  minimap(a); txt('place', live ? map.placeName(a.x, a.z) : ''); $('hasCore').hidden = !(S.core.st === 'held' && S.core.by === myId && live);
  let tip = ''; if (live && a.team === S.atk && S.phase === 'live' && S.core.by === myId && S.core.st === 'held') { const q = map.SITES.find((s) => a.x > s.x0 && a.x < s.x1 && a.z > s.z0 && a.z < s.z1); if (q) tip = (touch ? '손 버튼을' : 'F를') + ' 길게 눌러 설치'; } if (live && a.team !== S.atk && S.phase === 'planted' && Math.hypot(a.x - S.core.x, a.z - S.core.z) < 1.7) tip = (touch ? '손 버튼을' : 'F를') + ' 길게 눌러 해제'; if (live && S.phase === 'buy' && !buyOpen) tip = touch ? '' : 'B를 눌러 무기 구매'; const ng = live && !tip ? nearGun() : null; if (ng) tip = `${touch ? '손 버튼' : 'F'}: ${WEAPONS[ng.w].name}${ng.s ? ' · ' + SKINS[ng.s].name : ''} 줍기`; if (!live && watch) tip = `${watch.name} 시점 · 누르면 다음 사람`; txt('tip', tip); $('prog').hidden = !(w.prog > 0); $('progB').style.transform = `scaleX(${clamp(w.prog, 0, 1)})`; txt('progT', w.team === S.atk ? '설치 중' : '해제 중');
  tags(a); cross(W, live); if (buyOpen) { if (S.phase !== 'buy') closeBuy(); else drawBuy(); }
}
function cross(W, live) { const c = $('cross'), scoped = W.scope && L.zoom > .85; c.hidden = !live || L.cur === 0 && false || scoped || (W.scope && true && L.zoom > .3); $('scope').hidden = !(live && scoped); if (c.hidden) return; const g = Math.min(60, 4 + spreadNow(W) * G.h / (2 * Math.tan(view.cam.fov * Math.PI / 360)) * .8); c.style.setProperty('--g', g.toFixed(1) + 'px'); }
const tagE = new Map(), v3 = new THREE.Vector3();
function tags(a) { // 우리 편 이름표
  const on = new Set(); for (const b of S.actors) { if (b.team !== a.team || !b.alive || b.id === myId || b.id === L.specId && !a.alive) continue; const f = view.figs.get(b.id); if (!f) continue; v3.set(f.x, f.y + (b.crouch ? 1.6 : 2.08), f.z).project(view.cam); if (v3.z > 1 || Math.abs(v3.x) > 1.05) continue; on.add(b.id); let e = tagE.get(b.id); if (!e) { e = el('div', 'tag'); e.append(el('span'), el('i')); $('tags').append(e); tagE.set(b.id, e); } e.firstChild.textContent = (Math.hypot(b.x - a.x, b.z - a.z) < 20 ? b.name : '') + (S.core.by === b.id && S.core.st === 'held' ? ' ◆' : ''); e.lastChild.style.width = clamp(b.hp, 0, 100) * .36 + 'px'; e.style.transform = `translate(-50%,-100%) translate(${(v3.x * .5 + .5) * G.w}px,${(-v3.y * .5 + .5) * G.h}px)`; }
  for (const [id, e] of tagE) if (!on.has(id)) { e.remove(); tagE.delete(id); }
}

// ---------- 매 프레임 ----------
const STAGE = [53.5, 21.3, -.36]; // 메뉴 인물이 서는 자리와 바라보는 방향
const pics = { char: [] }; const TEST = new URLSearchParams(location.search).has('test'); let fpsN = 0, fpsT = 0, last = performance.now(), menuT = 0; const steps = new Map();
function hostStep(dt) { sim.step(dt); for (const e of sim.drain()) { const q = [++seq, ...e.map((v) => (typeof v === 'number' && !Number.isInteger(v) ? r1(v) : v))]; q.at = performance.now(); if (link) ring.push(q); onEvent(e); } }
function logic(dt, now) { link?.poll(); if (role === 'host' && S.phase !== 'lobby') hostStep(dt); else if (role === 'client') { S.t = Math.max(0, S.t - dt); for (const f of S.fx) f.t = Math.max(0, f.t - dt); } publish(now); }
function frame(now) {
  checkSize();
  requestAnimationFrame(frame); if (TEST && window.__hold) return; const ms = now - last; last = now; tick(Math.min(.05, ms / 1000), now); if (!document.hidden) { view.adapt(ms); fpsN++; fpsT += ms; if (fpsT > 500) { if (set.fps) $('fps').textContent = `${Math.round(fpsN / fpsT * 1000)} FPS · ${Math.round(view.scale * 100)}%`; fpsN = fpsT = 0; } }
}
function tick(dt, now = performance.now()) {
  if (document.hidden) return; const cam = view.cam; if (screen === 'game' && !link && !$('pause').hidden) return; // 혼자 할 때는 정말 멈춤
  if (screen === 'game') {
    const a = me(); if (a) control(dt, a); logic(dt, now); const m = me(); if (!m || screen !== 'game') return; let fp = m.alive, watch = null;
    if (m.alive) { cam.position.set(L.x, L.sy + L.eye, L.z); cam.rotation.set(L.pitch + L.rp, L.yaw + L.ry, 0); } else {
      if (L.deadT > 1.6) { watch = S.actors.find((b) => b.id === L.specId && b.alive); if (!watch) { nextSpec(); watch = S.actors.find((b) => b.id === L.specId && b.alive); } }
      const f = watch && view.figs.get(watch.id); if (f) { const d = dirOf(f.yaw, clamp(watch.pitch, -.4, .3) - .12), h = map.cast(f.x, f.y + 1.75, f.z, -d[0], -d[1], -d[2], 3.1); const t = Math.max(.3, h.t - .25); cam.position.set(f.x - d[0] * t, f.y + 1.75 - d[1] * t, f.z - d[2] * t); cam.rotation.set(Math.asin(d[1]), f.yaw, 0); } else { cam.position.set(L.x, L.y + 1.2 + Math.min(1.6, L.deadT) * .9, L.z); cam.rotation.set(-.5, L.yaw, 0); }
    }
    if (L.shake > 0) { L.shake -= dt; cam.rotation.x += (Math.random() - .5) * L.shake * .05; cam.rotation.z += (Math.random() - .5) * L.shake * .05; } if (m.stun > 0) cam.rotation.z += Math.sin(now * .006) * .09;
    const W = WEAPONS[L.cur], z = m.alive ? 1 + ((W.zoom || 1) - 1) * L.zoom : 1, fov = Math.atan(Math.tan(set.fov * Math.PI / 360) * lens() / z) * 360 / Math.PI + (m.rush > 0 ? 5 : 0) - (L.punch = Math.max(0, (L.punch || 0) - dt * 5)) * 1.6; if (Math.abs(cam.fov - fov) > .05) { cam.fov = fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
    setEar(cam.position.x, cam.position.z, cam.rotation.y);
    view.frame(dt, S, m, { fp, team: m.team, zoom: L.zoom, scope: W.scope && L.zoom > .85, speed: L.ground ? L.speed : 0, reload: L.rel > 0 ? 1 - L.rel / L.relN : 0 });
    for (const b of S.actors) { const f = view.figs.get(b.id); if (!f || b.id === myId || !b.alive || b.walk || b.crouch || f.sp < 3.7) continue; const s = (steps.get(b.id) || 0) + f.sp * dt; if (s > 2.3) { steps.set(b.id, 0); const at = { x: f.x, y: f.y, z: f.z }; play('step', { at, g: b.team === m.team ? .35 : .95, blocked: hidden(at), reach: .8 }); } else steps.set(b.id, s); }
    hud(dt, m, watch); L.flash = Math.max(0, L.flash - dt); L.hurt = Math.max(0, L.hurt - dt * .9); $('flash').style.opacity = clamp(L.flash / Math.max(.4, L.flashL * .7), 0, 1); $('hurt').style.opacity = Math.max(L.hurt, m.alive && m.hp < 35 ? .35 : 0); $('fogin').style.opacity = m.alive ? view.inSmoke * .985 : 0; $('slow').style.opacity = m.alive && m.slow > 0 ? .6 : 0; $('stun').style.opacity = m.stun > 0 && m.alive ? .75 : 0;
  } else {
    logic(dt, now); if (screen === 'room') drawRoom(); menuT += dt; // 메뉴 배경: 가운데 마당에 선 인물
    if (screen === 'pick') { if (S.phase === 'pick') drawPick(); else if (S.phase !== 'lobby' && me()) enterGame(); }
    const wide = G.w > 820 || G.w > G.h, pk = screen === 'pick', ch = pk ? (me()?.lock ? me().char : set.char) : set.char; if (heroChar !== ch) { if (hero) { view.scene.remove(hero.root); hero.dispose(); } hero = new Figure(ch, null); view.scene.add(hero.root); heroChar = ch; } hero.setGun([3, 5, 4, 6, 6][ch], set.skin[[3, 5, 4, 6, 6][ch]]); if (view.lv) loadHigh(ch); hero.lod(false);
    hero.root.visible = true; const bx = STAGE[0], bz = STAGE[1], by = STAGE[2], fx = -Math.sin(by), fz = -Math.cos(by), at = (d, s) => [bx + fx * d - fz * s, bz + fz * d + fx * s]; hero.root.position.set(bx, 0, bz); hero.root.rotation.y = Math.PI + by + .38 + Math.sin(menuT * .5) * .07; hero.pose(dt, { alive: true, ground: true, pitch: -.32 + Math.sin(menuT * 1.3) * .012 }, 0, 0); hero.b[2].rotation.x = .08; hero.b[2].rotation.y = -.12; hero.lit(1.05, dt); hero.shade(view.lv > 0);
    const off = pk ? 0 : wide ? -.85 : 0, far = pk ? (wide ? 3.7 : 4.4) : wide ? 4 : 5, sway = Math.sin(menuT * .13) * .1, [ex, ez] = at(-far, off - .1 + sway), [tx, tz] = at(0, off); cam.fov = 38; cam.updateProjectionMatrix(); cam.position.set(ex, 1.3, ez); cam.lookAt(tx, pk ? (wide ? .93 : .7) : wide ? 1.12 : .55, tz); cam.updateMatrixWorld(); view.frame(dt, { actors: [], fx: [], drops: [], core: { st: 'none' }, phase: 'live', t: 0 }, null, {});
  }
  if (hero) hero.root.visible = screen !== 'game';
}
// 탭이 가려져도 방장 경기는 계속 진행
try { const wk = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' }))); let wl = performance.now(); wk.onmessage = () => { const n = performance.now(), d = Math.min(.25, (n - wl) / 1000); wl = n; if (document.hidden && link && role !== 'none') { for (let t = d; t > 0; t -= .05) { if (role === 'host' && S.phase !== 'lobby') hostStep(Math.min(.05, t)); } link.poll(); publish(n); } }; } catch { /* 워커가 막힌 환경 */ }

async function boot() {
  const bar = (v) => { $('loadB').style.transform = `scaleX(${v})`; };
  try {
    const fonts = Promise.race([Promise.all([document.fonts.load('800 40px Archivo', 'ABM'), document.fonts.load('700 20px "Noto Sans KR"', '가나')]), new Promise((r) => setTimeout(r, 2500))]).catch(() => {}); setSmall(PHONE); let ld = [0, 0]; const pg = () => bar((ld[0] * .7 + ld[1] / 5 * .3) * .88), [T] = await Promise.all([loadWorld((v) => { ld[0] = v; pg(); }), loadPeople(() => { ld[1]++; pg(); })]); await fonts; await new Promise((r) => setTimeout(r, 30)); view = new View(cv, T, { mobile: PHONE, gfx: set.gfx });
  } catch (e) { console.error(e); $('loadT').textContent = e?.type === 'error' || /load/i.test(String(e?.message)) && !/webgl/i.test(String(e?.message)) ? '그림을 불러오지 못했어요. 새로고침해 주세요.' : '이 브라우저에서는 3D 화면(WebGL)을 켤 수 없어요. 크롬이나 엣지 최신 버전으로 열어 주세요.'; return; }
  touch = wantTouch(); bar(1); $('ios').hidden = !/iPhone/.test(navigator.userAgent) || !!navigator.standalone; pics.char = CHARS.map((_, i) => new URL(`./img/p${i}.webp`, import.meta.url).href); if (view.lv) await Promise.race([loadHigh(set.char), new Promise((r) => setTimeout(r, 5000))]); bakeMini(); buildMenu(); show('menu'); $('load').remove(); last = performance.now(); requestAnimationFrame(frame); setTimeout(prep, 300);
  // 그래픽카드를 쓰지 못하는 브라우저면 알려 줌
  try { const g = view.r.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'), n = x ? String(g.getParameter(x.UNMASKED_RENDERER_WEBGL)) : ''; if (/swiftshader|llvmpipe|basic render|software/i.test(n)) $('slowgpu').hidden = false; } catch { /* 정보가 막힌 브라우저 */ }
  if (net.mode() === 'peer') { const c = new URLSearchParams(location.search).get('code'); if (c) $('joinCode').value = c; }
}
if (TEST) window.__m = { L, act, keys, mouse, tick, get S() { return S; }, get sim() { return sim; }, me, get view() { return view; }, onEvent, openBuy, closeBuy, set, G, layout, drawShop, get free() { return free; }, get locked() { return locked; }, get touch() { return touch; }, get role() { return role; } };
boot();
