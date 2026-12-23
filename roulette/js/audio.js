// Sons synthétisés : aucun fichier à charger.
let ctx, master, noise, muted = localStorage.getItem('sz-muted') === '1';
export const isMuted = () => muted;
export function setMuted(m) { muted = m; localStorage.setItem('sz-muted', m ? '1' : '0'); if (master) master.gain.value = m ? 0 : .7; }
export function unlock() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain(); master.gain.value = muted ? 0 : .7; master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
}
function burst(freq, q, vol, dur, at = 0) {
  if (ctx?.state !== 'running') return;
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + dur);
}
function tone(freq, vol, dur, at = 0) {
  if (ctx?.state !== 'running') return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'triangle'; o.frequency.value = freq;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur);
}
export const chip = () => { burst(3600, 9, 1.1, .05); burst(5200, 12, .8, .06, .035); };
export const flip = () => burst(1900, .8, .4, .13);
export const tick = () => burst(2400, 14, .5, .03);
export const knock = i => { burst(i ? 2100 : 3000, 7, i > 3 ? .7 : 1.5, .07); tone(i ? 520 : 900, .06, .05); };
export const win = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, .16, .5, i * .09));
export function roll(seconds) {
  if (ctx?.state !== 'running' || seconds < .5) return;
  const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
  s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 1.4;
  f.frequency.setValueAtTime(1300, t); f.frequency.linearRampToValueAtTime(480, t + seconds);
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.2, t + .3); g.gain.linearRampToValueAtTime(.07, t + seconds - .2); g.gain.linearRampToValueAtTime(.0001, t + seconds);
  lfo.frequency.setValueAtTime(9, t); lfo.frequency.linearRampToValueAtTime(2, t + seconds); depth.gain.value = .05;
  lfo.connect(depth).connect(g.gain); s.connect(f).connect(g).connect(master);
  s.start(t); lfo.start(t); s.stop(t + seconds); lfo.stop(t + seconds);
}
