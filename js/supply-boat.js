"use strict";
/* ---------- the Milk Cow: a supply boat of our own design, the Pelican ----------
   Signal, turn on to the meeting course, keep station astern of her and take the hose. The real Type XIV supply
   boats were gone before the Type XXI was at sea, so this meeting is make-believe. Transfer times are shortened. */
const HOME_COURSE = 247,
  CLOSE = ["approach", "rig", "pump", "cast"],
  PHASES = ["passage", "wait"].concat(CLOSE, ["leave"]);
const SECS = { approach: 60, rig: 25, pump: 90, cast: 20, leave: 45 };
function checkMeet(m) {
  if (!m || !PHASES.includes(m.phase)) return null;
  const n = (v, lo, hi, d) => (Number.isFinite(v) ? clamp(v, lo, hi) : d);
  return {
    phase: m.phase,
    left: n(m.left, 0, 60, 0),
    brg: n(m.brg, 0, 360, HOME_COURSE),
    t: n(m.t, 0, 120, 0),
    got: n(m.got, 0, 1, 1),
    told: "",
  };
}
state.meet = checkMeet(state.meet);
let course = state.meet && state.meet.phase !== "leave" ? state.meet.brg : HOME_COURSE;
function inCompany() {
  return !!state.meet && (state.meet.phase === "wait" || CLOSE.includes(state.meet.phase));
}

const cow = (function () {
  const g = new THREE.Group();
  g.userData.live = true;
  g.visible = false;
  scene.add(g);
  const hull = new THREE.LatheGeometry(
    [
      [0, -32],
      [1.2, -29],
      [2.7, -23],
      [4.1, -13],
      [4.6, -2],
      [4.6, 9],
      [4.1, 18],
      [2.8, 26],
      [1.3, 31],
      [0, 32.5],
    ].map((q) => new THREE.Vector2(q[0], q[1])),
    28,
  );
  const h = add(hull, M.hull, 0, -1, 0, g);
  h.rotation.z = -Math.PI / 2;
  h.scale.z = 1.05;
  h.scale.x = 0.9;
  add(new THREE.BoxGeometry(46, 0.5, 4.4), M.deck, -1, 3, 0, g);
  add(new THREE.BoxGeometry(46, 1, 3.6), M.trim, -1, 2.4, 0, g);
  const tower = add(new THREE.CylinderGeometry(2, 2.3, 3.6, 28), M.tower, 4, 4.9, 0, g);
  tower.scale.x = 2;
  const rim = add(new THREE.TorusGeometry(2, 0.09, 8, 40), M.rail, 4, 7.6, 0, g);
  rim.rotation.x = Math.PI / 2;
  rim.scale.x = 2;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    add(
      new THREE.CylinderGeometry(0.04, 0.04, 0.9, 6),
      M.rail,
      4 + Math.cos(a) * 4,
      7.15,
      Math.sin(a) * 2,
      g,
    );
  }
  const band = add(new THREE.CylinderGeometry(2.09, 2.11, 0.35, 28, 1, true), M.oil, 4, 6.1, 0, g);
  band.scale.x = 2;
  add(new THREE.CylinderGeometry(0.11, 0.13, 4.2, 10), M.rail, 5, 8.8, 0, g);
  add(new THREE.CylinderGeometry(0.09, 0.11, 3, 10), M.rail, 2.4, 8.2, 0.4, g);
  [-16, -9, 13, 20].forEach((x) =>
    add(new THREE.CylinderGeometry(0.9, 0.9, 0.25, 20), M.dark, x, 3.35, 0, g),
  );
  add(new THREE.CylinderGeometry(0.14, 0.18, 4, 10), M.rail, -21, 5.2, 0, g); /* derrick for the hose */
  const boom = add(new THREE.CylinderGeometry(0.08, 0.1, 6, 8), M.rail, -23.6, 6.4, 0, g);
  boom.rotation.z = 1.1;
  const reel = add(new THREE.CylinderGeometry(0.75, 0.75, 1.6, 18), M.dark, -24, 3.9, 0, g);
  reel.rotation.x = Math.PI / 2;
  [-3, 3].forEach((x) =>
    add(new THREE.BoxGeometry(2.4, 0.9, 1.4), M.trim, x - 13, 3.7, 0, g),
  ); /* crates of stores */
  [
    [6.2, 6.7, 0.5, 0, { cap: "peaked", white: true, hands: "binoculars", sweep: 0.4 }],
    [2.6, 6.7, -0.6, 2.6, { hands: "rail", sweep: 0.4 }],
    [-25.5, 3.25, 1.2, Math.PI, { coat: P.drill, cap: "drill", hands: "rail" }],
    [-22, 3.25, -1.3, Math.PI - 0.4, { coat: P.drill, cap: "drill", hands: "rest", sweep: 0.4 }],
    [-11, 3.25, 1.3, -1.8, { cap: "drill", hands: "mug", look: 0.6 }],
  ].forEach(([x, y, z, face, o]) => sailor(x, y, z, face, Object.assign({ parent: g }, o)));
  bake(g);
  g.traverse((o) => {
    if (o.isMesh) {
      o.layers.enable(1);
      o.castShadow = o.receiveShadow = true;
    }
  });

  /* the hose, floating between her stern and our bow, with orange floats along it */
  const hose = new THREE.Mesh(new THREE.BufferGeometry(), M.dark);
  hose.frustumCulled = false;
  hose.visible = false;
  hose.layers.enable(1);
  scene.add(hose);
  const floats = [0, 1, 2, 3, 4, 5, 6].map(() => {
    const f = ball(0.45, M.oil, 0, 0, 0, scene, 1, 0.8, 1);
    f.visible = false;
    f.layers.enable(1);
    return f;
  });
  function lay(reach) {
    const show = reach > 0.02;
    hose.visible = show;
    if (!show) {
      floats.forEach((f) => (f.visible = false));
      return;
    }
    g.updateMatrixWorld();
    boat.updateMatrixWorld();
    const a = V3(-24, 4, 0).applyMatrix4(g.matrixWorld),
      b = V3(33.5, deckY(33.5) + 0.25, 0).applyMatrix4(boat.matrixWorld);
    const wet = (u) => {
      const q = V3(lerp(a.x, b.x, u), 0, lerp(a.z, b.z, u) + Math.sin(u * Math.PI) * 4);
      q.y = waveHeight(q.x, q.z) + 0.18;
      return q;
    };
    const stern = V3(-33, 0, 0).applyMatrix4(g.matrixWorld);
    stern.y = waveHeight(stern.x, stern.z) + 0.3;
    const curve = new THREE.CatmullRomCurve3([a, stern, wet(0.34), wet(0.5), wet(0.66), wet(0.88), b]);
    const pts = [];
    for (let i = 0; i <= 30; i++) pts.push(curve.getPoint((i / 30) * clamp(reach, 0.03, 1)));
    hose.geometry.dispose();
    hose.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.24, 6, false);
    floats.forEach((f, i) => {
      const u = (i + 1.5) / 10;
      f.visible = u < reach;
      if (f.visible) f.position.copy(curve.getPoint(u));
    });
  }

  let fresh = true,
    handT = null;
  const spot = V3(0, 0, 0);
  function step(dt) {
    const m = state.meet;
    let ph = m ? m.phase : "";
    /* where she should be */
    if (ph === "passage" && m.left < 4) spot.set(330 + m.left * 300, 0, -120);
    else if (ph === "wait") spot.set(300, 0, -100);
    else if (CLOSE.includes(ph)) spot.set(104, 0, -9);
    else if (ph === "leave") spot.set(520, 0, -320);
    const seen = !!ph && (ph !== "passage" || m.left < 4);
    if (!seen) {
      g.visible = false;
      fresh = true;
    } else {
      if (fresh) {
        g.position.set(spot.x, 0, spot.z);
        if (ph === "leave") g.position.set(104, 0, -9);
        fresh = false;
      }
      g.visible = true;
      const k = 1 - Math.exp(-dt / (ph === "leave" ? 28 : 14));
      g.position.x += (spot.x - g.position.x) * k;
      g.position.z += (spot.z - g.position.z) * k;
      const x = g.position.x,
        z = g.position.z,
        fore = waveHeight(x + 22, z),
        aft = waveHeight(x - 22, z),
        mid = waveHeight(x, z);
      g.position.y += ((fore + aft + mid * 2) / 4 - g.position.y) * (1 - Math.exp(-dt / 1.2));
      g.rotation.z += (Math.atan2(fore - aft, 44) * 0.6 - g.rotation.z) * (1 - Math.exp(-dt / 1.2));
      g.rotation.y += ((ph === "leave" ? 0.5 : 0) - g.rotation.y) * (1 - Math.exp(-dt / 6));
    }
    lay(
      !g.visible
        ? 0
        : ph === "rig"
          ? m.t / SECS.rig
          : ph === "pump"
            ? 1
            : ph === "cast"
              ? 1 - m.t / SECS.cast
              : 0,
    );
    /* our two hands climb out of the hatch and walk forward, and go back the same way */
    const out =
      ((ph === "approach" && m.t > 28) || ph === "rig" || ph === "pump" || ph === "cast") &&
      state.dive === "Surface";
    hands.forEach((c) => {
      const want = out ? 0 : c.route.total;
      if (c.t === undefined) c.t = want;
      const rate = state.dive === "Surface" ? 1 : c.route.total / (CLEAR - 1);
      c.t += clamp(want - c.t, -dt * rate, dt * rate);
      place(c, c.t);
    });
  }
  return { g, step };
})();

function callCow() {
  if (state.meet) {
    if (state.meet.phase === "leave") return;
    log("Rendezvous cancelled. Back to our old course.");
    state.meet = null;
    save();
    showMeet();
    return;
  }
  const left = Math.round(rand(12, 30)),
    brg = Math.round((HOME_COURSE + (Math.random() < 0.5 ? -1 : 1) * rand(35, 110) + 360) % 360);
  state.meet = { phase: "passage", left, brg, t: 0, got: sub.fuel, told: "" };
  const kn = sub.knots(state.speed);
  log("Signal sent. Pelican replies: meet on bearing " + brg + "\u00b0, " + left + " miles off.");
  log(
    kn > 0.5
      ? "Coming round. About " + span(left / kn) + " at this speed."
      : "Order some speed to get us there.",
  );
  save();
  showMeet();
  showPlant();
}
/* one tick of the meeting: `miles` is how far we have run, in ship time; the work alongside takes real seconds */
function stepMeet(dt, miles) {
  const want = state.meet && state.meet.phase !== "leave" ? state.meet.brg : HOME_COURSE;
  const turn = ((((want - course) % 360) + 540) % 360) - 180;
  course = (course + clamp(turn, -dt * 3, dt * 3) + 360) % 360;
  const m = state.meet;
  if (m) {
    const up = state.dive === "Surface" && sub.d < 8 && sub.below < 0.05,
      calm = wx.sea < 1.3;
    const next = (phase, text) => {
      m.phase = phase;
      m.t = 0;
      m.told = "";
      if (text) log(text);
      save();
      showMeet();
    };
    const once = (text) => {
      if (m.told !== text) {
        m.told = text;
        log(text);
      }
    };
    if (m.phase === "passage") {
      if (sub.fuel <= 0 || sub.batt <= 0)
        miles = Math.max(miles, (8 * dt) / 3600); /* adrift or creeping: she comes to us */
      m.left = Math.max(0, m.left - miles);
      if (m.left < 4 && m.told !== "seen") {
        m.told = "seen";
        log("Lookout: smoke on the horizon. It is the Pelican.");
      }
      if (m.left <= 0.3) next("wait");
    } else if (m.phase === "wait") {
      if (!up) once("Pelican is standing by. Surface to take the hose.");
      else if (!calm) once("Too rough to pass a hose. Standing off until the sea goes down.");
      else next("approach", "Closing astern of the Pelican. Hands to the foredeck.");
    } else if (m.phase === "leave") {
      m.t += dt;
      if (m.t >= SECS.leave) {
        state.meet = null;
        save();
        showMeet();
      }
    } else {
      m.t += dt;
      if (m.phase !== "cast" && (!up || !calm))
        next("wait", !up ? "Cast off! Hose slipped before diving." : "Sea getting up. Cast off the hose.");
      else if (m.phase === "approach") {
        if (m.t >= SECS.approach) next("rig", "Line across. Hauling the hose aboard.");
      } else if (m.phase === "rig") {
        if (m.t >= SECS.rig) {
          m.got = sub.fuel;
          sub.lime = sub.oxy = sub.food = 1;
          next("pump", "Hose connected. Pumping fuel. Fresh food and air stores come over too.");
        }
      } else if (m.phase === "pump") {
        sub.fuel = Math.min(1, m.got + ((1 - m.got) * m.t) / SECS.pump);
        if (m.t >= SECS.pump) {
          sub.fuel = 1;
          next("cast", "Bunkers full. Casting off.");
        }
      } else if (m.t >= SECS.cast)
        next("leave", "Pelican dips her flag and turns away. Resuming our course.");
      state.fuel = sub.fuel;
    }
  }
  cow.step(dt);
}
const MEETING = {
  wait: "Pelican standing by.",
  approach: "Closing the Pelican.",
  rig: "Passing the hose.",
  pump: "Taking on fuel.",
  cast: "Casting off.",
  leave: "Parting company.",
};
function meetText() {
  const m = state.meet;
  if (!m) return "";
  if (m.phase !== "passage") return MEETING[m.phase];
  const kn = sub.knots(state.speed);
  return (
    "Milk Cow bearing " +
    m.brg +
    "\u00b0, " +
    (m.left < 10 ? m.left.toFixed(1) : Math.round(m.left)) +
    " miles" +
    (kn > 0.5 ? ", " + span(m.left / kn) : "") +
    "."
  );
}
function showMeet() {
  const b = $("bCow"),
    v = $("view-Rendezvous");
  b.textContent = state.meet && state.meet.phase !== "leave" ? "Cancel rendezvous" : "Call the Milk Cow";
  b.disabled = state.meet ? state.meet.phase === "leave" : sub.d >= 17.5;
  if (v) v.hidden = !state.meet;
  if (!state.meet && state.view === "Rendezvous") $("view-Orbit").click();
}
$("bCow").onclick = callCow;
