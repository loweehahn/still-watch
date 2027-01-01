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
  /* a rope ladder from each boat's boarding rail to the water, lying out over the bulge of the hull. Heights on it
     are measured along the ladder from the bottom */
  const ladders = new Map();
  function ladderFor(f, foot, head) {
    const old = ladders.get(f);
    if (old) return old;
    const out = Math.sign(foot.z + head.z),
      pts = [],
      run = [0];
    for (let i = 0; i <= 24; i++) {
      const v = V3(0, 0, 0).lerpVectors(foot, head, i / 24);
      v.z += out * Math.sin((i / 24) * Math.PI) * 0.6;
      if (i) run.push(run[i - 1] + v.distanceTo(pts[i - 1]));
      pts.push(v);
    }
    const length = run[24];
    const point = (h, v) => {
      const d = clamp(h, 0, length);
      let i = 1;
      while (i < 24 && run[i] < d) i++;
      return v.lerpVectors(pts[i - 1], pts[i], (d - run[i - 1]) / (run[i] - run[i - 1] || 1));
    };
    const g = new THREE.Group();
    g.userData.live = true;
    f.add(g);
    [-0.2, 0.2].forEach((dx) => {
      for (let i = 1; i <= 24; i++)
        limb(
          V3(pts[i - 1].x + dx, pts[i - 1].y, pts[i - 1].z),
          V3(pts[i].x + dx, pts[i].y, pts[i].z),
          0.016,
          0.016,
          M.dark,
          g,
        );
    });
    for (let h = 0.25; h < length; h += RUNG) {
      const v = point(h, V3(0, 0, 0));
      limb(V3(v.x - 0.22, v.y, v.z), V3(v.x + 0.22, v.y, v.z), 0.022, 0.022, M.rail, g);
    }
    bake(g);
    g.traverse((o) => {
      if (o.isMesh) o.layers.enable(1);
    });
    g.visible = false;
    const made = { g, point, length, toward: Math.sign(head.z - foot.z) };
    ladders.set(f, made);
    return made;
  }
  /* a figure `h` up a side ladder: where its feet are, how far it leans in to the slope, and its limbs */
  const P0 = V3(0, 0, 0),
    P1 = V3(0, 0, 0);
  function onSide(l, h, at) {
    const feet = l.point(h, P0),
      fx = feet.z * l.toward,
      fy = feet.y;
    l.point(h + 1.5, P1); /* lean by the line from feet to hands */
    /* upright again as he reaches the top */
    const w = smooth(0, 1.3, l.length - h),
      lean = Math.min(Math.atan2(Math.abs(P1.z - feet.z), Math.max(P1.y - fy, 0.01)), 0.8) * w,
      cos = Math.cos(lean),
      sin = Math.sin(lean);
    at.set(feet.x, fy + 0.22 * sin * w, feet.z - l.toward * 0.22 * cos * w);
    const pose = ladderPose(
      h,
      0.25,
      l.length,
      (r) => {
        const q = l.point(r, P1),
          t = q.z * l.toward - fx,
          y = q.y - fy;
        return [t * cos - y * sin + 0.22, t * sin + y * cos];
      },
      4 /* hands lower than on an upright ladder */,
    );
    pose.hip = lerp(STAND, pose.hip, w);
    pose.legs = pose.legs.map((v) => v.map((x) => x * w));
    pose.arms = pose.arms.map((v) => v.map((x) => x * w));
    return { pose, lean };
  }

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
    const leg = (f, a, b, kind) => ({
      f,
      a,
      b,
      kind,
      d: a.distanceTo(b),
      ladder: kind === "climb" ? (a.y < b.y ? ladderFor(f, a, b) : ladderFor(f, b, a)) : null,
    });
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
    /* in the heat they leave the deck at once: from where they came aboard, across to the hatch and down */
    const top = pts[0],
      mouth = V3(top.x, top.y, 0),
      below = [leg(host, top, mouth, "walk"), leg(host, mouth, V3(top.x, top.y - 1.9, 0), "rise")];
    people.push({
      c,
      ours,
      habit,
      delay,
      legs: home.concat(away),
      below,
      inside: sum(below),
      b: 0 /* how far along the way below */,
      back: false /* walking back the way they came */,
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

  function pose(p, walking, hold, seated) {
    const c = p.c,
      sitting = seated || (c.sit && !walking),
      hip = seated ? SEAT_HIP : walking ? STAND : c.hip,
      /* each takes a turn to speak with their hands */
      talking = !walking && !seated && p.habit === "talk" && Math.sin(T * 0.7 + c.seed * 2.3) > 0.72,
      waving = !walking && !seated && p.habit === "wave" && Math.sin(T * 0.45 + c.seed) > -0.2,
      busy = walking || talking || waving || !!hold;
    c.held.visible = !busy;
    c.free.forEach((arm) => {
      arm.visible = busy;
      arm.rotation.set(0, 0, 0);
      arm.userData.fore.rotation.set(0, 0, 0);
    });
    const k = (p.s * Math.PI) / 0.65;
    c.legs.forEach((leg, n) => {
      const swing = Math.sin(k + n * Math.PI);
      leg.thigh.position.y = hip;
      leg.thigh.rotation.z = walking ? swing * 0.48 : sitting ? SIT.thigh : 0;
      leg.knee.rotation.z = walking ? -Math.max(0, Math.cos(k + n * Math.PI)) * 0.9 : sitting ? SIT.knee : 0;
      if (walking) c.free[n].rotation.z = -swing * 0.42;
    });
    if (hold)
      c.legs.forEach((leg, n) => {
        leg.thigh.position.y = hold.hip;
        [leg.thigh.rotation.z, leg.knee.rotation.z] = hold.legs[n];
        [c.free[n].rotation.z, c.free[n].userData.fore.rotation.z] = hold.arms[n];
      });
    if (talking) {
      c.free[1].rotation.z = 0.95 + Math.sin(T * 3.1 + c.seed) * 0.4;
      c.free[0].rotation.z = 0.3 + Math.sin(T * 2.3 + c.seed * 2) * 0.2;
    }
    if (waving) {
      c.free[1].rotation.z = 2.7;
      c.free[1].rotation.x = Math.sin(T * 5.5 + c.seed) * 0.4;
    }
    c.up.position.y = (hold ? hold.hip : hip) - c.hip + (hold ? 0 : Math.sin(T * 1.5 + c.seed) * 0.005);
    c.up.rotation.y = walking || hold ? 0 : Math.sin(T * 0.13 + c.seed * 3) * c.sweep;
    c.head.rotation.y = walking || hold ? 0 : Math.sin(T * 0.23 + c.seed) * c.look * 0.6;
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
    UP = V3(0, 1, 0),
    SIDEWAYS = V3(0, 0, 1);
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
    if (p.b >= p.inside - 0.001) {
      c.g.visible = false; /* in the other boat's mess */
      return;
    }
    const legs = p.b > 0 ? p.below : p.legs;
    let left = p.b > 0 ? p.b : p.s,
      i = 0;
    while (i < legs.length - 1 && left > legs[i].d) left -= legs[i++].d;
    const leg = legs[i],
      u = clamp(left / leg.d, 0, 1),
      climbing = leg.kind === "climb";
    const there = p.b === 0 && p.s >= p.length;
    let hold = null,
      lean = 0;
    if (leg.ladder) {
      const l = leg.ladder,
        h = (leg.a.y < leg.b.y ? u : 1 - u) * l.length;
      ({ pose: hold, lean } = onSide(l, h, v));
    } else {
      v.lerpVectors(leg.a, leg.b, u);
      if (leg.kind === "rise") {
        const floor = Math.max(leg.a.y, leg.b.y);
        hold = hatchPose(v.y, floor, smooth(0, 0.22, (floor - v.y) / (floor - Math.min(leg.a.y, leg.b.y))));
      }
    }
    leg.f.updateMatrixWorld();
    c.g.position.copy(leg.f.localToWorld(v));
    /* on a ladder they face the boat whichever way they are going */
    const yaw = there
      ? p.face
      : leg.ladder
        ? leg.a.y < leg.b.y
          ? bearing(leg.a, leg.b)
          : bearing(leg.b, leg.a)
        : bearing(leg.a, leg.b) + (staying || leg.kind === "rise" ? 0 : Math.PI);
    c.g.quaternion.copy(leg.f.quaternion).multiply(q.setFromAxisAngle(UP, yaw));
    if (lean) c.g.quaternion.multiply(q.setFromAxisAngle(SIDEWAYS, -lean));
    pose(p, !there && p.moved && !hold, hold, false);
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
  /* the same moments told from below, for hot days */
  const SAID_INDOORS = {
    "Cards on the foredeck. The Pelican's bosun is winning.":
      "Cards in the forward mess. The Pelican's bosun is winning.",
    "A haircut is under way on the Pelican's casing.": "A haircut is under way in the Pelican's mess.",
    "Two lookouts trade tall stories across the water.": "Two old hands trade tall stories over cold drinks.",
  };
  let pile = [],
    nextSaid = 0,
    fresh = true;

  /* everyone back where he came from and the dinghy alongside her again */
  const home = () => people.every((p) => p.s <= 0 && p.seat < 0) && ferry.at === 0;

  function step(dt) {
    const m = state.meet,
      ph = m ? m.phase : "",
      staying = ph === "company",
      visiting = staying || ph === "recall",
      /* in the heat they still call on each other, but sit below, where the air conditioning is */
      indoors = staying && tooHot();
    if (fresh) {
      /* opened again while already in company: everyone is in their place */
      if (visiting)
        people.forEach((p) => {
          p.s = indoors ? p.top : p.length;
          p.b = indoors ? p.inside : 0;
          p.seat = -1;
        });
      fresh = false;
    }
    /* going down with the boat there is no time for the dinghy, and they run */
    const diving = state.dive !== "Surface",
      hurry = diving ? 3 : 1;
    ladders.forEach((l) => {
      l.g.visible = visiting && !(diving && sub.below > 0.5);
    });
    if (!visiting || (diving && sub.below > 0.5)) {
      people.forEach((p) => {
        p.s = p.b = 0;
        p.seat = p.claim = -1;
        p.c.g.visible = p.shown = false;
        p.mix = 1;
      });
      ferry.at = ferry.to = ferry.rest = 0;
    } else {
      const dir = staying ? 1 : -1;
      people.forEach((p) => {
        const done = indoors ? p.b >= p.inside : p.b === 0 && p.s >= p.length;
        p.want = staying ? !done && m.t > p.delay : p.s > 0;
        const was = p.s,
          wasIn = p.b,
          step = PACE * hurry * dt;
        p.back = false;
        if (p.want || p.seat >= 0) {
          if (p.b > 0 || (indoors && p.seat < 0 && p.s === p.top)) {
            /* the way below, or back up it */
            p.b = clamp(p.b + (indoors ? step : -step) * (p.b > p.below[0].d ? 0.5 : 1), 0, p.inside);
            p.back = !indoors;
          } else if (indoors && p.seat < 0 && p.s > p.top) {
            p.s = Math.max(p.top, p.s - step); /* turned warm: back along the deck to the hatch */
            p.back = true;
          } else {
            walk(p, dir, dt, hurry);
            if (indoors && p.seat < 0 && p.s > p.top) p.s = p.top;
            p.back = !staying;
          }
        }
        p.moved = Math.abs(p.s - was) > 1e-4 || Math.abs(p.b - wasIn) > 1e-4;
      });
      ply(dt, dir);
      people.forEach((p) => {
        place(p, !p.back);
        settle(p, dt);
      });
    }
    if (staying) {
      if (m.t < nextSaid - 90) nextSaid = 0; /* a new visit starts the clock afresh */
      if (!nextSaid) nextSaid = m.t + 20;
      else if (m.t >= nextSaid) {
        if (!pile.length) pile = SAID.map((s) => [Math.random(), s]).sort((a, b) => a[0] - b[0]);
        const line = pile.pop()[1];
        log((indoors && SAID_INDOORS[line]) || line);
        nextSaid = m.t + rand(50, 90);
      }
    } else nextSaid = 0;
  }
  return { step, people, home, ferry };
})();
