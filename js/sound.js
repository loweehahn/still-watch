"use strict";
/* ---------- sound, all synthesised ---------- */
const snd = { ctx: null, on: false, music: false };
function audio() {
  if (snd.ctx) {
    snd.ctx.resume();
    return true;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  const x = new AC(),
    noise = x.createBuffer(1, x.sampleRate * 4, x.sampleRate),
    d = noise.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    last = (last + Math.random() * 0.12 - 0.06) * 0.985;
    d[i] = last * 0.7 + (Math.random() * 2 - 1) * 0.14;
  }
  const fx = x.createGain();
  fx.gain.value = 0;
  fx.connect(x.destination);
  const mus = x.createGain();
  mus.gain.value = 0;
  mus.connect(x.destination);
  const delay = x.createDelay(2);
  delay.delayTime.value = 0.62;
  const fb = x.createGain();
  fb.gain.value = 0.38;
  delay.connect(fb);
  fb.connect(delay);
  delay.connect(mus);
  const layer = (type, freq, q, offset) => {
    const s = x.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    const f = x.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = x.createGain();
    g.gain.value = 0;
    s.connect(f);
    f.connect(g);
    g.connect(fx);
    s.start(0, offset);
    return { f, g };
  };
  const engG = x.createGain();
  engG.gain.value = 0;
  const pulse = x.createGain();
  pulse.gain.value = 0.65;
  const lp = x.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 150;
  const oscs = [37, 55.6].map((f) => {
    const o = x.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = f;
    o.connect(lp);
    o.start();
    return o;
  });
  const lfo = x.createOscillator(),
    lfoG = x.createGain();
  lfo.frequency.value = 7;
  lfoG.gain.value = 0.35;
  lfo.connect(lfoG);
  lfoG.connect(pulse.gain);
  lfo.start();
  lp.connect(pulse);
  pulse.connect(engG);
  engG.connect(fx);
  Object.assign(snd, {
    ctx: x,
    noise,
    fx,
    mus,
    delay,
    engG,
    oscs,
    lfo,
    sea: layer("lowpass", 520, 0.4, 0),
    hiss: layer("bandpass", 1900, 0.5, 1),
    wind: layer("bandpass", 420, 2.5, 2),
    rain: layer("highpass", 3200, 0.3, 3),
    chord: 0,
    nextChord: 0,
    nextNote: 0,
    nextGull: 6,
    nextSwell: 0,
  });
  return true;
}
function tone(freq, at, attack, hold, release, vol, type, dest) {
  const x = snd.ctx,
    o = x.createOscillator(),
    g = x.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(vol, at + attack);
  g.gain.setValueAtTime(vol, at + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + hold + release);
  o.connect(g);
  dest.forEach((d) => g.connect(d));
  o.start(at);
  o.stop(at + attack + hold + release + 0.1);
}
/* four slow chords, written for this page */
const CHORDS = [
  [146.8, 220, 277.2, 370],
  [123.5, 185, 246.9, 329.6],
  [98, 196, 246.9, 293.7],
  [110, 164.8, 246.9, 277.2],
];
const NOTES = [440, 493.9, 554.4, 659.3, 740, 880];
function updateSound() {
  const x = snd.ctx;
  if (!x) return;
  const now = x.currentTime,
    set = (p, v) => p.setTargetAtTime(v, now, 0.4);
  set(snd.fx.gain, snd.on ? 0.9 : 0);
  set(snd.mus.gain, snd.music ? 0.5 : 0);
  const hush = camUnder ? 0.25 : 1,
    diesel = sub.engine !== "electric" && !sub.valve;
  const spd = revs / 14,
    swell = 0.75 + 0.25 * Math.sin(T * 0.55) + 0.12 * Math.sin(T * 1.37);
  set(snd.sea.g.gain, (0.22 + wx.sea * 0.2) * swell);
  set(snd.sea.f.frequency, camUnder ? 150 + 20 * swell : 380 + wx.sea * 180 + swell * 120);
  set(snd.hiss.g.gain, (0.012 + spd * 0.07 + wx.sea * 0.015) * hush);
  set(snd.wind.g.gain, wx.wind * 0.14 * (0.7 + 0.3 * Math.sin(T * 0.23)) * (camUnder ? 0 : 1));
  set(snd.wind.f.frequency, 330 + wx.wind * 260 + Math.sin(T * 0.31) * 90);
  set(snd.rain.g.gain, wx.rain * (camUnder ? 0.015 : 0.16));
  set(
    snd.engG.gain,
    (diesel
      ? speed > 0.3
        ? 0.05 + spd * 0.07
        : sub.batt < 0.99
          ? 0.045
          : 0
      : speed > 0.3
        ? 0.012 + spd * 0.03
        : 0) * (cam.shot === "Gull" ? 0.6 : 1),
  );
  snd.oscs.forEach((o, i) =>
    set(o.frequency, (diesel ? (i ? 48 : 32) + spd * 16 : (i ? 96.4 : 64) + spd * 70) + rough.race * 14),
  );
  set(snd.lfo.frequency, diesel ? 4 + spd * 7 : 0.4);
  if (snd.music && now > snd.nextChord) {
    CHORDS[snd.chord++ % CHORDS.length].forEach((f, i) =>
      tone(f, now + i * 0.35, 3.5, 4, 6, 0.05, i ? "sine" : "triangle", [snd.mus]),
    );
    snd.nextChord = now + 11;
  }
  if (snd.music && now > snd.nextNote) {
    tone(NOTES[Math.floor(rand(0, NOTES.length))], now, 0.02, 0, 3, 0.045, "sine", [snd.mus, snd.delay]);
    snd.nextNote = now + rand(2.5, 7);
  }
  if (snd.on && now > snd.nextGull) {
    if (dayness > 0.6 && wx.rain < 0.3 && !camUnder) {
      for (let i = 0, n = Math.ceil(rand(1, 3)); i < n; i++) {
        const o = x.createOscillator(),
          g = x.createGain(),
          at = now + i * 0.34;
        o.type = "triangle";
        o.frequency.setValueAtTime(1250, at);
        o.frequency.linearRampToValueAtTime(1900, at + 0.07);
        o.frequency.exponentialRampToValueAtTime(1100, at + 0.3);
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(0.035, at + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 0.32);
        o.connect(g);
        g.connect(snd.fx);
        o.start(at);
        o.stop(at + 0.35);
      }
    }
    snd.nextGull = now + rand(7, 18);
  }
}
