// 만조 - 소리도 모두 코드로 합성합니다.
let ctx, master, noise, music; let vol = .7;
export const audio = {
  init() {
    if (ctx) { ctx.resume(); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)(); const comp = ctx.createDynamicsCompressor(); master = ctx.createGain(); master.gain.value = vol; master.connect(comp); comp.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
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
  shot(o, t, w) {
    const p = [null, [1900, .13, 240, .5], [900, .3, 130, .9], [2300, .09, 260, .42], [600, .34, 95, 1.1], [1700, .13, 210, .55], [1250, .19, 165, .75], [700, .55, 85, 1.2]][w] || [1500, .15, 200, .6];
    hiss(o, t, p[1], p[0], .6, p[3], 'bandpass', p[0] * .3); hiss(o, t, .025, 5200, .5, p[3] * .7, 'highpass'); tone(o, t, p[1] * .9, p[2], p[2] * .3, p[3] * .9, 'triangle'); if (w === 7) bell(o, t + .02, 210, .12, .9); if (w === 5) tone(o, t, .06, 780, 500, .1, 'square');
  },
  swing(o, t) { hiss(o, t, .16, 1400, 1.5, .25, 'bandpass', 400); },
  hit(o, t, head) { if (head) { bell(o, t, 1180, .2, .35); hiss(o, t, .05, 4000, 1, .2); } else { tone(o, t, .07, 520, 340, .22, 'triangle'); hiss(o, t, .04, 1800, 1, .15); } },
  kill(o, t) { bell(o, t, 660, .2, .7); bell(o, t + .09, 990, .2, .8); },
  hurt(o, t) { hiss(o, t, .12, 500, .8, .5); tone(o, t, .12, 160, 70, .4); },
  step(o, t) { hiss(o, t, .07, 380 + Math.random() * 200, 1.2, .28); tone(o, t, .05, 110, 60, .22); },
  land(o, t) { hiss(o, t, .12, 260, 1, .4); },
  reload(o, t) { for (const [d, f] of [[0, 1800], [.5, 1200], [1.1, 2400]]) { hiss(o, t + d, .04, f, 3, .22); tone(o, t + d, .03, f / 5, f / 7, .1, 'square'); } },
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
