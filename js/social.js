"use strict";
/* ---------- in company: the two crews visit each other ----------
   While the Pelican lies alongside, men from each boat walk about the other's deck, sit over mugs, swap news and
   wave across, and the dinghy goes back and forth. Everyone walks back to the boarding point before she leaves. */
const social = (function () {
  const PACE = 1.4 /* metres a second */,
    SEAT_HIP = sailor(0, 0, 0, 0, {
      parent: new THREE.Group(),
      pose: "sit",
      cap: "drill",
      hands: "knees",
    }).hip;
  const people = [];
  /* `way` runs from where they step aboard to their place; `look` is what they face once there. A man's whole
     route starts below on his own boat, goes down her side into the dinghy and up the side of the other one */
  function add(ours, way, look, delay, opts, habit) {
    const host = ours ? boat : cow.g,
      own = ours ? cow.g : boat,
      deckOf = (f) => (f === boat ? (x) => deckY(x) + 0.03 : (x) => cow.deck(x) + 0.02),
      at = (f, x, z) => V3(x, deckOf(f)(x), z),
      /* the water's edge below a point on her side, where the dinghy lies */
      foot = (f, p) => (f === boat ? V3(p.x, 0.25, -4.6) : V3(p.x, 0.2, 6));
    const pts = way.map(([x, z]) => at(host, x, z)),
      end = pts[pts.length - 1];
    const c = sailor(0, 0, 0, 0, Object.assign({ parent: scene }, opts));
    c.g.userData.live = true;
    c.g.traverse((o) => {
      if (o.isMesh) {
        o.layers.enable(1);
        o.castShadow = o.receiveShadow = true;
      }
    });
    c.g.visible = false;
    const leg = (f, a, b, kind) => ({ f, a, b, kind, d: a.distanceTo(b) });
    /* their home rail is where the others step aboard, and the other way about */
    const rail = own === boat ? at(boat, 8, -1.45) : at(cow.g, 4.8, 2.3),
      hatch = V3(rail.x, rail.y, 0),
      under = V3(rail.x, rail.y - 1.9, 0);
    const home = [
      leg(own, under, hatch, "rise"),
      leg(own, hatch, rail, "walk"),
      leg(own, rail, foot(own, rail), "climb"),
    ];
    const away = [leg(host, foot(host, pts[0]), pts[0], "climb")].concat(
      pts.slice(1).map((b, i) => leg(host, pts[i], b, "walk")),
    );
    const sum = (l) => l.reduce((n, x) => n + x.d, 0);
    people.push({
      c,
      ours,
      habit,
      delay,
      legs: home.concat(away),
      rail: home[0].d + home[1].d /* top of his own side */,
      gap: sum(home) /* in the dinghy, between the two */,
      top: sum(home) + away[0].d /* top of the other side */,
      length: sum(home) + sum(away),
      face: bearing(end, V3(look[0], end.y, look[1])),
      s: 0,
      seat: -1,
      claim: -1,
      seated: false,
      shown: false,
      mix: 1,
      from: V3(0, 0, 0),
      last: V3(0, 0, 0),
    });
  }
  const sit = (hands, extra) => Object.assign({ pose: "sit", hands, cap: "drill", look: 0.7 }, extra);
  const stand = (hands, extra) => Object.assign({ hands, cap: "drill", look: 0.6, sweep: 0.2 }, extra);

  /* the Pelican's men on our deck: cards and coffee forward, a yarn aft */
  const fore = [
      [8, -1.45],
      [13, -1.15],
    ],
    aft = [
      [8, -1.45],
      [4, -1.55],
      [-2, -1.55],
      [-6, -1.25],
    ];
  add(true, [...fore, [15.2, -0.7]], [16.8, -0.7], 3, sit("mug", { coat: P.drill }), "talk");
  add(true, [...fore, [16.8, -0.7]], [15.2, -0.7], 6, sit("knees"), "talk");
  add(true, [...fore, [17.9, 0.35]], [16, -0.7], 9, stand("mug", { coat: P.drill }), "talk");
  add(true, [...fore, [18.5, -0.75]], [16.5, -0.2], 12, stand("rest"), "talk");
  add(
    true,
    [
      [8, -1.45],
      [11, -1.4],
    ],
    [11, -20],
    2,
    stand("rest", { coat: P.drill }),
    "wave",
  );
  add(true, [...aft, [-9.7, -0.9]], [-8.4, -0.7], 5, stand("mug"), "talk");
  add(true, [...aft, [-9.3, 0.45]], [-8.6, -0.7], 8, stand("rest", { coat: P.drill }), "talk");

  /* ours on hers. Her side towards us is +z */
  const hers = [
      [4.8, 2.3],
      [8.5, 1.9],
    ],
    stern = [
      [4.8, 2.3],
      [2, 2.45],
      [-6, 2.2],
      [-12, 1.7],
      [-16.5, 1.3],
    ];
  add(false, [...hers, [10.4, 1.1]], [12.2, 1.1], 4, sit("knees"), "talk");
  add(false, [...hers, [12.2, 1.1]], [10.4, 1.1], 7, sit("mug", { coat: P.drill }), "talk");
  add(false, [...hers, [11.4, -0.4]], [11.3, 1.1], 10, stand("mug"), "talk");
  add(
    false,
    [
      [4.8, 2.3],
      [14.5, 1.9],
    ],
    [14.5, 20],
    2,
    stand("rest", { coat: P.drill }),
    "wave",
  );
  add(false, [...stern, [-18.6, 0.2]], [-19.8, 0.4], 6, stand("mug", { coat: P.drill }), "talk");
  add(false, [...stern, [-19.9, 0.9]], [-18.9, 0], 9, stand("rest"), "talk");
  add(false, [...stern, [-19.6, -0.6]], [-18.8, 0.3], 12, stand("rest"), "talk");

  function pose(p, walking, climbing, seated) {
    const c = p.c,
      sitting = seated || (c.sit && !walking),
      hip = seated ? SEAT_HIP : walking ? STAND : c.hip,
      /* each takes a turn to speak with their hands */
      talking = !walking && !seated && p.habit === "talk" && Math.sin(T * 0.7 + c.seed * 2.3) > 0.72,
      waving = !walking && !seated && p.habit === "wave" && Math.sin(T * 0.45 + c.seed) > -0.2,
      busy = walking || talking || waving;
    c.held.visible = !busy;
    c.free.forEach((arm) => {
      arm.visible = busy;
      arm.rotation.set(0, 0, 0);
    });
    const k = (p.s * Math.PI) / 0.65;
    c.legs.forEach((leg, n) => {
      const swing = Math.sin(k + n * Math.PI);
      leg.thigh.position.y = hip;
      leg.thigh.rotation.z = walking ? swing * 0.48 : sitting ? SIT.thigh : 0;
      leg.knee.rotation.z = walking ? -Math.max(0, Math.cos(k + n * Math.PI)) * 0.9 : sitting ? SIT.knee : 0;
      if (walking) c.free[n].rotation.z = -swing * 0.42;
    });
    if (climbing)
      c.legs.forEach((leg, n) => {
        const reach = Math.sin(p.s * 9 + n * Math.PI);
        leg.thigh.rotation.z = 0.75 + reach * 0.45;
        leg.knee.rotation.z = -1.2 - reach * 0.4;
        c.free[n].rotation.z = 2.45 - reach * 0.35;
      });
    if (talking) {
      c.free[1].rotation.z = 0.95 + Math.sin(T * 3.1 + c.seed) * 0.4;
      c.free[0].rotation.z = 0.3 + Math.sin(T * 2.3 + c.seed * 2) * 0.2;
    }
    if (waving) {
      c.free[1].rotation.z = 2.7;
      c.free[1].rotation.x = Math.sin(T * 5.5 + c.seed) * 0.4;
    }
    c.up.position.y = hip - c.hip + Math.sin(T * 1.5 + c.seed) * 0.005;
    c.up.rotation.y = walking ? 0 : Math.sin(T * 0.13 + c.seed * 3) * c.sweep;
    c.head.rotation.y = walking ? 0 : Math.sin(T * 0.23 + c.seed) * c.look * 0.6;
  }

  /* the dinghy, rowed by two of hers, takes three passengers at a time. `at` is 0 at her side and 1 at ours */
  const SEATS = [
      [0, 0.55],
      [0, -0.55],
      [1.45, 0],
    ],
    ROW_SECS = 20;
  const ferry = { at: 0, to: 0, rest: 0, heading: 0 };
  const v = V3(0, 0, 0),
    q = new THREE.Quaternion(),
    UP = V3(0, 1, 0);
  const docked = () => ferry.at === ferry.to;
  const sideOf = (p) => (p.s <= p.gap ? 0 : 1); /* 0 on his own boat */
  const dockFor = (p, side) => (p.ours ? side : 1 - side);

  function ply(dt, dir) {
    const dinghy = cow.dinghy;
    if (!docked()) ferry.at = clamp(ferry.at + Math.sign(ferry.to - ferry.at) * (dt / ROW_SECS), 0, 1);
    else {
      ferry.rest += dt;
      const bound = people.filter((p) => p.seat < 0 && sideOf(p) === (dir > 0 ? 0 : 1) && p.want),
        here = bound.filter((p) => dockFor(p, sideOf(p)) === ferry.at),
        riding = people.filter((p) => p.seat >= 0),
        /* hold on while somebody is at the rail or on the way down and there is a seat for him */
        boarding = here.some((p) => p.claim >= 0 || (dir > 0 ? p.s >= p.rail - 0.01 : p.s <= p.top + 0.01)),
        full = riding.length >= SEATS.length,
        elsewhere = bound.length > here.length,
        fetch = !riding.length && !here.length && (elsewhere || (dir < 0 && !bound.length && ferry.at !== 0));
      if (ferry.rest > 2 && ((riding.length && (full || !boarding)) || fetch)) {
        ferry.to = 1 - ferry.at;
        ferry.rest = 0;
      }
    }
    const ease = smooth(0, 1, ferry.at),
      x = lerp(cow.g.position.x + 4.8, 8, ease),
      z = lerp(cow.g.position.z + 6.6, -5, ease);
    dinghy.visible = true;
    dinghy.position.set(x, waveHeight(x, z), z);
    const way = Math.atan2(-(-5 - cow.g.position.z - 6.6), 8 - cow.g.position.x - 4.8);
    ferry.heading = way + (ferry.to ? 0 : Math.PI);
    dinghy.rotation.y = ferry.heading;
  }

  /* one man's progress along his route: up, over, waiting at the rail for the dinghy, and on */
  function walk(p, dir, dt, hurry) {
    if (p.seat >= 0) {
      if (docked() && ferry.rest > 0) {
        const side = dir > 0 ? 1 : 0;
        if (dockFor(p, side) === ferry.at) {
          p.seat = -1;
          p.s = side ? p.gap + 0.001 : p.gap;
        }
      }
      return;
    }
    let left = p.s,
      i = 0;
    while (i < p.legs.length - 1 && left > p.legs[i].d) left -= p.legs[i++].d;
    const kind = p.legs[i].kind,
      pace = PACE * (kind === "climb" ? 0.4 : kind === "rise" ? 0.5 : 1) * hurry;
    let s = clamp(p.s + dir * pace * dt, 0, p.length);
    const side = sideOf(p),
      boarding = dir > 0 ? side === 0 : side === 1,
      brink = dir > 0 ? p.rail : p.top; /* the top of the side he is leaving by */
    /* a man only starts down the side once there is a seat saved for him */
    if (!boarding) p.claim = -1;
    else {
      if (p.claim < 0 && docked() && dockFor(p, side) === ferry.at) {
        const free = SEATS.map((_, n) => n).filter((n) => !people.some((o) => o.seat === n || o.claim === n));
        if (free.length && (dir > 0 ? s >= brink : s <= brink)) p.claim = free[0];
      }
      if (p.claim < 0) {
        if (dir > 0 ? p.s <= brink && s > brink : p.s >= brink && s < brink) s = brink;
      } else if (dir > 0 ? s >= p.gap : s <= p.gap + 0.001) {
        p.seat = p.claim;
        p.claim = -1;
        s = dir > 0 ? p.gap : p.gap + 0.001;
      }
    }
    p.s = s;
  }

  /* stepping into or out of the dinghy takes a moment */
  function settle(p, dt) {
    const seated = p.seat >= 0,
      at = p.c.g.position;
    if (seated !== p.seated && p.shown) {
      p.from.copy(p.last);
      p.mix = 0;
    }
    p.seated = seated;
    p.shown = p.c.g.visible;
    if (p.mix < 1) {
      p.mix = Math.min(1, p.mix + dt / 0.8);
      at.lerpVectors(p.from, v.copy(at), p.mix);
    }
    p.last.copy(at);
  }

  function place(p, staying) {
    const c = p.c;
    if (p.seat >= 0) {
      const [sx, sz] = SEATS[p.seat];
      v.set(sx, -0.15, sz).applyAxisAngle(UP, ferry.heading);
      c.g.position.copy(cow.dinghy.position).add(v);
      c.g.quaternion.setFromAxisAngle(UP, ferry.heading + (sx > 1 ? Math.PI : 0));
      c.g.visible = true;
      pose(p, false, false, true);
      return;
    }
    c.g.visible = p.s > 0;
    if (!c.g.visible) return;
    let left = p.s,
      i = 0;
    while (i < p.legs.length - 1 && left > p.legs[i].d) left -= p.legs[i++].d;
    const leg = p.legs[i],
      u = clamp(left / leg.d, 0, 1),
      climbing = leg.kind === "climb";
    v.lerpVectors(leg.a, leg.b, u);
    /* the side bulges, so a climber follows it round instead of passing through */
    if (climbing) v.z += Math.sign(leg.b.z + leg.a.z) * Math.sin(u * Math.PI) * 0.6;
    leg.f.updateMatrixWorld();
    c.g.position.copy(leg.f.localToWorld(v));
    const there = p.s >= p.length,
      /* climbing, they face the boat whichever way they are going */
      toBoat = i === 2 ? bearing(leg.b, leg.a) : null; /* down his own side, back to the water */
    const yaw = there
      ? p.face
      : toBoat !== null
        ? toBoat
        : bearing(leg.a, leg.b) + (staying || climbing || leg.kind === "rise" ? 0 : Math.PI);
    c.g.quaternion.copy(leg.f.quaternion).multiply(q.setFromAxisAngle(UP, yaw));
    const moving = !there && p.moved;
    pose(p, moving || (!there && climbing), climbing, false);
  }

  /* what gets written down while they are about it, dealt like cards so that none comes round early */
  const SAID = [
    "Their cook hands across two fresh loaves. Ours returns a pot of coffee.",
    "Cards on the foredeck. The Pelican's bosun is winning.",
    "Photographs from home are passed round and admired.",
    "Our chief and theirs compare notes on diesels, at length.",
    "A haircut is under way on the Pelican's casing.",
    "Their doctor inspects a sore tooth and agrees that it is one.",
    "A bag of letters goes over, to be posted some day.",
    "Somebody has produced a mouth organ.",
    "Two lookouts trade tall stories across the water.",
    "Tinned peaches go across in exchange for tobacco.",
    "A tin of biscuits makes the rounds and comes back empty.",
    "The navigators disagree politely about our position.",
  ];
  let pile = [],
    nextSaid = 0,
    fresh = true;

  /* everyone back where he came from and the dinghy alongside her again */
  const home = () => people.every((p) => p.s <= 0 && p.seat < 0) && ferry.at === 0;

  function step(dt) {
    const m = state.meet,
      ph = m ? m.phase : "",
      staying = ph === "company",
      visiting = staying || ph === "recall";
    if (fresh) {
      /* opened again while already in company: everyone is in their place */
      if (visiting)
        people.forEach((p) => {
          p.s = p.length;
          p.seat = -1;
        });
      fresh = false;
    }
    /* going down with the boat there is no time for the dinghy, and they run */
    const diving = state.dive !== "Surface",
      hurry = diving ? 3 : 1;
    if (!visiting || (diving && sub.below > 0.5)) {
      people.forEach((p) => {
        p.s = 0;
        p.seat = p.claim = -1;
        p.c.g.visible = p.shown = false;
        p.mix = 1;
      });
      ferry.at = ferry.to = ferry.rest = 0;
    } else {
      const dir = staying ? 1 : -1;
      people.forEach((p) => {
        p.want = staying ? p.s < p.length && m.t > p.delay : p.s > 0;
        const was = p.s;
        if (p.want || p.seat >= 0) walk(p, dir, dt, hurry);
        p.moved = Math.abs(p.s - was) > 1e-4;
      });
      ply(dt, dir);
      people.forEach((p) => {
        place(p, staying);
        settle(p, dt);
      });
    }
    if (staying) {
      if (m.t < nextSaid - 90) nextSaid = 0; /* a new visit starts the clock afresh */
      if (!nextSaid) nextSaid = m.t + 20;
      else if (m.t >= nextSaid) {
        if (!pile.length) pile = SAID.map((s) => [Math.random(), s]).sort((a, b) => a[0] - b[0]);
        log(pile.pop()[1]);
        nextSaid = m.t + rand(50, 90);
      }
    } else nextSaid = 0;
  }
  return { step, people, home, ferry };
})();
