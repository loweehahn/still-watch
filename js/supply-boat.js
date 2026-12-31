"use strict";
/* ---------- the Milk Cow: the Pelican, modelled on the German Type XIV supply boat (U-459 and her sisters) ----------
   She shadows us from well astern, on the surface in fair weather and at periscope depth when the sea gets up.
   Signal and she closes, takes station ahead and passes the hose. The real Type XIV supply boats were gone before
   the Type XXI was at sea, so all this is make-believe. */
const HOME_COURSE = 247,
  CLOSE = ["approach", "rig", "pump", "cast", "company", "recall"],
  PHASES = ["passage", "wait"].concat(CLOSE, ["leave"]),
  SHADOW = { x: -480, z: -170 } /* where she usually lies, in metres from us */,
  GAP = 0.6 /* miles she has to make up when called */,
  COW_KN = 9 /* knots she makes towards us */,
  TURN_RATE = 3; /* degrees a second as we come about */
/* once we have turned to meet her our own speed adds to hers; lying stopped, she has it all to do */
const cowGain = (kn, toward) => COW_KN + (toward ? kn : 0);
/* Work alongside runs in real time. No source gives exact figures, so these are estimates of a day's work at sea:
   rigging and casting off the hose, then everything coming over at once. FILL is the time from empty to full:
   oil and water by hose, food and air stores by hand in the dinghy. */
const SECS = { approach: 60, rig: 1200, cast: 900, recall: 900 /* at the very longest */, leave: 45 };
const FILL = { fuel: 3 * 3600, water: 1800, food: 4 * 3600, lime: 3600, oxy: 3600 };
const RIG_SHOW = 35,
  CAST_SHOW = 20; /* the part of each that there is something to watch */
/* seconds until the last of it is aboard */
const fillLeft = () => Math.max(...Object.keys(FILL).map((k) => (1 - sub[k]) * FILL[k]));
function takeAboard(seconds) {
  Object.keys(FILL).forEach((k) => (sub[k] = Math.min(1, sub[k] + seconds / FILL[k])));
  state.fuel = sub.fuel;
}
/* the meeting carries on while nobody is watching, so long as we stayed up for it */
function meetAway(seconds) {
  const m = state.meet;
  if (!m || state.dive !== "Surface") return;
  const after = { wait: "approach", approach: "rig", rig: "pump", pump: "cast", cast: "company" };
  const to = (phase) => Object.assign(m, { phase, t: 0, told: "" });
  if (m.phase === "wait" && wx.sea < 1.3) to("approach");
  while (seconds > 0 && m.phase !== "wait" && after[m.phase]) {
    const need = m.phase === "pump" ? fillLeft() : SECS[m.phase] - m.t,
      use = Math.min(seconds, Math.max(0, need));
    if (m.phase === "pump") takeAboard(use);
    m.t += use;
    seconds -= use;
    if (use < need) break;
    if (m.phase === "rig") sub.run = 0;
    to(after[m.phase]);
  }
}
function checkMeet(m) {
  if (!m || !PHASES.includes(m.phase)) return null;
  const n = (v, lo, hi, d) => (Number.isFinite(v) ? clamp(v, lo, hi) : d);
  return {
    phase: m.phase,
    left: n(m.left, 0, GAP, 0),
    t: n(m.t, 0, 6 * 3600, 0),
    got: n(m.got, 0, 1, 1),
    told: "",
    doctor: m.doctor === true,
    toward: m.toward === true /* did we come about to meet her? */,
  };
}
state.meet = checkMeet(state.meet);
/* state.course is what has been ordered; course is where the bow is, swinging round towards it */
let course = Number.isFinite(state.course) ? ((state.course % 360) + 360) % 360 : HOME_COURSE;
state.course = course;
const offCourse = () => ((state.course - course + 540) % 360) - 180;
function steer(dt) {
  course = (course + clamp(offCourse(), -TURN_RATE * dt, TURN_RATE * dt) + 360) % 360;
}
function inCompany() {
  return !!state.meet && (state.meet.phase === "wait" || CLOSE.includes(state.meet.phase));
}

const cow = (function () {
  const g = new THREE.Group();
  g.userData.live = true;
  scene.add(g);
  /* The hull, to the Type XIV's measurements: 67.1 m long and 9.35 m in the beam, a low broad flat deck, saddle
     tanks bulging at the waterline and a raked stem. y = 0 is the waterline, +x the bow. */
  const L = 33.55,
    beam = curve([
      [-L, 0.12],
      [-30, 0.7],
      [-25, 1.6],
      [-20, 2.75],
      [-12, 4.15],
      [-4, 4.67],
      [4, 4.67],
      [12, 4.3],
      [20, 3.15],
      [27, 1.8],
      [31, 0.85],
      [L, 0.08],
    ]),
    wide = curve([
      [-L, 0.1],
      [-30, 0.55],
      [-22, 1.5],
      [-12, 2.6],
      [-4, 2.95],
      [8, 2.85],
      [18, 2.15],
      [27, 1.2],
      [L, 0.07],
    ]),
    high = curve([
      [-L, 1.25],
      [-20, 1.35],
      [0, 1.4],
      [16, 1.5],
      [26, 2.1],
      [L, 3],
    ]),
    keel = curve([
      [-L, 0.5],
      [-30, -0.7],
      [-23, -2.2],
      [-15, -6.2],
      [-10, -6.5],
      [16, -6.5],
      [22, -5.2],
      [27, -3.6],
      [31.6, -0.4],
      [L, 2.8],
    ]);
  /* half the cross-section, deck edge round to keel */
  function round(x) {
    const w = beam(x),
      d = Math.min(wide(x), w),
      top = high(x),
      D = Math.max(0.1, top - keel(x));
    return [
      [d, 0],
      [d + 0.03, 0.08],
      [lerp(d, w, 0.62), 0.15],
      [lerp(d, w, 0.96), 0.23],
      [w, 0.37],
      [w * 0.91, 0.59],
      [w * 0.65, 0.79],
      [w * 0.27, 0.965],
      [0, 1],
    ].map(([z, f]) => [z, top - D * f]);
  }
  const at = [];
  for (let i = 0; i <= 72; i++)
    at.push(-L * Math.cos((Math.PI * i) / 72) * 0.35 + lerp(-L, L, i / 72) * 0.65);
  const rows = at.map((x) => ({ x, p: round(x) }));
  [1, -1].forEach((s) => {
    const part = (a, b) => rows.map(({ x, p }) => p.slice(a, b).map(([z, y]) => [x, y, s * z]));
    strip(part(0, 4), M.hull, g); /* casing, light grey */
    strip(part(3, 9), M.fin, g); /* dark below the water */
  });
  strip(
    rows.map(({ x }) =>
      [-1, -0.5, 0, 0.5, 1].map((f) => [x, high(x) + 0.01, f * Math.min(wide(x), beam(x))]),
    ),
    M.deck,
    g,
  );
  /* where the casing is at a given height */
  const side = (x, y) => {
    const p = round(x);
    for (let k = 0; k < p.length - 1; k++)
      if (y >= p[k + 1][1])
        return lerp(p[k][0], p[k + 1][0], clamp((p[k][1] - y) / Math.max(1e-4, p[k][1] - p[k + 1][1]), 0, 1));
    return 0;
  };
  /* the long row of free-flooding slots */
  [1, -1].forEach((s) => {
    for (let x = -29.5; x < 25.5; x += 1.15) {
      const y = high(x) - 0.42,
        slot = add(new THREE.BoxGeometry(0.62, 0.17, 0.05), M.dark, x, y, s * (side(x, y) + 0.01), g);
      slot.rotation.y = -Math.atan(s * (side(x + 0.5, y) - side(x - 0.5, y)));
    }
  });

  const v = (x, y, z) => V3(x, y, z),
    rod = (a, b, r, m) => bar(a, b, r, m || M.rail, g),
    post = (x, z, y0, y1, r, m) => rod(v(x, y0, z), v(x, y1, z), r, m);
  /* a block standing on the deck, from its plan outline; `hole` leaves a wall open at the top */
  function block(outline, y0, y1, m, hole) {
    const shape = (o) => new THREE.Shape(o.map(([x, z]) => new THREE.Vector2(x, -z)));
    const sh = shape(outline);
    if (hole) sh.holes.push(shape(hole));
    const geo = new THREE.ExtrudeGeometry(sh, { depth: y1 - y0, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    return add(geo, m, 0, y0, 0, g);
  }
  function rails(points, y, h) {
    points.forEach(([x, z], i) => {
      post(x, z, y, y + h, 0.035);
      const next = points[i + 1];
      if (next)
        [h, h * 0.55].forEach((up) => rod(v(x, y + up, z), v(next[0], y + up, next[1]), 0.022, M.rail));
    });
  }

  /* a small tower about amidships: rounded bridge forward, the gun platform behind it */
  const D = high(0),
    bridge = [
      [-1.9, 1.35],
      [0.8, 1.5],
      [2.1, 1.2],
      [2.75, 0.65],
      [2.95, 0],
      [2.75, -0.65],
      [2.1, -1.2],
      [0.8, -1.5],
      [-1.9, -1.35],
    ],
    inner = bridge.map(([x, z]) => [(x - 0.4) * 0.93 + 0.4, z * 0.9]);
  block(bridge, D, D + 3.2, M.tower);
  block(bridge, D + 3.2, D + 4.3, M.tower, inner);
  block(
    bridge.map(([x, z]) => [(x - 0.4) * 1.05 + 0.4, z * 1.08]),
    D + 4.2,
    D + 4.34,
    M.trim,
    inner,
  );
  const stand = [
    [-1.9, 1.6],
    [-3.9, 1.6],
    [-4.9, 1.15],
    [-5.4, 0],
    [-4.9, -1.15],
    [-3.9, -1.6],
    [-1.9, -1.6],
  ];
  block(stand, D + 2.42, D + 2.6, M.deck);
  block(
    [
      [-1.9, 0.85],
      [-3.6, 0.75],
      [-4.2, 0],
      [-3.6, -0.75],
      [-1.9, -0.85],
    ],
    D,
    D + 2.42,
    M.tower,
  );
  rails(stand, D + 2.6, 1.05);
  /* periscopes. The first is left out of the merged model, to be run up when she goes down */
  const periscope = add(new THREE.CylinderGeometry(0.11, 0.13, 6, 10), M.rail, 0.1, D + 3.5, 0, g);
  periscope.userData.live = true;
  post(1.3, 0, D + 3.2, D + 5.9, 0.13);
  post(1.9, 0.5, D + 3.2, D + 4.9, 0.05); /* direction-finding loop */
  const loop = add(new THREE.TorusGeometry(0.42, 0.035, 8, 28), M.rail, 1.9, D + 5.3, 0.5, g);
  loop.rotation.y = Math.PI / 2;

  /* two 3.7 cm anti-aircraft guns, fore and aft, and a 2 cm on the platform */
  function gun(x, y, size, aim) {
    post(x, 0, y, y + 0.95 * size, 0.3 * size, M.dark);
    add(new THREE.BoxGeometry(0.85 * size, 0.42 * size, 0.55 * size), M.trim, x, y + 1.12 * size, 0, g);
    const breech = v(x, y + 1.2 * size, 0),
      muzzle = v(x + aim * 2.4 * size, y + 2.05 * size, 0);
    rod(breech, muzzle, 0.075 * size, M.dark);
    rod(breech, v(x - aim * 0.7 * size, y + 0.95 * size, 0), 0.05 * size, M.dark);
    [-1, 1].forEach((s) =>
      add(
        new THREE.CylinderGeometry(0.16 * size, 0.16 * size, 0.06, 12),
        M.rail,
        x,
        y + 1.1 * size,
        s * 0.34 * size,
        g,
      ),
    );
  }
  gun(7.2, high(7.2), 1, 1);
  gun(-8.6, high(-8.6), 1, -1);
  gun(-3.9, D + 2.6, 0.68, -1);
  [1, -1].forEach((s) => {
    rails(
      [-11.5, -9.5, -7.5, -5.5, -3.5, -1.5, 0.5, 2.5, 4.5, 6.5, 8.5, 10].map((x) => [
        x,
        s * (wide(x) - 0.12),
      ]),
      D,
      0.95,
    );
  });

  /* the deck: covers over the spare torpedoes stowed beneath it, stores hatches and bollards */
  [13.6, 21.4].forEach((x) =>
    [-0.72, 0.72].forEach((z) => add(new THREE.BoxGeometry(6.8, 0.14, 0.8), M.trim, x, high(x) + 0.08, z, g)),
  );
  [-17.5, -12.8, 10.4, 26].forEach((x) =>
    add(new THREE.CylinderGeometry(0.5, 0.55, 0.22, 20), M.dark, x, high(x) + 0.1, 0, g),
  );
  [-26.5, 27.5].forEach((x) => [-0.5, 0.5].forEach((z) => post(x, z, high(x), high(x) + 0.42, 0.13, M.dark)));
  [-15.2, -14].forEach((x, i) =>
    add(new THREE.BoxGeometry(0.95, 0.7, 0.8), M.trim, x, high(x) + 0.36, i ? -0.55 : 0.7, g),
  ); /* crates of stores going over */

  /* aerial wires from the bow to the bridge, and from the platform to the stern */
  post(32.4, 0, high(32.4), high(32.4) + 0.5, 0.05);
  post(-31.5, 0, high(-31.5), high(-31.5) + 0.7, 0.05);
  post(-5.2, 0, D + 2.6, D + 4.2, 0.045);
  rod(v(32.4, high(32.4) + 0.5, 0), v(2.7, D + 4.35, 0), 0.02);
  rod(v(-5.2, D + 4.2, 0), v(-31.5, high(-31.5) + 0.7, 0), 0.02);

  [
    [1.7, D + 3.2, 0.5, 0, { cap: "peaked", white: true, hands: "binoculars", sweep: 0.4 }],
    [-0.6, D + 3.2, -0.6, 2.6, { hands: "rail", sweep: 0.4 }],
    [-3.3, D + 2.6, 0.95, Math.PI - 0.5, { cap: "drill", hands: "rest", sweep: 0.5 }],
    [-28.5, high(-28.5), 0.3, Math.PI, { coat: P.drill, cap: "drill", hands: "rail" }],
    [-24, high(-24), -0.7, Math.PI - 0.4, { coat: P.drill, cap: "drill", hands: "rest", sweep: 0.4 }],
    [-13, high(-13), 1.5, -1.8, { cap: "drill", hands: "mug", look: 0.6 }],
    [5.9, high(5.9), 0.85, -0.3, { cap: "drill", hands: "rest", sweep: 0.3 }],
  ].forEach(([x, y, z, face, o]) => sailor(x, y, z, face, Object.assign({ parent: g }, o)));
  const crewmen = g.children.filter((c) => c.userData.live && c.isGroup);
  bake(g);
  g.traverse((o) => {
    if (o.isMesh) {
      o.layers.enable(1);
      o.castShadow = o.receiveShadow = true;
    }
  });

  /* the hose, passed from her stern to our bow and led back along our deck. A rubber dinghy takes it across */
  const hose = new THREE.Mesh(new THREE.BufferGeometry(), M.dark);
  hose.frustumCulled = false;
  hose.visible = false;
  hose.layers.enable(1);
  scene.add(hose);
  const dinghy = new THREE.Group();
  dinghy.userData.live = true;
  dinghy.visible = false;
  scene.add(dinghy);
  const tube = add(new THREE.TorusGeometry(1.05, 0.36, 10, 32), M.navy, 0, 0.22, 0, dinghy);
  tube.rotation.x = Math.PI / 2;
  tube.scale.x = 1.75;
  add(new THREE.BoxGeometry(2.6, 0.08, 1.5), M.dark, 0, 0.1, 0, dinghy);
  [-0.8, 0.7].forEach((x, i) =>
    sailor(x, -0.15, 0, i ? Math.PI : 0, { parent: dinghy, pose: "sit", cap: "drill", hands: "knees" }),
  );
  /* a paddle each, over opposite sides */
  const paddles = [
    [-0.8, 1],
    [0.7, -1],
  ].map(([x, side]) => {
    const p = new THREE.Group();
    p.position.set(x, 0.95, side * 0.75);
    p.rotation.x = -side * 0.8;
    add(new THREE.CylinderGeometry(0.045, 0.045, 1.9, 6), M.dark, 0, -0.55, 0, p);
    add(new THREE.BoxGeometry(0.34, 0.5, 0.05), M.dark, 0, -1.55, 0, p);
    dinghy.add(p);
    return p;
  });
  dinghy.traverse((o) => {
    if (o.isMesh) o.layers.enable(1);
  });
  /* they paddle whenever she is being moved along, whoever is moving her */
  const last = V3(0, 0, 0);
  let stroke = 0;
  function paddle(dt) {
    const gone = Math.hypot(dinghy.position.x - last.x, dinghy.position.z - last.z);
    last.copy(dinghy.position);
    const rowing = dinghy.visible && dt > 0 && gone / dt > 0.3;
    if (rowing) stroke += dt * 3.4;
    paddles.forEach((p, i) => (p.rotation.z = rowing ? Math.sin(stroke + i * 0.5) * 0.5 : 0));
  }
  /* the dinghy rows the hose end over, stops clear of our hull while it is hauled up, and rows home. STATION is
     how far along the hose she stops, ROW the share of the rigging time spent going over */
  const STATION = 0.57,
    ROW = 0.65,
    HOMEWARD = 25 /* seconds */,
    HAUL = 16; /* and on a sudden cast off, to get the hose and dinghy back */
  let out = { reach: 0, boat: false } /* what was over the side a moment ago */,
    haul = null;
  /* cast off in a hurry, by weather, a dive or a change of mind: she holds her station while it all comes back */
  function slip(ph, dt) {
    const off = !ph || ph === "wait" || ph === "leave"; /* no phase at all: the rendezvous was cancelled */
    if (off && !haul && (out.reach > 0.02 || out.boat))
      haul = { t: 0, reach: out.reach, boat: out.boat, from: dinghy.position.clone().sub(g.position) };
    else if (!off) haul = null;
    if (off || ph === "company") out = { reach: 0, boat: false };
    if (haul && (haul.t += dt) >= HAUL) haul = null;
  }
  function lay(ph, t) {
    const r = ph === "rig" ? clamp(t / RIG_SHOW, 0, 1) : 0,
      going = r < ROW,
      s = smooth(0, 1, going ? r / ROW : (r - ROW) / (1 - ROW));
    const reach = haul
      ? haul.reach * (1 - smooth(0, 1, haul.t / HAUL))
      : ph === "rig"
        ? going
          ? STATION * s
          : lerp(STATION, 1, s)
        : ph === "pump"
          ? 1
          : ph === "cast"
            ? 1 - clamp(t / CAST_SHOW, 0, 1)
            : 0;
    hose.visible = reach > 0.02;
    /* launched as she closes, then about until the visiting takes her over */
    dinghy.visible = haul
      ? haul.boat
      : (ph === "approach" && t > 30) || ph === "rig" || ph === "pump" || ph === "cast";
    if (!haul && (ph === "approach" || ph === "rig" || ph === "pump" || ph === "cast"))
      out = { reach, boat: dinghy.visible };
    if (!hose.visible && !dinghy.visible) return;
    g.updateMatrixWorld();
    boat.updateMatrixWorld();
    const theirs = (x, y) => V3(x, y, 0).applyMatrix4(g.matrixWorld),
      ours = (x, z) => V3(x, deckY(x) + 0.22, z).applyMatrix4(boat.matrixWorld);
    const a = theirs(-29, 1.55),
      over = theirs(-34.4, 0.5),
      b = ours(34.5, 0);
    const wet = (u) => {
      const q = V3(lerp(over.x, b.x, u), 0, lerp(over.z, b.z, u) - Math.sin(u * Math.PI) * 3);
      q.y = waveHeight(q.x, q.z) + 0.1;
      return q;
    };
    const curve = new THREE.CatmullRomCurve3([
      a,
      over,
      wet(0.2),
      wet(0.45),
      wet(0.7),
      wet(0.92),
      b,
      ours(26, 0.1),
      ours(16, 0.35),
    ]);
    const end = clamp(reach, 0.03, 1),
      pts = [];
    for (let i = 0; i <= 40; i++) pts.push(curve.getPoint((i / 40) * end));
    hose.geometry.dispose();
    hose.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.19, 6, false);
    if (!dinghy.visible) return;
    /* where she lies by the stern, and where she stops short of our bow */
    const home = V3(-30, 0, 6.5).applyMatrix4(g.matrixWorld) /* alongside her quarter, on our side */,
      stop = curve.getPoint(STATION);
    let at = home,
      to = stop;
    if (haul) {
      at = g.position
        .clone()
        .add(haul.from)
        .lerp(home, smooth(0, 1, haul.t / HAUL));
    } else if (ph === "rig" && going) {
      at = home.clone().lerp(curve.getPoint(Math.max(0.03, reach)), smooth(0, 0.3, reach));
    } else if (ph === "rig") {
      /* an easy pull back */
      const back = t - ROW * RIG_SHOW;
      at = stop.clone().lerp(home, smooth(0, 1, back / HOMEWARD));
      to = home;
    } else if (ph === "cast") {
      /* along her side to where the visits start from */
      to = V3(g.position.x + 4.8, 0, g.position.z + 6.4);
      at = home.clone().lerp(to, smooth(0, 1, t / CAST_SHOW));
    }
    dinghy.position.set(at.x, waveHeight(at.x, at.z), at.z);
    if (Math.hypot(to.x - at.x, to.z - at.z) > 0.5)
      dinghy.rotation.y = Math.atan2(-(to.z - at.z), to.x - at.x);
  }

  let fresh = true,
    under = false /* does the weather call for her to be submerged? */,
    deep = 0 /* 0 surfaced, 1 at periscope depth */,
    ride = 0 /* height of the sea under her */,
    lean = 0;
  const spot = V3(0, 0, 0);
  function step(dt) {
    const m = state.meet;
    const ph = m ? m.phase : "";
    /* where she should be */
    slip(ph, dt);
    const shadowing = !haul && (!ph || ph === "leave");
    if (haul) spot.set(70, 0, -42);
    else if (shadowing)
      spot.set(SHADOW.x + Math.sin(T * 0.011) * 60, 0, SHADOW.z + Math.sin(T * 0.017 + 1) * 35);
    else if (ph === "passage") {
      const p = clamp(1 - m.left / GAP, 0, 1);
      const x = lerp(SHADOW.x, m.toward ? -300 : 300, p),
        z = lerp(SHADOW.z, m.toward ? 100 : -100, p) - Math.sin(p * Math.PI) * 50,
        /* as we come about, she swings from our stern round to our bow */
        round = m.toward ? Math.PI * (1 - Math.abs(offCourse()) / 180) : 0;
      spot.set(x * Math.cos(round) - z * Math.sin(round), 0, x * Math.sin(round) + z * Math.cos(round));
    } else if (ph === "wait") spot.set(300, 0, -100);
    else if (ph === "company" || ph === "recall") spot.set(4, 0, -22); /* abreast of us, for visiting */
    else spot.set(70, 0, -42); /* her stern abreast our bow, some 40 m off, as they refuelled */

    /* she dives for a rough sea, and comes up once it has gone well down */
    const was = under;
    if (wx.sea > 1.35) under = true;
    else if (wx.sea < 1.2) under = false;
    if (fresh) {
      g.position.set(spot.x, 0, spot.z);
      deep = under ? 1 : 0;
      fresh = false;
    } else if (under !== was)
      log(under ? "Pelican slips under to ride out the sea." : "Pelican is coming to the surface.");
    /* she stays up until her men are home */
    deep += clamp((under && !haul && ph !== "recall" ? 1 : 0) - deep, -dt / 25, dt / 25);
    crewmen.forEach((c) => (c.visible = deep < 0.2));

    /* across faster than along, so that dropping astern she draws well clear of us first */
    g.position.x += (spot.x - g.position.x) * (1 - Math.exp(-dt / (shadowing ? 70 : 14)));
    g.position.z += (spot.z - g.position.z) * (1 - Math.exp(-dt / (shadowing ? 25 : 14)));
    const x = g.position.x,
      z = g.position.z,
      fore = waveHeight(x + 22, z),
      aft = waveHeight(x - 22, z),
      mid = waveHeight(x, z),
      soft = 1 - Math.exp(-dt / 1.2);
    ride += ((fore + aft + mid * 2) / 4 - ride) * soft;
    lean += (Math.atan2(fore - aft, 44) * 0.6 - lean) * soft;
    /* at periscope depth only the head of the periscope breaks the surface */
    g.position.y = lerp(ride, ride - 9.8, deep);
    periscope.position.y = D + 3.5 + deep * 3.6;
    /* bows on to us while we close each other, then round onto our course to take station */
    const facing =
      ph === "passage" && m.toward
        ? Math.PI * (1 - Math.abs(offCourse()) / 180) * (1 - smooth(0.7, 1, 1 - m.left / GAP))
        : 0;
    g.rotation.y += (facing - g.rotation.y) * (1 - Math.exp(-dt / 4));
    g.rotation.z = lean * (1 - deep) - ((under ? 1 : 0) - deep) * 0.05;
    U.uCow.value.set(x, z, (1 - smooth(0.05, 0.5, deep)) * clamp(speed / 12, 0, 1));
    paddle(dt);
    lay(ph, m ? m.t : 0);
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
  return { g, dinghy, deck: high, step, under: () => under, deep: () => deep };
})();

function callCow() {
  if (state.meet) {
    const ph = state.meet.phase;
    if (ph === "leave" || ph === "recall") return;
    if (ph === "company") {
      /* the visitors have to get home before she goes */
      Object.assign(state.meet, { phase: "recall", t: 0, told: "" });
      log("Farewells. Visitors back to their own boats.");
      save();
      showMeet();
      return;
    }
    log("Rendezvous cancelled. Pelican drops back astern.");
    state.meet = null;
    save();
    showMeet();
    return;
  }
  const toward = RUN.diesel[state.speed] > 0; /* with engines stopped there is no coming about */
  state.meet = { phase: "passage", left: GAP, t: 0, got: sub.fuel, told: "", toward };
  if (toward) state.course = Math.round(course + 180) % 360;
  log(
    toward
      ? "Signal sent. Pelican acknowledges. Coming about to meet her."
      : "Signal sent. Pelican acknowledges and closes from astern.",
  );
  log(
    cow.under()
      ? "She will come up when the sea lets her."
      : "About " + span(GAP / cowGain(speed, toward)) + " to take station ahead.",
  );
  save();
  showMeet();
  showPlant();
}
/* one tick of the meeting: `hours` of ship time have gone by; the work alongside takes real seconds */
function stepMeet(dt, hours) {
  steer(dt);
  const m = state.meet;
  if (m) {
    const up = state.dive === "Surface" && sub.d < 8 && sub.below < 0.05,
      calm = wx.sea < 1.3;
    const next = (phase, text) => {
      m.phase = phase;
      m.t = 0;
      m.told = "";
      if (text) log(text);
      if (phase === "leave") {
        state.course = Math.floor(Math.random() * 360);
        log("Setting a new course, " + String(state.course).padStart(3, "0") + "\u00b0.");
      }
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
      m.left = Math.max(0, m.left - cowGain(speed, m.toward) * hours);
      if (m.left < GAP / 2 && m.told !== "seen" && !cow.under()) {
        m.told = "seen";
        log(
          m.toward
            ? "Lookout: the Pelican is in sight ahead."
            : "Lookout: the Pelican is coming up on our quarter.",
        );
      }
      if (m.left <= 0.05) next("wait");
    } else if (m.phase === "wait") {
      if (!up) once("Pelican is standing by. Surface to take the hose.");
      else if (cow.under()) once("Pelican is lying submerged until the sea goes down.");
      else if (!calm) once("Too rough to pass a hose. Standing off until the sea goes down.");
      else if (cow.deep() < 0.02) next("approach", "Closing astern of the Pelican. Hands to the foredeck.");
    } else if (m.phase === "company") {
      /* she stays for as long as we like; only a dive or a rising sea sends everyone home */
      m.t += dt;
      if (!m.doctor && m.t > 12) {
        /* her doctor calls once in every visit */
        m.doctor = true;
        log("The Pelican's doctor comes across and sees to the sick list.");
        save();
      }
      if (state.dive !== "Surface") next("recall", "Visitors back to their boats, we are going down.");
      else if (!calm) next("recall", "Sea getting up. Visitors back to their boats.");
    } else if (m.phase === "recall") {
      m.t += dt;
      if (social.home() || m.t >= SECS.recall || sub.below > 0.5)
        next("leave", "Pelican dips her flag and drops back astern.");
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
        if (m.t >= SECS.approach)
          next("rig", "Line across. Both boats stop engines. Hauling the hose aboard.");
      } else if (m.phase === "rig") {
        if (m.t >= SECS.rig) {
          sub.run = 0;
          next("pump", "Hose connected. Oil and water by hose, food and air stores by dinghy.");
          log("Fresh bread from the Pelican's bakery, still warm.");
        }
      } else if (m.phase === "pump") {
        takeAboard(dt);
        if (!fillLeft()) next("cast", "All stores aboard and bunkers full. Casting off.");
      } else if (m.t >= SECS.cast)
        next("company", "Hose stowed. Both boats lie together. Dinghy away for visiting.");
      state.fuel = sub.fuel;
    }
  }
  cow.step(dt);
  social.step(dt);
}
const MEETING = {
  wait: "Pelican standing by.",
  approach: "Closing the Pelican.",
  rig: "Passing the hose.",
  pump: "Resupplying.",
  cast: "Casting off.",
  company: "In company with the Pelican, both boats stopped.",
  recall: "Visitors going back.",
  leave: "Parting company.",
};
function meetText() {
  const m = state.meet;
  if (!m) return "";
  if (m.phase === "pump") return "Resupplying, " + span(fillLeft() / 3600) + " to go.";
  if (m.phase !== "passage") return MEETING[m.phase];
  return (
    (m.toward ? "Closing the Milk Cow, " : "Milk Cow closing from astern, ") +
    span(m.left / cowGain(speed, m.toward)) +
    "."
  );
}
function showMeet() {
  const b = $("bCow"),
    v = $("view-Rendezvous");
  const ph = state.meet ? state.meet.phase : "";
  b.textContent =
    ph === "company" || ph === "recall"
      ? "Part company"
      : ph && ph !== "leave"
        ? "Cancel rendezvous"
        : "Call the Milk Cow";
  b.disabled = ph ? ph === "leave" || ph === "recall" : sub.d >= 17.5;
  if (v) v.textContent = state.meet ? "Rendezvous" : "Pelican";
}
$("bCow").onclick = callCow;
