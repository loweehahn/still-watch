"use strict";
/* ---------- wildlife ---------- */
/* indexed or flat triangles with a colour at every corner */
function tinted(pos, col, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  if (idx) g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function paint(g, color) {
  /* one flat colour, as vertex colours */
  const n = g.attributes.position.count,
    a = new Float32Array(n * 3),
    c = C(color);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
}
const gullMat = new THREE.MeshLambertMaterial({
  vertexColors: true,
  side: THREE.DoubleSide,
  emissive: 0x14171a,
});
const gullPart = (g, color, x, y, z, parent) => add(paint(g, color), gullMat, x, y, z, parent);
function gullBody(g) {
  const b = gullPart(
    new THREE.LatheGeometry(
      [
        [0.002, -0.3],
        [0.028, -0.27],
        [0.066, -0.19],
        [0.1, -0.07],
        [0.108, 0.04],
        [0.092, 0.14],
        [0.058, 0.22],
        [0.056, 0.26],
        [0.07, 0.31],
        [0.064, 0.36],
        [0.036, 0.4],
        [0.002, 0.42],
      ].map((q) => new THREE.Vector2(q[0], q[1])),
      14,
    ),
    0xd5d9d4,
    0,
    0,
    0,
    g,
  );
  b.rotation.z = -Math.PI / 2;
  b.scale.z = 0.92;
  const beak = gullPart(new THREE.ConeGeometry(0.024, 0.12, 8), 0xe6b22c, 0.465, -0.008, 0, g);
  beak.rotation.z = -Math.PI / 2;
  gullPart(new THREE.SphereGeometry(0.009, 6, 5), 0xc0392b, 0.47, -0.022, 0, g); /* red spot on the bill */
  [-1, 1].forEach((s) =>
    gullPart(new THREE.SphereGeometry(0.012, 6, 5), 0x17191a, 0.36, 0.022, s * 0.052, g),
  );
  const tail = gullPart(
    tintedFan([
      [-0.22, 0.005, 0],
      [-0.5, 0.012, -0.11],
      [-0.53, 0.012, 0],
      [-0.5, 0.012, 0.11],
    ]),
    0xd5d9d4,
    0,
    0,
    0,
    g,
  );
  return g;
}
function tintedFan(pts) {
  const pos = [];
  for (let i = 1; i < pts.length - 1; i++) pos.push(...pts[0], ...pts[i], ...pts[i + 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
/* one wing segment: rows of leading edge, mid chord and trailing edge along the span */
function wingPanel(rows, s) {
  const pos = [],
    col = [],
    idx = [],
    grey = C(0x56646f),
    white = C(0xc9ceca),
    black = C(0x07080a);
  [0, -0.012].forEach((drop) => {
    /* grey above, white beneath */
    const base = pos.length / 3;
    rows.forEach(([z, lead, trail, tip]) => {
      pos.push(
        lead * 1.15,
        0.004 + drop,
        s * z,
        (lead + trail) * 0.62,
        0.022 * (1 - tip) + drop,
        s * z,
        trail * 1.3,
        drop,
        s * z,
      );
      [tip ? black : white, tip ? black : drop ? white : grey, tip ? black : white].forEach((c) =>
        col.push(c.r, c.g, c.b),
      );
    });
    for (let i = 0; i < rows.length - 1; i++)
      for (let j = 0; j < 2; j++) {
        const a = base + i * 3 + j,
          b = a + 3;
        s > 0 !== drop < 0 ? idx.push(a, a + 1, b, a + 1, b + 1, b) : idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
  });
  return tinted(pos, col, idx);
}
function gullMesh() {
  const g = new THREE.Group(),
    wings = [];
  g.rotation.order = "YXZ";
  gullBody(g);
  [-1, 1].forEach((s) => {
    const inner = new THREE.Group();
    inner.position.set(0, 0.04, s * 0.07);
    g.add(inner);
    add(
      wingPanel(
        [
          [0, 0.13, -0.15, 0],
          [0.14, 0.155, -0.14, 0],
          [0.28, 0.17, -0.125, 0],
          [0.4, 0.165, -0.12, 0],
        ],
        s,
      ),
      gullMat,
      0,
      0,
      0,
      inner,
    );
    const outer = new THREE.Group();
    outer.position.set(0, 0, s * 0.4);
    inner.add(outer);
    add(
      wingPanel(
        [
          [0, 0.165, -0.12, 0],
          [0.15, 0.125, -0.12, 0],
          [0.29, 0.065, -0.13, 0],
          [0.33, 0.045, -0.135, 1],
          [0.44, -0.02, -0.14, 1],
          [0.54, -0.11, -0.145, 1],
        ],
        s,
      ),
      gullMat,
      0,
      0,
      0,
      outer,
    );
    wings.push({ inner, outer, s });
  });
  return { g, wings };
}
const gulls = Array.from({ length: 6 }, (_, i) => {
  const b = gullMesh();
  b.g.scale.setScalar(1.3);
  scene.add(b.g);
  return Object.assign(b, {
    a: rand(0, TAU),
    r: rand(18, 45),
    h: rand(11, 22),
    s: rand(0.12, 0.22),
    seed: i * 1.7,
  });
});
/* one gull standing on the foredeck in quiet weather */
const perched = (function () {
  const g = new THREE.Group(),
    body = new THREE.Group();
  body.position.y = 0.27;
  body.rotation.z = 0.2;
  g.add(body);
  gullBody(body);
  [-1, 1].forEach((s) => {
    const w = gullPart(new THREE.SphereGeometry(0.1, 14, 10), 0x66747f, -0.07, 0.022, s * 0.078, body);
    w.scale.set(2.3, 0.72, 0.34);
    w.rotation.z = 0.05;
    const tip = gullPart(new THREE.ConeGeometry(0.026, 0.25, 8), 0x1c2024, -0.34, 0.03, s * 0.045, body);
    tip.rotation.z = Math.PI / 2 + 0.04;
    gullPart(new THREE.CylinderGeometry(0.009, 0.009, 0.2, 6), 0xe39a5c, 0.0, 0.1, s * 0.04, g);
    gullPart(new THREE.BoxGeometry(0.075, 0.012, 0.045), 0xe39a5c, 0.028, 0.006, s * 0.04, g);
  });
  g.position.set(30.5, deckY(30.5) + 0.08, 0.2);
  g.scale.setScalar(1.3);
  g.rotation.y = -0.6;
  boat.add(g);
  return { g, body };
})();

/* dolphins: a lofted body with countershading, a curved back fin, flippers and flat flukes */
const dolphinMat = mat(0xffffff, {
  vertexColors: true,
  side: THREE.DoubleSide,
  rough: 0.24,
  metal: 0.08,
  wear: 0,
});
function dolphinShape() {
  const pos = [],
    col = [];
  const back = C(0x2e3d47),
    flank = C(0x7e949f),
    belly = C(0xf0f2ee),
    mix = C(0);
  const shade = (cs) =>
    cs > 0.05
      ? mix.copy(flank).lerp(back, smooth(0.1, 0.55, cs))
      : mix.copy(belly).lerp(flank, smooth(-0.42, 0.02, cs));
  const tri = (a, b, c) =>
    [a, b, c].forEach((v) => {
      pos.push(v[0], v[1], v[2]);
      col.push(v[3].r, v[3].g, v[3].b);
    });
  /* x, half height, half width, centre height: beak, melon, shoulders, tail stock */
  const L = [
    [1.27, 0.008, 0.01, -0.078],
    [1.22, 0.03, 0.038, -0.077],
    [1.08, 0.042, 0.052, -0.07],
    [0.98, 0.052, 0.064, -0.062],
    [0.9, 0.104, 0.098, -0.024],
    [0.76, 0.172, 0.146, 0.004],
    [0.52, 0.232, 0.19, 0.014],
    [0.18, 0.265, 0.212, 0],
    [-0.18, 0.25, 0.195, 0],
    [-0.52, 0.19, 0.14, 0.008],
    [-0.82, 0.115, 0.076, 0.018],
    [-1.04, 0.07, 0.036, 0.028],
    [-1.2, 0.045, 0.022, 0.034],
  ];
  const N = 20,
    rings = L.map(([x, ry, rz, yc]) =>
      Array.from({ length: N }, (_, j) => {
        const a = (j / N) * TAU,
          cs = Math.cos(a),
          c = shade(x > 0.95 ? cs * 0.6 + 0.1 : cs).clone();
        return [x, yc + ry * cs, rz * Math.sin(a), c];
      }),
    );
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < N; j++) {
      const a = rings[i][j],
        b = rings[i][(j + 1) % N],
        c = rings[i + 1][j],
        d = rings[i + 1][(j + 1) % N];
      tri(a, c, b);
      tri(b, c, d);
    }
  const flat = (outline, place, c) => {
    /* a thin curved blade from an outline */
    const pts = new THREE.SplineCurve(outline.map((q) => new THREE.Vector2(q[0], q[1]))).getPoints(28);
    THREE.ShapeUtils.triangulateShape(pts, []).forEach((f) =>
      tri(...f.map((i) => place(pts[i].x, pts[i].y).concat([c]))),
    );
  };
  flat(
    [
      [0.14, 0.24],
      [0.02, 0.42],
      [-0.13, 0.55],
      [-0.27, 0.59],
      [-0.19, 0.48],
      [-0.18, 0.37],
      [-0.27, 0.24],
    ],
    (x, y) => [x, y, 0],
    back,
  );
  [-1, 1].forEach((s) =>
    flat(
      [
        [0.56, 0],
        [0.42, 0.12],
        [0.2, 0.34],
        [0.06, 0.45],
        [0.14, 0.28],
        [0.24, 0.1],
        [0.3, 0],
      ],
      (x, o) => [x, -0.13 - o * 0.55, s * (0.15 + o * 0.75)],
      back,
    ),
  );
  flat(
    [
      [-1.12, 0],
      [-1.22, 0.14],
      [-1.36, 0.3],
      [-1.52, 0.4],
      [-1.43, 0.22],
      [-1.39, 0.07],
      [-1.34, 0],
      [-1.39, -0.07],
      [-1.43, -0.22],
      [-1.52, -0.4],
      [-1.36, -0.3],
      [-1.22, -0.14],
    ],
    (x, z) => [x, 0.034, z],
    back,
  );
  [-1, 1].forEach((s) => {
    const e = new THREE.OctahedronGeometry(0.022, 1).toNonIndexed().attributes.position;
    for (let i = 0; i < e.count; i += 3)
      tri(
        ...[0, 1, 2].map((k) => [
          0.86 + e.getX(i + k),
          0.0 + e.getY(i + k),
          s * 0.116 + e.getZ(i + k) * 0.6,
          C(0x0d1114),
        ]),
      );
    /* mouth line */
    tri([1.2, -0.079, s * 0.043, back], [0.9, -0.062, s * 0.093, back], [1.2, -0.09, s * 0.042, back]);
  });
  return rounded(tinted(pos, col));
}
function rounded(g) {
  /* shares the shading normal between coincident corners */
  const p = g.attributes.position.array,
    n = g.attributes.normal.array,
    sum = new Map(),
    key = [];
  for (let i = 0; i < p.length; i += 3) {
    const k = p[i].toFixed(3) + " " + p[i + 1].toFixed(3) + " " + p[i + 2].toFixed(3),
      v = sum.get(k) || [0, 0, 0];
    v[0] += n[i];
    v[1] += n[i + 1];
    v[2] += n[i + 2];
    sum.set(k, v);
    key.push(k);
  }
  key.forEach((k, j) => {
    const v = sum.get(k),
      l = Math.hypot(v[0], v[1], v[2]) || 1;
    n.set([v[0] / l, v[1] / l, v[2] / l], j * 3);
  });
  return g;
}
function dolphin() {
  const g = new THREE.Group(),
    geo = dolphinShape();
  add(geo, dolphinMat, 0, 0, 0, g).frustumCulled = false;
  g.visible = false;
  scene.add(g);
  return { g, t: null, x: 0, z: 0, geo, base: geo.attributes.position.array.slice() };
}
/* arches the spine through a leap and beats the tail */
function flex(d, arch, beat) {
  const a = d.geo.attributes.position,
    p = a.array,
    b = d.base;
  for (let i = 0; i < p.length; i += 3) {
    const x = b[i],
      tail = Math.max(0, -0.35 - x);
    p[i + 1] = b[i + 1] - arch * 0.11 * x * x + beat * tail * tail;
  }
  a.needsUpdate = true;
}
const pod = [dolphin(), dolphin(), dolphin()];
pod.forEach((d, i) => d.g.scale.setScalar([1.12, 0.98, 0.82][i]));
let nextPod = 14;
/* seconds between leaps, spent in the air, and spent coming up from the deep or going back to it; metres a
   second, height of a leap, and the depth at which it starts */
const POD = { cycle: 3.4, air: 1.35, lead: 4, speed: 3.26, rise: 2.5, deep: 0.8, abyss: 16, wide: 14 };
/* where a dolphin is at time t, without a break from first sight to last: up out of the deep and in from the
   side, four leaps with a dip under water between each, then down and away */
function swim(d, t) {
  const { cycle, air, lead, rise, deep } = POD,
    end = cycle * 3 + air,
    steep = (rise * Math.PI) / air; /* vertical speed as it leaves and enters the water */
  let y,
    wide = 0; /* 0 in the pod's lane, 1 far out to the side */
  if (t < 0 || t > end) {
    const s = clamp(t < 0 ? 1 + t / lead : 1 - (t - end) / lead, 0, 1); /* 0 in the deep, 1 at the lane */
    const s2 = s * s,
      s3 = s2 * s;
    y = (2 * s3 - 3 * s2 + 1) * -POD.abyss + (3 * s2 - 2 * s3) * -deep + (s3 - s2) * steep * lead;
    wide = (1 - s) * (1 - s);
  } else {
    const phase = t % cycle;
    if (phase < air) y = -deep + Math.sin((phase / air) * Math.PI) * rise;
    else {
      const v = (phase - air) / (cycle - air);
      y = -deep - steep * (cycle - air) * v * (1 - v);
    }
  }
  const x = d.x + POD.speed * t,
    z = d.z + Math.sign(d.z) * POD.wide * wide;
  return V3(x, waveHeight(x, z) + y, z);
}
