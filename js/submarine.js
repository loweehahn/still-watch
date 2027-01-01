"use strict";
/* ---------- the Petrel ---------- */
const boat = new THREE.Group();
scene.add(boat);
const uBoatInv = TSL.uniform(new THREE.Matrix4()),
  uWet = TSL.uniform(0),
  uSnow = TSL.uniform(0),
  uClipY = TSL.uniform(-1e5);
function mat(color, extra) {
  const o = Object.assign({ color, rough: 0.56, metal: 0.16, wear: 0.25, boot: 0 }, extra),
    wear = o.wear,
    rough = o.rough,
    metal = o.metal,
    boot = o.boot;
  delete o.wear;
  delete o.rough;
  delete o.metal;
  delete o.boot;
  const m = new THREE.MeshStandardNodeMaterial(Object.assign(o, { roughness: rough, metalness: metal }));
  m.fog = false; /* mixed in below, so that it can be left out under water */
  weather(m, wear, boot);
  return m;
}
/* paint that has been to sea: blotches, rust, plate seams, salt, wet, and what the sky and water do to it */
function weather(m, wear, boot) {
  const {
    Fn,
    Discard,
    float,
    vec2,
    vec3,
    vec4,
    abs,
    max,
    min,
    mix,
    dot,
    pow,
    exp,
    fract,
    fwidth,
    clamp,
    length,
    normalize,
    reflect,
    select,
    smoothstep,
    step,
    texture,
    reference,
  } = TSL;
  const {
    positionWorld,
    positionView,
    normalWorld,
    cameraPosition,
    materialColor,
    materialRoughness,
    diffuseColor,
    roughness,
    output,
  } = TSL;
  const one = float(1),
    ship = uBoatInv.mul(vec4(positionWorld, 1)).xyz;
  const n1 = texture(ripples, ship.xy.mul(vec2(0.045, 0.11)).add(ship.z.mul(0.013))).b,
    n2 = texture(ripples, ship.xz.mul(0.19).add(ship.y.mul(0.07))).b;
  const wet = clamp(
    one.sub(smoothstep(0.25, uWet.mul(1.4).add(0.9), ship.y.add(n1.sub(0.5).mul(0.3)))).add(uWet.mul(0.75)),
    0,
    1,
  );
  /* lies on whatever faces the sky, in patches at first, and never where the sea washes */
  const lying = clamp(
    smoothstep(0.55, 0.95, normalWorld.y.add(n2.sub(0.5).mul(0.5)))
      .mul(smoothstep(0.9, 1.6, ship.y))
      .mul(smoothstep(0, 0.6, uSnow.mul(1.35).sub(n1.mul(0.85))))
      .mul(0.86),
    0,
    1,
  );
  m.colorNode = Fn(() => {
    Discard(positionWorld.y.lessThan(uClipY)); /* nothing below the surface is mirrored */
    const run = texture(ripples, vec2(ship.x.add(ship.z).mul(0.61), ship.y.mul(0.03))).b;
    let c = materialColor.mul(n1.sub(0.5).mul(0.13).add(n2.sub(0.5).mul(0.07)).mul(wear).add(1));
    const rust = smoothstep(0.7, 1, run)
      .mul(smoothstep(0.55, 1, n2))
      .mul(one.sub(smoothstep(0.2, 2.3, ship.y)))
      .mul(wear * 0.2);
    c = mix(c, vec3(0.3, 0.17, 0.09), clamp(rust, 0, 0.75));
    const wx1 = max(fwidth(ship.x), 1e-4),
      wy1 = max(fwidth(ship.y), 1e-4); /* plate seams, fading with distance */
    const seam = (v, gap, thick, w, far) =>
      one
        .sub(
          smoothstep(float(thick), w.mul(1.4).add(thick), abs(fract(v.div(gap).add(0.5)).sub(0.5)).mul(gap)),
        )
        .mul(clamp(float(far).div(w), 0, 1));
    const seams = max(seam(ship.x, 2.4, 0.012, wx1, 0.05), seam(ship.y, 0.92, 0.01, wy1, 0.04));
    c = c.mul(one.sub(seams.mul(0.17 * wear)));
    const salt = exp(pow(abs(ship.y.sub(0.85).sub(n2.sub(0.5).mul(0.3)).div(0.13)), 2).negate());
    c = mix(c, vec3(0.62, 0.64, 0.62), salt.mul(wear).mul(n1.mul(0.14).add(0.04)));
    c = c.mul(one.sub(wet.mul(0.24)));
    if (boot > 0) c = mix(c.mul(vec3(0.3, 0.33, 0.36)), c, step(0.05, ship.y)); /* dark below the waterline */
    return mix(c, vec3(0.76, 0.8, 0.85), lying);
  })();
  const slick = clamp(mix(materialRoughness.add(n2.sub(0.5).mul(0.08 * wear)), float(0.2), wet), 0.06, 1);
  m.roughnessNode = mix(slick, float(0.92), lying);
  m.outputNode = Fn(() => {
    const Nw = normalWorld,
      Vw = normalize(cameraPosition.sub(positionWorld)),
      Rw = reflect(Vw.negate(), Nw);
    const gloss = one.sub(roughness),
      F = pow(one.sub(max(dot(Nw, Vw), 0)), 5)
        .mul(0.96)
        .add(0.04);
    /* in air: the sky's reflection, then haze */
    const mirrored = select(
      Rw.y.greaterThan(0),
      skyColour(normalize(vec3(Rw.x, max(Rw.y, 0.02), Rw.z))),
      mix(U.uHorizon.mul(0.42), vec3(0.015, 0.06, 0.08), min(Rw.y.mul(-3), 1)),
    );
    const env = mix(mix(U.uHorizon, U.uZenith, 0.4), min(mirrored, vec3(3)), gloss);
    let air = output.rgb.add(env.mul(F.mul(gloss).mul(gloss).mul(0.95).add(gloss.mul(0.035))));
    const thick = reference("density", "float", scene.fog).mul(positionView.z.negate());
    air = mix(air, reference("color", "color", scene.fog), one.sub(exp(thick.mul(thick).negate())));
    /* in water: dimmed with depth, sunlight focused by the waves, then the murk in between */
    const k1 = texture(
        ripples,
        positionWorld.xz.mul(0.045).add(vec2(U.uTime.mul(0.021), U.uTime.mul(0.013))),
      ).b,
      k2 = texture(ripples, positionWorld.zx.mul(0.057).sub(vec2(U.uTime.mul(0.017), 0))).b;
    const net = pow(one.sub(min(abs(k1.sub(k2)).mul(2.4), 1)), 5)
      .mul(max(Nw.y, 0))
      .mul(exp(min(positionWorld.y, 0).mul(0.045)))
      .mul(U.uLight)
      .mul(one.sub(U.uOver));
    let sea = output.rgb.mul(sunlit(positionWorld.y)).mul(net.mul(2.4).add(1.15));
    sea = sea
      .add(waterGlow(Nw, positionWorld.y).mul(diffuseColor.rgb).mul(0.75))
      .add(waterGlow(Rw, positionWorld.y).mul(F).mul(gloss).mul(0.5))
      .add(
        diffuseColor.rgb
          .mul(sunlit(positionWorld.y))
          .mul(
            pow(max(dot(Nw, Vw), 0), 2)
              .mul(1.1)
              .add(0.2),
          )
          .mul(U.uFill),
      );
    sea = mix(
      waterGlow(Vw.negate(), cameraPosition.y),
      sea,
      exp(length(cameraPosition.sub(positionWorld)).mul(U.uMurk).negate()),
    );
    return vec4(mix(air, sea, U.uUnder), output.a);
  })();
}
const M = {
  hull: mat(0x727c82, { side: THREE.DoubleSide, wear: 0.85, rough: 0.64, metal: 0.14, boot: 1 }),
  tower: mat(0x808a90, { side: THREE.DoubleSide, wear: 0.8, rough: 0.55, metal: 0.22 }),
  trim: mat(0x586268),
  fin: mat(0x283036, { side: THREE.DoubleSide, wear: 0.5 }),
  dark: mat(0x1d282e, { rough: 0.42, metal: 0.4 }),
  deck: mat(0x454e55, { side: THREE.DoubleSide, wear: 0.7, rough: 0.7 }),
  rail: mat(0x8d9a9c, { rough: 0.36, metal: 0.55 }),
  screw: mat(0x9a9c90, { rough: 0.3, metal: 0.62, wear: 0.55 }),
  cream: mat(0xe4dcc8, { wear: 0 }),
  oil: mat(0xe2ae2c, { rough: 0.38, wear: 0, metal: 0 }),
  skin: mat(0xc99a78, { rough: 0.7, wear: 0, metal: 0 }),
  navy: mat(0x243447, { rough: 0.82, wear: 0, metal: 0 }),
};
function add(geo, m, x, y, z, parent) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  (parent || boat).add(o);
  return o;
}
function bar(a, b, r, m, parent) {
  const d = b.clone().sub(a),
    o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), m);
  o.position.copy(a).addScaledVector(d, 0.5);
  o.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize());
  (parent || boat).add(o);
  return o;
}
/* Type XXI: 76.7 m long, 6.6 m in the beam. Proportions are read off the US Navy side and plan drawing
   and the Portsmouth Naval Shipyard design study, then checked against photographs of the class. */
const HL = 38.35;
function curve(pts) {
  /* smooth curve through measured points, without overshoot */
  const n = pts.length,
    d = [],
    m = [];
  for (let i = 0; i < n - 1; i++) d[i] = (pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]);
  for (let i = 0; i < n; i++)
    m[i] = i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (!d[i]) {
      m[i] = m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i],
      b = m[i + 1] / d[i],
      s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0;
    while (x > pts[i + 1][0]) i++;
    const h = pts[i + 1][0] - pts[i][0],
      t = (x - pts[i][0]) / h,
      t2 = t * t,
      t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * pts[i][1] +
      (t3 - 2 * t2 + t) * h * m[i] +
      (3 * t2 - 2 * t3) * pts[i + 1][1] +
      (t3 - t2) * h * m[i + 1]
    );
  };
}
/* widest half beam, half width of the deck, deck height and keel depth, stern to bow */
const hullHalf = curve([
  [-38.35, 0.04],
  [-36, 0.5],
  [-32, 1.1],
  [-27.4, 1.69],
  [-22.8, 2.2],
  [-16.9, 2.68],
  [-7.6, 3.22],
  [0, 3.3],
  [10, 3.3],
  [18, 3],
  [23, 2.5],
  [27.3, 1.86],
  [33.1, 1.05],
  [36.6, 0.6],
  [37.9, 0.3],
  [38.35, 0.03],
]);
const deckHalf = curve([
  [-38.35, 0.02],
  [-35.6, 0.16],
  [-27.4, 0.47],
  [-22.8, 0.7],
  [-16.9, 0.99],
  [-7.6, 1.6],
  [0, 1.75],
  [10, 1.75],
  [18, 1.45],
  [23, 1.12],
  [27.3, 0.74],
  [33.1, 0.42],
  [36.6, 0.24],
  [38.35, 0.02],
]);
const deckY = curve([
  [-38.35, -0.35],
  [-37.3, 0.15],
  [-35.4, 0.5],
  [-31, 0.85],
  [-27, 1.12],
  [-22, 1.5],
  [-10, 1.7],
  [16, 1.7],
  [30, 1.8],
  [36.6, 1.78],
  [37.7, 1.52],
  [38.35, 0.6],
]);
const keelY = curve([
  [-38.35, -4.22],
  [-37.3, -4.6],
  [-36.4, -4.8],
  [-34.9, -5.02],
  [-33, -5.18],
  [-30, -5.35],
  [-27, -5.5],
  [-20, -6],
  [-10, -6.25],
  [26, -6.25],
  [30, -6],
  [33, -5.4],
  [35, -4.5],
  [36.6, -3.4],
  [37.8, -1.8],
  [38.35, 0.4],
]);
/* the last few metres: the rudder's window opens aft of RUDDER_WELL, between the casing above (down to YC) and
   the heel below (up to YH), and the body narrows to a web as it reaches it */
const RUDDER_WELL = -33.4,
  YC = -0.56,
  YH = -4.12;
/* half section from deck edge to keel, as [half width, how far down]: a narrow deck, sloping shoulders, a crease
   and a full flank, which fills out into a deeper shape towards the stern */
function profile(x) {
  const w = hullHalf(x),
    dw = Math.min(deckHalf(x), w),
    aft = smooth(-24, -32, x);
  return [
    [dw, 0],
    [lerp(dw, w, 0.42), 0.035],
    [lerp(dw, w, 0.74), 0.085],
    [lerp(dw, w, 0.93), 0.15],
    [w * 0.995, 0.23],
    [w, 0.33],
    [w * lerp(0.95, 0.98, aft), 0.49],
    [w * lerp(0.79, 0.9, aft), 0.66],
    [w * lerp(0.54, 0.76, aft), 0.83],
    [w * lerp(0.2, 0.46, aft), 0.965],
    [0, 1],
  ];
}
/* half width at any depth f of a profile */
function across(p, f) {
  let k = 0;
  while (k < p.length - 2 && f > p[k + 1][1]) k++;
  return lerp(p[k][0], p[k + 1][0], clamp((f - p[k][1]) / (p[k + 1][1] - p[k][1]), 0, 1));
}
/* the section itself at the depths asked for, narrowed to the web where the window is */
function section(x, depths) {
  const p = profile(x),
    top = deckY(x),
    D = Math.max(0.02, top - keelY(x)),
    web = 0.74 * smooth(-28.8, RUDDER_WELL, x);
  return (depths || p.map((q) => q[1])).map((f) => {
    const y = top - D * f;
    return [across(p, f) * (1 - web * smooth(YC + 0.05, YC - 0.3, y) * smooth(YH - 0.05, YH + 0.3, y)), y];
  });
}
function sideZ(x, y) {
  /* where the skin is at a given height */
  const p = section(x);
  if (y >= p[0][1]) return p[0][0];
  for (let k = 0; k < p.length - 1; k++)
    if (y >= p[k + 1][1])
      return lerp(p[k][0], p[k + 1][0], (p[k][1] - y) / Math.max(1e-4, p[k][1] - p[k + 1][1]));
  return 0;
}
function mesh(pos, idx, m, parent) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return add(g, m, 0, 0, 0, parent);
}
function strip(rows, m, parent) {
  /* joins equal-length rows of points into a surface */
  const n = rows[0].length,
    pos = [],
    idx = [];
  rows.forEach((r) => r.forEach((q) => pos.push(q[0], q[1], q[2])));
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j,
        b = a + n;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  return mesh(pos, idx, m, parent);
}
/* merges the fixed parts of a group by material, so detail costs few draw calls */
function bake(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(),
    by = new Map(),
    old = [];
  (function walk(o) {
    o.children.forEach((c) => {
      if (c.userData.live) return;
      if (c.isMesh) {
        const g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone();
        g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, c.matrixWorld));
        if (!by.has(c.material)) by.set(c.material, { p: [], n: [] });
        const b = by.get(c.material),
          P = g.attributes.position.array,
          N = g.attributes.normal.array;
        for (let i = 0; i < P.length; i++) {
          b.p.push(P[i]);
          b.n.push(N[i]);
        }
        old.push(c);
      }
      walk(c);
    });
  })(root);
  old.forEach((c) => c.parent.remove(c));
  by.forEach((b, m) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(b.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(b.n, 3));
    add(g, m, 0, 0, 0, root);
  });
}

(function hull() {
  const NS = 190,
    /* stations crowd toward both ends so the rounded bow stays smooth */
    xs = Array.from(
      { length: NS + 1 },
      (_, i) => -HL * Math.cos((Math.PI * i) / NS) * 0.6 + (-HL + (2 * HL * i) / NS) * 0.4,
    ),
    /* the after end is drawn at many more depths, to carry the step into the web */
    FINE = [
      ...new Set([...profile(0).map((q) => q[1]), ...Array.from({ length: 41 }, (_, i) => i / 40)]),
    ].sort((a, b) => a - b),
    mirrored = (x, half) =>
      half
        .map((q) => [x, q[1], q[0]])
        .concat(
          half
            .slice(0, -1)
            .reverse()
            .map((q) => [x, q[1], -q[0]]),
        );
  const afterBody = [RUDDER_WELL, ...xs.filter((x) => x > RUDDER_WELL && x < -24), -24];
  strip(
    afterBody.map((x) => mirrored(x, section(x, FINE))),
    M.hull,
  );
  strip(
    [-24, ...xs.filter((x) => x > -24)].map((x) => {
      const half = section(x);
      half.splice(3, 0, half[3]); /* doubled point keeps the crease sharp */
      return mirrored(x, half);
    }),
    M.hull,
  );
  /* the after face of the web */
  strip(
    section(RUDDER_WELL, FINE).map((q) => [
      [RUDDER_WELL, q[1], q[0]],
      [RUDDER_WELL, q[1], -q[0]],
    ]),
    M.hull,
  );
  /* the casing over the rudder, flat underneath */
  strip(
    [...xs.filter((x) => x < RUDDER_WELL), RUDDER_WELL].map((x) => {
      const p = profile(x),
        top = deckY(x),
        D = top - keelY(x),
        low = (top - YC) / D,
        side = Array.from({ length: 17 }, (_, j) => {
          const f = (low * j) / 16;
          return [x, top - D * f, across(p, f)];
        }),
        w = side[16][2];
      return side.concat(
        [
          [x, YC, w],
          [x, YC, 0],
          [x, YC, -w],
        ],
        side.map((q) => [q[0], q[1], -q[2]]).reverse(),
      );
    }),
    M.hull,
  );
  /* and the heel under it, flat on top */
  strip(
    [-38.2, ...xs.filter((x) => x > -38.2 && x < RUDDER_WELL), RUDDER_WELL].map((x) => {
      const p = profile(x),
        top = deckY(x),
        D = top - keelY(x),
        high = (top - YH) / D,
        side = Array.from({ length: 13 }, (_, j) => {
          const f = lerp(high, 1, j / 12);
          return [x, top - D * f, across(p, f)];
        }),
        w = side[0][2],
        other = side.map((q) => [q[0], q[1], -q[2]]).reverse();
      return [[x, YH, -w], [x, YH, 0], [x, YH, w], ...side, ...other];
    }),
    M.hull,
  );
  const deckRows = xs.map((x) => {
    const w = deckHalf(x) < hullHalf(x) ? deckHalf(x) : hullHalf(x),
      y = deckY(x);
    return [
      [x, y + 0.02, w],
      [x, y + 0.07, w * 0.5],
      [x, y + 0.08, 0],
      [x, y + 0.07, -w * 0.5],
      [x, y + 0.02, -w],
    ];
  });
  strip(deckRows, M.deck);
  for (let x = -34; x <= 34; x += 2.4)
    add(new THREE.BoxGeometry(0.035, 0.012, deckHalf(x) * 1.9), M.dark, x, deckY(x) + 0.082, 0);
})();

/* openings in the skin, set flush to its curve */
function opening(x, y, w, h, s, m) {
  const z = sideZ(x, y),
    o = add(new THREE.BoxGeometry(w, h, 0.08), m || M.dark, x, y, s * (z + 0.004));
  o.rotation.order = "YXZ";
  o.rotation.y = -s * Math.atan(sideZ(x + 0.5, y) - sideZ(x - 0.5, y));
  o.rotation.x = -s * Math.atan((sideZ(x, y - 0.08) - sideZ(x, y + 0.08)) / 0.16);
  return o;
}
[-1, 1].forEach((s) => {
  for (let x = -15.5; x <= 12.5; x += 1.3)
    opening(x, deckY(x) - 0.66, 1, 0.2, s); /* long row of flooding slots */
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 2; j++) opening(-21.6 + i * 0.6, deckY(-20) - 0.5 - j * 0.34, 0.34, 0.18, s);
  for (let i = 0; i < 4; i++) opening(-28 + i * 0.8, deckY(-27) - 0.38, 0.5, 0.13, s);
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 4; j++)
      opening(21.4 + i * 0.55, 0.2 + j * 0.27, 0.24, 0.15, s); /* vent grid behind the bow planes */
  for (let x = 13.8; x <= 20; x += 0.9) opening(x, deckY(x) - 0.34, 0.34, 0.11, s);
  for (let x = 29; x <= 36.2; x += 0.55) opening(x, deckY(x) - 0.4, 0.3, 0.11, s); /* bow drain slots */
  for (let x = 30.8; x <= 35; x += 0.48) opening(x, 0.92, 0.3, 0.1, s);
  for (let x = 30.9; x <= 34.4; x += 0.7) {
    opening(x, 0.36, 0.72, 0.68, s, M.trim);
  } /* torpedo tube doors */
  opening(32.65, 0.73, 4.2, 0.06, s);
  opening(32.65, 0.02, 4.2, 0.06, s);
  [30.6, 34.8].forEach((x) => opening(x, 0.37, 0.06, 0.72, s));
  opening(27.2, deckY(27) - 0.42, 2.5, 0.32, s); /* bow plane, swung in */
  opening(27.2, deckY(27) - 0.4, 2.3, 0.1, s, M.hull);
});

/* deck fittings, placed from the plan view */
[
  [19.2, 2.6, 0.85],
  [-20.3, 5.4, 0.8],
].forEach(([x, len, w]) => {
  /* long loading hatches */
  add(new THREE.BoxGeometry(len, 0.09, w + 0.14), M.dark, x, deckY(x) + 0.09, 0);
  for (let i = 0; i < Math.round(len / 0.9); i++) {
    const n = Math.round(len / 0.9);
    add(
      new THREE.BoxGeometry(len / n - 0.07, 0.11, w - 0.08),
      M.deck,
      x - len / 2 + ((i + 0.5) * len) / n,
      deckY(x) + 0.095,
      0,
    );
  }
});
[
  [24.6, 0.4],
  [-12, 0.55],
  [13, 0.3],
  [-26, 0.34],
].forEach(([x, r]) => {
  add(new THREE.CylinderGeometry(r, r, 0.14, 20), M.tower, x, deckY(x) + 0.13, 0);
  add(new THREE.TorusGeometry(r * 0.55, 0.03, 6, 18), M.dark, x, deckY(x) + 0.21, 0).rotation.x = Math.PI / 2;
});
[-30, -24, 22, 33].forEach((x) =>
  [-1, 1].forEach((s) => {
    const z = s * deckHalf(x) * 0.6;
    [-0.15, 0.15].forEach((dx) =>
      add(new THREE.CylinderGeometry(0.07, 0.09, 0.24, 8), M.dark, x + dx, deckY(x) + 0.18, z),
    );
  }),
);
/* slatted deck: panels of fore-and-aft slots either side of the centreline */
(function slats() {
  const taken = [
    [19.2, 1.5],
    [-20.3, 2.9],
    [24.6, 0.6],
    [-12, 0.75],
    [13, 0.5],
    [-26, 0.55],
    [22, 0.45],
    [-24, 0.45],
  ];
  [
    [-30, -7.2],
    [9, 31.6],
  ].forEach(([from, to]) => {
    for (let x = from + 0.6; x < to; x += 1.25) {
      if (taken.some(([c, r]) => Math.abs(x - c) < r + 0.55)) continue;
      const edge = deckHalf(x) * 0.76,
        n = Math.floor((edge - 0.14) / 0.17);
      for (let i = 0; i <= n; i++)
        [-1, 1].forEach((s) => {
          add(
            new THREE.BoxGeometry(1.05, 0.016, 0.065),
            M.dark,
            x,
            deckY(x) + 0.078 - 0.035 * Math.pow((0.16 + i * 0.17) / deckHalf(x), 2),
            s * (0.16 + i * 0.17),
          );
        });
    }
  });
})();
/* guard rails: stanchions every 6.2 m carrying a wire down each side */
(function rails() {
  const at = [-32.2, -26, -19.8, -13.6, -7.4, -1.2, 5, 11.2, 17.4, 23.6, 29.8, 35.9];
  const wire = new THREE.LineBasicMaterial({ color: 0x20272b });
  [-1, 1].forEach((s) => {
    const foot = (x) => V3(x, deckY(x) + 0.04, s * Math.max(deckHalf(x) - 0.24, deckHalf(x) * 0.7));
    const tops = at.map((x) => {
      const a = foot(x),
        b = a.clone().add(V3(0, 0.9, 0));
      bar(a, b, 0.028, M.dark);
      return b;
    });
    tops.unshift(foot(-35.8));
    tops.push(foot(37.3));
    const pts = [];
    for (let i = 0; i < tops.length - 1; i++)
      for (let k = 0; k <= 8; k++) {
        const t = k / 8;
        pts.push(
          tops[i]
            .clone()
            .lerp(tops[i + 1], t)
            .add(V3(0, -0.05 * 4 * t * (1 - t), 0)),
        );
      }
    boat.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wire));
  });
})();
/* the stern, measured from the CAD model: the rudder framed between casing and heel, thick fixed fins ahead of
   the screws, and the moving planes behind them (built with the other moving parts) */
const STERN_Y = -2.35;
/* thickness from the rounded leading edge (c 0) to the trailing one (c 1), as a share of the thickest */
const foil = (c, nose = 0.12) => (c < nose ? Math.sqrt(1 - (1 - c / nose) ** 2) : (1 - c) / (1 - nose));
/* a solid fin, closed all round: at(u, c) gives the point in the middle of it, u along its span and c from its
   leading edge aft, and the half thickness there, which runs along the given axis */
function slab(at, axis, m, parent) {
  const NU = 10,
    NC = 20,
    pos = [],
    idx = [],
    loop = [];
  for (let j = 0; j <= NC; j++) loop.push([(j / NC) ** 1.7, 1]);
  for (let j = NC; j >= 0; j--) loop.push([(j / NC) ** 1.7, -1]);
  const n = loop.length,
    ring = (u) =>
      loop.map(([c, face]) => {
        const [p, half] = at(u, c);
        p[axis] += face * half;
        return p;
      });
  for (let i = 0; i <= NU; i++) ring(i / NU).forEach((p) => pos.push(...p));
  for (let i = 0; i < NU; i++)
    for (let j = 0; j < n; j++) {
      const a = i * n + j,
        b = i * n + ((j + 1) % n);
      idx.push(a, b, a + n, b, b + n, a + n);
    }
  [0, 1].forEach((u) => {
    const from = pos.length / 3;
    ring(u).forEach((p) => pos.push(...p));
    for (let j = 1; j < n - 1; j++) idx.push(from, from + j + (u ? 0 : 1), from + j + (u ? 1 : 0));
  });
  let volume = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => pos.slice(idx[i + k] * 3, idx[i + k] * 3 + 3));
    volume +=
      a[0] * (b[1] * c[2] - b[2] * c[1]) +
      a[1] * (b[2] * c[0] - b[0] * c[2]) +
      a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  if (volume < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  return mesh(pos, idx, m, parent);
}
/* the fixed fins, swept back to a square trailing edge */
[-1, 1].forEach((s) =>
  slab(
    (u, c) => {
      const x = lerp(lerp(-25.8, -28.2, u), -30.3, c),
        root = Math.max(0.1, sideZ(x, STERN_Y) - 0.14);
      return [[x, STERN_Y, s * lerp(root, 3.99, u)], lerp(0.25, 0.11, u) * Math.max(0.14, foil(c, 0.16))];
    },
    1,
    M.fin,
  ),
);
/* the rudder, full bellied and round nosed, on its stock in the window: seams mark where its plates lap */
const bellied = (c) => (c < 0.22 ? Math.sqrt(1 - (1 - c / 0.22) ** 2) : Math.cos(((c - 0.22) / 0.78) * 1.5));
const rudderAft = (u) => -38.15 + 0.75 * Math.abs(2 * u - 1) ** 5;
slab(
  (u, c) => [[lerp(-34.3, rudderAft(u), c), lerp(-4.02, -0.66, u), 0], 0.34 * Math.max(0.06, bellied(c))],
  2,
  M.hull,
);
/* each seam lies just proud of the curve, along (two of them) and down the side */
[-1, 1].forEach((s) => {
  const skin = (c, y) => [lerp(-34.3, rudderAft((y + 4.02) / 3.36), c), y, s * (0.34 * bellied(c) + 0.008)],
    along = Array.from({ length: 17 }, (_, i) => 0.03 + (0.9 * i) / 16);
  [-3.15, -1.55].forEach((y) =>
    strip(
      along.map((c) => [skin(c, y + 0.03), skin(c, y - 0.03)]),
      M.fin,
    ),
  );
  strip(
    Array.from({ length: 13 }, (_, i) => {
      const y = lerp(-3.9, -0.8, i / 12);
      return [skin(0.3, y), skin(0.316, y)];
    }),
    M.fin,
  );
});
add(new THREE.CylinderGeometry(0.13, 0.13, 3.62, 16), M.screw, -34.66, -2.34, 0);
/* rows of flooding slots along the casing aft */
[-1, 1].forEach((s) => {
  for (let x = -36; x <= -30; x += 0.8) opening(x, deckY(x) - 0.55, 0.45, 0.13, s);
});
/* the boss the stern planes turn in, and the shoe under the heel */
add(new THREE.SphereGeometry(1, 24, 16), M.hull, -32.6, STERN_Y, 0).scale.set(1.0, 0.24, 0.62);
slab(
  (u, c) => {
    const x = lerp(lerp(-32.3, -31.75, u), lerp(-34.1, -34.95, u), c);
    return [[x, lerp(-5.87, keelY(x) + 0.12, u), 0], 0.08 * Math.max(0.3, foil(c, 0.1))];
  },
  2,
  M.fin,
);

/* the tower: a long fairing with a rounded upright front, a straight sloping tail
   and a raised bridge between two flat-topped gun turrets */
const YT = 1.68;
const towerHalf = curve([
  [-6.68, 0.03],
  [-6, 0.3],
  [-5.5, 0.62],
  [-5, 0.76],
  [-4.5, 0.86],
  [-3.5, 0.93],
  [-3, 1.06],
  [-2, 1.17],
  [-1, 1.23],
  [0, 1.29],
  [1, 1.31],
  [2, 1.38],
  [3, 1.41],
  [4, 1.4],
  [5, 1.34],
  [5.5, 1.24],
  [6, 1.13],
  [6.5, 0.96],
  [7, 0.76],
  [7.5, 0.53],
  [8, 0.36],
  [8.42, 0.24],
]);
const towerTop = curve([
  [-6.68, 0.03],
  [-5.3, 1.33],
  [-3.95, 2.56],
  [-3.6, 2.63],
  [7.8, 2.63],
  [8.42, 2.48],
]);
const WELL = [0.5, 4.7],
  FLOOR = 2.15,
  RIM = 3.33;
const bridgeHalf = curve([
  [-0.4, 0.9],
  [0.45, 1.29],
  [4.7, 1.3],
  [5.6, 0.9],
]);
function prism(outline, y0, y1) {
  /* a flat-topped block with softened edges, from its plan outline */
  const sh = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z))),
    r = 0.05;
  const g = new THREE.ExtrudeGeometry(sh, {
    depth: y1 - y0 - 2 * r,
    bevelThickness: r,
    bevelSize: r,
    bevelOffset: -r,
    bevelSegments: 2,
    curveSegments: 16,
  });
  g.rotateX(-Math.PI / 2);
  return add(g, M.tower, 0, YT + y0 + r, 0);
}
(function tower() {
  const SEC = [
      [1, 0],
      [1, 0.66],
      [0.985, 0.85],
      [0.94, 0.945],
      [0.82, 0.99],
      [0.45, 1],
      [0, 1],
    ],
    xs = [];
  for (let i = 0; i <= 120; i++) {
    const x = -6.68 + (15.1 * i) / 120;
    if (x < WELL[0] - 0.02 || x > WELL[1] + 0.02) xs.push(x);
  }
  for (let x = WELL[0]; x <= WELL[1] + 0.001; x += (WELL[1] - WELL[0]) / 20) xs.push(x);
  xs.push(WELL[0] - 0.012, WELL[1] + 0.012, 8.5);
  xs.sort((a, b) => a - b);
  const inWell = (x) => x >= WELL[0] - 0.001 && x <= WELL[1] + 0.001;
  strip(
    xs.map((x) => {
      const w = x > 8.43 ? 0.01 : towerHalf(x),
        h = inWell(x) ? FLOOR : towerTop(Math.min(x, 8.42));
      const half = SEC.map((q) => [x, YT + q[1] * h, (inWell(x) && q[0] ? 1 : q[0]) * w]);
      return half.concat(
        half
          .slice(0, -1)
          .reverse()
          .map((q) => [q[0], q[1], -q[2]]),
      );
    }),
    M.tower,
  );
  /* solid ends of the bridge, then the walls round its open well */
  [
    [-0.4, WELL[0]],
    [WELL[1], 5.6],
  ].forEach(([x0, x1]) => {
    const side = [0, 0.25, 0.5, 0.75, 1].map((t) => lerp(x0, x1, t)).map((x) => [x, bridgeHalf(x)]);
    prism(
      side.concat(
        side
          .slice()
          .reverse()
          .map(([x, z]) => [x, -z]),
      ),
      2.45,
      RIM,
    );
  });
  [-1, 1].forEach((s) => {
    const wall = [],
      n = 20;
    for (let i = 0; i <= n; i++) {
      const x = lerp(WELL[0], WELL[1], i / n),
        w = towerHalf(x),
        u = bridgeHalf(x);
      wall.push([
        [x, YT + FLOOR, s * w],
        [x, YT + 2.66, s * w],
        [x, YT + RIM, s * u],
        [x, YT + RIM, s * (u - 0.13)],
        [x, YT + FLOOR, s * (u - 0.15)],
      ]);
    }
    strip(wall, M.tower);
    for (let i = 0; i < n; i++) {
      const a = lerp(WELL[0], WELL[1], i / n),
        b = lerp(WELL[0], WELL[1], (i + 1) / n);
      bar(
        V3(a, YT + RIM + 0.01, s * (bridgeHalf(a) - 0.06)),
        V3(b, YT + RIM + 0.01, s * (bridgeHalf(b) - 0.06)),
        0.055,
        M.dark,
      );
    }

    const yaw = (x) => -s * Math.atan((towerHalf(x + 0.2) - towerHalf(x - 0.2)) / 0.4);
    const on = (x, y, w, h, m, out) => {
      /* a plate or hole flush with the tower side */
      const o = add(
        new THREE.BoxGeometry(w, h, 0.05),
        m || M.dark,
        x,
        YT + y,
        s * (towerHalf(x) + (out || 0)),
      );
      o.rotation.y = yaw(x);
      return o;
    };
    const skin = (x, y, out) => V3(x, YT + y, s * (towerHalf(x) + out));
    /* rubbing strake */
    for (let x = -4.9; x < 8.35; x += 0.45)
      bar(skin(x, 1.55, 0.02), skin(Math.min(8.42, x + 0.45), 1.55, 0.02), 0.035, M.tower);
    /* three braced panels */
    [-3.72, 1.18, 5.54].forEach((x) => {
      on(x, 0.7, 0.6, 1.18, M.trim, 0.002);
      const c = [
        skin(x - 0.3, 0.11, 0.045),
        skin(x + 0.3, 0.11, 0.045),
        skin(x + 0.3, 1.29, 0.045),
        skin(x - 0.3, 1.29, 0.045),
      ];
      c.forEach((q, i) => bar(q, c[(i + 1) % 4], 0.026, M.rail));
      bar(c[0], c[2], 0.02, M.rail);
      bar(c[1], c[3], 0.02, M.rail);
    });
    /* central ladder */
    for (let i = 0; i < 7; i++) {
      const y = 0.42 + i * 0.445;
      bar(skin(1.92, y, 0.09), skin(3.3, y, 0.09), 0.028, M.rail);
      [1.95, 3.27].forEach((x) => bar(skin(x, y, 0), skin(x, y, 0.09), 0.022, M.rail));
    }
    /* rows of small openings */
    for (let x = -5.1; x <= 7.2; x += 0.54) {
      if ([-3.72, 1.18, 5.54].some((c) => Math.abs(x - c) < 0.45) || (x > 1.75 && x < 3.45)) continue;
      on(x, 0.3, 0.2, 0.08);
      if (towerTop(x) > 1.45) on(x, 1.14, 0.2, 0.08);
    }
    for (let x = -4.02; x <= -2.9; x += 0.52) on(x, 2.2, 0.2, 0.08);
    on(-4.02, 1.78, 0.2, 0.08);
  });
})();
/* D-shaped turrets, flat end outward, each with its twin 2 cm guns */
[
  [-1.66, -1],
  [6.74, 1],
].forEach(([end, dir]) => {
  const w = 0.71,
    inner = end - dir * (1.42 - w),
    o = [
      [end, w],
      [inner, w],
    ];
  for (let i = 1; i < 12; i++) {
    const a = Math.PI / 2 - (i / 12) * Math.PI;
    o.push([inner - dir * w * Math.cos(a), w * Math.sin(a)]);
  }
  o.push([inner, -w], [end, -w]);
  prism(o, 2.55, 3.36);
  add(new THREE.BoxGeometry(0.06, 0.34, 0.66), M.dark, end, YT + 2.95, 0);
  [-0.17, 0.17].forEach((z) => {
    const a = V3(end, YT + 2.95, z),
      b = V3(end + dir * 0.86, YT + 3.0, z);
    bar(a, b, 0.034, M.dark);
    bar(a, a.clone().lerp(b, 0.28), 0.058, M.dark);
    bar(b, b.clone().lerp(a, -0.08), 0.05, M.dark);
  });
});
/* periscopes, twin-trunk snorkel, radar mattress, aerials */
const hoist = {};
["attack", "night", "snorkel", "aerials"].forEach((k) => {
  const g = new THREE.Group();
  g.userData.live = true;
  boat.add(g);
  hoist[k] = g;
});
hoist.attack.position.y = -5.1; /* both periscopes start housed */
hoist.night.position.y = -4.4;
let mount = hoist.night; /* the group the next parts belong to */
function mast(x, z, base, top, r, m) {
  bar(V3(x, YT + base, z), V3(x, YT + top, z), r, m || M.dark, mount);
}
[
  [1.89, 5.3, 7.0],
  [3.55, 5.6, 7.8],
].forEach(([x, neck, top], i) => {
  mount = i ? hoist.attack : hoist.night; /* two periscopes */
  mast(x, 0, FLOOR - 2.2, neck, 0.135, M.tower); /* long enough to stay seated when run right up */
  mast(x, 0, neck, top, 0.065, M.rail);
  mast(x, 0, top, top + 0.3, 0.045);
  add(new THREE.SphereGeometry(0.06, 10, 8), M.dark, x, YT + top + 0.32, 0, mount);
});
mount = hoist.snorkel;
[1.3, 1.8].forEach((x) => {
  /* snorkel trunks, to starboard */
  mast(x, 0.95, 0.4, 5.15, 0.13, M.tower);
  for (let y = 3.5; y < 5; y += 0.34) mast(x, 0.95, y, y + 0.04, 0.15, M.rail);
});
add(new THREE.BoxGeometry(0.78, 0.34, 0.34), M.dark, 1.55, YT + 5.28, 0.95, mount);
mast(1.8, 0.95, 5.4, 6.0, 0.14, M.tower);
add(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 14), M.dark, 1.8, YT + 6.05, 0.95, mount);
add(new THREE.SphereGeometry(0.09, 10, 8), M.rail, 1.45, YT + 5.55, 0.95, mount);
mount = hoist.aerials;
mast(0.8, -0.92, 1.4, 4.0, 0.05, M.rail); /* radar mattress */
for (let i = 0; i <= 3; i++)
  bar(V3(0.8, YT + 4.0 + i * 0.23, -1.32), V3(0.8, YT + 4.0 + i * 0.23, -0.52), 0.018, M.dark, mount);
for (let i = 0; i <= 5; i++)
  bar(V3(0.8, YT + 4.0, -1.32 + i * 0.16), V3(0.8, YT + 4.69, -1.32 + i * 0.16), 0.01, M.dark, mount);
mast(4.95, -0.72, 2.9, 4.75, 0.05, M.rail); /* rod aerial, with the masthead lamp */
mast(4.8, 0.85, 2.9, 3.75, 0.04, M.rail);
add(
  new THREE.TorusGeometry(0.19, 0.024, 6, 24),
  M.rail,
  4.8,
  YT + 3.92,
  0.85,
  mount,
); /* direction-finding loop */
/* wire aerials from below the gun positions to the bow and a low tripod aft */
(function aerials() {
  const apex = V3(-29.5, deckY(-29.5) + 1.35, 0);
  [
    [-0.5, 0],
    [0.3, 0.38],
    [0.3, -0.38],
  ].forEach(([dx, z]) => bar(V3(apex.x + dx, deckY(apex.x + dx), z), apex, 0.035, M.dark));
  const run = (a, b, sag) => {
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      pts.push(
        a
          .clone()
          .lerp(b, t)
          .add(V3(0, -sag * 4 * t * (1 - t), 0)),
      );
    }
    const l = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x20272b }),
    );
    boat.add(l);
  };
  run(V3(8.48, YT + 2.3, 0), V3(37.3, deckY(37.3) + 0.1, 0), 0.25);
  run(V3(-4.2, YT + 2.36, 0), apex, 0.2);
  run(apex, V3(-36.6, deckY(-36.6) + 0.05, 0), 0.06);
})();
bake(boat);
Object.values(hoist).forEach(bake);
