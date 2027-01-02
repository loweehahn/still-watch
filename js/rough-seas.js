"use strict";
/* ---------- rough weather: speed lost to the sea, and the captain's judgement ---------- */
const RACE_FROM = 0.012,
  RACE_FULL = 0.026;
const EASE = 0.7; /* revolutions kept when the captain eases */
const heavy = (sea) => smooth(0.95, 2.1, sea); /* 0 in a slight sea, 1 in a heavy swell */
function captainEases(sea, from) {
  return (
    state.captain !== false && heavy(sea) > from && (engineOrder() === "Half" || engineOrder() === "Full")
  );
}
/* from the call to the Milk Cow until parting, with everyone home, we lie stopped and the engine order is
   held: state.speed is kept and takes effect again afterwards */
function hoveTo() {
  return !!state.meet && state.meet.phase !== "leave";
}
const engineOrder = () => (hoveTo() ? "Stop" : state.speed);
function showOrder() {
  Object.keys(SPEEDS).forEach((n) => {
    const b = $("speed-" + n);
    b.setAttribute("aria-pressed", n === engineOrder());
    b.disabled = hoveTo();
    b.title = hoveTo() ? "Engines are held while we meet the Milk Cow" : "";
  });
  /* not there yet while the files before it are still loading */
  if (typeof telegraph !== "undefined") telegraph.show();
}
function orderSpeed() {
  return sub.knots(engineOrder(), rough.eased ? EASE : 1);
}
/* she never holds quite the same speed: waves check and release her on the surface, less and less as she goes
   down, where only a slow drift from currents and trim is left. The rates are whole turns in the 10000 s clock,
   so nothing jumps when it wraps. */
function surge() {
  const w = (turns, phase) => Math.sin((T * turns * TAU) / 10000 + phase);
  const felt = Math.exp(-Math.max(0, sub.d - DRAFT) / 12);
  const waves = w(1321, 0) * 0.6 + w(2083, 1.7) * 0.4,
    drift = w(271, 0.6) * 0.6 + w(113, 2) * 0.4;
  return waves * felt * (0.03 + 0.025 * Math.min(wx.sea, 1) + 0.07 * heavy(wx.sea)) + drift * 0.035;
}
/* her head wanders in the same way, in degrees: waves shove it about and the helmsman brings it back */
function yaw() {
  const w = (turns, phase) => Math.sin((T * turns * TAU) / 10000 + phase);
  const felt = Math.exp(-Math.max(0, sub.d - DRAFT) / 12);
  const waves = w(1103, 0.9) * 0.6 + w(1747, 2.8) * 0.4,
    drift = w(79, 0) * 0.7 + w(191, 4.1) * 0.3;
  return waves * felt * (2.5 + 1.5 * Math.min(wx.sea, 1) + 5 * heavy(wx.sea)) + drift * 3;
}
/* nor does she sit at exactly one depth: in metres, again more when the sea can still reach her */
function heave() {
  const w = (turns, phase) => Math.sin((T * turns * TAU) / 10000 + phase);
  const felt = Math.exp(-Math.max(0, sub.d - DRAFT) / 12);
  const waves = w(1237, 2.2) * 0.6 + w(1931, 0.4) * 0.4,
    drift = w(149, 1.1) * 0.6 + w(331, 3.3) * 0.4;
  return waves * felt * (0.3 + 0.5 * Math.min(wx.sea, 1) + 1.5 * heavy(wx.sea)) + drift * 0.6;
}
/* what of that shows: nothing on the surface, where the waves' own lift does the work */
const sunk = () => heave() * smooth(7.2, 9, sub.d);
function stepRough(dt) {
  const h = heavy(wx.sea),
    up = sub.d < 8 && sub.below < 0.05;
  const felt = Math.exp(-Math.max(0, sub.d - DRAFT) / 12); /* the sea lets go of her as she goes down */
  const ease = sub.d < 8 && captainEases(wx.sea, rough.eased ? 0.45 : 0.6);
  if (ease !== rough.eased) {
    rough.eased = ease;
    if (ease) log("Captain eases the engines to spare the boat and the watch. It is calmer below.");
    else if (h <= 0.45) log("The sea is going down. Back to the ordered revolutions.");
  }
  /* a crest met head on checks her way for a moment */
  const meets = smooth(46, 32, breaker.x) * smooth(12, 26, breaker.x) * smooth(1.6, 3.2, breaker.amp);
  rough.loss = felt * (0.2 * h + 0.1 * meets);
  /* stern high with the bow buried: the screws draw air and race */
  const lifted = up ? smooth(RACE_FROM, RACE_FULL, -ride.p[1]) * h : 0;
  rough.race += (lifted - rough.race) * (1 - Math.exp(-dt / 0.35));
  if (rough.race > 0.5 && T - rough.lastRace > 60) {
    rough.lastRace = T;
    log("Stern up, screws racing.");
  }
  if (rough.race > 0.25) {
    tmpP.set(-33, 0, rand(-2.5, 2.5)).applyMatrix4(boat.matrixWorld);
    tmpP.y = waveHeight(tmpP.x, tmpP.z) + 0.1;
    if (Math.random() < rough.race * dt * 30)
      mist.emit(tmpP, tmpV.set(-rand(0.5, 3), rand(1, 3.5), rand(-1.5, 1.5)), rand(0.6, 1.4));
  }
  /* the watch duck behind the coaming as a big one comes aboard, and the hatch is shut against it */
  const over = up
    ? smooth(30, 14, breaker.x) * smooth(-18, -4, breaker.x) * smooth(1.6, 2.8, breaker.amp)
    : 0;
  rough.brace += (over - rough.brace) * (1 - Math.exp(-dt / 0.25));
  if (
    up &&
    state.captain !== false &&
    breaker.amp > 3.9 &&
    breaker.x < 34 &&
    breaker.x > 20 &&
    T - rough.lastShut > 90
  ) {
    rough.lastShut = T;
    rough.shut = 5;
    log("Sea coming over the bridge. Hatch shut until it passes.");
  }
  rough.shut = Math.max(0, rough.shut - dt);
  rough.lid += ((rough.shut > 0 && up ? 1 : 0) - rough.lid) * (1 - Math.exp(-dt / 0.3));
}

group("dives", ["Surface", "Periscope depth", "Set depth"], "dive", () => diveOrdered());
function order(n) {
  $("dive-" + n.replace(/\s/g, "-")).click();
}
let lastDive = state.dive;
function setOrder(name) {
  state.speed = name;
  showOrder();
}
function diveOrdered() {
  if (state.dive === "Surface" && sub.short()) {
    log("Not enough compressed air to surface. Go to periscope depth and raise the snorkel.");
    order(lastDive === "Surface" ? "Periscope depth" : lastDive);
    return;
  }
  if (state.dive !== "Periscope depth" && cam.mode === "free") cam.pitch = Math.min(cam.pitch, DIVE_PITCH);
  if (state.dive !== "Surface" && sub.batt < 0.05 && sub.d < 8) {
    log("Not enough battery to dive. Let the diesels charge first.");
    order("Surface");
    return;
  }
  /* diving uses no compressed air, so asking for enough to surface before she goes down means she can always come up */
  if (state.dive !== "Surface" && lastDive === "Surface" && sub.tanks < 1 && sub.air < BLOW_NEED) {
    log("Not enough compressed air to dive. Let the compressors charge to " + BLOW_NEED * 100 + "% first.");
    order("Surface");
    return;
  }
  if (state.dive !== "Surface" && (sub.co2 >= 3 || sub.o2 <= 17) && sub.d < 8) {
    log("Air the boat out first. A few minutes with the hatch open will do.");
    order("Surface");
    return;
  }
  if (state.dive !== "Periscope depth") state.snort = false;
  /* she goes under at slow ahead to spare the battery, and her surface order comes back when she does */
  if (state.dive !== "Surface" && lastDive === "Surface") {
    state.surfaceSpeed = state.speed;
    if (state.speed !== "Slow" && !hoveTo()) log("Motors to slow ahead to spare the battery.");
    setOrder("Slow");
  } else if (state.dive === "Surface" && lastDive !== "Surface" && state.surfaceSpeed) {
    if (state.speed !== state.surfaceSpeed && !hoveTo())
      log("Surface engine order restored: " + state.surfaceSpeed + ".");
    setOrder(state.surfaceSpeed);
    state.surfaceSpeed = "";
  }
  if (state.dive === "Set depth" && sub.d > 9) log("New depth, " + state.depth + " metres.");
  if (state.dive === "Periscope depth" && sub.d > 18) log("Periscope depth.");
  if (state.dive === "Surface" && sub.d > 9) log("Stand by to surface.");
  lastDive = state.dive;
  save();
  showPlant();
}
/* diesels or motors: a choice only on the surface, and kept through a dive */
function driveOrder(motors) {
  if (!!state.motors === motors) return;
  state.motors = motors;
  save();
  log(motors ? "Diesels stopped. Running on the electric motors." : "Diesels started.");
  showPlant();
}
$("bDiesel").onclick = () => driveOrder(false);
$("bMotors").onclick = () => driveOrder(true);
function showDrive() {
  const up = state.dive === "Surface",
    dry = sub.fuel <= 0,
    motors = up ? !!state.motors || dry : sub.engine === "electric",
    low = sub.batt <= MOTOR_RESERVE;
  [
    ["bDiesel", !motors, dry, "Bunkers empty", "Diesels: charge the battery and run the still"],
    ["bMotors", motors, low, "Needs more than 10% battery", "Electric motors: quiet, but drains the battery"],
  ].forEach(([id, pressed, none, why, what]) => {
    const b = $(id);
    b.setAttribute("aria-pressed", pressed);
    b.disabled = !up || (none && !pressed);
    b.title = !up ? "A choice on the surface only" : none ? why : what;
  });
  if (typeof telegraph !== "undefined") telegraph.show();
}
$("bSnort").onclick = () => {
  state.snort = !state.snort;
  save();
  if (sub.d < 8 && state.dive === "Surface")
    log(state.snort ? "Snorkel raised. The diesels carry on through the open hatch." : "Snorkel lowered.");
  else if (state.snort && sub.snort < 1)
    log(
      sub.tanks >= 1 && Math.abs(sub.d - PERISCOPE) < 1.6
        ? "Raise the snorkel."
        : "Snorkel to go up as soon as she reaches periscope depth.",
    );
  showPlant();
};
/* one rounding for the panel and the log, so they never disagree */
const foodPct = () => Math.floor(sub.food * 100 + 0.001);
const waterPct = () => Math.floor(sub.water * 100 + 0.001);
const storesLeft = () => Math.floor(Math.min(sub.lime, sub.oxy) * 100 + 0.001);
const span = (h) =>
  h >= 48
    ? Math.round(h / 24) + " days"
    : h >= 1.75
      ? Math.round(h) + " h"
      : h >= 1 / 30
        ? Math.round(h * 60) + " min"
        : "under 2 min";
/* One to four small arrows after a figure, up or down as it is changing: the more, the faster. Each row is
   the element, its name, the reading, and the rates per hour of ship time at which one, two, three and four
   arrows begin. */
const TRENDS = [
  ["rBatt", "Battery", () => sub.batt, [0.001, 0.006, 0.04, 0.3]],
  ["rO2", "Oxygen", () => sub.o2, [0.02, 0.2, 1, 4]],
  ["rCO2", "Carbon dioxide", () => sub.co2, [0.02, 0.2, 1, 4]],
  ["rAir", "Compressed air", () => sub.air, [0.01, 0.1, 0.5, 2]],
  ["rWater", "Water", () => sub.water, [0.0002, 0.001, 0.01, 0.1]],
  ["rFuel", "Fuel", () => sub.fuel, [0.00001, 0.00024, 0.0006, 0.0014]],
  ["rFood", "Food", () => sub.food, [0.0001, 0.001, 0.01, 0.1]],
  ["rStores", "Air stores", () => Math.min(sub.lime, sub.oxy), [0.0005, 0.005, 0.02, 0.1]],
].map(([id, name, read, steps]) => ({ id, name, read, steps, was: null, at: 0, n: 0, up: false }));
function trends() {
  TRENDS.forEach((t) => {
    const v = t.read(),
      hours = sub.hours - t.at;
    if (t.was === null || hours > 0) {
      const rate = t.was === null ? 0 : (v - t.was) / hours;
      t.n = t.steps.filter((from) => Math.abs(rate) >= from).length;
      t.up = rate > 0;
      t.was = v;
      t.at = sub.hours;
    }
    if (!t.n) return;
    const mark = document.createElement("i");
    /* green for getting better, red for getting worse: only carbon dioxide is better for falling */
    mark.className = "trend " + (t.up === (t.id !== "rCO2") ? "better" : "worse");
    mark.textContent = Array(t.n)
      .fill(t.up ? "\u25b2" : "\u25bc")
      .join("\n");
    const words =
      t.name +
      (t.up ? " going up " : " going down ") +
      ["slowly", "steadily", "quickly", "very fast"][t.n - 1];
    if (t.id === "rAir") mark.title = words; /* the one reading with no hover box of ours */
    mark.setAttribute("role", "img");
    mark.setAttribute("aria-label", words);
    $(t.id).append(mark);
  });
}
/* Our own hover box: the browser's waits as long as it likes, and never appears over text that keeps changing */
const hoverTip = (() => {
  const tip = document.createElement("div");
  tip.id = "tip";
  tip.hidden = true;
  document.body.append(tip);
  let over = null,
    timer = 0;
  function show() {
    const r = over.getBoundingClientRect();
    tip.textContent = over.dataset.tip;
    tip.hidden = false;
    tip.style.left = clamp(r.x, 8, innerWidth - tip.offsetWidth - 8) + "px";
    tip.style.top = r.bottom + 6 + "px";
  }
  function hide() {
    clearTimeout(timer);
    over = null;
    tip.hidden = true;
  }
  addEventListener("blur", hide);
  return {
    watch(box) {
      box.onpointerenter = () => {
        over = box;
        timer = setTimeout(show, 500);
      };
      box.onpointerleave = box.onpointercancel = hide;
    },
    refresh(box) {
      if (box === over && !tip.hidden) show();
    },
  };
})();
/* hours until the battery is full: a steady rate to 80%, then slowing as the cells fill */
const fullIn = () =>
  sub.batt < 0.8
    ? (0.8 - sub.batt) * 4.2 + 1.55
    : (4.2 * Math.log(Math.max(1, (1 - (sub.batt - 0.8) * 3.75) / 0.27))) / 3.75;
/* Hover text on the stores: how long each would last from here, at the diving model's own rates */
function timeLeft() {
  const about = (h) => (h < 1 / 30 ? "under 2 min" : "about " + span(h)),
    order = engineOrder(),
    ahead = order === "Stop" ? "with engines stopped" : "at " + order.toLowerCase() + " ahead",
    diesels = sub.engine !== "electric" && !sub.valve,
    say = (id, text) => {
      const box = $(id).parentElement;
      if (box.dataset.tip === text) return;
      if (!box.dataset.tip) hoverTip.watch(box);
      box.dataset.tip = text;
      box.setAttribute("aria-description", text);
      hoverTip.refresh(box);
    };
  say(
    "rBatt",
    sub.batt <= 0
      ? "Battery flat."
      : sub.motors
        ? "On the motors: diesels take over at 10% in " +
          about((sub.batt - MOTOR_RESERVE) / drainAt(sub.load(revs))) +
          " at this speed."
        : sub.engine === "electric"
          ? "Flat in " +
            about(sub.batt / drainAt(sub.load(revs))) +
            " at this speed" +
            (speed > 0.3
              ? ", or " + Math.round((sub.batt / drainAt(sub.load(revs))) * speed * KM * 0.1) * 10 + " km"
              : "") +
            ", using " +
            (drainAt(sub.load(revs)) * 100).toFixed(drainAt(sub.load(revs)) < 0.02 ? 1 : 0) +
            "% an hour."
          : diesels && sub.batt <= 0.995 && chargeAt(sub.batt, revs, sub.engine)
            ? "Charging, full in about " + span(fullIn()) + "."
            : "Not draining now. Submerged " +
              ahead +
              ", lasts " +
              about(sub.batt / drainAt(RUN.electric[order])) +
              ".",
  );
  /* the two gases: what is left before the limit that forces her up, plus the hours the stores can hold it off */
  const gas = (id, limit, hours) =>
    say(
      id,
      hours <= 0
        ? "At the critical level (" + limit + ") now."
        : (sub.airing ? "Fresh air coming in. Shut down from now, critical (" : "Critical (") +
            limit +
            ") in " +
            about(hours) +
            ".",
    );
  gas("rO2", "16%", (sub.o2 - 16) / O2_FALL + sub.oxy * STORES);
  gas("rCO2", "4%", (4 - sub.co2) / CO2_RISE + sub.lime * STORES);
  const drain = DRINK - (diesels && sub.fuel > 0 ? STILL : 0);
  say(
    "rWater",
    sub.water <= 0
      ? "Water tanks dry."
      : "Dry in " +
          about((sub.water * WATER_L) / drain) +
          (drain < DRINK ? " with the still running." : ". The still runs only on the diesels."),
  );
  const kn = diesels ? revs * (sub.engine === "snorkel" ? 1.3 : 1) : RUN.diesel[order],
    oil = (sub.fuel * FUEL_T * 1000) / (oilAt(kn) + HOTEL * CHARGE_T * 1000 + STILL_OIL);
  say(
    "rFuel",
    sub.fuel <= 0
      ? "Bunkers empty."
      : diesels
        ? "Empty in " + about(oil) + " at this speed, not counting battery charging."
        : "No oil burnt on batteries. On diesels " + ahead + ", lasts " + about(oil) + ".",
  );
  say("rFood", sub.food <= 0 ? "Larder empty." : "Larder empty in " + about(sub.food * FOOD_DAYS * 24) + ".");
  /* lime starts once carbon dioxide reaches 1%, the bottles once oxygen is down to 19% */
  const stores = Math.max(
    0,
    Math.min((1 - sub.co2) / CO2_RISE + sub.lime * STORES, (sub.o2 - 19) / O2_FALL + sub.oxy * STORES),
  );
  say(
    "rStores",
    Math.min(sub.lime, sub.oxy) <= 0
      ? "Air stores spent. The Milk Cow brings more."
      : (sub.airing ? "Not used while fresh air comes in. Shut down from now, spent in " : "Spent in ") +
          about(stores) +
          ".",
  );
}
function showPlant() {
  const pct = sub.batt * 100,
    atPD = state.dive === "Periscope depth" && sub.tanks >= 1 && Math.abs(sub.d - PERISCOPE) < 1.6;
  $("rDepth").textContent = sub.d < 7.2 ? "Surface" : (sub.d + sunk()).toFixed(1) + " m";
  $("rBatt").textContent = (pct < 10 ? pct.toFixed(1) : Math.round(pct)) + "%";
  $("rBatt").style.color = sub.batt < 0.2 ? "#ff9b7a" : "";
  depthGauge.show(sub.d + sunk());
  $("rO2").textContent = sub.o2.toFixed(1) + "%";
  $("rO2").style.color = sub.o2 < 18 ? "#ff9b7a" : "";
  $("rCO2").textContent = sub.co2.toFixed(sub.co2 < 0.1 ? 2 : 1) + "%";
  $("rCO2").style.color = sub.co2 >= 2 ? "#ff9b7a" : "";
  $("rAir").textContent = Math.floor(sub.air * 100 + 0.001) + "%";
  $("rAir").style.color = sub.air < BLOW_NEED ? "#ff9b7a" : "";
  const stuck = sub.short(),
    up2 = $("dive-Surface");
  up2.setAttribute("aria-disabled", stuck);
  up2.title = stuck ? "Needs " + BLOW_NEED * 100 + "% compressed air: snorkel at periscope depth" : "";
  const low = state.dive === "Surface" && sub.tanks < 1 && sub.air < BLOW_NEED;
  ["dive-Periscope-depth", "dive-Set-depth"].forEach((id) => {
    const b = $(id);
    b.setAttribute("aria-disabled", low);
    b.title = low ? "Needs " + BLOW_NEED * 100 + "% compressed air" : "";
  });
  /* raised or lowered on the surface, and ordered on the way down; no use deeper than periscope depth */
  $("bSnort").disabled = state.dive === "Set depth" && !state.snort;
  $("bSnort").title =
    state.dive === "Set depth"
      ? "Only on the surface or at periscope depth"
      : state.snort
        ? "Lower the snorkel"
        : "Raise the snorkel";
  $("bSnort").setAttribute("aria-pressed", !!state.snort);
  const up = chargeAt(sub.batt, revs, sub.engine);
  let t;
  if (sub.engine === "electric") {
    t =
      "On batteries, " +
      (revs < 0.3 ? "motors stopped" : revs < 6.2 ? "creeping motors" : "main motors") +
      ".";
  } else if (sub.valve) t = "Snorkel valve shut by a wave. Diesels breathing the boat's own air.";
  else {
    /* while she is charging, the time to full is left to the battery's hover text */
    t =
      sub.batt <= 0.995 && up
        ? ""
        : (sub.engine === "snorkel" ? "Diesels on the snorkel: " : "Diesels: ") +
          (sub.batt > 0.995 ? "batteries full." : "all power to the screws, no charging at this speed.");
  }
  if (sub.air < 1 && sub.airing) t += " Compressors charging the air flasks.";
  else if (sub.short()) t += " Too little compressed air to surface: snorkel to recharge.";
  if (rough.eased) t = "Captain has eased the engines for the sea. " + t;
  else if (sub.d < 8 && rough.loss > 0.04)
    t = "Rough sea is costing about " + Math.round(rough.loss * 100) + "% of her speed. " + t;
  if (sub.d > 100) t += " Seabed " + Math.round(-sub.d - sea3.floorUnder()) + " m under the keel.";
  /* the same conditions as in the diving model: diesels turning, oil to burn and room in the tanks */
  const still = sub.engine !== "electric" && !sub.valve && sub.fuel > 0 && sub.water < 0.999;
  $("aboard").textContent = still ? "On board \u00b7 still running" : "On board";
  $("rWater").textContent = waterPct() + "%";
  $("rWater").style.color = sub.water < 0.15 ? "#ff9b7a" : "";
  $("rRun").textContent = Math.floor(sub.run).toLocaleString("en-GB") + " km";
  $("rStores").textContent = storesLeft() + "%";
  $("rStores").style.color = storesLeft() < 20 ? "#ff9b7a" : "";
  $("rFood").textContent = foodPct() + "%";
  $("rFood").style.color = sub.food < 0.15 ? "#ff9b7a" : "";
  if (state.meet) t = meetText() + " " + t;
  const oil = sub.fuel * 100;
  $("rFuel").textContent = (oil < 10 ? oil.toFixed(1) : oil < 100 ? Math.floor(oil) : 100) + "%";
  $("rFuel").style.color = oil < 15 ? "#ff9b7a" : "";
  showDrive();
  trends();
  timeLeft();
  showMeet();
  $("plant").textContent =
    (sub.phase === "surfaced" || sub.phase === "submerged"
      ? ""
      : sub.phase[0].toUpperCase() + sub.phase.slice(1) + ". ") + t.trim();
  $("where").textContent =
    "Petrel, a Type XXI, " +
    (sub.d < 7.2
      ? "on the surface"
      : sub.snort === 1
        ? "breathing through a pipe"
        : sub.d < 17.5 && sub.tanks >= 1
          ? "at periscope depth"
          : "under the sea") +
    ", nowhere in a hurry";
}
