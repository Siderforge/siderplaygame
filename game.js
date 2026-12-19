// 협동 타워 디펜스 - 게임 규칙 (방장 브라우저에서 실행)
// 방장이 이 코드로 게임을 계산하고, 친구들에게 상태를 보내요.
const Game = (() => {
const TICK = 50; // ms (초당 20번)

// ---------- 맵 ----------
const COLS = 20, ROWS = 12;
// 적이 지나가는 길 (칸 좌표, 꺾이는 지점)
const WAYPOINTS = [
  [-1, 2], [4, 2], [4, 8], [9, 8], [9, 3], [14, 3], [14, 9], [17, 9], [17, 5], [20, 5],
];
const PATH_CELLS = new Set();
for (let i = 0; i < WAYPOINTS.length - 1; i++) {
  let [x, y] = WAYPOINTS[i];
  const [tx, ty] = WAYPOINTS[i + 1];
  while (x !== tx || y !== ty) {
    if (x >= 0 && x < COLS) PATH_CELLS.add(x + ',' + y);
    x += Math.sign(tx - x);
    y += Math.sign(ty - y);
  }
  if (tx >= 0 && tx < COLS) PATH_CELLS.add(tx + ',' + ty);
}
const PATH_PX = WAYPOINTS.map(([x, y]) => [x + 0.5, y + 0.5]); // 칸 중앙

// ---------- 직업 ----------
const JOBS = {
  archer:   { name: '궁수',   icon: '🏹', desc: '멀리서 빠르게 쏘는 원거리 전문가', towers: ['bow', 'xbow', 'sniper'] },
  mage:     { name: '마법사', icon: '🧙', desc: '감속·범위·연쇄 번개. 마법은 갑옷을 무시해요', towers: ['ice', 'fire', 'bolt'] },
  warrior:  { name: '전사',   icon: '⚔️', desc: '가까이서 강하게! 군기로 주변 타워를 강화', towers: ['spear', 'axe', 'flag'] },
  engineer: { name: '공병',   icon: '🔧', desc: '대포와 기관총, 웨이브마다 골드를 캐는 금광', towers: ['cannon', 'gatling', 'mine'] },
  priest:   { name: '사제',   icon: '😇', desc: '신성한 빛으로 공격하고, 공격 속도를 올리고, 성을 회복', towers: ['holy', 'altar', 'spring'] },
  ninja:    { name: '닌자',   icon: '🥷', desc: '표창 연쇄, 독, 약해진 적을 즉시 처치', towers: ['shuriken', 'poison', 'reaper'] },
};

// ---------- 타워 (직업별 캐릭터) ----------
// pierce/magic: 갑옷 무시, splash: 범위 피해, slow: 감속, chain: 연쇄, aoe: 사거리 안 전부, buff: 주변 공격력↑, income: 웨이브 골드
const TOWERS = {
  bow:     { job: 'archer',   name: '궁수 초소',   icon: '🏹', cost: 50,  range: 3.0, dmg: 9,  rate: 0.45, color: '#66bb6a', info: '기본 원거리 공격' },
  xbow:    { job: 'archer',   name: '연발 석궁',   icon: '🎯', cost: 90,  range: 2.6, dmg: 5,  rate: 0.15, color: '#9ccc65', info: '아주 빠른 연사' },
  sniper:  { job: 'archer',   name: '저격수',     icon: '🦅', cost: 150, range: 6.0, dmg: 65, rate: 2.0,  color: '#ab47bc', pierce: true, info: '긴 사거리, 갑옷 무시' },
  ice:     { job: 'mage',     name: '얼음 마법사', icon: '❄️', cost: 80,  range: 2.5, dmg: 4,  rate: 0.6,  color: '#4fc3f7', slow: 0.5, magic: true, info: '맞은 적을 느리게' },
  fire:    { job: 'mage',     name: '화염 마법사', icon: '🔥', cost: 110, range: 2.5, dmg: 20, rate: 1.3,  color: '#ff7043', splash: 1.2, magic: true, info: '폭발 범위 피해' },
  bolt:    { job: 'mage',     name: '번개 마법사', icon: '⚡', cost: 140, range: 3.0, dmg: 18, rate: 1.0,  color: '#ffee58', chain: 3, magic: true, info: '적 3마리에게 연쇄' },
  spear:   { job: 'warrior',  name: '창병',       icon: '🔱', cost: 60,  range: 1.6, dmg: 24, rate: 0.7,  color: '#bdbdbd', pierce: true, info: '짧은 사거리, 강한 찌르기' },
  axe:     { job: 'warrior',  name: '광전사',     icon: '🪓', cost: 120, range: 1.6, dmg: 14, rate: 0.8,  color: '#e57373', aoe: true, info: '주변 적 전부 공격' },
  flag:    { job: 'warrior',  name: '군기',       icon: '🚩', cost: 100, range: 2.2, dmg: 0,  rate: 0,    color: '#ffd54f', buff: 0.3, info: '주변 타워 공격력 +30% (친구 타워도!)' },
  cannon:  { job: 'engineer', name: '대포',       icon: '💣', cost: 100, range: 2.5, dmg: 26, rate: 1.4,  color: '#8d6e63', splash: 1.2, info: '범위 피해' },
  gatling: { job: 'engineer', name: '기관총',     icon: '🔫', cost: 120, range: 2.8, dmg: 3,  rate: 0.08, color: '#90a4ae', info: '탄막 연사' },
  mine:    { job: 'engineer', name: '금광',       icon: '💰', cost: 120, range: 0,   dmg: 0,  rate: 0,    color: '#ffca28', income: 25, info: '웨이브 클리어마다 골드' },
  holy:    { job: 'priest',   name: '빛의 사제',   icon: '✨', cost: 70,  range: 3.0, dmg: 12, rate: 0.7,  color: '#fff59d', magic: true, bossBonus: 1, info: '갑옷 무시, 보스에게 2배' },
  altar:   { job: 'priest',   name: '축복의 제단', icon: '🕯️', cost: 110, range: 2.2, dmg: 0,  rate: 0,    color: '#f8bbd0', haste: 0.25, info: '주변 타워 공격 속도 +25% (친구 타워도!)' },
  spring:  { job: 'priest',   name: '생명의 샘',   icon: '⛲', cost: 160, range: 0,   dmg: 0,  rate: 0,    color: '#80deea', heal: 1, info: '웨이브 클리어마다 성 ❤️ 회복' },
  shuriken:{ job: 'ninja',    name: '표창 닌자',   icon: '🌀', cost: 60,  range: 2.8, dmg: 7,  rate: 0.5,  color: '#b0bec5', chain: 2, info: '표창이 적 2마리에게 튕김' },
  poison:  { job: 'ninja',    name: '독침 닌자',   icon: '☠️', cost: 90,  range: 2.6, dmg: 2,  rate: 0.8,  color: '#76ff03', dot: 8, info: '3초 동안 독 피해 (갑옷 무시)' },
  reaper:  { job: 'ninja',    name: '그림자 처형자', icon: '🗡️', cost: 150, range: 2.4, dmg: 30, rate: 1.2,  color: '#424242', pierce: true, execute: 0.2, info: '체력 20% 이하 적 즉시 처치 (보스 제외)' },
};
const MAX_LEVEL = 10;
const upgradeCost = (t) => Math.round(TOWERS[t.type].cost * 0.6 * t.level);
const sellValue = (t) => Math.floor(t.spent * 0.7);
// 레벨이 오를 때마다 강해지는 정도
function towerStats(type, level) {
  const d = TOWERS[type], L = level - 1;
  return {
    dmg: Math.round(d.dmg * (1 + 0.5 * L) * 10) / 10,
    range: Math.round(d.range * (1 + 0.1 * L) * 100) / 100,
    rate: Math.round(d.rate * Math.pow(0.94, L) * 100) / 100,
    buff: d.buff ? Math.round((d.buff + 0.1 * L) * 100) / 100 : 0,
    income: d.income ? d.income * level : 0,
    chain: d.chain ? d.chain + Math.floor(L / 3) : 0,
    haste: d.haste ? Math.round((d.haste + 0.05 * L) * 100) / 100 : 0,
    heal: d.heal ? d.heal + Math.floor(L / 3) : 0,
    dot: d.dot ? Math.round(d.dot * (1 + 0.5 * L)) : 0,
    execute: d.execute ? Math.min(0.45, Math.round((d.execute + 0.025 * L) * 1000) / 1000) : 0,
  };
}

// ---------- 적 ----------
const ENEMIES = {
  normal: { name: '고블린',   hp: 30,  speed: 1.6, reward: 5,   color: '#e53935', size: 0.28 },
  fast:   { name: '늑대',     hp: 18,  speed: 3.0, reward: 5,   color: '#fdd835', size: 0.22 },
  swarm:  { name: '박쥐 떼',  hp: 9,   speed: 2.4, reward: 2,   color: '#7e57c2', size: 0.16 },
  tank:   { name: '오우거',   hp: 130, speed: 0.9, reward: 14,  color: '#6d4c41', size: 0.38 },
  armor:  { name: '철갑병',   hp: 70,  speed: 1.2, reward: 12,  color: '#78909c', size: 0.32, armor: 6 },
  healer: { name: '주술사',   hp: 50,  speed: 1.3, reward: 15,  color: '#43a047', size: 0.28, heal: 0.05 },
  boss:   { name: '보스',     hp: 700, speed: 0.7, reward: 120, color: '#212121', size: 0.48, armor: 4 },
};

// 웨이브가 오를수록 적이 많아지고, 단단해지고, 빨라지고, 새 종류가 나와요
function waveInfo(n, players) {
  // 체력 배율: 10웨이브 ≈ 2.7배, 50웨이브 ≈ 18배, 100웨이브 ≈ 55배, 200웨이브 ≈ 190배
  const hpScale = (1 + 0.15 * (n - 1) + 0.004 * (n - 1) * (n - 1)) * (1 + 0.15 * (players - 1)); // 사람이 많으면 더 단단하게
  const speed = Math.min(1.6, 1 + 0.025 * (n - 1));
  const count = Math.min(60, 8 + n * 2);
  const pool = ['normal'];
  if (n >= 2) pool.push('fast');
  if (n >= 3) pool.push('swarm');
  if (n >= 4) pool.push('tank');
  if (n >= 6) pool.push('armor');
  if (n >= 8) pool.push('healer');
  return { hpScale, speed, count, pool, boss: n % 5 === 0 };
}
function buildWave(n, players) {
  const w = waveInfo(n, players);
  const list = [];
  for (let i = 0; i < w.count; i++) {
    const type = i < 3 ? 'normal' : w.pool[(i * 7 + n) % w.pool.length];
    const group = type === 'swarm' ? 3 : 1; // 박쥐는 떼로
    for (let k = 0; k < group; k++)
      list.push({ type, hpScale: w.hpScale, speed: w.speed, armorBonus: Math.floor(n / 4), delay: k < group - 1 ? 0.2 : Math.max(0.3, (type === 'fast' ? 0.45 : 0.8) - n * 0.015) });
  }
  if (w.boss) list.push({ type: 'boss', hpScale: w.hpScale * (1 + n / 10), speed: w.speed, armorBonus: Math.floor(n / 3), delay: 1.5 });
  return list;
}
function wavePreview(n, players) {
  const w = waveInfo(n, players);
  return { wave: n, count: w.count, hp: Math.round(w.hpScale * 100), speed: Math.round(w.speed * 100), types: w.pool.concat(w.boss ? ['boss'] : []).map((t) => ENEMIES[t].name) };
}

// ---------- 방 ----------
const rooms = new Map();
const COLORS = ['#ff5252', '#40c4ff', '#69f0ae', '#ffd740', '#e040fb', '#ff9100'];
let nextId = 1;

function makeCode() {
  const chars = '0123456789'; // 숫자만: 한글 입력 모드에서도 바로 입력돼요
  let code;
  do {
    code = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  } while (rooms.has(code));
  return code;
}

function newRoom(code) {
  const room = {
    code, players: new Map(), towers: [], enemies: [], shots: [],
    lives: 20, wave: 0, state: 'lobby', spawnQueue: [], spawnTimer: 0,
    chat: [], autoTimer: 0, maxWave: 30,
  };
  rooms.set(code, room);
  return room;
}

function resetGame(room) {
  room.towers = []; room.enemies = []; room.shots = [];
  room.lives = 20; room.wave = 0; room.spawnQueue = []; room.state = 'playing';
  for (const p of room.players.values()) p.gold = startGold(room);
  room.autoTimer = 0;
}
// 사람이 많을수록 각자 받는 시작 골드는 조금 줄어듦
const startGold = (room) => Math.round(260 / Math.sqrt(Math.max(1, room.players.size)));

function send(ws, msg) { ws.send(msg); }
function broadcast(room, msg) { for (const p of room.players.values()) send(p.ws, msg); }
function sysChat(room, text) {
  room.chat.push({ name: '📢', text });
  if (room.chat.length > 50) room.chat.shift();
  broadcast(room, { t: 'chat', name: '📢', text });
}

function startWave(room) {
  if (room.state !== 'playing' || room.spawnQueue.length || room.enemies.length) return;
  room.wave++;
  room.spawnQueue = buildWave(room.wave, room.players.size);
  room.spawnTimer = 0;
  const w = waveInfo(room.wave, room.players.size);
  const fresh = { 2: '늑대', 3: '박쥐 떼', 4: '오우거', 6: '철갑병 (갑옷: 마법·저격·창으로!)', 8: '주술사 (주변 적 회복)' }[room.wave];
  sysChat(room, `웨이브 ${room.wave} 시작! 적 체력 ${Math.round(w.hpScale * 100)}%` + (fresh ? ` · 새 적: ${fresh}` : '') + (w.boss ? ' · 보스 등장!' : ''));
}

// ---------- 게임 루프 ----------
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

function update(room, dt) {
  if (room.state !== 'playing') return;

  // 웨이브 사이 자동 시작 (15초)
  if (!room.spawnQueue.length && !room.enemies.length) {
    room.autoTimer += dt;
    if (room.autoTimer >= 15) { room.autoTimer = 0; startWave(room); }
  } else room.autoTimer = 0;

  // 적 생성
  if (room.spawnQueue.length) {
    room.spawnTimer -= dt;
    if (room.spawnTimer <= 0) {
      const s = room.spawnQueue.shift();
      const def = ENEMIES[s.type];
      const hp = Math.round(def.hp * s.hpScale);
      room.enemies.push({
        id: nextId++, type: s.type, hp, maxHp: hp, speed: def.speed * s.speed,
        armor: def.armor ? def.armor + s.armorBonus : 0,
        x: PATH_PX[0][0], y: PATH_PX[0][1], wp: 1, slowT: 0, progress: 0, healT: 1,
      });
      room.spawnTimer = s.delay;
    }
  }

  const reward = (owner, e) => {
    const r = Math.round(ENEMIES[e.type].reward * (1 + 0.04 * (room.wave - 1)));
    // 처치 보상: 막타 친 타워 주인이 절반, 나머지는 모두에게 나눔
    const p = room.players.get(owner);
    if (p) p.gold += Math.ceil(r / 2);
    const share = Math.ceil(r / 2 / Math.max(1, room.players.size));
    for (const q of room.players.values()) q.gold += share;
  };

  // 적 이동 / 주술사 회복 / 독
  for (const e of room.enemies) {
    const def = ENEMIES[e.type];
    if (def.heal) {
      e.healT -= dt;
      if (e.healT <= 0) {
        e.healT = 1;
        for (const o of room.enemies) if (dist(o, e) <= 1.5) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * def.heal);
      }
    }
    if (e.poisonT > 0) {
      e.poisonT -= dt;
      e.hp -= e.poisonDps * dt;
      if (e.hp <= 0 && !e.dead) { e.dead = true; reward(e.poisonOwner, e); continue; }
    }
    let move = e.speed * (e.slowT > 0 ? 0.5 : 1) * dt;
    e.slowT = Math.max(0, e.slowT - dt);
    while (move > 0 && e.wp < PATH_PX.length) {
      const [tx, ty] = PATH_PX[e.wp];
      const d = Math.hypot(tx - e.x, ty - e.y);
      if (d <= move) { e.x = tx; e.y = ty; move -= d; e.progress += d; e.wp++; }
      else { e.x += (tx - e.x) / d * move; e.y += (ty - e.y) / d * move; e.progress += move; move = 0; }
    }
    if (e.wp >= PATH_PX.length) {
      e.dead = true;
      room.lives -= e.type === 'boss' ? 5 : 1;
    }
  }

  // 군기 버프 계산
  const flags = room.towers.filter((t) => TOWERS[t.type].buff);
  const altars = room.towers.filter((t) => TOWERS[t.type].haste);

  // 타워 공격
  room.shots = [];
  for (const t of room.towers) {
    const def = TOWERS[t.type];
    if (!def.dmg) continue;
    t.cd -= dt;
    if (t.cd > 0) continue;
    const st = towerStats(t.type, t.level);
    let mult = 1;
    for (const f of flags) if (f !== t && dist(f, t) <= towerStats(f.type, f.level).range) mult += towerStats(f.type, f.level).buff;
    let haste = 1;
    for (const a of altars) if (dist(a, t) <= towerStats(a.type, a.level).range) haste += towerStats(a.type, a.level).haste;
    const dmg = st.dmg * mult;
    const inRange = room.enemies.filter((e) => !e.dead && dist(t, e) <= st.range);
    if (!inRange.length) continue;
    t.cd = st.rate / haste;
    const target = inRange.reduce((a, b) => (b.progress > a.progress ? b : a)); // 가장 앞선 적

    const hit = (e, amount) => {
      if (def.bossBonus && e.type === 'boss') amount *= 1 + def.bossBonus;
      const real = def.magic || def.pierce ? amount : Math.max(amount * 0.25, amount - e.armor);
      e.hp -= real;
      if (def.slow) e.slowT = 1.5;
      if (def.dot) { e.poisonT = 3; e.poisonDps = Math.max(e.poisonDps && e.poisonT > 0 ? e.poisonDps : 0, st.dot * mult); e.poisonOwner = t.owner; }
      if (def.execute && e.type !== 'boss' && e.hp > 0 && e.hp / e.maxHp <= st.execute) e.hp = 0;
      if (e.hp <= 0 && !e.dead) { e.dead = true; reward(t.owner, e); }
    };
    const shot = (a, b) => room.shots.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, c: def.color });

    if (def.aoe) {
      for (const e of inRange) { hit(e, dmg); shot(t, e); }
    } else if (def.splash) {
      shot(t, target);
      for (const e of room.enemies) if (!e.dead && dist(e, target) <= def.splash) hit(e, dmg);
    } else if (def.chain) {
      let cur = target, from = t; const done = new Set();
      for (let i = 0; i < st.chain && cur; i++) {
        shot(from, cur); hit(cur, dmg * Math.pow(0.8, i)); done.add(cur);
        from = cur;
        cur = room.enemies.filter((e) => !e.dead && !done.has(e) && dist(e, from) <= 1.8).sort((a, b) => dist(a, from) - dist(b, from))[0];
      }
    } else { shot(t, target); hit(target, dmg); }
  }

  const before = room.enemies.length;
  room.enemies = room.enemies.filter((e) => !e.dead);

  // 웨이브 클리어 보너스 + 금광 수입
  if (before && !room.enemies.length && !room.spawnQueue.length && room.lives > 0) {
    const bonus = 20 + room.wave * 5;
    for (const p of room.players.values()) p.gold += bonus;
    let mined = 0;
    for (const t of room.towers) if (TOWERS[t.type].income) {
      const g = towerStats(t.type, t.level).income;
      const p = room.players.get(t.owner);
      if (p) { p.gold += g; mined += g; }
    }
    let healed = 0;
    for (const t of room.towers) if (TOWERS[t.type].heal) healed += towerStats(t.type, t.level).heal;
    room.lives = Math.min(30, room.lives + healed);
    sysChat(room, `웨이브 ${room.wave} 클리어! 모두 +${bonus} 골드` + (mined ? ` · 금광 +${mined}` : '') + (healed ? ` · 성 ❤️+${healed}` : ''));
    if (room.wave >= room.maxWave) {
      room.state = 'win';
      sysChat(room, `🎉 승리! ${room.maxWave}웨이브를 모두 막아냈어요!`);
    }
  }

  if (room.lives <= 0) {
    room.lives = 0;
    room.state = 'over';
    sysChat(room, `게임 오버! 웨이브 ${room.wave}까지 버텼어요. 방장이 다시 시작할 수 있어요.`);
  }
}

function snapshot(room) {
  const r2 = (v) => Math.round(v * 100) / 100;
  return {
    t: 'state',
    state: room.state, lives: room.lives, wave: room.wave, maxWave: room.maxWave,
    waveActive: room.spawnQueue.length > 0 || room.enemies.length > 0,
    autoIn: Math.ceil(15 - room.autoTimer),
    next: wavePreview(room.wave + 1, room.players.size),
    players: [...room.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, gold: p.gold, job: p.job, host: p.id === room.host })),
    towers: room.towers.map((t) => ({ id: t.id, type: t.type, cx: t.cx, cy: t.cy, level: t.level, owner: t.owner, spent: t.spent })),
    enemies: room.enemies.map((e) => ({ id: e.id, type: e.type, x: r2(e.x), y: r2(e.y), hp: Math.ceil(e.hp), maxHp: e.maxHp, slow: e.slowT > 0, poison: e.poisonT > 0, armor: e.armor })),
    shots: room.shots.map((s) => ({ ...s, x1: r2(s.x1), y1: r2(s.y1), x2: r2(s.x2), y2: r2(s.y2) })),
  };
}

// ---------- 메시지 처리 ----------
function handle(ws, me, msg) {
  if (msg.t === 'create' || msg.t === 'join') {
    if (me.room) return;
    let room;
    if (msg.t === 'create') room = newRoom(makeCode());
    else {
      room = rooms.get(String(msg.code || '').toUpperCase().trim());
      if (!room) return send(ws, { t: 'error', text: '그 코드의 방이 없어요.' });
      if (room.players.size >= 6) return send(ws, { t: 'error', text: '방이 꽉 찼어요 (최대 6명).' });
    }
    const used = new Set([...room.players.values()].map((p) => p.color));
    me.room = room;
    me.name = String(msg.name || '플레이어').slice(0, 12) || '플레이어';
    me.job = JOBS[msg.job] ? msg.job : 'archer';
    me.color = COLORS.find((c) => !used.has(c)) || COLORS[0];
    me.gold = room.state === 'lobby' ? 0 : 150 + room.wave * 20;
    room.players.set(me.id, me);
    if (!room.host) room.host = me.id;
    send(ws, { t: 'joined', code: room.code, you: me.id, map: { cols: COLS, rows: ROWS, path: [...PATH_CELLS], waypoints: PATH_PX }, towers: TOWERS, jobs: JOBS, enemies: ENEMIES, maxLevel: MAX_LEVEL, chat: room.chat });
    sysChat(room, `${JOBS[me.job].icon} ${me.name} 님(${JOBS[me.job].name})이 들어왔어요.`);
    return;
  }

  const room = me.room;
  if (!room) return;

  switch (msg.t) {
    case 'start':
      if (me.id !== room.host) return;
      if (room.state !== 'playing') { resetGame(room); sysChat(room, '게임 시작! 길 옆에 내 직업의 타워를 지어 주세요.'); }
      break;
    case 'maxWave':
      if (me.id === room.host && room.state !== 'playing') room.maxWave = Math.max(1, Math.min(200, msg.value | 0 || 30));
      break;
    case 'job':
      // 대기실이나 게임 오버 때만 직업 변경
      if (JOBS[msg.job] && room.state !== 'playing') { me.job = msg.job; sysChat(room, `${me.name} 님이 ${JOBS[me.job].icon} ${JOBS[me.job].name}(으)로 바꿨어요.`); }
      break;
    case 'nextWave':
      startWave(room);
      break;
    case 'build': {
      if (room.state !== 'playing') return;
      const def = TOWERS[msg.type];
      const cx = msg.cx | 0, cy = msg.cy | 0;
      if (!def || def.job !== me.job || cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) return;
      if (PATH_CELLS.has(cx + ',' + cy)) return;
      if (room.towers.some((t) => t.cx === cx && t.cy === cy)) return;
      if (me.gold < def.cost) return send(ws, { t: 'error', text: '골드가 부족해요.' });
      me.gold -= def.cost;
      room.towers.push({ id: nextId++, type: msg.type, cx, cy, x: cx + 0.5, y: cy + 0.5, level: 1, owner: me.id, cd: 0, spent: def.cost });
      break;
    }
    case 'upgrade': {
      const t = room.towers.find((t) => t.id === msg.id);
      if (!t || t.owner !== me.id) return;
      if (t.level >= MAX_LEVEL) return send(ws, { t: 'error', text: '이미 최대 레벨이에요.' });
      const cost = upgradeCost(t);
      if (me.gold < cost) return send(ws, { t: 'error', text: `골드가 부족해요 (필요: ${cost}).` });
      me.gold -= cost; t.spent += cost; t.level++;
      break;
    }
    case 'sell': {
      const i = room.towers.findIndex((t) => t.id === msg.id);
      if (i < 0 || room.towers[i].owner !== me.id) return;
      me.gold += sellValue(room.towers[i]);
      room.towers.splice(i, 1);
      break;
    }
    case 'give': {
      // 친구에게 골드 보내기
      const to = room.players.get(msg.to);
      const amount = Math.min(me.gold, Math.max(0, msg.amount | 0));
      if (!to || to === me || !amount) return;
      me.gold -= amount; to.gold += amount;
      sysChat(room, `${me.name} → ${to.name} 골드 ${amount} 선물!`);
      break;
    }
    case 'chat': {
      const text = String(msg.text || '').slice(0, 120).trim();
      if (!text) return;
      room.chat.push({ name: me.name, text, color: me.color });
      if (room.chat.length > 50) room.chat.shift();
      broadcast(room, { t: 'chat', name: me.name, text, color: me.color });
      break;
    }
  }
}

function leave(me) {
  const room = me.room;
  if (!room) return;
  room.players.delete(me.id);
  // 나간 사람의 타워는 남겨 둠 (계속 방어)
  if (!room.players.size) { rooms.delete(room.code); return; }
  if (room.host === me.id) room.host = room.players.keys().next().value;
  sysChat(room, `${me.name} 님이 나갔어요.`);
}

return { TICK, JOBS, TOWERS, MAX_LEVEL, newRoom, makeCode, update, snapshot, handle, leave, rooms, towerStats, upgradeCost, sellValue, nextPlayerId: () => nextId++ };
})();
