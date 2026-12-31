"use strict";
/* ---------- in company: the two crews visit each other ----------
   While the Pelican lies alongside, men from each boat walk about the other's deck, sit over mugs, swap news and
   wave across, and the dinghy goes back and forth. Everyone walks back to the boarding point before she leaves. */
const social = (function () {
  const PACE = 1.4; /* metres a second */
  const people = [];
  /* `from` is where they step aboard, `way` the walk to their place, `look` what they face once there */
  function add(ours, way, look, delay, opts, habit) {
    const deck = ours ? (x) => deckY(x) + 0.03 : (x) => cow.deck(x) + 0.02;
    const pts = way.map(([x, z]) => V3(x, deck(x), z));
    const end = pts[pts.length - 1];
    const c = sailor(end.x, end.y, end.z, 0, Object.assign({ parent: ours ? boat : cow.g }, opts));
    c.g.traverse((o) => {
      if (o.isMesh) {
        o.layers.enable(1);
        o.castShadow = o.receiveShadow = true;
      }
    });
    c.g.visible = false;
    const legs = pts.slice(1).map((b, i) => ({ a: pts[i], b, d: pts[i].distanceTo(b) }));
    /* first they climb the side from the dinghy */
    const top = pts[0],
      out = Math.sign(top.z),
      foot = V3(top.x, ours ? 0.25 : 0.2, ours ? out * (deckHalf(top.x) + 1.5) : top.z + out * 0.9);
    legs.unshift({ a: foot, b: top, d: foot.distanceTo(top), climb: true });
    people.push({
      c,
      ours,
      habit,
      delay,
      legs,
      length: legs.reduce((n, l) => n + l.d, 0),
      face: bearing(end, V3(look[0], end.y, look[1])),
      s: 0,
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

  function pose(p, walking, climbing) {
    const c = p.c,
      sitting = c.sit && !walking,
      hip = walking ? STAND : c.hip,
      /* each takes a turn to speak with their hands */
      talking = !walking && p.habit === "talk" && Math.sin(T * 0.7 + c.seed * 2.3) > 0.72,
      waving = !walking && p.habit === "wave" && Math.sin(T * 0.45 + c.seed) > -0.2,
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

  /* the dinghy plies between the boats: a pause at each side, then across */
  function ferry(t) {
    const dinghy = cow.dinghy,
      u = (t % 60) / 60,
      back = u >= 0.5,
      across = smooth(0, 1, clamp(((u % 0.5) - 0.17) / 0.33, 0, 1)),
      way = back ? 1 - across : across; /* 0 at her side, 1 at ours */
    const x = lerp(cow.g.position.x + 4.8, 8, way),
      z = lerp(cow.g.position.z + 6.4, -5, way);
    dinghy.visible = true;
    dinghy.position.set(x, waveHeight(x, z), z);
    const dx = 8 - (cow.g.position.x + 4.8),
      dz = -5 - (cow.g.position.z + 6.4);
    dinghy.rotation.y = Math.atan2(-dz, dx) + (back ? Math.PI : 0);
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

  function step(dt) {
    const m = state.meet,
      ph = m ? m.phase : "",
      staying = ph === "company";
    if (fresh) {
      /* opened again while already in company: everyone is in their place */
      if (staying) people.forEach((p) => (p.s = p.length));
      fresh = false;
    }
    /* going down with the boat, they hurry */
    const hurry = state.dive === "Surface" ? 1 : 3;
    people.forEach((p) => {
      const slow = p.s < p.legs[0].d ? 0.4 : 1; /* a climb takes longer than a walk */
      if (staying && m.t > p.delay) p.s = Math.min(p.length, p.s + PACE * slow * dt);
      else if (!staying) p.s = Math.max(0, p.s - PACE * slow * 1.3 * hurry * dt);
      const gone = p.ours ? sub.below > 0.5 : cow.deep() >= 0.2;
      if (gone || (ph !== "company" && ph !== "recall")) p.s = 0;
      p.c.g.visible = p.s > 0;
      if (!p.c.g.visible) return;
      let left = p.s,
        i = 0;
      while (i < p.legs.length - 1 && left > p.legs[i].d) left -= p.legs[i++].d;
      const leg = p.legs[i];
      const u = clamp(left / leg.d, 0, 1);
      p.c.g.position.lerpVectors(leg.a, leg.b, u);
      /* the side bulges, so a climber follows it round instead of passing through */
      if (leg.climb) p.c.g.position.z += Math.sign(leg.b.z) * Math.sin(u * Math.PI) * 0.6;
      const walking = p.s < p.length;
      /* up or down the side, they always face the boat */
      p.c.g.rotation.y = walking ? bearing(leg.a, leg.b) + (staying || leg.climb ? 0 : Math.PI) : p.face;
      pose(p, walking, walking && leg.climb);
    });
    if (staying || ph === "recall") ferry(m.t);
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
  return { step, people };
})();
