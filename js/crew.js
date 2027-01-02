"use strict";
/* ---------- the crew ---------- */
const P = {
  jacket: mat(0x3b4038, { rough: 0.6, wear: 0, metal: 0.05 }),
  drill: mat(0x5c6252, { rough: 0.85, wear: 0, metal: 0 }),
  cloth: mat(0x343930, { rough: 0.88, wear: 0, metal: 0 }),
  boot: mat(0x151718, { rough: 0.55, wear: 0, metal: 0 }),
  hair: mat(0x3a2a1c, { rough: 0.8, wear: 0, metal: 0 }),
  wool: mat(0x222e3d, { rough: 0.95, wear: 0, metal: 0 }),
  white: mat(0xe7e3d6, { rough: 0.7, wear: 0, metal: 0 }),
  lip: mat(0x9a6a55, { rough: 0.6, wear: 0, metal: 0 }),
};
const UP = V3(0, 1, 0);
/* ---------- warm clothing ----------
   Every figure carries a sweater and a heavy coat over its working rig, shown as the temperature asks. Only live
   weather has a temperature; snow calls for coats in any case. */
const SWEATER_AT = 15,
  COAT_AT = 7,
  WARM = [
    {
      cloth: mat(0x8f8770, { rough: 0.98, wear: 0, metal: 0 }) /* a thick undyed roll-neck */,
      body: 1.07,
      arm: 1.16,
      hem: 0,
      neck: 0.034,
    },
    {
      cloth: mat(0x4a3827, { rough: 0.5, wear: 0, metal: 0.06 }) /* a leather watch coat */,
      body: 1.16,
      arm: 1.34,
      hem: 0.1,
      neck: 0.044,
    },
  ],
  scarf = mat(0xa9a390, { rough: 0.95, wear: 0, metal: 0 }),
  wardrobe = [[], []];
let worn = 0;
const warmth = () => {
  const t = state.weather === "Live" ? Math.round(LIVE.temp) : Infinity;
  return t <= COAT_AT || wx.snow > 0.15 || state.weather === "Ice" ? 2 : t <= SWEATER_AT ? 1 : 0;
};
function dressCrew() {
  const now = warmth();
  if (now === worn) return;
  worn = now;
  wardrobe.forEach((list, i) => list.forEach((o) => (o.visible = worn === i + 1)));
}
function garment(level, parent, make) {
  const g = new THREE.Group();
  g.userData.live = true;
  parent.add(g);
  make(g);
  bake(g);
  g.visible = worn === level + 1;
  wardrobe[level].push(g);
}
function limb(a, b, r1, r2, m, parent) {
  /* a tapered, round-ended segment */
  const d = b.clone().sub(a),
    o = add(new THREE.CylinderGeometry(r2, r1, d.length(), 10, 1, true), m, 0, 0, 0, parent);
  o.position.copy(a).addScaledVector(d, 0.5);
  o.quaternion.setFromUnitVectors(UP, d.normalize());
  add(new THREE.SphereGeometry(r1, 10, 8), m, a.x, a.y, a.z, parent);
  add(new THREE.SphereGeometry(r2, 10, 8), m, b.x, b.y, b.z, parent);
}
function ball(r, m, x, y, z, parent, sx, sy, sz) {
  const o = add(new THREE.SphereGeometry(r, 16, 12), m, x, y, z, parent);
  o.scale.set(sx || 1, sy || 1, sz || 1);
  return o;
}
function elbow(s, h, a, b, pole) {
  /* two-bone reach: where the elbow goes */
  const d = h.clone().sub(s),
    len = Math.min(d.length(), a + b - 0.002);
  d.normalize();
  const along = (a * a - b * b + len * len) / (2 * len),
    out = Math.sqrt(Math.max(0, a * a - along * along));
  const n = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  return s.clone().addScaledVector(d, along).addScaledVector(n, out);
}
const TORSO = [
  [0, 0],
  [0.15, 0.01],
  [0.16, 0.1],
  [0.148, 0.2],
  [0.174, 0.32],
  [0.205, 0.43],
  [0.208, 0.5],
  [0.155, 0.565],
  [0.062, 0.605],
];
/* pose: stand | sit, hands: binoculars | rail | mug | rest | lean; the figure faces +x */
const STAND = 0.94,
  SIT = { hip: 0.13, thigh: 1.62, knee: -1.1 };
function sailor(x, y, z, face, o) {
  o = o || {};
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = face;
  g.userData.live = true;
  (o.parent || boat).add(g);
  const sit = o.pose === "sit",
    hip = sit ? SIT.hip : STAND,
    coat = o.coat || P.jacket;
  const joint = (px, py, pz, parent) => {
    const j = new THREE.Group();
    j.userData.live = true;
    j.position.set(px, py, pz);
    parent.add(j);
    return j;
  };
  const legs = [-1, 1].map((s) => {
    /* hip and knee turn, so they can sit, walk and climb */
    const thigh = joint(0, hip, s * 0.095, g),
      knee = joint(0, -0.42, s * 0.02, thigh),
      ankle = V3(0, -0.41, s * 0.01);
    limb(V3(0, 0, 0), knee.position.clone(), 0.095, 0.07, P.cloth, thigh);
    limb(V3(0, 0, 0), ankle, 0.07, 0.052, P.cloth, knee);
    limb(ankle, ankle.clone().add(V3(0, -0.04, 0)), 0.062, 0.06, P.boot, knee);
    limb(
      ankle.clone().add(V3(-0.015, -0.05, 0)),
      ankle.clone().add(V3(0.13, -0.06, 0)),
      0.058,
      0.05,
      P.boot,
      knee,
    );
    if (sit) {
      thigh.rotation.z = SIT.thigh;
      knee.rotation.z = SIT.knee;
    }
    bake(knee);
    bake(thigh);
    return { thigh, knee };
  });
  const up = new THREE.Group();
  up.userData.live = true;
  g.add(up);
  const lathe = add(
    new THREE.LatheGeometry(
      TORSO.map((q) => new THREE.Vector2(q[0], q[1])),
      18,
    ),
    coat,
    0,
    hip - 0.04,
    0,
    up,
  );
  lathe.scale.set(0.74, 1, 1.08);
  add(new THREE.CylinderGeometry(0.163, 0.163, 0.055, 18, 1, true), P.boot, 0, hip + 0.07, 0, up).scale.set(
    0.76,
    1,
    1.09,
  ); /* belt */
  limb(V3(0.005, hip + 0.55, 0), V3(0.012, hip + 0.64, 0), 0.056, 0.048, M.skin, up);
  add(new THREE.TorusGeometry(0.068, 0.024, 8, 16), coat, 0.004, hip + 0.56, 0, up).rotation.x =
    Math.PI / 2; /* collar */
  const held = joint(0, 0, 0, up); /* arms as posed on watch */
  const at = (px, py, pz) => V3(px, hip + py, pz);
  const HANDS = {
    binoculars: [at(0.2, 0.7, -0.062), at(0.2, 0.7, 0.062)],
    mug: [at(0.14, 0.02, -0.25), at(0.27, 0.34, 0.1)],
    rail: [at(0.33, 0.3, -0.17), at(0.33, 0.3, 0.17)],
    rest: [at(0.04, -0.12, -0.27), at(0.04, -0.12, 0.27)],
    lean: [at(-0.27, -0.07, -0.22), at(-0.27, -0.07, 0.22)],
    knees: [at(0.27, 0.09, -0.13), at(0.27, 0.09, 0.13)],
  }[o.hands || "rest"];
  [-1, 1].forEach((s, i) => {
    const sh = at(0, 0.465, s * 0.175),
      hand = HANDS[i],
      pole = V3(o.hands === "lean" ? -1 : -0.15, -1, s * (o.hands === "binoculars" ? 0.7 : 0.45));
    const el = elbow(sh, hand, 0.31, 0.29, pole);
    limb(sh, el, 0.059, 0.048, coat, held);
    limb(el, hand, 0.052, 0.038, coat, held);
    WARM.forEach((w, level) =>
      garment(level, held, (c) => {
        limb(sh, el, 0.059 * w.arm, 0.048 * w.arm, w.cloth, c);
        limb(el, el.clone().lerp(hand, 0.86), 0.052 * w.arm, 0.038 * w.arm, w.cloth, c);
      }),
    );
    ball(0.042, M.skin, hand.x, hand.y, hand.z, held, 1.1, 0.8, 0.9);
    ball(0.02, M.skin, hand.x + 0.025, hand.y + 0.022, hand.z - s * 0.022, held);
  });
  if (o.hands === "binoculars") {
    [-1, 1].forEach((s) => {
      limb(at(0.15, 0.73, s * 0.037), at(0.28, 0.73, s * 0.043), 0.028, 0.038, M.dark, held);
    });
    add(new THREE.BoxGeometry(0.05, 0.025, 0.09), M.dark, 0.2, hip + 0.73, 0, held);
  }
  if (o.hands === "mug") {
    add(new THREE.CylinderGeometry(0.047, 0.043, 0.1, 14), P.white, 0.3, hip + 0.37, 0.075, held);
    add(new THREE.TorusGeometry(0.028, 0.008, 6, 12), P.white, 0.3, hip + 0.37, 0.128, held).rotation.y =
      Math.PI / 2;
  }
  bake(held);
  const free = [-1, 1].map((s) => {
    /* arms that swing and reach for rungs */
    const arm = joint(0, hip + 0.465, s * 0.185, up),
      el = V3(-0.01, -0.29, s * 0.045),
      hand = V3(0.06, -0.55, s * 0.05);
    limb(V3(0, 0, 0), el, 0.059, 0.048, coat, arm);
    const fore = joint(el.x, el.y, el.z, arm),
      wrist = hand.clone().sub(el);
    limb(V3(0, 0, 0), wrist, 0.052, 0.038, coat, fore);
    ball(0.042, M.skin, wrist.x, wrist.y, wrist.z, fore, 1.1, 0.8, 0.9);
    WARM.forEach((w, level) => {
      garment(level, arm, (c) => limb(V3(0, 0, 0), el, 0.059 * w.arm, 0.048 * w.arm, w.cloth, c));
      garment(level, fore, (c) =>
        limb(V3(0, 0, 0), wrist.clone().multiplyScalar(0.86), 0.052 * w.arm, 0.038 * w.arm, w.cloth, c),
      );
    });
    bake(fore);
    bake(arm);
    arm.userData.fore = fore;
    arm.visible = false;
    return arm;
  });
  WARM.forEach((w, level) =>
    garment(level, up, (c) => {
      const shape = TORSO.map((q) => new THREE.Vector2(q[0], q[1]));
      if (w.hem) shape.splice(0, 1, new THREE.Vector2(0.17, -w.hem));
      add(new THREE.LatheGeometry(shape, 18), w.cloth, 0, hip - 0.04, 0, c).scale.set(
        0.74 * w.body,
        1.01,
        1.08 * w.body,
      );
      add(new THREE.TorusGeometry(0.066, w.neck, 8, 16), w.cloth, 0.004, hip + 0.575, 0, c).rotation.x =
        Math.PI / 2;
      if (level) {
        add(new THREE.CylinderGeometry(0.074, 0.08, 0.06, 16, 1, true), scarf, 0.006, hip + 0.61, 0, c);
        add(
          new THREE.CylinderGeometry(0.184, 0.184, 0.05, 18, 1, true),
          P.boot,
          0,
          hip + 0.08,
          0,
          c,
        ).scale.set(0.78, 1, 1.12);
      }
    }),
  );
  const head = new THREE.Group();
  head.userData.live = true;
  head.position.set(0.012, hip + 0.71, 0);
  up.add(head);
  ball(0.102, M.skin, 0, 0.008, 0, head, 1, 1.14, 0.9);
  ball(0.07, M.skin, 0.028, -0.05, 0, head, 1, 0.85, 0.95); /* jaw */
  ball(0.022, M.skin, 0.102, -0.008, 0, head, 0.9, 1.25, 0.75); /* nose */
  [-1, 1].forEach((s) => {
    ball(0.022, M.skin, -0.006, 0, s * 0.092, head, 0.8, 1.2, 0.5);
    ball(0.009, M.dark, 0.092, 0.022, s * 0.033, head);
    ball(0.016, P.hair, 0.088, 0.047, s * 0.034, head, 0.6, 0.3, 1.5);
  });
  ball(0.012, P.lip, 0.093, -0.045, 0, head, 0.6, 0.55, 2.1);
  ball(0.105, P.hair, -0.016, 0.022, 0, head, 1, 1.08, 0.92);
  if (o.beard) ball(0.066, P.hair, 0.038, -0.068, 0, head, 1, 0.82, 1.08);
  if (o.cap === "peaked") {
    add(
      new THREE.CylinderGeometry(0.122, 0.108, 0.06, 20),
      o.white ? P.white : P.cloth,
      -0.004,
      0.128,
      0,
      head,
    ).rotation.z = 0.08;
    add(new THREE.CylinderGeometry(0.109, 0.107, 0.038, 20), P.boot, 0, 0.088, 0, head);
    add(
      new THREE.CylinderGeometry(0.075, 0.075, 0.012, 18, 1, false, 0, Math.PI),
      P.boot,
      0.085,
      0.075,
      0,
      head,
    ).rotation.z = -0.2;
  } else {
    add(
      new THREE.SphereGeometry(0.113, 18, 10, 0, TAU, 0, Math.PI / 2),
      o.cap === "drill" ? P.drill : P.wool,
      -0.006,
      0.045,
      0,
      head,
    ).scale.set(1, 0.92, 0.95);
    add(
      new THREE.CylinderGeometry(0.114, 0.114, 0.035, 18, 1, true),
      o.cap === "drill" ? P.drill : P.wool,
      -0.006,
      0.052,
      0,
      head,
    ).scale.set(1, 1, 0.95);
  }
  bake(head);
  bake(up);
  bake(g);
  return {
    g,
    up,
    head,
    legs,
    held,
    free,
    hip,
    sit,
    home: V3(x, y, z),
    face,
    seed: rand(0, 9),
    sweep: o.sweep || 0,
    look: o.look || 0,
    offset: o.offset || 0,
  };
}
const deckFloor = YT + FLOOR;
const crew = [
  sailor(3.95, deckFloor, 0.62, -0.12, {
    cap: "peaked",
    white: true,
    beard: true,
    hands: "rail",
    sweep: 0.18,
    look: 0.7,
  }),
  sailor(3.0, deckFloor, -0.78, 0.95, { hands: "binoculars", sweep: 0.5 }),
  sailor(2.65, deckFloor, 0.45, -2.0, { coat: P.drill, hands: "binoculars", sweep: 0.45 }),
  sailor(1.15, deckFloor, -0.42, 2.9, { cap: "peaked", hands: "mug", sweep: 0.3, look: 0.8 }),
];
const idlers = [
  sailor(11.6, deckY(11.6) + 0.03, deckHalf(11.6) - 0.14, -Math.PI / 2 + 0.2, {
    pose: "sit",
    hands: "mug",
    coat: P.drill,
    cap: "drill",
    look: 0.8,
    offset: 0.4,
  }),
  sailor(12.9, deckY(12.9) + 0.03, deckHalf(12.9) - 0.14, -Math.PI / 2 - 0.15, {
    pose: "sit",
    hands: "lean",
    look: 0.7,
    offset: -0.4,
  }),
  sailor(-8.4, deckY(-8.4) + 0.05, -0.7, Math.PI / 2 + 0.5, {
    coat: P.drill,
    cap: "drill",
    hands: "rest",
    sweep: 0.25,
    look: 0.6,
  }),
];

/* two more hands who only come up to take the fuel hose: they wait below, out of sight */
const hands = [1, -1].map((k) =>
  sailor(k > 0 ? 30 : 31.6, deckY(k > 0 ? 30 : 31.6) + 0.03, k * 0.55, k * -0.5, {
    coat: P.drill,
    cap: "drill",
    hands: "rail",
    sweep: 0.3,
    look: 0.5,
  }),
);

/* ---------- hands and feet ----------
   Both arm and leg are two bones, so a hand or foot can be put on a rung. Places are [ahead, above] the soles. */
const HANG = 0.9 /* hip height on a ladder */,
  RUNG = 0.3;
function twoBone(a, b, x, y) {
  /* the aim at the target, how far the first bone stands off it, and the bend of the joint */
  const d = clamp(Math.hypot(x, y), Math.abs(a - b) + 0.02, a + b - 0.004),
    angle = (p, q, r) => Math.acos(clamp((p * p + q * q - r * r) / (2 * p * q), -1, 1));
  return [Math.atan2(x, -y), angle(a, d, b), Math.PI - angle(a, b, d)];
}
function legTo(hip, [ahead, above]) {
  const [aim, off, bend] = twoBone(0.42, 0.41, ahead, above - hip);
  return [aim + off, -bend]; /* thigh, knee */
}
function armTo(hip, [ahead, above]) {
  const [aim, off, bend] = twoBone(0.292, 0.269, ahead, above - hip - 0.465);
  return [aim - off + 0.034, bend - 0.297]; /* shoulder, elbow: less their angles at rest */
}
/* a hand or foot keeps its rung while the body goes by, then takes the one two up */
function rungFor(y, first, off, lift) {
  const p = (y - first) / (2 * RUNG) + off,
    n = Math.floor(p),
    s = smooth(0, 0.45, p - n);
  return { y: first + 2 * RUNG * (n + s - off) + lift * RUNG, out: Math.sin(Math.PI * s) };
}
/* `y` is the height of the soles, `first` the lowest rung and `top` the highest hold. `spot(h)` gives where
   the ladder is at height h, as [ahead, above]. Each hand moves with the foot of the other side */
function ladderPose(y, first, top, spot, reach = 5) {
  const legs = [],
    arms = [];
  [0, 1].forEach((n) => {
    const f = rungFor(y, first, n * 0.5, 0),
      h = rungFor(y, first, (1 - n) * 0.5, reach),
      [fa, fu] = spot(Math.max(f.y, first - 0.25)),
      [ha, hu] = spot(Math.min(h.y, top));
    legs.push(legTo(HANG, [fa - 0.09 - 0.07 * f.out, fu + 0.09]));
    arms.push(armTo(HANG, [ha - 0.05 * h.out, hu]));
  });
  return { hip: HANG, legs, arms };
}
/* through a hatch: a hand on the rim while it is in reach, feet feeling for the rungs. `floor` is the rim */
function hatchPose(y, floor, k) {
  const legs = [],
    arms = [];
  [0, 1].forEach((n) => {
    const f = rungFor(y, floor - 10 * RUNG, n * 0.5, 0),
      [thigh, knee] = legTo(HANG, [0.08, Math.max(f.y - y, 0) + 0.09]),
      [sh, el] = armTo(HANG, [0.3, floor + 0.05 - y]);
    legs.push([thigh * k, knee * k]);
    arms.push([sh * k, el * k]);
  });
  return { hip: lerp(STAND, HANG, k), legs, arms };
}
/* a value along keyframes [at, value] */
function track(u, keys) {
  let i = 1;
  while (i < keys.length - 1 && u > keys[i][0]) i++;
  const [u0, a] = keys[i - 1],
    [u1, b] = keys[i],
    k = smooth(0, 1, clamp((u - u0) / (u1 - u0), 0, 1));
  return Array.isArray(a)
    ? a.map((v, j) => lerp(v, b[j], lerp(clamp((u - u0) / (u1 - u0), 0, 1), k, 0.5)))
    : lerp(a, b, k);
}

/* ---------- the way below ---------- */
/* One hatch in the bridge floor. Each of the crew has a route to it, timed so that they go down one at a time
   inside the CLEAR seconds the boat allows, the captain last. Surfacing plays the same routes backwards. */
const HATCH = V3(2.72, deckFloor, -0.1);
const hatchLid = (function () {
  add(new THREE.CircleGeometry(0.34, 28), M.dark, HATCH.x, HATCH.y + 0.012, HATCH.z).rotation.x =
    -Math.PI / 2;
  add(new THREE.TorusGeometry(0.36, 0.035, 8, 32), M.rail, HATCH.x, HATCH.y + 0.03, HATCH.z).rotation.x =
    Math.PI / 2;
  const hinge = new THREE.Group();
  hinge.userData.live = true;
  hinge.position.set(HATCH.x + 0.39, HATCH.y + 0.07, HATCH.z);
  boat.add(hinge);
  add(new THREE.CylinderGeometry(0.37, 0.37, 0.055, 28), M.tower, -0.39, 0, 0, hinge);
  add(new THREE.TorusGeometry(0.14, 0.018, 8, 20), M.dark, -0.39, 0.055, 0, hinge).rotation.x =
    Math.PI / 2; /* hand wheel */
  return hinge;
})();
/* rungs up each side of the tower, so the climb has something under its hands and feet */
[-1, 1].forEach((s) => {
  const x = 2.6,
    z = s * (towerHalf(x) + 0.06),
    low = deckY(x),
    high = YT + RIM;
  [-0.19, 0.19].forEach((dx) =>
    add(new THREE.CylinderGeometry(0.022, 0.022, high - low, 6), M.rail, x + dx, (low + high) / 2, z),
  );
  for (let y = low + 0.25; y < high; y += 0.3)
    add(new THREE.CylinderGeometry(0.018, 0.018, 0.38, 6), M.rail, x, y, z).rotation.z = Math.PI / 2;
});
(function routes() {
  const at = (x, z, y) => V3(x, y === undefined ? deckFloor : y, z),
    deck = (x, z) => V3(x, deckY(x) + 0.03, z);
  /* a route is a list of legs of the journey: kind, start, end, seconds, and metres walked before it */
  const route = (c, by, build) => {
    const list = [];
    let here = c.home.clone(),
      walked = 0;
    const go = (kind, to, sec) => {
      const d = here.distanceTo(to);
      list.push({ kind, a: here, b: to, sec, d, walked });
      if (kind === "walk") walked += d;
      here = to;
    };
    build(go, (to, pace) => go("walk", to, here.distanceTo(to) / pace));
    go("hatch", at(HATCH.x, HATCH.z, deckFloor - 1.95), 2.1);
    const total = list.reduce((n, l) => n + l.sec, 0);
    c.route = { list, total, by, rate: Math.max(1, total / by), t: null, was: 0, back: false };
  };
  const watch = (c, by, via) =>
    route(c, by, (go, walk) => {
      if (via) walk(at(via[0], via[1]), 1.4);
      walk(HATCH.clone(), 1.4);
    });
  watch(crew[3], 2.35, [1.9, -0.55]);
  watch(crew[2], 3.7);
  watch(crew[1], 5.05, [2.72, -0.62]);
  watch(crew[0], CLEAR, [2.95, 0.45]);
  /* from the deck: along it, up the side ladder, over the rim and in */
  const ladder = (c, by, pace, via) =>
    route(c, by, (go, walk) => {
      const s = Math.sign(c.home.z),
        foot = 2.6,
        out = towerHalf(foot) + 0.28;
      if (c.sit) go("stand", deck(c.home.x, c.home.z - s * 0.3), 0.9);
      via.forEach(([x, z]) => walk(deck(x, s * z), pace));
      walk(deck(foot, s * out), pace);
      go("climb", at(foot, s * out, YT + RIM - HANG), 2.8);
      go("over", at(foot, s * 0.82), 1.7);
      walk(HATCH.clone(), 2.2);
    });
  ladder(idlers[2], 8.1, 3, [
    [-5, 1.2],
    [-2, 1.45],
    [0, 1.55],
  ]);
  ladder(idlers[0], 9.4, 2.3, [
    [8.6, 1.25],
    [6, 1.45],
    [4, 1.66],
  ]);
  ladder(idlers[1], 10.7, 2.3, [
    [11.4, 1.35],
    [8.6, 1.25],
    [6, 1.45],
    [4, 1.66],
  ]);
  idlers.forEach((c, i) => {
    c.route.wait = [0.3, 1.4, 0][i];
  });
  hands.forEach((c, i) =>
    ladder(c, 40 + i * 2, 2.6, [
      [26, 0.6],
      [18, 1],
      [11.4, 1.35],
      [8.6, 1.25],
      [6, 1.45],
      [4, 1.66],
    ]),
  );
})();
const bearing = (a, b) => Math.atan2(-(b.z - a.z), b.x - a.x); /* which way to face to walk from a to b */
const turnTo = (a, b, k) => a + (((((b - a) % TAU) + TAU * 1.5) % TAU) - Math.PI) * k;
/* puts one figure where it is `t` seconds along its route; 0 is its post, the end is out of sight below */
function place(c, t) {
  const R = c.route,
    /* a figure that has just appeared, or been moved far in time, takes its pose at once */
    jumped = !c.anim || !c.g.visible || Math.abs(t - R.was) > 0.5,
    heading = c.g.rotation.y;
  if (t < R.was - 1e-5) R.back = true;
  else if (t > R.was + 1e-5) R.back = false;
  R.was = t;
  const moving = t > 1e-4;
  c.g.visible = t < R.total - 1e-4;
  c.held.visible = !moving;
  c.free.forEach((a) => {
    a.visible = moving;
    a.rotation.set(0, 0, 0);
  });
  let hip = c.hip,
    thigh = [c.sit ? SIT.thigh : 0, c.sit ? SIT.thigh : 0],
    knee = [c.sit ? SIT.knee : 0, c.sit ? SIT.knee : 0],
    elbows = [0, 0],
    quick = 0.16; /* how briskly one stance gives way to the next */
  if (!moving) {
    c.g.position.copy(c.home);
    c.g.rotation.y = c.face;
    if (c.duck) {
      const b = c.duck;
      hip = c.hip - 0.3 * b;
      thigh = [b, b];
      knee = [-1.75 * b, -1.75 * b];
    } /* crouching from a wave */
  } else {
    let i = 0,
      left = t;
    while (i < R.list.length - 1 && left > R.list[i].sec) {
      left -= R.list[i].sec;
      i++;
    }
    const L = R.list[i],
      u = clamp(left / L.sec, 0, 1),
      turn = R.back ? Math.PI : 0,
      last = i ? R.list[i - 1] : null;
    /* settle into and out of each climb rather than starting and stopping dead */
    c.g.position.lerpVectors(L.a, L.b, L.kind === "walk" ? u : lerp(u, smooth(0, 1, u), 0.6));
    const before =
      !last || last.kind === "stand"
        ? c.face
        : last.kind === "climb"
          ? (Math.sign(last.a.z) * Math.PI) / 2
          : bearing(last.a, last.b) + turn;
    let face = bearing(L.a, L.b) + turn;
    hip = STAND;
    thigh = [0, 0];
    knee = [0, 0];
    const swing = (k, n) => Math.sin(k + n * Math.PI);
    if (L.kind === "stand") {
      const e = smooth(0, 1, u),
        next = R.list[i + 1];
      hip = lerp(c.hip, STAND, e);
      thigh = [SIT.thigh * (1 - e), SIT.thigh * (1 - e)];
      knee = [SIT.knee * (1 - e), SIT.knee * (1 - e)];
      face = turnTo(c.face, bearing(next.a, next.b) + turn, e);
    } else if (L.kind === "walk") {
      const k = ((L.walked + L.d * u) * Math.PI) / 0.65;
      [0, 1].forEach((n) => {
        thigh[n] = swing(k, n) * 0.48;
        knee[n] = -Math.max(0, Math.cos(k + n * Math.PI) * (R.back ? -1 : 1)) * 0.9;
        c.free[n].rotation.z = -swing(k, n) * 0.42;
      });
      face = turnTo(before, face, clamp((R.back ? 1 - u : u) * L.sec * 4 + (R.back ? 0.999 : 0), 0, 1));
    } else {
      let pose;
      if (L.kind === "climb") {
        const y = c.g.position.y,
          low = L.a.y - 0.03;
        pose = ladderPose(y, low + 0.25, YT + RIM + 0.03, (h) => [0.22, h - y]);
        face = (Math.sign(L.a.z) * Math.PI) / 2;
      } else if (L.kind === "hatch") {
        pose = hatchPose(c.g.position.y, L.a.y, smooth(0, 0.22, u));
        face = turnTo(before, 0, smooth(0, 0.3, u));
      } else {
        /* over the rim of the bridge: hands on it, one leg over, then the other. Distances are outboard of it */
        const side = Math.sign(L.a.z),
          wall = towerHalf(L.a.x),
          rim = YT + RIM,
          start = Math.abs(L.a.z) - wall,
          end = Math.abs(L.b.z) - wall,
          out = track(u, [
            [0, start],
            [0.25, 0.24],
            [0.55, 0.02],
            [0.76, -0.22],
            [1, end],
          ]),
          y = track(u, [
            [0, L.a.y],
            [0.25, rim - 0.5],
            [0.55, rim - 0.39],
            [0.76, rim - 0.7],
            [1, L.b.y],
          ]);
        c.g.position.set(L.a.x, y, side * (wall + out));
        const from = ladderPose(L.a.y, L.a.y - (L.a.y - deckY(L.a.x)) + 0.25, rim + 0.03, (h) => [
            0.22,
            h - L.a.y,
          ]),
          rel = ([o, h]) => [out - o, h - y],
          floor = L.b.y + 0.09;
        const hips = track(u, [
          [0, HANG],
          [0.75, HANG],
          [1, STAND],
        ]);
        const lead = track(u, [
            [0, [start - 0.12, L.a.y + 0.2]],
            [0.25, [0.08, rim + 0.21]],
            [0.45, [-0.2, rim + 0.06]],
            [0.7, [-0.34, rim - 0.8]],
            [1, [end, floor]],
          ]),
          trail = track(u, [
            [0, [start - 0.12, L.a.y + 0.35]],
            [0.45, [0.22, rim - 0.44]],
            [0.65, [0.04, rim + 0.24]],
            [0.82, [-0.25, rim - 0.4]],
            [1, [end, floor]],
          ]);
        const free = smooth(0.66, 1, u),
          rest = [0, 0],
          grip = armTo(hips, rel([0.0, rim + 0.04]));
        const legs = [lead, trail].map((t) => legTo(hips, rel(t))),
          arms = [0, 1].map(() => grip.map((v, j) => lerp(v, rest[j], free)));
        const into = smooth(0, 0.18, u),
          blend = (p, q) => p.map((v, j) => lerp(v, q[j], into));
        pose = {
          hip: hips,
          legs: legs.map((l, n) => blend(from.legs[n], l)),
          arms: arms.map((l, n) => blend(from.arms[n], l)),
        };
        face = (side * Math.PI) / 2;
      }
      hip = pose.hip;
      [0, 1].forEach((n) => {
        [thigh[n], knee[n]] = pose.legs[n];
        [c.free[n].rotation.z, elbows[n]] = pose.arms[n];
      });
      quick = 0.5; /* hands and feet must stay on their holds */
    }
    c.g.rotation.y = face;
    c.up.rotation.y = 0;
    c.head.rotation.y = 0;
  }
  /* ease from one stance to the next: walking, climbing and stepping over blend into each other */
  const want = [hip, ...thigh, ...knee, c.free[0].rotation.z, c.free[1].rotation.z, ...elbows],
    ease = jumped ? 1 : quick;
  c.anim = want.map((v, i) => (ease === 1 ? v : c.anim[i] + (v - c.anim[i]) * ease));
  let z0, z1;
  [hip, thigh[0], thigh[1], knee[0], knee[1], z0, z1, elbows[0], elbows[1]] = c.anim;
  c.free.forEach((a, n) => {
    a.userData.fore.rotation.z = elbows[n];
  });
  c.free[0].rotation.z = z0;
  c.free[1].rotation.z = z1;
  if (!jumped) c.g.rotation.y = turnTo(heading, c.g.rotation.y, 0.25);
  c.up.position.y += hip - c.hip;
  c.legs.forEach((leg, n) => {
    leg.thigh.position.y = hip;
    leg.thigh.rotation.z = thigh[n];
    leg.knee.rotation.z = knee[n];
  });
}
function moveCrew(dt, calmDeck) {
  dressCrew();
  const gone = sub.below * CLEAR; /* seconds since the alarm, or left to the end of coming up */
  const drill = (c) =>
    clamp((gone - (c.route.by - c.route.total / c.route.rate)) * c.route.rate, 0, c.route.total);
  crew.forEach((c) => {
    c.duck = c.sit ? 0 : rough.brace;
    place(c, drill(c));
  });
  idlers.forEach((c) => {
    /* those on deck also go in when the weather turns */
    const R = c.route,
      away = calmDeck ? -R.wait : R.total;
    R.t = R.t === null ? away : R.t + clamp(away - R.t, -dt, dt);
    place(c, Math.max(0, R.t, drill(c)));
  });
  crew.forEach((c) => {
    const lean = (c.duck || 0) * 0.25;
    c.up.rotation.z = -lean;
    c.up.position.x = -lean * (c.hip - 0.3 * (c.duck || 0));
  }); /* bent at the waist */
  hatchLid.rotation.z = -1.85 * (1 - Math.max(smooth(0.975, 1, sub.below), rough.lid));
}

/* lights and glows */
function dotTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d"),
    g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const soft = dotTexture();
/* a lit lamp seen through a lens: a hot centre, light that thins out unevenly, and a few faint rays */
function glowTexture(shape) {
  const N = 256,
    c = document.createElement("canvas");
  c.width = c.height = N;
  const x = c.getContext("2d"),
    img = x.createImageData(N, N);
  const rays = [
    [0.21, 1],
    [1.78, 1],
    [0.93, 0.4],
    [2.55, 0.4],
  ]; /* angle, strength */
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const u = ((i + 0.5) / N) * 2 - 1,
        v = ((j + 0.5) / N) * 2 - 1,
        r = Math.hypot(u, v),
        edge = Math.max(0, 1 - r * r);
      let a = shape(r) * edge * edge;
      if (shape.rays)
        rays.forEach(([t, k]) => {
          const off = (u * Math.sin(t) - v * Math.cos(t)) / (0.004 + r * 0.012);
          a += k * 0.3 * Math.exp(-off * off) * Math.pow(Math.max(0, 1 - r), 2.4);
        });
      a += (Math.random() - 0.5) * (a > 0.004 ? 0.008 : 0); /* dither, so the fade has no rings */
      const n = (j * N + i) * 4;
      img.data[n] = img.data[n + 1] = img.data[n + 2] = 255;
      img.data[n + 3] = clamp(a, 0, 1) * 255;
    }
  x.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}
const haloShape = (r) => 0.62 / (1 + Math.pow(r / 0.08, 2)) + 0.17 * Math.pow(Math.max(0, 1 - r), 2);
haloShape.rays = true;
const haloTex = glowTexture(haloShape),
  coreTex = glowTexture((r) => Math.exp(-Math.pow(r / 0.34, 2.6)));
const lamps = [];
function lamp(x, y, z, color, size, on = boat) {
  /* on: what the lamp is fitted to */
  const tint = new THREE.Color(color);
  const sprite = (map) => {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map,
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    s.position.set(x, y, z);
    on.add(s);
    return s;
  };
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 9), new THREE.MeshBasicMaterial({ color }));
  bulb.position.set(x, y, z);
  on.add(bulb);
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.09, 0.1, 10),
    new THREE.MeshStandardMaterial({ color: 0x1a2024, roughness: 0.6, metalness: 0.5 }),
  );
  base.position.set(x, y - 0.11, z);
  on.add(base);
  lamps.push({
    tint,
    size,
    bulb,
    halo: sprite(haloTex),
    core: sprite(coreTex),
    hot: tint.clone().lerp(new THREE.Color(0xffffff), 0.6),
    seed: lamps.length * 2.3,
  });
}
lamp(4.95, YT + 4.85, -0.72, 0xfff1d0, 1.5, hoist.aerials);
lamp(3.2, YT + 1.95, -1.54, 0xff4534, 1);
lamp(3.2, YT + 1.95, 1.54, 0x35e08a, 1);
lamp(-29.5, deckY(-29.5) + 1.5, 0, 0xfff1d0, 0.9);
const deckLight = new THREE.PointLight(0xffb45e, 0, 26, 0); /* no falloff but its reach */
deckLight.position.set(2.9, 6, 0);
boat.add(deckLight);

const sun = new THREE.DirectionalLight(0xffffff, 1),
  amb = new THREE.HemisphereLight(0xbfd8e6, 0x17303a, 0.6);
const fill = new THREE.DirectionalLight(0xc4d6e6, 0.3);
scene.add(sun, amb, fill);
