"use strict";
/* ---------- small life above the water: flying fish by day and night, and the sea's own sparkle after dark ---------- */
const smallLife = (function () {
  const M4 = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    E = new THREE.Euler(0, 0, 0, "YZX"),
    S = V3(1, 1, 1),
    P = V3(0, 0, 0),
    NONE = new THREE.Matrix4().makeScale(0, 0, 0);
  const many = (geo, material, n) => {
    const m = new THREE.InstancedMesh(geo, material, n);
    m.frustumCulled = false;
    for (let i = 0; i < n; i++) m.setMatrixAt(i, NONE);
    scene.add(m);
    return m;
  };
  /* tris: three corners each; shade picks a colour for a corner, so backs can be darker than bellies */
  const flat = (tris, shade) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(tris.flat(2), 3));
    const col = [];
    tris.forEach((t, n) => t.forEach((v) => C(shade(v, n)).toArray(col, col.length)));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  };
  const skin = (extra) =>
    new THREE.MeshStandardMaterial(
      Object.assign({ vertexColors: true, roughness: 0.62, metalness: 0.08, side: THREE.DoubleSide }, extra),
    );

  /* a flying fish: a slim body, dark blue above and silver below, a forked tail and rounded fins for wings */
  const ring = [
      [0.26, 0.004],
      [0.22, 0.027],
      [0.14, 0.044],
      [0.0, 0.048],
      [-0.14, 0.031],
      [-0.25, 0.01],
    ],
    body = [];
  for (let i = 0; i < ring.length - 1; i++)
    for (let j = 0; j < 10; j++) {
      const at = ([x, r], k) => [x, Math.cos((k / 10) * TAU) * r, Math.sin((k / 10) * TAU) * r * 0.7];
      body.push(
        [at(ring[i], j), at(ring[i + 1], j), at(ring[i], j + 1)],
        [at(ring[i], j + 1), at(ring[i + 1], j), at(ring[i + 1], j + 1)],
      );
    }
  /* the tail: its lower lobe is the longer, which is what drives it along the surface */
  body.push(
    [
      [-0.24, 0, 0],
      [-0.35, 0.07, 0],
      [-0.29, 0, 0],
    ],
    [
      [-0.24, 0, 0],
      [-0.41, -0.12, 0],
      [-0.29, 0, 0],
    ],
  );
  const fins = [],
    fan = (side, points) => {
      for (let i = 1; i < points.length - 1; i++)
        fins.push([points[0], points[i], points[i + 1]].map(([x, y, z]) => [x, y, side * z]));
    };
  [-1, 1].forEach((side) => {
    fan(side, [
      [0.13, 0.012, 0.028],
      [0.11, 0.028, 0.13],
      [0.05, 0.044, 0.24],
      [-0.05, 0.056, 0.31],
      [-0.12, 0.052, 0.3],
      [-0.12, 0.034, 0.2],
      [-0.08, 0.016, 0.09],
      [-0.03, 0.008, 0.032],
    ]);
    fan(side, [
      [-0.11, -0.022, 0.018],
      [-0.17, -0.02, 0.12],
      [-0.22, -0.018, 0.11],
      [-0.17, -0.022, 0.02],
    ]);
  });
  const FISH = 16,
    bodies = many(
      flat(body, ([x, y]) => (y > 0.012 ? 0x16324c : y > -0.012 ? 0x4f7589 : 0x9fb2bb)),
      skin(),
      FISH,
    ),
    /* alternate panels, which reads as the rays of the fin */
    wings = many(
      flat(fins, (v, n) => (n % 2 ? 0x5d7f92 : 0x2c4a5f)),
      skin({ transparent: true, opacity: 0.72, depthWrite: false }),
      FISH,
    ),
    school = Array.from({ length: FISH }, () => ({ t: -1 }));
  let next = 9,
    above = true;

  function burst() {
    const side = Math.random() < 0.5 ? -1 : 1,
      x = rand(-6, 24),
      z = side * rand(8, 17);
    school.forEach((f, i) => {
      Object.assign(f, {
        t: -rand(0, 1.4),
        hops: Math.random() < 0.45 ? 2 : 1,
        x: x + rand(-3.5, 3.5),
        z: z + rand(-2.5, 2.5),
        vx: rand(-2.5, 4),
        vz: side * rand(4, 8),
        high: rand(0.6, 1.5),
        long: rand(1.2, 2.4),
        s: rand(0.75, 1.05),
        i,
      });
    });
    if (Math.random() < 0.5) log("Flying fish off the " + (side < 0 ? "port" : "starboard") + " side.");
  }

  function fly(dt, flow) {
    next -= dt;
    if (next < 0) {
      next = rand(25, 70);
      if (wx.sea < 1.6 && sub.d < 12) burst();
    }
    school.forEach((f, i) => {
      if (!f.hops) return;
      const was = f.t;
      f.t += dt;
      f.x += ((f.t > 0 ? f.vx : 0) + flow) * dt;
      if (f.t > 0) f.z += f.vz * dt;
      if (was <= 0 && f.t > 0) sealife.splash(f.x, f.z, 1.1, 0.35);
      if (f.t >= f.long) {
        sealife.splash(f.x, f.z, 0.9, 0.3);
        f.hops--;
        f.t = 0.001;
        f.long *= 0.65;
        f.high *= 0.55;
      }
      if (!f.hops || f.t <= 0) {
        bodies.setMatrixAt(i, NONE);
        wings.setMatrixAt(i, NONE);
        return;
      }
      const u = f.t / f.long;
      P.set(f.x, waveHeight(f.x, f.z) + Math.sin(Math.PI * u) * f.high, f.z);
      E.set(
        Math.sin(T * 9 + f.i) * 0.08,
        Math.atan2(-f.vz, f.vx),
        Math.atan2(Math.PI * Math.cos(Math.PI * u) * f.high, Math.hypot(f.vx, f.vz) * f.long),
      );
      M4.compose(P, Q.setFromEuler(E), S.setScalar(f.s));
      bodies.setMatrixAt(i, M4);
      wings.setMatrixAt(i, M4);
    });
    bodies.instanceMatrix.needsUpdate = wings.instanceMatrix.needsUpdate = true;
  }

  /* sea sparkle: tiny living lights that flash where the water is stirred, along the hull and down the wake */
  const LIGHTS = 420,
    glow = new THREE.MeshBasicMaterial({
      color: 0x6fffe0,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    sparks = many(new THREE.OctahedronGeometry(0.09), glow, LIGHTS),
    spark = Array.from({ length: LIGHTS }, () => ({ t: 1, life: 1, x: 0, z: 0 }));
  let pick = 0;

  function twinkle(dt, flow) {
    const dark = smooth(0.55, 0.9, U.uNight.value);
    if (dark > 0 && sub.d < 11) {
      let n = dark * (40 + speed * 45) * dt + Math.random();
      while (n >= 1) {
        n--;
        const s = spark[(pick = (pick + 1) % LIGHTS)],
          side = Math.random() < 0.5 ? -1 : 1,
          astern = Math.random() < clamp(speed / 12, 0, 0.5);
        s.x = astern ? rand(-75, -34) : rand(-34, 36);
        s.z = side * (astern ? rand(0, 5) : hullHalf(s.x) + rand(0.1, 1.6));
        s.t = 0;
        s.life = rand(0.25, 1.1);
        s.s = rand(0.4, 1.3);
      }
    }
    spark.forEach((s, i) => {
      if (s.t >= s.life) {
        sparks.setMatrixAt(i, NONE);
        return;
      }
      s.t += dt;
      s.x += flow * dt;
      P.set(s.x, waveHeight(s.x, s.z) + 0.04, s.z);
      const k = s.s * Math.max(0, Math.sin(Math.PI * clamp(s.t / s.life, 0, 1)));
      sparks.setMatrixAt(i, M4.compose(P, Q.identity(), S.set(k, k * 0.35, k)));
    });
    sparks.instanceMatrix.needsUpdate = true;
  }

  return {
    step(dt, flow) {
      fly(dt, flow);
      twinkle(dt, flow);
    },
    /* seen only from above the surface */
    show(v) {
      above = v;
      bodies.visible = wings.visible = sparks.visible = above;
    },
    burst,
    school,
  };
})();
