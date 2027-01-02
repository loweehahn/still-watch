"use strict";
/* ---------- ice: floes and bergs in cold high latitudes ----------
   In live weather, bergs drift into sight at 2 degrees or less and broken sheet ice forms at -5 or less, both only
   poleward of 40 degrees, where such ice is met. The Ice set weather shows both. We steer down an open lead and
   alter course round bergs, and round fields of thick ice that form at -12 or less, so nothing touches her. */
const ICE_LAT = 40,
  BERG_AT = 2,
  SHEET_AT = -5,
  THICK_AT = -12;
const iceNow = () => {
  if (state.weather === "Ice") return { bergs: true, sheets: true, thick: true };
  const cold = state.weather === "Live" && Math.abs(LIVE.lat || 0) >= ICE_LAT;
  return {
    bergs: cold && LIVE.temp <= BERG_AT,
    sheets: cold && LIVE.temp <= SHEET_AT,
    thick: cold && LIVE.temp <= THICK_AT,
  };
};
const iceField = (function () {
  const FLOES = 720,
    LEAD = 30 /* metres of open water each side of us */,
    SPAN = 560,
    snow = mat(0xb9c9d1, { rough: 0.9, wear: 0, metal: 0 }),
    glacier = mat(0xd3e0e4, { rough: 0.6, wear: 0, metal: 0 }),
    blue = mat(0x9ec4cf, { rough: 0.45, wear: 0, metal: 0 }); /* old dense ice, washed at the waterline */

  /* a floe: a ragged slab, mostly under water */
  function slab(sides) {
    const p = [],
      edge = Array.from({ length: sides }, (_, i) => {
        const a = ((i + rand(-0.3, 0.3)) / sides) * TAU,
          r = rand(0.62, 1.15);
        return [Math.cos(a) * r, Math.sin(a) * r];
      });
    /* three rings out from the middle, the top heaped and hummocked, the rim low to the water */
    const rings = [
      [0, 0.5],
      [0.45, 0.42],
      [0.8, 0.46],
      [1, 0.22],
      [1.04, -0.7],
    ].map(([k, h]) =>
      edge.map(([x, z]) => V3(x * k, h + (k && k < 1 ? rand(-0.22, 0.34) : rand(0, 0.08)), z * k)),
    );
    for (let n = 0; n < rings.length - 1; n++)
      for (let i = 0; i < sides; i++) {
        const a = rings[n][i],
          b = rings[n][(i + 1) % sides],
          c = rings[n + 1][i],
          d = rings[n + 1][(i + 1) % sides];
        p.push(a, b, c, b, d, c);
      }
    const g = new THREE.BufferGeometry().setFromPoints(p);
    g.computeVertexNormals();
    return g;
  }
  /* scattered so that the pack thickens away from the lead */
  const abeam = () => (Math.random() < 0.5 ? -1 : 1) * (LEAD + Math.pow(Math.random(), 1.4) * 330);
  const sheets = [0, 1, 2].map(() => {
    const mesh = new THREE.InstancedMesh(slab(13), snow, FLOES / 3);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.visible = false;
    scene.add(mesh);
    const floes = Array.from({ length: FLOES / 3 }, () => ({
      x: rand(-SPAN, SPAN),
      z: abeam(),
      r: 1.2 + Math.pow(Math.random(), 2.2) * 12,
      turn: rand(0, TAU),
    }));
    return { mesh, floes };
  });

  /* a berg, one unit in radius and about one high: fluted and broken cliffs, a wave-cut notch at the
     waterline, a top that is flat, peaked or sloping by kind, and far more of it below than above. `metre` is
     one metre of height in its own units, so the notch is the same size on every berg. */
  function block(kind, metre) {
    const N = 128,
      ph = Array.from({ length: 12 }, () => rand(0, TAU)),
      lean = rand(0, TAU);
    /* the outline seen from above: bays and headlands, then gullies down the faces and finer breaks in them */
    const outline = (a) =>
      1 + 0.14 * Math.sin(2 * a + ph[0]) + 0.09 * Math.sin(3 * a + ph[1]) + 0.05 * Math.sin(7 * a + ph[2]);
    const flute = (a) => 0.05 * Math.pow(Math.abs(Math.sin(8.5 * a + ph[3] + Math.sin(3 * a))), 0.4) - 0.04;
    const broken = (a, v) =>
      0.014 * Math.sin(13 * a + ph[6] + v * 9) +
      0.01 * Math.sin(23 * a + ph[7] - v * 17) +
      0.007 * Math.sin(37 * a + ph[8] + v * 31);
    const peaks = Array.from({ length: kind === "peaked" ? 3 : 0 }, (_, i) => ({
      x: Math.cos(lean + i * 2.2) * rand(0.15, 0.5),
      z: Math.sin(lean + i * 2.2) * rand(0.15, 0.5),
      h: i ? rand(0.45, 0.8) : 1.15,
      w: rand(0.22, 0.38),
    }));
    const top = (x, z) => {
      const rough =
        0.03 * Math.sin(x * 9 + ph[4]) * Math.sin(z * 8 + ph[5]) +
        0.016 * Math.sin(x * 21 + z * 17 + ph[9]) +
        0.01 * Math.sin(x * 33 - z * 41 + ph[10]);
      const along = x * Math.cos(lean) + z * Math.sin(lean);
      if (kind === "tabular") return 0.86 + 0.07 * along + rough;
      if (kind === "sloped") return 0.55 + 0.42 * along + 0.1 * Math.sin(x * 4 + ph[4]) + rough * 1.5;
      return (
        0.24 +
        peaks.reduce(
          (h, k) =>
            Math.max(h, k.h * Math.pow(Math.max(0, 1 - Math.hypot(x - k.x, z - k.z) / (k.w * 2.2)), 1.3)),
          0,
        ) +
        rough * 2.5
      );
    };
    const ring = (f, y, cut, v = 0) =>
      Array.from({ length: N }, (_, i) => {
        const a = (i / N) * TAU,
          r = outline(a) * f * (1 + cut * (flute(a) + broken(a, v)) + rand(-0.0015, 0.0015));
        const x = Math.cos(a) * r,
          z = Math.sin(a) * r;
        return V3(x, typeof y === "function" ? y(x, z) : y, z);
      });
    const foot = 2.4 * metre;
    const cliff = (k) => (x, z) => foot + (top(x, z) - foot) * k + 0.012 * Math.sin(x * 27 + z * 23 + k * 40);
    const rings = [
      ring(0, -2.2, 0),
      ring(0.55, -1.9, 0),
      ring(1.08, -1.1, 1),
      ring(1.14, -0.35, 1),
      ring(1, -1.2 * metre, 1),
      ring(0.95, 0.7 * metre, 1),
      ring(0.985, foot, 1.2),
      ...[0.14, 0.28, 0.42, 0.56, 0.7, 0.84, 0.94].map((k) => ring(0.985 - k * 0.07, cliff(k), 1.5, k)),
      ring(0.9, cliff(1), 1, 1),
      ...[0.84, 0.74, 0.62, 0.5, 0.37, 0.24, 0.11, 0].map((f) => ring(f, top, 0)),
    ];
    const p = [],
      g = new THREE.BufferGeometry();
    /* bands, from the keel up: which ice each is made of */
    for (let n = 0; n < rings.length - 1; n++) {
      const start = p.length;
      for (let i = 0; i < N; i++) {
        const a = rings[n][i],
          b = rings[n][(i + 1) % N],
          c = rings[n + 1][i],
          d = rings[n + 1][(i + 1) % N];
        p.push(a, c, b, b, c, d);
      }
      g.addGroup(start, p.length - start, n < 6 ? 2 : n < 14 ? 1 : 0);
    }
    g.setFromPoints(p);
    g.computeVertexNormals();
    soften(g, p);
    return g;
  }
  /* part way from hard facets to a smooth skin, so the faces read as broken ice and not as a chequer board */
  function soften(g, points) {
    const n = g.attributes.normal,
      sum = new Map(),
      v = V3(0, 0, 0),
      own = V3(0, 0, 0);
    points.forEach((p, i) => {
      if (!sum.has(p)) sum.set(p, V3(0, 0, 0));
      sum.get(p).add(v.fromBufferAttribute(n, i));
    });
    points.forEach((p, i) => {
      own.fromBufferAttribute(n, i).multiplyScalar(0.35);
      v.copy(sum.get(p)).normalize().multiplyScalar(0.65).add(own).normalize();
      n.setXYZ(i, v.x, v.y, v.z);
    });
  }
  const KINDS = ["tabular", "peaked", "sloped"],
    FAR = 1500; /* beyond this nothing is drawn, so things come and go unseen */
  /* which style, how big and where are all drawn afresh on every load */
  function berg(r, tall) {
    const kind = KINDS[Math.floor(Math.random() * KINDS.length)],
      h = r * tall * (kind === "peaked" ? 1.25 : 1),
      mesh = new THREE.Mesh(block(kind, 1 / h), [snow, glacier, blue]);
    mesh.visible = false;
    mesh.userData.size = V3(r * rand(1, 1.5), h, r * rand(0.75, 1));
    mesh.userData.sink = h * 1.4; /* enough to hide the highest peak */
    mesh.userData.reach = Math.max(mesh.userData.size.x, mesh.userData.size.z) * 1.3;
    mesh.rotation.y = rand(0, TAU);
    scene.add(mesh);
    return mesh;
  }
  /* from small lumps to a couple of great ones; the bigger, the farther off. Three lesser ones are kept back
     to lie ahead. */
  const slots = Array.from({ length: 14 }, (_, i) => i).sort(() => Math.random() - 0.5);
  /* neighbours along the way lie on opposite sides, so neither beam is left bare */
  const flip = Math.random() < 0.5 ? -1 : 1;
  const bergs = slots.map((slot, i) => {
    const r = i < 2 ? rand(90, 125) : 9 + Math.pow(Math.random(), 1.6) * 90,
      mesh = berg(r, rand(0.24, 0.48));
    mesh.position.set(
      -1300 + slot * 200 + rand(-90, 90),
      0,
      (slot % 2 ? 1 : -1) * flip * (Math.max(190, r * 4.5) + rand(0, 330)),
    );
    return mesh;
  });
  const hazards = [0, 1, 2].map(() => {
    const mesh = berg(rand(14, 42), rand(0.4, 0.65));
    mesh.userData.parked = true;
    return mesh;
  });

  /* fields of thick ice: heaped slabs standing well out of the water, too much for her to push through */
  const FIELD = 80 /* metres across the middle to the edge */,
    chunk = slab(11);
  const fields = [1, -1].map((side) => {
    const mesh = new THREE.InstancedMesh(chunk, snow, 40),
      m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      e = new THREE.Euler();
    for (let i = 0; i < 40; i++) {
      const a = rand(0, TAU),
        d = Math.sqrt(Math.random()) * FIELD,
        r = rand(7, 18);
      e.set(rand(-0.12, 0.12), rand(0, TAU), rand(-0.12, 0.12));
      mesh.setMatrixAt(
        i,
        m.compose(
          V3(Math.cos(a) * d, rand(0, 0.5), Math.sin(a) * d),
          q.setFromEuler(e),
          V3(r, rand(1.6, 3.4), r),
        ),
      );
    }
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.userData = { size: V3(1, 1, 1), sink: 8, reach: FIELD + 15, parked: true };
    mesh.position.set(side * FAR, 0, 0);
    scene.add(mesh);
    return mesh;
  });
  const big = [...bergs, ...hazards, ...fields];

  const M4 = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    E = new THREE.Euler(),
    P = V3(0, 0, 0),
    S = V3(1, 1, 1);
  let grown = 0 /* bergs */,
    packed = 0 /* sheets */,
    thickened = 0,
    seen = iceNow().bergs /* not news again after a reload */,
    first = true,
    sailed = course,
    due = 40 /* seconds under way before the next one lies across our path */,
    round = null; /* the alteration we are making */

  /* a turn of ours swings everything round us */
  function swing(o, cos, sin) {
    const x = o.x * cos + o.z * sin;
    o.z = o.z * cos - o.x * sin;
    o.x = x;
  }

  /* now and then something lies ahead; we alter away from it and come back once it is astern */
  function steer(dt, flow) {
    if (round && state.course !== round.set) round = null; /* another order has been given */
    const threat = big
      .filter(
        (o) =>
          o.visible &&
          o.position.x > 0 &&
          o.position.x < 800 &&
          Math.abs(o.position.z) < o.userData.reach + 40 &&
          (sub.d < 11 || !fields.includes(o)),
      )
      .sort((a, b) => a.position.x - b.position.x)[0];
    /* come back once it is astern and nothing else is in the way */
    if (round && !threat) {
      const o = round.what;
      if (o.position.x < -o.userData.reach * 0.5 || !o.visible) {
        state.course = round.back;
        log("The ice is abaft the beam. Back to our course.");
        round = null;
      }
    }
    if (flow > -0.5) return;
    due -= dt;
    if (due < 0 && !round) {
      const spare = big.filter((o) => o.userData.parked);
      /* thick ice only matters near the surface, and takes its turn when there is any */
      const thick = spare.filter((o) => fields.includes(o) && sub.d < 11 && thickened > 0.9),
        pool = thick.length && Math.random() < 0.5 ? thick : spare.filter((o) => !fields.includes(o));
      if (pool.length) {
        const o = pool[Math.floor(Math.random() * pool.length)];
        o.position.set(1350, 0, rand(-40, 40)); /* below the horizon, to rise into sight as we close */
        o.userData.parked = false;
        due = rand(200, 420);
      }
    }
    /* one alteration at a time: let her steady before judging whether it was enough */
    if (!threat || Math.abs(((state.course - course + 540) % 360) - 180) > 0.5) return;
    const same = round && round.what === threat,
      side = same ? round.side : threat.position.z >= 0 ? -1 : 1 /* +1 is a turn to starboard */,
      miss = threat.userData.reach + 55 - Math.abs(threat.position.z),
      angle = clamp(Math.round((Math.atan2(miss, threat.position.x) * 180 * 1.2) / Math.PI), 6, 50),
      set = (Math.round(state.course + side * angle) + 360) % 360;
    if (!same)
      log(
        (fields.includes(threat) ? "Thick ice ahead." : "Berg ahead.") +
          " Altering " +
          angle +
          " degrees to " +
          (side > 0 ? "starboard." : "port."),
      );
    round = { what: threat, side, set, back: round ? round.back : state.course };
    state.course = set;
  }

  function step(dt, flow) {
    const now = iceNow(),
      /* a heavy sea breaks the sheets up */
      wantSheets = now.sheets && wx.sea < 1.4 ? 1 : 0,
      ease = first ? 1 : Math.min(1, dt / 12);
    thickened += ((now.thick && wantSheets ? 1 : 0) - thickened) * ease;
    first = false;
    const turned = ((((course - sailed + 540) % 360) - 180) * Math.PI) / 180,
      cos = Math.cos(turned),
      sin = Math.sin(turned);
    sailed = course;
    grown += ((now.bergs ? 1 : 0) - grown) * ease;
    packed += (wantSheets - packed) * ease;
    if (now.bergs && !seen)
      log(now.sheets ? "Pack ice and bergs. We keep to the open lead." : "Bergs in sight.");
    seen = now.bergs;
    big.forEach((o) => {
      const amount = fields.includes(o) ? thickened : grown,
        at = o.position;
      swing(at, cos, sin);
      o.rotation.y += turned;
      if (!o.userData.parked) {
        at.x += flow * dt;
        if (hazards.includes(o) || fields.includes(o)) {
          o.userData.parked = at.x < -FAR || at.x > FAR || Math.abs(at.z) > FAR;
        } else {
          if (Math.abs(at.x) > FAR) at.x -= Math.sign(at.x) * FAR * 2;
          if (Math.abs(at.z) > FAR) at.z -= Math.sign(at.z) * FAR * 2;
        }
      }
      /* far off it stands hull down, and lifts over the horizon as we close; it is never shrunk */
      const down = smooth(950, 1450, Math.hypot(at.x, at.z));
      at.y = -(down + 1 - amount) * o.userData.sink;
      o.visible = !o.userData.parked && amount > 0.02 && down < 1;
      o.scale.copy(o.userData.size);
    });
    steer(dt, flow);
    /* nothing may sit where the Pelican is */
    const other = cow.g.visible ? cow.g.position : null;
    sheets.forEach(({ mesh, floes }) => {
      mesh.visible = packed > 0.02;
      floes.forEach((f, i) => {
        swing(f, cos, sin);
        f.turn += turned;
        f.x += flow * dt;
        if (f.x < -SPAN) {
          f.x += SPAN * 2;
          f.z = abeam();
        }
        if (f.x > SPAN) f.x -= SPAN * 2;
        if (Math.abs(f.z) > 380) f.z -= Math.sign(f.z) * 760;
        /* the bow wave shoulders loose floes out of the way */
        if (Math.abs(f.x) < 150 && Math.abs(f.z) < LEAD) f.z += (f.z < 0 ? -6 : 6) * dt;
        if (!mesh.visible) return;
        const clear = !other || Math.abs(f.x - other.x) > 55 + f.r || Math.abs(f.z - other.z) > 16 + f.r,
          near = Math.abs(f.x) < 260 && Math.abs(f.z) < 200,
          y = near ? waveHeight(f.x, f.z) : 0,
          r = clear ? f.r * packed : 0;
        E.set(
          near ? (waveHeight(f.x, f.z - 3) - y) * 0.12 : 0,
          f.turn,
          near ? (waveHeight(f.x + 3, f.z) - y) * 0.12 : 0,
        );
        mesh.setMatrixAt(
          i,
          M4.compose(P.set(f.x, y, f.z), Q.setFromEuler(E), S.set(r, r && Math.min(1, 0.25 + r * 0.08), r)),
        );
      });
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
    });
  }
  return { step, sheets, bergs, hazards, fields };
})();
