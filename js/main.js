"use strict";
/* ---------- loop ---------- */
let last = performance.now(),
  heading = 247,
  readAge = 1,
  raf = 0;
speed = revs = orderSpeed();
boat.position.y = sinkY;
boat.updateMatrixWorld();
const ride = { p: [0, 0, 0], v: [0, 0, 0] };
const tmpP = V3(0, 0, 0),
  tmpV = V3(0, 0, 0);
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  T += dt;
  const tgt = target(),
    k = 1 - Math.exp(-dt / 3.5);
  for (const key in wx) wx[key] += (tgt[key] - wx[key]) * k;
  {
    const o = orderSpeed();
    revs += (o - revs) * (1 - Math.exp(-dt / (sub.d > 9 ? 9 : 4)));
  }
  stepRough(dt);
  speed = revs * (1 - rough.loss) * (1 + surge());
  const before = state.hour;
  state.hour = state.rate === "My clock" ? nowHour() : (state.hour + dt * RATES[state.rate]) % 24;
  if (state.rate === "My clock") state.date = today();
  else if (before - state.hour > 12) state.date = nextDay(state.date); /* past midnight */
  const passed = (h) => before < h && state.hour >= h && state.hour - before < 0.5;
  if (passed(daylight.rise)) log("Sunrise. The night watch goes below.");
  if (passed(daylight.set)) log("Sun going down. Lamps lit.");
  dist += speed * 0.514 * dt;
  /* Seen from below, ripples streaming past at her true speed churn the sky behind them and look far too quick.
     So while the camera is submerged the surface runs slower, both the waves and her way past them. */
  const ease = 1 - Math.exp(-dt / 1.2);
  seaRate += ((camUnder ? UNDER_RATE : 1) - seaRate) * ease;
  seaT += dt * seaRate;
  seaWay += ((camUnder ? UNDER_WAY : 1) - seaWay) * ease;
  seaRun += speed * 0.514 * dt * seaWay;
  stepWaves(dt);
  stepSea(dt);
  updateSky();
  bolt.step(dt);

  U.uTime.value = T % LOOP;
  U.uCloud.value = wx.cloud;
  U.uOver.value = wx.over;
  U.uFog.value = wx.fog;
  U.uSea.value = wx.sea;
  U.uDist.value = seaRun % TILE;
  U.uRun.value = dist % TILE;
  U.uSpeed.value = speed;
  U.uRain.value = wx.rain;
  scene.fog.density = wx.fog * 0.8;

  /* a big sea every so often once it is rough enough */
  const big = wx.sea > 0.95 ? lerp(1.5, 4.4, smooth(0.95, 2.1, wx.sea)) : 0;
  breaker.wait -= dt;
  if ((big && breaker.wait <= 0 && breaker.x < -125) || (big && breaker.wait <= 0 && breaker.x === 999)) {
    breaker.x = 95;
    breaker.peak = big * rand(0.8, 1.12);
    breaker.seed = rand(0, 9);
    breaker.wait = lerp(30, 11, smooth(0.95, 2.1, wx.sea)) * rand(0.8, 1.3);
  }
  if (breaker.x < 999 && breaker.x >= -125) {
    breaker.x -= dt * (10 * seaRate + speed * 0.514 * seaWay);
    breaker.amp = breaker.peak * smooth(-125, -70, breaker.x) * (1 - smooth(55, 95, breaker.x));
    if (breaker.x < 36 && breaker.x > 26 && breaker.peak > 1.9 && T - breaker.told > 30) {
      breaker.told = T;
      log("Green water over the bow!");
    }
  } else breaker.amp = 0;
  U.uBreak.value.set(breaker.x, breaker.amp, breaker.seed);

  /* buoyancy: she is heavy, so she lags the sea and lets the crests come aboard */
  const sea = (x, z) => waveHeight(x, z) - breakH(x, z) * 0.86;
  const bow = sea(25, 0),
    mid = sea(0, 0),
    stern = sea(-25, 0);
  const port = sea(0, -6),
    stbd = sea(0, 6);
  const goal = [
    ((bow + mid * 2 + stern) / 4) * 0.6,
    ((bow - stern) / 50) * 0.55,
    ((port - stbd) / 12) * 0.35 + Math.sin(T * 0.62) * 0.018 * (0.5 + wx.sea),
  ];
  goal.forEach((g, i) => {
    ride.v[i] += ((g - ride.p[i]) * [3, 2.4, 3.5][i] - ride.v[i] * [2.2, 1.9, 2.1][i]) * dt;
    ride.p[i] += ride.v[i] * dt;
  });
  stepDive(dt);
  const feel = Math.exp(-Math.max(0, sub.d - DRAFT) / 6); /* wave motion dies away with depth */
  boat.position.y = sinkY - sunk() + ride.p[0] * feel; /* the depth on the dial is the depth drawn */
  boat.rotation.z = ride.p[1] * feel + sub.pitch;
  boat.rotation.x = ride.p[2] * feel;
  boat.updateMatrixWorld();
  /* a depth gauge reads the water standing over her, which changes as she and the sea rise and fall */
  depthGauge.swell((waveHeight(0, 0) - ride.p[0]) * feel);
  sun.target.position.y = boat.position.y;
  sun.target.updateMatrixWorld();
  sun.position.y += boat.position.y;
  U.uTop.value = topside;
  const awash = sub.d < 11;
  deck.sheet.visible = awash;
  const hit = awash ? deck.step(dt) : 0;
  if (hit > 0.15) crash(hit);

  /* crew and lamps: the watch breathes, sweeps the horizon and glances about */
  const calm =
    wx.sea < 0.9 && wx.rain < 0.2 && speed < 11 && sub.phase === "surfaced" && state.dive === "Surface";
  crew.concat(idlers, hands).forEach((c) => {
    c.up.rotation.y = Math.sin(T * 0.13 + c.seed * 3) * c.sweep;
    c.up.position.y = Math.sin(T * 1.5 + c.seed) * 0.005;
    c.head.rotation.y = c.offset + Math.sin(T * 0.23 + c.seed) * Math.sin(T * 0.071 + c.seed * 2) * c.look;
  });
  moveCrew(dt, wx.sea < 0.9 && wx.rain < 0.2 && wx.snow < 0.2 && speed < 11 && !tooHot());
  const dark = Math.max(U.uNight.value, wx.fog > 0.005 ? 0.6 : 0, (1 - dayness) * 0.9);
  const lit = dark * (sub.below > 0.3 ? 0 : 1); /* lamps out before diving */
  const haze = clamp(wx.fog * 70 + wx.rain * 0.6 + wx.snow * 0.5, 0, 1),
    hdr = U.uHDR.value; /* wet air spreads the light */
  lamps.forEach((l) => {
    const breathe = 1 + 0.035 * Math.sin(T * 7.3 + l.seed) * Math.sin(T * 2.9 + l.seed * 2);
    const halo = l.size * (3.8 + 3 * haze) * breathe,
      core = l.size * 0.3 * breathe;
    l.halo.visible = l.core.visible = lit > 0.05;
    l.halo.scale.set(halo, halo, 1);
    l.core.scale.set(core, core, 1);
    l.halo.material.opacity = lit * (0.85 - 0.2 * haze);
    l.core.material.opacity = lit;
    l.halo.material.color.copy(l.tint).multiplyScalar(hdr ? 1.5 : 1);
    l.core.material.color.copy(l.hot).multiplyScalar(hdr ? 2 : 1);
    l.bulb.material.color
      .copy(l.tint)
      .multiplyScalar(0.22 + lit * (hdr ? 2.2 : 0.78)); /* dull glass when off */
  });
  deckLight.intensity = lit * 1.3 * Math.PI * 0.6;

  /* spray torn off the bow wave and the churn astern */
  const u = clamp(speed / 14, 0, 1) * topside,
    flow = -speed * 0.514;
  let n = u * u * (520 + wx.sea * 260) * dt + Math.random();
  while (n >= 1) {
    n--;
    const s = Math.random() < 0.5 ? -1 : 1,
      x = 38.3 - Math.pow(Math.random(), 1.6) * 11,
      z = s * (hullHalf(x) * 0.92 + rand(0.1, 0.9));
    tmpP.set(x, waveHeight(x, z) + rand(0, 0.5) * u, z);
    tmpV.set(flow * rand(0.1, 0.5), rand(0.5, 1.5 + u * 3.6 + wx.sea), s * rand(0.3, 1 + u * 2.6));
    droplets.emit(tmpP, tmpV, rand(0.35, 1.2));
    if (Math.random() < 0.09) sheets.emit(tmpP, tmpV.multiplyScalar(0.7), rand(0.3, 0.75), 0.55);
    if (Math.random() < 0.02) mist.emit(tmpP, tmpV.multiplyScalar(0.6), rand(0.6, 1.5), 0.7);
  }
  n = u * u * 160 * dt + Math.random();
  while (n >= 1) {
    n--;
    const x = rand(-44, -35),
      z = rand(-3, 3);
    tmpP.set(x, waveHeight(x, z) + 0.1, z);
    droplets.emit(
      tmpP,
      tmpV.set(flow * rand(0.4, 0.9), rand(0.4, 1.4 + u * 1.6), rand(-1.4, 1.4)),
      rand(0.2, 0.8),
    );
    if (Math.random() < 0.06) sheets.emit(tmpP, tmpV.multiplyScalar(0.6), rand(0.3, 0.7), 0.6);
  }
  if (sub.engine === "diesel" && (speed > 0.5 || sub.batt < 0.995) && Math.random() < dt * (4 + speed)) {
    tmpP.set(-20, 1.5, hullHalf(-20) * 0.6 * (Math.random() < 0.5 ? -1 : 1));
    smoke.emit(tmpP, tmpV.set(-speed * 0.45, rand(0.4, 1.2), rand(-0.4, 0.4) + wx.wind), rand(2, 4));
  }
  smoke.step(dt, -0.1);
  smoke.m.color.copy(U.uHorizon.value).multiplyScalar(0.75);
  stepWind(dt);
  stepSnow(dt);
  iceField.step(dt, flow);
  /* it takes about a minute of snow to whiten her and longer to clear; a dive washes it all away */
  const lies = clamp(wx.snow * 1.3, 0, 1) * (1 - 0.6 * smooth(0.9, 1.9, wx.sea));
  if (sub.d > 9) uSnow.value = 0;
  else uSnow.value += (lies - uSnow.value) * (1 - Math.exp(-dt / (lies > uSnow.value ? 35 : 90)));
  rain.visible = wx.rain > 0.03;
  if (rain.visible) {
    rain.material.opacity = 0.34 * wx.rain;
    /* the wind, less her own way through it; each streak leans along the way its drop is going */
    const vx = airWind.x - speed * 0.514,
      vz = airWind.z,
      lean = 1.1 / 28;
    for (let i = 0; i < RN; i++) {
      const d = drops[i];
      d.y -= 28 * dt;
      d.x += vx * dt;
      d.z += vz * dt;
      if (d.y < 0) {
        d.y += 35;
        d.x = rand(-45, 45);
        d.z = rand(-45, 45);
      }
      if (Math.abs(d.x) > 45) d.x -= Math.sign(d.x) * 90;
      if (Math.abs(d.z) > 45) d.z -= Math.sign(d.z) * 90;
      const X = camera.position.x + d.x,
        Z = camera.position.z + d.z;
      rainPos.set([X, d.y, Z, X - vx * lean, d.y + 1.1, Z - vz * lean], i * 6);
    }
    rainGeo.attributes.position.needsUpdate = true;
  }

  /* gulls by day: bursts of wingbeats between long glides */
  gulls.forEach((b, i) => {
    b.g.visible = dayness > 0.45 && wx.rain < 0.2 && wx.sea < 1.6 && i < (wx.fog > 0.005 ? 2 : 6);
    b.a += dt * b.s;
    const w = T * 7 + b.seed * 5,
      beat = smooth(-0.1, 0.5, Math.sin(T * 0.5 + b.seed * 2));
    b.g.position.set(
      Math.cos(b.a) * b.r - 6,
      b.h + Math.sin(T * 0.4 + b.seed) * 2 - Math.sin(w) * 0.07 * beat,
      Math.sin(b.a) * b.r,
    );
    b.g.rotation.set(
      0.26 + Math.sin(T * 0.3 + b.seed) * 0.08,
      -b.a - Math.PI / 2,
      Math.cos(T * 0.4 + b.seed) * 0.08,
    );
    const inner = lerp(0.14, Math.sin(w) * 0.6 + 0.06, beat),
      outer = lerp(-0.22, Math.sin(w - 1.15) * 0.5 - 0.08, beat);
    b.wings.forEach((v) => {
      v.inner.rotation.x = -v.s * inner;
      v.outer.rotation.x = -v.s * outer;
    });
  });
  perched.g.visible = dayness > 0.45 && calm && speed < 9.5;
  perched.body.rotation.y = Math.sin(T * 0.4) * 0.14;

  sealife.step(dt);
  smallLife.step(dt, -speed * 0.514);

  /* a pod of dolphins now and then */
  nextPod -= dt;
  if (nextPod < 0) {
    nextPod = rand(45, 100);
    if (wx.sea < 1.5 && sub.d < 17.5) {
      const side = Math.random() < 0.5 ? -1 : 1,
        z = side * rand(10, 19),
        x = rand(8, 22);
      pod.forEach((d, i) => {
        d.t = -POD.lead - i * 0.7;
        d.x = x - i * 4 - 18; /* they overtake, so they begin astern of where they are seen */
        d.z = z + side * i * 2.2;
      });
      log("Dolphins off the " + (side < 0 ? "port" : "starboard") + " bow.");
    }
  }
  pod.forEach((d) => {
    if (d.t === null) return;
    const was = d.t;
    d.t += dt;
    const { cycle, air, lead } = POD,
      end = cycle * 3 + air; /* the last of four leaps ends */
    if (d.t > end + lead) {
      d.t = null;
      d.g.visible = false;
      return;
    }
    d.g.visible = true;
    const here = swim(d, d.t),
      next = swim(d, d.t + 0.02),
      vx = next.x - here.x,
      vz = next.z - here.z;
    d.g.position.copy(here);
    d.g.rotation.y = Math.atan2(-vz, vx);
    d.g.rotation.z = Math.atan2(next.y - here.y, Math.hypot(vx, vz)) * 0.78;
    const u = d.t >= 0 && d.t <= end ? (d.t % cycle) / air : 2,
      arc = u < 1 ? Math.sin(u * Math.PI) : 0;
    flex(d, arc * 1.3 - 0.25, Math.sin(d.t * 11) * 0.13);
    /* spray where they break the surface, going out and coming back */
    const out = Math.asin(POD.deep / POD.rise) / Math.PI;
    for (let k = 0; k < 4; k++)
      [out, 1 - out].forEach((f) => {
        const at = k * cycle + f * air;
        if (was >= at || d.t < at) return;
        const p = swim(d, at);
        tmpP.set(p.x, waveHeight(p.x, p.z), p.z);
        for (let i = 0; i < 60; i++)
          droplets.emit(tmpP, tmpV.set(rand(-1.8, 1.8), rand(1, 4.5), rand(-1.8, 1.8)), rand(0.4, 1));
        for (let i = 0; i < 5; i++)
          sheets.emit(tmpP, tmpV.set(rand(-0.8, 0.8), rand(1, 2.8), rand(-0.8, 0.8)), rand(0.35, 0.7), 0.6);
      });
  });
  if (sub.d > 11 && sub.d < 17 && speed > 1 && Math.random() < dt * speed * 9) {
    /* spray at the foot of the masts */
    tmpP.set(sub.snort > 0.5 && Math.random() < 0.6 ? 1.9 : 3.7, 0, sub.snort > 0.5 ? 0.95 : 0);
    tmpP.y = waveHeight(tmpP.x, tmpP.z) + 0.1;
    droplets.emit(
      tmpP,
      tmpV.set(-speed * 0.1, rand(0.4, 1 + speed * 0.15), rand(-1, 1)),
      rand(0.3, 0.8),
      0.6,
    );
  }
  mastWash.step(dt);
  droplets.step(dt, -speed * 0.514);
  sheets.step(dt, -speed * 0.514);
  mist.step(dt, -speed * 0.514);
  stepGpu(dt);

  nextRemark -= dt;
  if (nextRemark < 0) {
    log(remark());
    nextRemark = rand(120, 240);
  }

  updateCamera(dt);
  sea3.step(dt, camUnder || LENS.split, -speed * 0.514);
  LENS.rain = rain.visible; /* remembered, since the underwater side hides them */
  LENS.snow = snowfall.pts.visible;
  LENS.gulls = gulls.map((b) => b.g.visible);
  setSide(camUnder);
  const wantLift =
    innerWidth < 760 && !document.body.classList.contains("bare") ? $("dock").offsetHeight * 0.45 : 0;
  if (Math.abs(wantLift - lift) > 0.5 || sized) {
    lift += (wantLift - lift) * (sized ? 1 : 1 - Math.exp(-dt * 3));
    sized = false;
    camera.setViewOffset(innerWidth, innerHeight, 0, lift, innerWidth, innerHeight);
  }
  updateSound();
  readAge += dt;
  if (readAge > 0.25) {
    readAge = 0;
    heading = (course + yaw() + 360) % 360;
    $("rHead").textContent = Math.round(heading) + "\u00b0";
    $("rSpeed").textContent = speed.toFixed(1) + " kn";
    telegraph.speed($("rSpeed").textContent);
    $("rSea").textContent = seaWord(wx.sea);
    if (document.activeElement !== $("hour")) $("hour").value = state.hour;
    if (document.activeElement !== $("date")) $("date").value = state.date;
    $("rTime").textContent =
      new Date(state.date + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" }) +
      ", " +
      clock(state.hour);
    $("rMoon").textContent = moonName(moon.phase);
    showPlant();
  }
  cine.render();
  raf = requestAnimationFrame(frame);
}
if (state.view !== "Drift") {
  cam.shot = state.view;
}
addEventListener("pagehide", save);
setInterval(save, 5000);
stepWaves();
stepSea(0);
updateSky();
log(state.dive === "Surface" ? "Surfaced. Hatch open, fresh air below." : "Submerged and quiet.");
showPlant();
if (state.weather === "Live") goLive();
else showMet();
wake();

/* ---------- rest while the window is out of focus or hidden: no drawing, waves or sound ----------
   A page inside a frame has no focus until it is first clicked, so it only counts once focus has been seen. */
let hadFocus = document.hasFocus();
function checkFocus() {
  const f = document.hasFocus();
  if (f) hadFocus = true;
  setPaused(document.hidden || (hadFocus && !f));
}
function setPaused(v) {
  if (v === paused) return;
  paused = v;
  $("paused").hidden = !v;
  if (v) {
    cancelAnimationFrame(raf);
    renderer._animation.stop(); /* three.js 0.188 keeps a frame loop of its own, which would run on */
    if (snd.ctx) snd.ctx.suspend();
    save();
    return;
  }
  last = performance.now();
  renderer._animation.start();
  if (snd.ctx && (snd.on || snd.music)) snd.ctx.resume();
  raf = requestAnimationFrame(frame);
  refreshLive();
}
document.addEventListener("visibilitychange", checkFocus);
addEventListener("blur", () => setTimeout(checkFocus, 0));
addEventListener("focus", checkFocus);
setInterval(checkFocus, 1000); /* in case the browser sends no event */
raf = requestAnimationFrame(frame);
