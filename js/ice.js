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
    glacier = mat(0xcfe2e8, { rough: 0.6, wear: 0, metal: 0 });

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

  /* a berg: a lumpy block with a broken top, and far more of it below than above */
  function block(seed) {
    const g = new THREE.IcosahedronGeometry(1, 3),
      p = g.attributes.position,
      v = V3(0, 0, 0);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const lump =
        1 +
        0.28 * Math.sin(v.x * 3.1 + seed) * Math.sin(v.z * 2.7 + seed * 2) +
        0.17 * Math.sin(v.y * 6.3 + v.x * 4.9 + seed * 3) +
        0.09 * Math.sin(v.z * 11 + v.y * 9 + seed);
      v.multiplyScalar(lump);
      /* flat-topped above the water, deep and rounded below */
      v.y = v.y > 0 ? Math.min(v.y, 0.55 + 0.18 * Math.sin(v.x * 5 + seed)) : v.y * 2.6;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }
  const bergs = Array.from({ length: 9 }, (_, i) => {
    const mesh = new THREE.Mesh(block(i * 2.4 + 1), glacier),
      r = rand(18, 55);
    mesh.visible = false;
    mesh.userData.size = V3(r * rand(0.9, 1.6), r * rand(0.6, 1), r);
    mesh.position.set(-1300 + ((i + Math.random() * 0.6) / 9) * 2600, 0, (i % 2 ? 1 : -1) * rand(190, 620));
    mesh.rotation.y = rand(0, TAU);
    scene.add(mesh);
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
    mesh.userData.size = V3(1, 1, 1);
    mesh.position.set(side * 700, 0, side * 330);
    scene.add(mesh);
    return mesh;
  });
  const big = [...bergs, ...fields];
  big.forEach((o) => {
    o.userData.reach = fields.includes(o) ? FIELD + 15 : Math.max(o.userData.size.x, o.userData.size.z) * 1.4;
    o.userData.rise = 1;
  });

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
      const spare = big.filter((o) => o.visible && o.position.length() > 600);
      /* thick ice only matters near the surface, and takes its turn when there is any */
      const thick = spare.filter((o) => fields.includes(o) && sub.d < 11),
        pool = thick.length && Math.random() < 0.5 ? thick : spare.filter((o) => !fields.includes(o));
      if (pool.length) {
        const o = pool[Math.floor(Math.random() * pool.length)];
        o.position.set(750, 0, rand(-40, 40));
        o.userData.rise = 0;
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
      at.x += flow * dt;
      if (Math.abs(at.x) > 1300) at.x -= Math.sign(at.x) * 2600;
      if (Math.abs(at.z) > 700) at.z -= Math.sign(at.z) * 1400;
      o.userData.rise = Math.min(1, o.userData.rise + dt / 20);
      o.visible = amount > 0.02;
      o.scale.copy(o.userData.size).multiplyScalar(amount * o.userData.rise);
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
  return { step, sheets, bergs, fields };
})();
