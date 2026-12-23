// 만조 - 무기, 인물, 규칙 수치. 밸런스는 여기만 고치면 됩니다.
// dmg: [머리, 몸, 다리], rate: 초당 발수, spread: 기본 탄퍼짐(라디안), kick: 반동
export const WEAPONS = [
  { id: 0, name: 'Shucker', kind: '근접', slot: 3, price: 0, dmg: [55, 55, 45], rate: 1.7, mag: 0, range: 2.3, speed: 1.08 },
  { id: 1, name: 'Pebble', kind: '권총', slot: 2, price: 0, dmg: [80, 27, 22], rate: 5.5, mag: 12, reload: 1.5, spread: .006, kick: .011, fall: 25, desc: '기본 지급. 한 발씩 또박또박' },
  { id: 2, name: 'Osprey', kind: '리볼버', slot: 2, price: 700, dmg: [150, 56, 44], rate: 2.6, mag: 6, reload: 2.1, spread: .004, kick: .04, fall: 40, desc: '느리지만 머리에 맞으면 한 방' },
  { id: 3, name: 'Squall', kind: '기관단총', slot: 1, price: 1500, dmg: [66, 24, 20], rate: 14, mag: 32, reload: 2, auto: true, spread: .013, kick: .0095, fall: 14, runAcc: .5, desc: '가까이서 뛰면서 쏘기 좋음' },
  { id: 4, name: 'Breaker', kind: '산탄총', slot: 1, price: 1700, dmg: [28, 15, 11], rate: 1.5, mag: 6, reload: 2.4, pellets: 9, spread: .05, kick: .05, fall: 8, runAcc: .3, desc: '모퉁이를 지키는 한 방' },
  { id: 5, name: 'Trident', kind: '점사 소총', slot: 1, price: 2300, dmg: [118, 37, 30], rate: 12, mag: 27, reload: 2.3, burst: 3, burstGap: .3, spread: .004, kick: .01, fall: 45, zoom: 1.5, desc: '세 발 점사. 중거리에서 정확함' },
  { id: 6, name: 'Swell', kind: '소총', slot: 1, price: 2800, dmg: [145, 38, 32], rate: 9.6, mag: 26, reload: 2.4, auto: true, spread: .0035, kick: .0135, fall: 60, zoom: 1.25, desc: '연사 소총. 반동을 눌러 잡아야 함' },
  { id: 7, name: 'Horizon', kind: '저격총', slot: 1, price: 4400, dmg: [250, 145, 90], rate: .75, mag: 5, reload: 3.4, spread: .06, scoped: .0006, kick: .07, fall: 999, zoom: 3.6, scope: true, speed: .82, desc: '조준경으로 몸통 한 방' },
];
export const ARMOR = [{ name: '없음', v: 0, price: 0 }, { name: 'Light Vest', v: 25, price: 400 }, { name: 'Heavy Vest', v: 50, price: 1000 }];

// kind: 던지기(throw) / 바닥 지정(throw) / 자기 자신(self)
export const CHARS = [
  { name: 'Haeru', ko: '해루', job: '잠수사', role: '돌격', color: '#2f8f9d', dark: '#173f52', accent: '#ffb238', line: '숨 한 번이면 충분해.',
    q: { name: 'Skipstone', n: 2, desc: '바라보는 쪽으로 몸을 던져 빠르게 미끄러진다', act: 'leap' },
    e: { name: 'Flash Shell', n: 2, desc: '한 번 튕긴 뒤 번쩍이는 조개. 본 사람은 앞이 하얘진다', act: 'flash' },
    x: { name: 'High Tide', cost: 6, desc: '8초 동안 이동과 장전이 빨라지고, 처치하면 체력을 채운다', act: 'rush' } },
  { name: 'Soyeon', ko: '소연', job: '안개지기', role: '시야 차단', color: '#8d86c9', dark: '#3a3568', accent: '#f2ecff', line: '보이지 않으면 겨눌 수도 없지.',
    q: { name: 'Fog Jar', n: 2, desc: '깨지면서 14초 동안 짙은 안개를 피운다', act: 'smoke' },
    e: { name: 'Mudflat', n: 1, desc: '밟으면 발이 푹푹 빠지는 진흙을 깐다', act: 'mud' },
    x: { name: 'Sea of Fog', cost: 7, desc: '구역 하나를 덮는 안개. 안에 든 적의 윤곽은 우리 편에게만 보인다', act: 'fog' } },
  { name: 'Dodam', ko: '도담', job: '염전 석공', role: '수비', color: '#c9a27a', dark: '#5d4332', accent: '#ffffff', line: '쌓는 건 자신 있어.',
    q: { name: 'Salt Wall', n: 1, desc: '눈앞에 총알을 막는 소금벽을 12초 동안 세운다', act: 'wall' },
    e: { name: 'Remedy Pot', n: 1, desc: '둘레의 우리 편 체력을 천천히 채운다', act: 'heal' },
    x: { name: 'Lighthouse', cost: 7, desc: '5초 동안 모든 적의 위치가 벽 너머로 드러난다', act: 'beacon' } },
  { name: 'Raon', ko: '라온', job: '종지기', role: '정찰', color: '#d9652b', dark: '#5a2415', accent: '#ffd76a', line: '종이 울리면, 거기 있는 거야.',
    q: { name: 'Echo Bell', n: 2, desc: '떨어진 자리에서 울려 가까운 적을 드러낸다', act: 'ping' },
    e: { name: 'Shockwave', n: 1, desc: '앞쪽의 적을 밀어내고 잠시 느리게 만든다', act: 'push' },
    x: { name: 'Grand Bell', cost: 7, desc: '앞으로 길게 뻗는 종소리. 맞은 적은 3초 동안 비틀거린다', act: 'toll' } },
  { name: 'Bulmu', ko: '불무', job: '옹기장이', role: '화력', color: '#a8322f', dark: '#341a1c', accent: '#ff9c3a', line: '가마는 식기 전에 열어야지.',
    q: { name: 'Ember Bed', n: 1, desc: '바닥에 7초 동안 타오르는 숯을 뿌린다', act: 'fire' },
    e: { name: 'Clay Armor', n: 1, desc: '7초 동안 피해를 40까지 막는 옹기를 두른다', act: 'guard' },
    x: { name: 'Kiln Burst', cost: 7, desc: '묵직한 가마를 던져 넓은 자리를 폭발시킨다', act: 'kiln' } },
];
export const BOT_NAMES = ['갈매기', '꽃게', '멸치', '우럭', '전복', '소라', '미역', '방어', '새우', '문어', '도미', '가자미', '성게', '해마'];
export const RULES = {
  pick: 25, buy: 18, live: 95, core: 38, end: 5, plant: 3.2, defuse: 6, startMoney: 700, maxMoney: 9000,
  win: 2900, loss: 1900, lossStep: 400, kill: 250, plantPay: 300, blast: 19,
};
// 총 스킨. pal: 부품 색 바꾸기, fx: 표면 효과 번호. 포인트로 한 번 사면 모든 총에 쓸 수 있습니다.
export const SKINS = [
  { name: 'Standard', price: 0, fx: 0, pal: null, desc: '기본 마감' },
  { name: 'Tide Glass', price: 200, fx: 1, glow: '#57f0e2', pal: { body: '#123a4c', trim: '#bff5ee', wood: '#1d5b68', dark: '#0d2834', metal: '#5f8b98', brass: '#d9fbf6' }, desc: '유리 속으로 물결 빛이 흐른다' },
  { name: 'Ember Kiln', price: 350, fx: 2, glow: '#ff7a1f', pal: { body: '#2a1b1a', trim: '#8c3a24', wood: '#3d2420', dark: '#1a1112', metal: '#4b4244', brass: '#ff9c3a' }, desc: '갈라진 가마 틈에서 불빛이 숨 쉰다' },
  { name: 'Mother of Pearl', price: 500, fx: 3, glow: '#d8c6ff', pal: { body: '#1b1830', trim: '#f4eefc', wood: '#231f3b', dark: '#14111f', metal: '#8f8aa6', brass: '#e9d6a4' }, desc: '검은 옻칠 위에 자개 조각이 빛난다' },
  { name: 'Festival', price: 700, fx: 4, glow: '#ffd257', pal: { body: '#c8342c', trim: '#2456a6', wood: '#1f8a6d', dark: '#7a1f2a', metal: '#e9e2d2', brass: '#ffd257' }, desc: '단청 무늬와 금빛 테' },
  { name: 'Moonlit Jelly', price: 1000, fx: 5, glow: '#a07bff', pal: { body: '#3b2a78', trim: '#9fd8ff', wood: '#53399c', dark: '#221848', metal: '#7e8fd6', brass: '#ff9be8' }, desc: '해파리처럼 색이 천천히 번진다' },
];
export const POINTS = { win: 120, lose: 40, kill: 5 };
export const EYE = 1.62, EYE_C = 1.12;
