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

// ---------- 타워 / 적 정의 ----------
const TOWERS = {
  arrow:  { name: '화살탑', cost: 50,  range: 3.0, dmg: 8,  rate: 0.4, color: '#4caf50' },
  cannon: { name: '대포',   cost: 100, range: 2.5, dmg: 25, rate: 1.4, splash: 1.2, color: '#ff7043' },
  frost:  { name: '얼음탑', cost: 80,  range: 2.5, dmg: 3,  rate: 0.6, slow: 0.5, color: '#4fc3f7' },
  sniper: { name: '저격탑', cost: 150, range: 6.0, dmg: 60, rate: 2.0, color: '#ab47bc' },
};
const MAX_LEVEL = 3;
const upgradeCost = (t) => Math.round(TOWERS[t.type].cost * 0.75 * t.level);

const ENEMIES = {
  normal: { hp: 30,  speed: 1.6, reward: 5,  color: '#e53935', size: 0.28 },
  fast:   { hp: 18,  speed: 3.0, reward: 6,  color: '#fdd835', size: 0.22 },
  tank:   { hp: 120, speed: 0.9, reward: 15, color: '#6d4c41', size: 0.38 },
  boss:   { hp: 900, speed: 0.7, reward: 120, color: '#212121', size: 0.48 },
};

function buildWave(n) {
  const list = [];
  const scale = 1 + (n - 1) * 0.22;
  const count = 6 + n * 2;
  for (let i = 0; i < count; i++) {
    let type = 'normal';
    if (n >= 2 && i % 3 === 1) type = 'fast';
    if (n >= 4 && i % 5 === 4) type = 'tank';
    list.push({ type, scale, delay: type === 'fast' ? 0.45 : 0.8 });
  }
  if (n % 5 === 0) list.push({ type: 'boss', scale: scale * (n / 5), delay: 1.5 });
  return list;
}

// ---------- 방 ----------
const rooms = new Map();
const COLORS = ['#ff5252', '#40c4ff', '#69f0ae', '#ffd740', '#e040fb', '#ff9100'];
let nextId = 1;

function makeCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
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
    chat: [], autoTimer: 0,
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
const startGold = (room) => Math.round(250 / Math.sqrt(Math.max(1, room.players.size)));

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
  room.spawnQueue = buildWave(room.wave);
  room.spawnTimer = 0;
  sysChat(room, `웨이브 ${room.wave} 시작!` + (room.wave % 5 === 0 ? ' 보스 등장!' : ''));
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
      const hp = Math.round(def.hp * s.scale);
      room.enemies.push({
        id: nextId++, type: s.type, hp, maxHp: hp,
        x: PATH_PX[0][0], y: PATH_PX[0][1], wp: 1, slowT: 0, progress: 0,
      });
      room.spawnTimer = s.delay;
    }
  }

  // 적 이동
  for (const e of room.enemies) {
    const def = ENEMIES[e.type];
    let move = def.speed * (e.slowT > 0 ? 0.5 : 1) * dt;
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

  // 타워 공격
  room.shots = [];
  for (const t of room.towers) {
    const def = TOWERS[t.type];
    t.cd -= dt;
    if (t.cd > 0) continue;
    const range = def.range * (1 + 0.15 * (t.level - 1));
    let target = null;
    for (const e of room.enemies) {
      if (e.dead || dist(t, e) > range) continue;
      if (!target || e.progress > target.progress) target = e; // 가장 앞선 적
    }
    if (!target) continue;
    t.cd = def.rate;
    const dmg = def.dmg * (1 + 0.6 * (t.level - 1));
    room.shots.push({ x1: t.x, y1: t.y, x2: target.x, y2: target.y, c: def.color });
    const hit = (e, amount) => {
      e.hp -= amount;
      if (def.slow) e.slowT = 1.5;
      if (e.hp <= 0 && !e.dead) {
        e.dead = true;
        const owner = room.players.get(t.owner);
        const reward = ENEMIES[e.type].reward;
        // 처치 보상: 마지막 공격한 타워 주인이 절반, 나머지는 모두에게 나눔
        if (owner) owner.gold += Math.ceil(reward / 2);
        const share = Math.ceil(reward / 2 / Math.max(1, room.players.size));
        for (const p of room.players.values()) p.gold += share;
      }
    };
    if (def.splash) {
      for (const e of room.enemies) if (!e.dead && dist(e, target) <= def.splash) hit(e, dmg);
    } else hit(target, dmg);
  }

  const before = room.enemies.length;
  room.enemies = room.enemies.filter((e) => !e.dead);

  // 웨이브 클리어 보너스
  if (before && !room.enemies.length && !room.spawnQueue.length && room.lives > 0) {
    for (const p of room.players.values()) p.gold += 20 + room.wave * 5;
    sysChat(room, `웨이브 ${room.wave} 클리어! 모두 +${20 + room.wave * 5} 골드`);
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
    state: room.state, lives: room.lives, wave: room.wave,
    waveActive: room.spawnQueue.length > 0 || room.enemies.length > 0,
    autoIn: Math.ceil(15 - room.autoTimer),
    players: [...room.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, gold: p.gold, host: p.id === room.host })),
    towers: room.towers.map((t) => ({ id: t.id, type: t.type, cx: t.cx, cy: t.cy, level: t.level, owner: t.owner })),
    enemies: room.enemies.map((e) => ({ id: e.id, type: e.type, x: r2(e.x), y: r2(e.y), hp: Math.ceil(e.hp), maxHp: e.maxHp, slow: e.slowT > 0 })),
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
    me.color = COLORS.find((c) => !used.has(c)) || COLORS[0];
    me.gold = room.state === 'lobby' ? 0 : 150;
    room.players.set(me.id, me);
    if (!room.host) room.host = me.id;
    send(ws, { t: 'joined', code: room.code, you: me.id, map: { cols: COLS, rows: ROWS, path: [...PATH_CELLS], waypoints: PATH_PX }, towers: TOWERS, maxLevel: MAX_LEVEL, chat: room.chat });
    sysChat(room, `${me.name} 님이 들어왔어요.`);
    return;
  }

  const room = me.room;
  if (!room) return;

  switch (msg.t) {
    case 'start':
      if (me.id !== room.host) return;
      if (room.state === 'lobby' || room.state === 'over') { resetGame(room); sysChat(room, '게임 시작! 길 옆에 타워를 지어 주세요.'); }
      break;
    case 'nextWave':
      startWave(room);
      break;
    case 'build': {
      if (room.state !== 'playing') return;
      const def = TOWERS[msg.type];
      const cx = msg.cx | 0, cy = msg.cy | 0;
      if (!def || cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) return;
      if (PATH_CELLS.has(cx + ',' + cy)) return;
      if (room.towers.some((t) => t.cx === cx && t.cy === cy)) return;
      if (me.gold < def.cost) return send(ws, { t: 'error', text: '골드가 부족해요.' });
      me.gold -= def.cost;
      room.towers.push({ id: nextId++, type: msg.type, cx, cy, x: cx + 0.5, y: cy + 0.5, level: 1, owner: me.id, cd: 0, spent: def.cost });
      break;
    }
    case 'upgrade': {
      const t = room.towers.find((t) => t.id === msg.id);
      if (!t || t.owner !== me.id || t.level >= MAX_LEVEL) return;
      const cost = upgradeCost(t);
      if (me.gold < cost) return send(ws, { t: 'error', text: '골드가 부족해요.' });
      me.gold -= cost; t.spent += cost; t.level++;
      break;
    }
    case 'sell': {
      const i = room.towers.findIndex((t) => t.id === msg.id);
      if (i < 0 || room.towers[i].owner !== me.id) return;
      me.gold += Math.floor(room.towers[i].spent * 0.6);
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


return { TICK, newRoom, makeCode, update, snapshot, handle, leave, rooms, nextPlayerId: () => nextId++ };
})();
