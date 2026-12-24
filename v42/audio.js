// 만조 - 소리도 모두 코드로 합성합니다.
let ctx, master, noise, wet, crush; let vol = .7;
export const audio = {
  init() {
    if (ctx) { ctx.resume(); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)(); const comp = ctx.createDynamicsCompressor(); master = ctx.createGain(); master.gain.value = vol; master.connect(comp); comp.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // 골목에 울리는 잔향
    const L = ctx.sampleRate * 1.5 | 0, ir = ctx.createBuffer(2, L, ctx.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < L; i++) { const s = i / ctx.sampleRate; q[i] = (Math.random() * 2 - 1) * (Math.exp(-s * 6.5) * .5 + (s > .055 && s < .075 ? .5 : 0) + (s > .13 && s < .15 ? .3 : 0) + (s > .24 && s < .27 ? .14 : 0)) * Math.min(1, i / 300); } } wet = ctx.createConvolver(); wet.buffer = ir; const wf = ctx.createBiquadFilter(), wg = ctx.createGain(); wf.type = 'lowpass'; wf.frequency.value = 3800; wg.gain.value = .3; wet.connect(wf); wf.connect(wg); wg.connect(master);
    crush = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; crush[i] = Math.tanh(x * 3.4); }
    // 파도 소리 배경
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(); s.buffer = noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = .02; l.frequency.value = .11; lg.gain.value = .012; l.connect(lg); lg.connect(g.gain); s.connect(f); f.connect(g); g.connect(master); s.start(); l.start();
  },
  volume(v) { vol = v; if (master) master.gain.value = v; },
};
// 듣는 사람 기준 위치 -> 음량, 좌우, 먹먹함
let ear = { x: 0, z: 0, yaw: 0 }; export const setEar = (x, z, yaw) => { ear = { x, z, yaw }; };
function out(pos, g, blocked, reach = 1) {
  const n = ctx.createGain(); let v = g;
  if (pos) {
    const dx = pos.x - ear.x, dz = pos.z - ear.z, d = Math.hypot(dx, dz), p = ctx.createStereoPanner(), f = ctx.createBiquadFilter(); v = g / (1 + (d / (9 * reach)) ** 1.6); if (v < .003) return null;
    const right = dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw); p.pan.value = d > .5 ? Math.max(-.85, Math.min(.85, right / d)) : 0; f.type = 'lowpass'; f.frequency.value = blocked ? 900 : Math.max(1500, 16000 - d * 260); n.connect(f); f.connect(p); p.connect(master);
  } else n.connect(master);
  n.gain.value = v; return n;
}
function hiss(o, t, len, freq, q, g, type = 'bandpass', slide) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), e = ctx.createGain(); s.buffer = noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); if (slide) f.frequency.exponentialRampToValueAtTime(slide, t + len); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(.0008, t + len); s.connect(f); f.connect(e); e.connect(o); s.start(t, Math.random() * .4, len + .02); }
function tone(o, t, len, f0, f1, g, type = 'sine') { const s = ctx.createOscillator(), e = ctx.createGain(); s.type = type; s.frequency.setValueAtTime(f0, t); if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(f1, t + len); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(.0008, t + len); s.connect(e); e.connect(o); s.start(t); s.stop(t + len + .02); }
const bell = (o, t, f, g, len = 1.6) => [[1, 1], [2.01, .5], [2.76, .35], [5.4, .18]].forEach(([m, a]) => tone(o, t, len / Math.sqrt(m), f * m, f * m, g * a));

const S = {
  // 총소리: 딱 하는 첫소리, 찌그러뜨린 몸통, 낮은 울림, 노리쇠, 골목 잔향
  shot(o, t, w) {
    const P = [null, { f: 1500, l: .12, b: 190, g: .62, r: .5 }, { f: 780, l: .24, b: 105, g: 1, r: 1.1, ring: 320 }, { f: 1900, l: .085, b: 215, g: .5, r: .4 }, { f: 480, l: .3, b: 72, g: 1.25, r: 1.2 }, { f: 1300, l: .12, b: 170, g: .66, r: .6, ring: 610 }, { f: 1000, l: .155, b: 118, g: .85, r: .8 }, { f: 560, l: .42, b: 58, g: 1.4, r: 1.7, ring: 175 }][w] || { f: 1200, l: .14, b: 160, g: .7, r: .6 }, d = 1 + (Math.random() - .5) * .07;
    const sh = ctx.createWaveShaper(), sg = ctx.createGain(); sh.curve = crush; sg.gain.value = .62; sh.connect(sg); sg.connect(o); const send = ctx.createGain(); send.gain.value = P.r * .55; sg.connect(send); if (wet) { const k = ctx.createGain(); k.gain.value = Math.min(1, o.gain.value * 1.4); send.connect(k); k.connect(wet); }
    hiss(sh, t, .014, 6200, .4, P.g * 1.3, 'highpass'); hiss(sh, t, P.l, P.f * d, .55, P.g * 1.25, 'bandpass', P.f * .22); hiss(sh, t, P.l * .55, P.f * 2.6 * d, .8, P.g * .5, 'bandpass', P.f); tone(sh, t, P.l * 1.1, P.b * 2.1 * d, P.b * .42, P.g * 1.1, 'triangle'); tone(o, t, P.l * 1.5, P.b * .9, 34, P.g * .55);
    hiss(o, t + .03 + P.l * .3, .03, 3400, 5, .11); tone(o, t + .035 + P.l * .3, .025, 1900, 1300, .035, 'square'); if (P.ring) tone(o, t, .22, P.ring * d, P.ring * .97, .08);
  },
  swing(o, t) { hiss(o, t, .16, 1400, 1.5, .25, 'bandpass', 400); },
  hit(o, t, head) { if (head) { tone(o, t, .05, 2600, 1500, .3, 'triangle'); bell(o, t + .008, 1480, .26, .4); bell(o, t + .02, 2217, .1, .3); hiss(o, t, .035, 5200, 1, .35); } else { tone(o, t, .07, 520, 340, .22, 'triangle'); hiss(o, t, .04, 1800, 1, .15); } },
  kill(o, t) { tone(o, t, .12, 180, 70, .35); bell(o, t, 587, .22, .7); bell(o, t + .075, 880, .22, .8); bell(o, t + .15, 1174, .16, 1); hiss(o, t + .02, .5, 1800, .7, .1, 'bandpass', 5200); },
  hurt(o, t) { hiss(o, t, .12, 500, .8, .5); tone(o, t, .12, 160, 70, .4); },
  step(o, t) { hiss(o, t, .07, 380 + Math.random() * 200, 1.2, .28); tone(o, t, .05, 110, 60, .22); },
  land(o, t) { hiss(o, t, .12, 260, 1, .4); },
  reload(o, t, L = 2.2) { for (const [d, f, g] of [[.2, 1500, .24], [.24, 700, .16], [.6, 950, .26], [.64, 2300, .3], [.79, 1900, .26], [.87, 2700, .32]]) { hiss(o, t + d * L, .045, f, 3, g); tone(o, t + d * L, .03, f / 4, f / 6, g * .4, 'square'); } },
  empty(o, t) { hiss(o, t, .03, 3000, 4, .2); },
  buy(o, t) { tone(o, t, .05, 700, 900, .1, 'triangle'); bell(o, t + .05, 1400, .06, .3); },
  ui(o, t) { tone(o, t, .04, 520, 640, .08, 'triangle'); },
  tick(o, t, hot) { tone(o, t, .07, hot ? 880 : 620, hot ? 880 : 620, .22, 'triangle'); hiss(o, t, .03, 2600, 5, .12); },
  throw(o, t) { hiss(o, t, .2, 900, 1.2, .25, 'bandpass', 2200); },
  smoke(o, t) { hiss(o, t, 1.1, 700, .6, .5, 'lowpass', 200); hiss(o, t, .06, 3500, 1, .35); },
  flash(o, t) { hiss(o, t, .3, 5200, .5, .6, 'highpass'); tone(o, t, .8, 2600, 2300, .1); },
  mud(o, t) { hiss(o, t, .4, 300, 2, .7, 'bandpass', 120); tone(o, t, .25, 140, 60, .3); },
  fire(o, t) { hiss(o, t, 1.3, 900, .5, .45, 'bandpass', 300); },
  ping(o, t) { bell(o, t, 420, .5, 2); }, toll(o, t) { bell(o, t, 118, .8, 3.4); bell(o, t, 236, .3, 2); },
  push(o, t) { bell(o, t, 240, .4, .8); hiss(o, t, .35, 500, .8, .6, 'lowpass', 120); },
  wall(o, t) { hiss(o, t, .5, 260, 1, .8); tone(o, t, .4, 70, 120, .4, 'triangle'); },
  heal(o, t) { [523, 659, 784].forEach((f, i) => bell(o, t + i * .1, f, .1, .6)); },
  power(o, t) { [196, 294, 392, 587].forEach((f, i) => { tone(o, t + i * .07, .5, f, f, .16, 'triangle'); }); hiss(o, t, .6, 600, .8, .3, 'bandpass', 3000); },
  boom(o, t, big) { hiss(o, t, big ? 2.2 : .8, big ? 500 : 800, .4, 1.2, 'lowpass', 60); tone(o, t, big ? 1.6 : .6, 90, 26, 1.2); hiss(o, t, .05, 3000, .5, .8, 'highpass'); },
  go(o, t) { bell(o, t, 330, .22, 1.2); bell(o, t + .16, 495, .22, 1.4); },
  planted(o, t) { [330, 262, 330].forEach((f, i) => tone(o, t + i * .16, .3, f, f, .2, 'triangle')); },
  win(o, t) { [[0, 392], [.16, 440], [.32, 587], [.62, 523], [.78, 659]].forEach(([d, f]) => { tone(o, t + d, .55, f, f, .16, 'triangle'); bell(o, t + d, f / 2, .08, .9); }); hiss(o, t, .5, 200, 1, .3); },
  lose(o, t) { [[0, 392], [.2, 349], [.4, 294], [.75, 247]].forEach(([d, f]) => tone(o, t + d, .6, f, f, .15, 'triangle')); },
};
export function play(name, { at = null, arg, g = 1, blocked = false, reach = 1 } = {}) { if (!ctx || ctx.state !== 'running' || vol === 0) return; const o = out(at, g, blocked, reach); if (o) S[name](o, ctx.currentTime + .001, arg); }
