"use strict";
/* ---------- diving ---------- */
if (!["Surface", "Periscope depth", "Set depth"].includes(state.dive)) state.dive = "Surface";
state.depth = clamp(Math.round(+state.depth) || 60, 20, DESIGN);
state.batt = typeof state.batt === "number" ? clamp(state.batt, 0, 1) : 1;
if (state.batt <= 0) state.dive = "Surface";
state.at = Number.isFinite(state.at) ? state.at : Date.now(); /* the moment state.batt was last true */
const AIR = {
  co2: [0, 8, 0.04],
  o2: [10, 21, 20.9],
  lime: [0, 1, 1],
  oxy: [0, 1, 1],
  fuel: [0, 1, 1],
  air: [0, 1, 1],
  food: [0, 1, 1],
  water: [0, 1, 1],
  run: [0, 1e9, 0],
};
Object.entries(AIR).forEach(([k, [lo, hi, d]]) => {
  state[k] = Number.isFinite(state[k]) ? clamp(state[k], lo, hi) : d;
});
const wantDepth = () => (state.dive === "Set depth" ? state.depth : PERISCOPE);
const sub = makeDive({
  batt: state.batt,
  co2: state.co2,
  o2: state.o2,
  lime: state.lime,
  oxy: state.oxy,
  fuel: state.fuel,
  air: state.air,
  food: state.food,
  water: state.water,
  run: state.run,
  depth: state.dive === "Surface" ? 0 : wantDepth(),
});
cam.under = sub.d > 11.5; /* open where she already is, without swooping down */
cam.mode = cam.under ? "under" : "above";
if (cam.under && sub.d < 17.5 && (state.view === "Orbit" || state.view === "Drift")) {
  cam.mode = "free";
  cam.pitch = DIVE_PITCH;
}
let sinkY = DRAFT - sub.d,
  topside = 1,
  creakAt = 20,
  camUnder = false;
const TOLD = {
  alarm: ["Alarm! Clear the bridge.", "klaxon"],
  vents: ["Diesels stopped. Main vents open as the watch comes down.", "rush"],
  under: ["All tanks flooded. She is under.", 0],
  look: ["Periscope up. Taking a slow look round.", 0],
  blow: ["Blow main ballast.", "rush"],
  hatch: ["Bridge is clear of the water. Hatch open.", 0],
  surfaced: ["Surfaced. Diesels clearing the last of the tanks.", 0],
  snorkel: ["Snorkel up, diesels running. Charging batteries.", 0],
  unsnorkel: ["Diesels stopped, snorkel coming down.", 0],
  dry: ["Fuel bunkers empty. Creeping on the battery. Call the Milk Cow.", 0],
  reserve: ["Battery down to a tenth. Diesels started again.", 0],
  valve: ["A wave shuts the snorkel valve. Ears pop.", 0],
  stuffy: ["Heads ache. The air is getting heavy.", 0],
  foul: ["The air is foul. Surfacing to breathe.", "rush"],
  dead: ["Batteries flat. Blow everything, up we go.", "rush"],
};
let valveTold = -99;
function tell(what) {
  if (what === "valve") {
    if (T - valveTold < 40) return;
    valveTold = T;
  }
  const [text, noise] = TOLD[what];
  log(text);
  if (what === "reserve") {
    state.motors = false;
    save();
  }
  if (noise) diveNoise(noise);
  if ((what === "dead" || what === "foul") && state.dive !== "Surface") order("Surface");
}
function diveNoise(kind) {
  const x = snd.ctx;
  if (!x || !snd.on) return;
  const t = x.currentTime;
  if (kind === "klaxon") {
    for (let i = 0; i < 3; i++)
      [311, 466].forEach((f) => {
        const o = x.createOscillator(),
          g = x.createGain(),
          q = x.createBiquadFilter(),
          at = t + i * 0.85;
        o.type = "sawtooth";
        o.frequency.setValueAtTime(f * 0.8, at);
        o.frequency.linearRampToValueAtTime(f, at + 0.18);
        q.type = "lowpass";
        q.frequency.value = 1500;
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(0.05, at + 0.05);
        g.gain.setValueAtTime(0.05, at + 0.5);
        g.gain.linearRampToValueAtTime(0, at + 0.66);
        o.connect(q);
        q.connect(g);
        g.connect(snd.fx);
        o.start(at);
        o.stop(at + 0.7);
      });
  } else if (kind === "rush") {
    const s = x.createBufferSource(),
      f = x.createBiquadFilter(),
      g = x.createGain();
    s.buffer = snd.noise;
    s.loop = true;
    f.type = "bandpass";
    f.Q.value = 0.5;
    f.frequency.setValueAtTime(1500, t);
    f.frequency.exponentialRampToValueAtTime(260, t + 12);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.4, t + 0.6);
    g.gain.exponentialRampToValueAtTime(0.001, t + 13);
    s.connect(f);
    f.connect(g);
    g.connect(snd.fx);
    s.start(t);
    s.stop(t + 13.2);
  } else {
    /* the hull takes the weight */
    const o = x.createOscillator(),
      g = x.createGain(),
      f0 = rand(90, 170);
    o.type = "triangle";
    o.frequency.setValueAtTime(f0, t);
    o.frequency.linearRampToValueAtTime(f0 * rand(0.6, 1.5), t + 1.3);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.09, t + 0.2);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.9);
    o.connect(g);
    dest(g);
    o.start(t);
    o.stop(t + 2);
  }
  function dest(g) {
    g.connect(snd.fx);
    g.connect(snd.delay);
  }
}
/* the colour of the water in script, for the points and lines: matches waterGlow in the shaders */
function waterTint(c, y, up) {
  const eye = U.uEye.value,
    d = U.uDay.value,
    o = 1 - wx.over * 0.35;
  const f = (k, lo, hi, base) =>
    lerp(lo, hi * o, d) * Math.exp(Math.min(y, 0) * k) * eye * (0.3 + 0.95 * up * up) + base;
  return c.setRGB(f(0.085, 0.008, 0.06, 0.001), f(0.021, 0.06, 0.52, 0.005), f(0.0125, 0.105, 0.68, 0.011));
}
/* she sails on while nobody is watching: page closed, out of focus or the computer asleep */
function catchUp(seconds) {
  const kept = stored();
  if (newer(kept.at) && typeof kept.batt === "number") {
    sub.batt = clamp(kept.batt, 0, 1);
    Object.keys(AIR).forEach((k) => {
      if (Number.isFinite(kept[k])) sub[k] = kept[k];
    });
    seconds = (Date.now() - kept.at) / 1000;
  }
  const before = sub.batt;
  const hove = hoveTo();
  meetAway(seconds); /* before the voyage, so that what came aboard is then used */
  const end = sub.away(
    seconds,
    { under: state.dive !== "Surface", depth: wantDepth(), snorkel: !!state.snort, motors: !!state.motors },
    hove ? "Stop" : state.speed,
    captainEases(WEATHER[state.weather] ? WEATHER[state.weather].sea : wx.sea, 0.6) ? EASE : 1,
    hove ? "Stop" : state.surfaceSpeed || state.speed,
  );
  if ((end.flat || end.foul) && state.dive !== "Surface") order("Surface");
  const m = state.meet;
  if (m && m.phase === "passage") {
    m.left = Math.max(0, m.left - (COW_KN * seconds) / 3600); /* she comes up and waits for us */
    if (m.left <= 0.05) {
      m.phase = "wait";
      m.t = 0;
      m.told = "";
    }
  }
  speed = revs = orderSpeed();
  if (seconds < 120) return;
  const pc = (v) => Math.round(v * 100) + "%";
  log(
    "Back after " +
      span(seconds / 3600) +
      ". Fuel " +
      Math.floor(sub.fuel * 100) +
      "%. Food " +
      foodPct() +
      "%. Water " +
      waterPct() +
      "%. Battery " +
      (pc(before) === pc(sub.batt) ? "still " + pc(sub.batt) : pc(before) + " to " + pc(sub.batt)) +
      ".",
  );
  if (sub.o2 < 20.5 || sub.co2 > 0.3 || storesLeft() < 100)
    log(
      "Air on return: oxygen " +
        sub.o2.toFixed(1) +
        "%, CO\u2082 " +
        sub.co2.toFixed(sub.co2 < 0.1 ? 2 : 1) +
        "%, stores " +
        storesLeft() +
        "%.",
    );
  if (end.flat) log("The battery ran flat while you were away, so she came up to recharge.");
  if (end.foul) log("The air turned foul while you were away, so she came up to breathe.");
  if (end.dry) log("The fuel ran out while you were away.");
  if (end.reserve) {
    state.motors = false;
    save();
    log("She ran on the motors until the battery was down to a tenth, then the diesels took over.");
  }
}
function stepDive(dt) {
  const now = Date.now(),
    gap = Math.max(0, (now - state.at) / 1000);
  if (gap > 2) catchUp(gap);
  const rate =
    state.rate in RATES && RATES[state.rate] ? RATES[state.rate] : 1 / 3600; /* batteries keep ship time */
  const head = tmpP.set(1.8, YT + 8.1, 0.95).applyMatrix4(boat.matrixWorld);
  const awash = sub.snort === 1 && waveHeight(head.x, head.z) > head.y;
  sub.step(
    dt,
    { under: state.dive !== "Surface", depth: wantDepth(), snorkel: !!state.snort, motors: !!state.motors },
    revs,
    gap > 2 ? 0 : gap * rate,
    awash,
    tell,
  );
  stepMeet(dt, gap > 2 ? 0 : gap * rate);
  state.batt = sub.batt;
  state.at = now;
  Object.keys(AIR).forEach((k) => {
    state[k] = sub[k];
  });
  const shade = Math.exp(
    -Math.max(0, sub.d - 12) / 26,
  ); /* direct sunlight scatters away, leaving a soft glow from above */
  sun.intensity *= shade;
  fill.intensity *= shade;
  amb.intensity += (1 - shade) * 0.8 * Math.PI;
  sinkY = DRAFT - sub.d;
  topside = 1 - smooth(8, 11.5, sub.d);
  const deep = smooth(17, 24, sub.d),
    away = sub.below >= 1 && sub.d > 9;
  const slide = (g, y, r) => {
    g.position.y += clamp(y - g.position.y, -r * dt, r * dt);
  };
  /* periscopes are for seeing from just under the sea: housed on the surface, where the watch has its own
     eyes, and housed again deeper down */
  const looking =
    sub.below >= 1 &&
    ((state.dive === "Periscope depth" && sub.d > 9 && !deep) ||
      (state.dive !== "Set depth" && Math.abs(sub.d - PERISCOPE) < 1.2));
  /* the Periscope view raises the one it looks through */
  /* at periscope depth each is worked up and down with the sea, to show no more of itself than it must */
  const ride = (g, x, top, clear, lo, hi) => {
    const head = tmpP.set(x, YT + top + g.position.y, 0).applyMatrix4(boat.matrixWorld);
    return clamp(g.position.y + waveHeight(head.x, head.z) + clear - head.y, lo, hi);
  };
  const eye = looking
    ? ride(hoist.attack, 3.55, 8.1, 0.5, -2.5, 1.2)
    : cam.shot === "Periscope" && scopeUp()
      ? 0
      : -5.1;
  slide(hoist.attack, eye, looking ? 2.2 : 1.1);
  slide(hoist.night, looking ? ride(hoist.night, 1.89, 7.32, 0.8, -1.5, 1.8) : -4.4, looking ? 2.2 : 1.1);
  /* up when ordered, on the surface or at periscope depth; otherwise housed */
  const breathing = state.snort && (sub.d < 8 || Math.abs(sub.d - PERISCOPE) < 1.6);
  slide(hoist.snorkel, sub.snort > 0 || breathing ? 2 : -3.4, 0.8);
  slide(hoist.aerials, away ? -2.4 : 0, 0.8);
  /* radians a second: extra urgency at full, held below the rate where three blades would seem to turn
     backwards on screen */
  const spin = Math.min(30, revs * 1.25 * (1 + 0.6 * clamp((revs - 10) / 4, 0, 1)) * (1 + rough.race * 0.9));
  rig.screws.forEach((s, i) => {
    s.rotation.x += (i ? 1 : -1) * dt * spin;
  });
  rig.cav.step(dt, engineOrder(), revs, sub.d, rig.screws[1].rotation.x, camUnder || LENS.split);
  rig.planes.forEach((p) => {
    const out = clamp((sub.below - 0.6) * 2.5, 0, 1);
    p.g.visible = out > 0.02;
    p.g.scale.z = 0.45 + 0.55 * out;
    p.f.rotation.z = -sub.planes * 0.45 * -1;
  });
  /* the stern planes work against the bow ones, to tip her nose up or down */
  rig.tail.forEach((t) => (t.rotation.z = -sub.planes * 0.3));

  /* air leaving the tanks: plumes along the casing while awash, streams of bubbles below */
  const airy = (sub.flooding && sub.tanks < 1 ? 1 : 0) + (sub.blowing ? 0.8 : 0);
  if (airy) {
    let n = airy * 230 * dt + Math.random();
    while (n >= 1) {
      n--;
      const s = Math.random() < 0.5 ? -1 : 1,
        x = [-24, -13, -1, 12, 25][Math.floor(rand(0, 5))] + rand(-2.4, 2.4),
        up = sub.flooding;
      tmpP
        .set(x, up ? deckY(x) + 0.1 : -4.5, s * (up ? deckHalf(x) * 0.9 : hullHalf(x) * 0.75))
        .applyMatrix4(boat.matrixWorld);
      const wet = tmpP.y < waveHeight(tmpP.x, tmpP.z);
      if (wet)
        sea3.bubble(tmpP, -speed * 0.2 + rand(-0.6, 0.6), rand(0.6, 2.2), s * rand(0.1, 0.9), rand(3, 9));
      else if (Math.random() < 0.45) {
        mist.emit(tmpP, tmpV.set(-speed * 0.2, rand(3, 7.5), s * rand(0.2, 1.4)), rand(0.8, 1.8), 0.9);
        if (Math.random() < 0.5) droplets.emit(tmpP, tmpV, rand(0.4, 1), 0.8);
      }
    }
  }
  if (sub.snort === 1 && speed >= 0 && Math.random() < dt * 7) {
    tmpP.set(1.2, YT + 7.6, 0.95).applyMatrix4(boat.matrixWorld);
    tmpP.y = Math.max(tmpP.y, waveHeight(tmpP.x, tmpP.z) + 0.3);
    smoke.emit(tmpP, tmpV.set(-speed * 0.4, rand(0.3, 0.9), rand(-0.3, 0.3) + wx.wind), rand(2, 4));
  }
  creakAt -= dt;
  if (creakAt < 0) {
    creakAt = rand(14, 40);
    if (sub.d > 85) {
      diveNoise("creak");
      if (Math.random() < 0.35) log("The hull creaks, taking the weight of the sea.");
    }
  }
}
