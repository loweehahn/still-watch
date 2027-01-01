"use strict";
/* ---------- under water: bubbles, drifting specks, shafts of light, fish, jellyfish, the sea floor ---------- */
const sea3 = (function () {
  const group = new THREE.Group();
  scene.add(group);
  group.visible = false;
  /* flat-shaded, lit from above and lost in the murk. deform moves a point of the body before it is put in
     the sea, place puts it there outright, and colour paints it */
  function shaded({ colour, deform, place, bed, extra }) {
    const m = new THREE.NodeMaterial();
    Object.assign(m, { side: THREE.DoubleSide, fog: false }, extra);
    if (deform)
      m.setupPosition = function (builder) {
        TSL.positionLocal.assign(deform(TSL.positionGeometry));
        return THREE.NodeMaterial.prototype.setupPosition.call(this, builder);
      };
    if (place) m.positionNode = TSL.Fn(() => place(TSL.positionGeometry))();
    m.fragmentNode = TSL.Fn(() => {
      const {
        float,
        vec3,
        vec4,
        max,
        mix,
        dot,
        exp,
        length,
        normalize,
        cross,
        select,
        dFdx,
        dFdy,
        positionWorld,
        positionGeometry,
        cameraPosition,
      } = TSL;
      const away = positionWorld.sub(cameraPosition),
        dw = length(away),
        to = away.div(dw);
      const flat = normalize(cross(dFdx(positionWorld), dFdy(positionWorld))),
        facing = select(dot(flat, to).greaterThan(0), flat.negate(), flat);
      const got = colour({ to, n: facing, dw, at: positionWorld, local: positionGeometry }),
        n = got.n || facing;
      let c = got.c
        .mul(sunlit(positionWorld.y))
        .mul(max(n.y, 0).mul(0.75).add(max(to.y.negate(), 0).mul(0.2)).add(0.32));
      if (bed) c = mix(c, vec3(dot(c, vec3(0.25, 0.55, 0.45))).mul(vec3(0.82, 1, 1.08)), 0.62);
      const clear = exp(
        dw
          .negate()
          .mul(U.uMurk)
          .mul(bed ? 0.75 : 1),
      );
      return vec4(mix(waterGlow(to, cameraPosition.y), c, clear), got.alpha || float(1));
    })();
    return m;
  }

  /* a lofted body from rings of [x, half height, half width, centre height] */
  function loft(rings, N, blades) {
    const pos = [],
      P = (r, j) => {
        const a = (j / N) * TAU;
        return [r[0], r[3] + r[1] * Math.cos(a), r[2] * Math.sin(a)];
      };
    for (let i = 0; i < rings.length - 1; i++)
      for (let j = 0; j < N; j++) {
        const a = P(rings[i], j),
          b = P(rings[i], j + 1),
          c = P(rings[i + 1], j),
          d = P(rings[i + 1], j + 1);
        pos.push(...a, ...c, ...b, ...b, ...c, ...d);
      }
    (blades || []).forEach((b) => {
      for (let i = 1; i < b.length - 1; i++) pos.push(...b[0], ...b[i], ...b[i + 1]);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    return g;
  }

  /* fish: two shoals that wheel about their own centres */
  const FN = 150,
    fishGeo = loft(
      [
        [0.5, 0.01, 0.01, 0],
        [0.34, 0.09, 0.05, 0],
        [0.08, 0.13, 0.07, 0],
        [-0.2, 0.07, 0.035, 0],
        [-0.38, 0.025, 0.012, 0],
      ],
      8,
      [
        [
          [-0.36, 0, 0],
          [-0.58, 0.14, 0],
          [-0.5, 0, 0],
          [-0.58, -0.14, 0],
        ],
        [
          [0.12, 0.12, 0],
          [-0.02, 0.2, 0],
          [-0.16, 0.08, 0],
        ],
      ],
    );
  const fishMat = shaded({
    deform: (p) => {
      const { float, vec3, sin, instanceIndex } = TSL;
      const wag = sin(
        p.x
          .mul(5)
          .sub(U.uTime.mul(+beat(9)))
          .add(float(instanceIndex).mul(2.4)),
      ).mul(0.05);
      return vec3(p.x, p.y, p.z.add(wag.mul(float(0.6).sub(p.x))));
    },
    colour: ({ local }) => ({
      c: TSL.mix(TSL.vec3(0.95, 1, 1), TSL.vec3(0.16, 0.3, 0.36), TSL.smoothstep(-0.04, 0.07, local.y)),
    }),
  });
  const shoals = [0, 1].map((i) => {
    const m = new THREE.InstancedMesh(fishGeo, fishMat, FN);
    m.frustumCulled = false;
    group.add(m);
    return {
      m,
      c: V3(rand(-40, 90), 0, (i ? 1 : -1) * rand(16, 30)),
      y: i ? -11 : 3,
      sp: i ? 1.5 : 2.1,
      f: Array.from({ length: FN }, () => ({
        a: rand(0, TAU),
        r: rand(1.5, 8),
        h: rand(-2.6, 2.6),
        w: rand(0.24, 0.4),
        s: rand(0.55, 1.05),
      })),
    };
  });
  /* squid: a loose shoal that goes mantle first, in spurts, with the arms trailing */
  const SQUIDS = 24,
    arms = Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * TAU,
        y = Math.cos(a),
        z = Math.sin(a),
        long = i % 4 === 1 ? 0.95 : 0.6;
      return [
        [-0.22, y * 0.055, z * 0.055],
        [-0.22 - long, y * 0.13, z * 0.13],
        [-0.22, y * 0.02, z * 0.02],
      ];
    }),
    squidGeo = loft(
      [
        [0.52, 0.004, 0.004, 0],
        [0.34, 0.07, 0.07, 0],
        [0.08, 0.095, 0.095, 0],
        [-0.12, 0.07, 0.07, 0],
        [-0.16, 0.085, 0.085, 0] /* the head and eyes */,
        [-0.24, 0.05, 0.05, 0],
      ],
      10,
      arms.concat([
        [
          [0.52, 0, 0],
          [0.3, 0, 0.22],
          [0.18, 0, 0],
          [0.3, 0, -0.22],
        ],
      ]),
    ),
    squidMat = shaded({
      deform: (p) => {
        const { float, vec3, sin, max, instanceIndex } = TSL,
          back = max(float(-0.2).sub(p.x), 0),
          wave = sin(
            p.x
              .mul(7)
              .add(U.uTime.mul(+beat(5)))
              .add(float(instanceIndex).mul(1.9)),
          );
        return vec3(p.x, p.y.add(wave.mul(back).mul(0.08)), p.z);
      },
      colour: ({ local }) => ({
        /* the eye opens up after dark, so hold them down to shapes in the gloom */
        c: TSL.mix(
          TSL.vec3(0.95, 0.72, 0.66),
          TSL.vec3(0.62, 0.3, 0.3),
          TSL.smoothstep(-0.02, 0.09, local.y),
        ).mul(TSL.mix(TSL.float(0.25), TSL.float(1), U.uDay)),
      }),
    }),
    squid = new THREE.InstancedMesh(squidGeo, squidMat, SQUIDS),
    squids = Array.from({ length: SQUIDS }, () => ({
      x: rand(-5, 5),
      y: rand(-2, 2),
      z: rand(-3.5, 3.5),
      s: rand(0.7, 1.15),
      a: rand(0, TAU),
    })),
    squidAt = V3(30, 0, -18);
  squid.frustumCulled = false;
  group.add(squid);
  /* krill: two drifting clouds of small pink grazers */
  const KN = 900,
    krill = dots(KN * 2, 0.15, 0xff9a80, 0.9),
    swarms = [
      { x: 20, y: -6, z: 14 },
      { x: -45, y: -11, z: -20 },
    ],
    krillAt = Array.from({ length: KN * 2 }, () => {
      const r = Math.cbrt(Math.random()),
        a = rand(0, TAU),
        h = rand(-1, 1),
        f = Math.sqrt(1 - h * h) * r;
      return { x: Math.cos(a) * f * 5, y: h * r * 2, z: Math.sin(a) * f * 3.5, p: rand(0, TAU) };
    });

  /* jellyfish: a pulsing bell with trailing threads. Kept, but switched off */
  const JELLIES = false;
  const JN = 16,
    jelly = (function () {
      const pos = [],
        tri = (...v) => v.forEach((q) => pos.push(...q)),
        R = [
          [0, 0.5],
          [0.14, 0.485],
          [0.28, 0.44],
          [0.4, 0.36],
          [0.49, 0.25],
          [0.545, 0.12],
          [0.56, 0],
          [0.53, -0.05],
          [0.46, -0.07],
        ];
      for (let i = 0; i < R.length - 1; i++)
        for (let j = 0; j < 28; j++) {
          const at = (r, k) => [Math.cos((k / 28) * TAU) * r[0], r[1], Math.sin((k / 28) * TAU) * r[0]];
          tri(
            at(R[i], j),
            at(R[i + 1], j),
            at(R[i], j + 1),
            at(R[i], j + 1),
            at(R[i + 1], j),
            at(R[i + 1], j + 1),
          );
        }
      for (let j = 0; j < 9; j++) {
        const a = (j / 9) * TAU,
          r = j % 3 ? 0.44 : 0.12,
          x = Math.cos(a) * r,
          z = Math.sin(a) * r,
          L = j % 3 ? -2.4 : -1.3;
        for (let k = 0; k < 6; k++) {
          const y0 = (L * k) / 6,
            y1 = (L * (k + 1)) / 6,
            w = j % 3 ? 0.012 : 0.05;
          tri([x - w, y0, z], [x + w, y0, z], [x, y1, z + w]);
          tri([x + w, y0, z], [x - w, y1, z], [x, y1, z - w]);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      const m = new THREE.InstancedMesh(
        g,
        shaded({
          deform: (p) => {
            const { float, vec3, sin, max, smoothstep, instanceIndex } = TSL;
            const ph = U.uTime.mul(+beat(1.7)).add(float(instanceIndex).mul(1.7));
            const pulse = sin(ph)
              .mul(0.16)
              .mul(float(1).sub(smoothstep(0, 0.5, p.y)))
              .add(1);
            const sway = sin(U.uTime.mul(+beat(1.1)).add(p.y.mul(2.2)).add(ph))
              .mul(0.12)
              .mul(max(p.y.negate(), 0));
            return vec3(p.x.mul(pulse).add(sway), p.y, p.z.mul(pulse));
          },
          colour: ({ to, n, dw, local }) => {
            const { float, vec3, abs, dot, exp, pow, normalize, select } = TSL;
            const dome0 = normalize(vec3(local.x, local.y.mul(1.2).add(0.05), local.z)),
              dome = select(dot(dome0, to).greaterThan(0), dome0.negate(), dome0);
            const nn = select(local.y.greaterThan(-0.08), dome, n);
            const rim = pow(float(1).sub(abs(dot(nn, to))), 2)
              .mul(0.5)
              .add(0.2);
            return {
              c: vec3(1.05, 0.95, 1.15),
              n: nn,
              alpha: rim.mul(exp(dw.negate().mul(U.uMurk).mul(1.4))),
            };
          },
          extra: { transparent: true, depthWrite: false },
        }),
        JN,
      );
      m.frustumCulled = false;
      group.add(m);
      return {
        m,
        l: Array.from({ length: JN }, () => ({
          p: V3(rand(-70, 70), 0, rand(-45, 45)),
          y: rand(-24, 14),
          s: rand(0.4, 1),
          a: rand(0, TAU),
        })),
      };
    })();
  /* shafts of sunlight hanging from the surface */
  const rayMat = new THREE.NodeMaterial();
  Object.assign(rayMat, {
    transparent: true,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const rayW = TSL.varyingProperty("vec3", "rW"),
    rayS = TSL.varyingProperty("float", "rS");
  rayMat.vertexNode = TSL.Fn(() => {
    const {
      float,
      vec2,
      vec4,
      max,
      dot,
      sqrt,
      positionGeometry,
      modelWorldMatrix,
      modelPosition,
      cameraViewMatrix,
      cameraProjectionMatrix,
    } = TSL;
    const w = modelWorldMatrix.mul(vec4(positionGeometry, 1)),
      lean = U.uSunDir.xz.div(1.333);
    const slant = lean
      .div(sqrt(max(float(1).sub(dot(lean, lean)), 0.2)))
      .mul(w.y.negate())
      .mul(0.8);
    const at = vec4(w.x.sub(slant.x), w.y, w.z.sub(slant.y), 1);
    rayW.assign(at.xyz);
    rayS.assign(modelPosition.x.mul(0.13).add(modelPosition.z.mul(0.37)));
    return cameraProjectionMatrix.mul(cameraViewMatrix).mul(at);
  })();
  rayMat.fragmentNode = TSL.Fn(() => {
    const { float, vec2, vec3, vec4, exp, pow, sin, length, smoothstep, texture, uv, cameraPosition } = TSL;
    const one = float(1),
      q = uv();
    const s = texture(ripples, vec2(q.x.mul(0.22).add(rayS), U.uTime.mul(0.012).add(rayS))).b.mul(
      texture(ripples, vec2(q.x.mul(0.5).sub(rayS), U.uTime.mul(0.02))).b,
    );
    let a = smoothstep(0.2, 0.55, s)
      .mul(pow(sin(q.x.mul(3.1416)), 2))
      .mul(smoothstep(0, 0.6, q.y))
      .mul(one.sub(smoothstep(0.82, 1, q.y)));
    const dw = length(rayW.sub(cameraPosition));
    a = a
      .mul(smoothstep(12, 40, dw))
      .mul(exp(dw.negate().mul(U.uMurk).mul(0.8)))
      .mul(one.sub(U.uOver.mul(0.85)))
      .mul(smoothstep(0.02, 0.3, U.uSunDir.y));
    return vec4(vec3(0.5, 0.95, 1).mul(sunlit(rayW.y)).mul(a).mul(0.22), 1);
  })();
  const rayGeo = new THREE.PlaneGeometry(1, 1);
  rayGeo.translate(0, -0.5, 0);
  const rays = Array.from({ length: 22 }, () => {
    const m = new THREE.Mesh(rayGeo, rayMat);
    m.scale.set(rand(5, 13), rand(50, 90), 1);
    m.frustumCulled = false;
    m.renderOrder = 4;
    m.position.set(rand(-75, 75), 0, rand(-75, 75));
    group.add(m);
    return m;
  });

  /* the sea floor: rippled sand, boulders, sponges and sea fans, 8 to 19 m below the deepest the boat may go.
     Its shape is a sum of waves that repeat every 1024 m, so the script and the shader agree on it */
  const K = TAU / 1024;
  const floorH = (X, z) =>
    -148.5 +
    3 * Math.sin(K * 5 * X + 2 * Math.sin(z * 0.017)) * Math.sin(z * 0.041 + 1.3) +
    1.7 * Math.sin(K * 15 * X + z * 0.071) +
    0.8 * Math.sin(K * 33 * X - z * 0.17);
  const floorMesh = new THREE.Mesh(
    (() => {
      const g = new THREE.PlaneGeometry(640, 640, 200, 200);
      g.rotateX(-Math.PI / 2);
      return g;
    })(),
    shaded({
      bed: true,
      place: (p) => {
        const { vec3, sin } = TSL;
        const X = p.x.add(U.uRun),
          z = p.z;
        const y = sin(X.mul(K * 5).add(sin(z.mul(0.017)).mul(2)))
          .mul(sin(z.mul(0.041).add(1.3)))
          .mul(3)
          .add(sin(X.mul(K * 15).add(z.mul(0.071))).mul(1.7))
          .add(sin(X.mul(K * 33).sub(z.mul(0.17))).mul(0.8))
          .sub(148.5);
        return vec3(p.x, y, p.z);
      },
      colour: ({ at }) => {
        const { float, vec2, vec3, mix, sin, exp, clamp, smoothstep, texture } = TSL;
        const X = at.x.add(U.uRun),
          xz = vec2(X, at.z);
        const grain = texture(ripples, xz.div(32)).b,
          rocky = smoothstep(0.46, 0.64, texture(ripples, xz.div(128)).b);
        const ripple = sin(
          X.mul(K * 330)
            .add(at.z.mul(0.7))
            .add(grain.mul(3))
            .add(sin(at.z.mul(0.11)).mul(2)),
        )
          .mul(0.5)
          .add(0.5);
        const sand = vec3(0.8, 0.73, 0.56).mul(ripple.mul(0.16).add(0.91));
        const c = mix(sand, vec3(0.5, 0.5, 0.44), rocky.mul(0.7)).mul(grain.mul(0.28).add(0.86));
        const shadow = exp(at.x.mul(at.x).div(1500).add(at.z.mul(at.z).div(80)).negate()).mul(
          clamp(float(1).sub(U.uSink.sub(6.25).sub(at.y).div(45)), 0, 1),
        ); /* her own shadow */
        return { c: c.mul(2.7).mul(float(1).sub(shadow.mul(0.6))) };
      },
    }),
  );
  floorMesh.frustumCulled = false;
  group.add(floorMesh);

  const shapes = (build) => {
    const pos = [];
    build(pos);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    return g;
  };
  const boulder = (() => {
    const g = new THREE.IcosahedronGeometry(1, 1),
      a = g.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i),
        y = a.getY(i),
        z = a.getZ(i),
        k = 0.65 + 0.7 * Math.abs((Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 43.7) % 1);
      a.setXYZ(i, x * k, y * k * 0.6, z * k);
    }
    return g;
  })();
  const sponge = shapes((pos) =>
    [
      [0, 0, 1.8, 0.22],
      [0.4, 0.15, 1.25, 0.17],
      [-0.3, 0.3, 0.85, 0.13],
    ].forEach(([x, z, h, r]) => {
      const g = new THREE.CylinderGeometry(r * 1.35, r * 0.55, h, 9, 3, true).toNonIndexed();
      g.translate(x, h / 2, z);
      pos.push(...g.attributes.position.array);
    }),
  );
  const fan = shapes((pos) => {
    const grow = (x, y, a, len, w, depth) => {
      const x1 = x + Math.sin(a) * len,
        y1 = y + Math.cos(a) * len;
      pos.push(
        x - w,
        y,
        0,
        x + w,
        y,
        0,
        x1 + w * 0.65,
        y1,
        0,
        x - w,
        y,
        0,
        x1 + w * 0.65,
        y1,
        0,
        x1 - w * 0.65,
        y1,
        0,
      );
      if (depth)
        [-1, 1].forEach((side) =>
          grow(x1, y1, a * 0.8 + side * rand(0.25, 0.6), len * rand(0.7, 0.85), w * 0.65, depth - 1),
        );
    };
    grow(0, 0, 0, 0.8, 0.09, 4);
  });
  const beds = [
    [boulder, [0.5, 0.52, 0.48], 170, 0.8, 5.5, 0.1],
    [sponge, [1.35, 1.3, 1], 150, 0.8, 2.6, 0],
    [fan, [1.1, 0.62, 0.66], 120, 1, 2.8, 0],
  ].map(([geo, col, n, lo, hi, lift]) => {
    const m = new THREE.InstancedMesh(
      geo,
      shaded({ bed: true, colour: () => ({ c: TSL.vec3(...col).mul(2.3) }) }),
      n,
    );
    m.frustumCulled = false;
    group.add(m);
    return {
      m,
      lift,
      l: Array.from({ length: n }, () => ({
        x: rand(0, 320),
        z: rand(-62, 62),
        s: lo + (hi - lo) * Math.pow(Math.random(), 2.5),
        a: rand(0, TAU),
      })),
    };
  });

  /* specks and bubbles */
  function dots(n, size, color, opacity) {
    const a = new Float32Array(n * 3).fill(-9999),
      attr = new THREE.InstancedBufferAttribute(a, 3);
    attr.setUsage(THREE.DynamicDrawUsage);
    const m = new THREE.SpriteNodeMaterial({
      map: soft,
      color,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    m.positionNode = TSL.instancedDynamicBufferAttribute(attr, "vec3");
    m.scaleNode = spanOf(size);
    const p = new THREE.Sprite(m);
    p.count = n;
    p.frustumCulled = false;
    p.renderOrder = 5;
    group.add(p);
    return { a, attr, m };
  }
  const SN = 1100,
    BOX = 56,
    snow = dots(SN, 0.11, 0xffffff, 0.55),
    flakes = Array.from({ length: SQUIDS }, () => V3(rand(0, BOX), rand(0, BOX), rand(0, BOX)));
  const BN = 1600,
    bub = dots(BN, 0.3, 0xffffff, 0.6),
    bubbles = Array.from({ length: BN }, () => ({ p: V3(0, 0, 0), v: V3(0, 0, 0), t: 0 }));
  let nb = 0;
  function bubble(p, vx, vy, vz, t) {
    const b = bubbles[(nb = (nb + 1) % BN)];
    b.p.copy(p);
    b.v.set(vx, vy, vz);
    b.t = t;
  }

  const M4 = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    E = new THREE.Euler(0, 0, 0, "YXZ"),
    S = V3(1, 1, 1),
    P3 = V3(0, 0, 0),
    tint = C(0);
  const wrap = (v, c, h) => ((((v - c + h) % (2 * h)) + 2 * h) % (2 * h)) + c - h;
  return {
    bubble,
    floorUnder: () => floorH(dist % TILE, 0),
    show(v) {
      group.visible = v;
    },
    step(dt, on, flow) {
      for (const b of bubbles)
        if (b.t > 0) {
          /* these live on so that a view change finds them */
          b.t -= dt;
          b.v.y += (1.3 - b.v.y) * dt * 0.9;
          b.v.x += (flow - b.v.x) * dt * 0.8;
          b.v.z *= 1 - dt * 0.7;
          b.p.addScaledVector(b.v, dt);
          if (b.p.y > waveHeight(b.p.x, b.p.z) - 0.1) b.t = 0;
        }
      group.visible = on;
      if (!on) return;
      const c = camera.position,
        home = boat.position.y;
      bubbles.forEach((b, i) => {
        const k = i * 3;
        if (b.t > 0) {
          bub.a[k] = b.p.x;
          bub.a[k + 1] = b.p.y;
          bub.a[k + 2] = b.p.z;
        } else bub.a[k + 1] = -9999;
      });
      bub.attr.needsUpdate = true;
      flakes.forEach((f, i) => {
        f.x += flow * dt + Math.sin(T * 0.3 + i) * dt * 0.05;
        f.y -= dt * 0.05;
        snow.a[i * 3] = wrap(f.x, c.x, BOX / 2);
        snow.a[i * 3 + 1] = Math.min(wrap(f.y, c.y, BOX / 2), -0.5);
        snow.a[i * 3 + 2] = wrap(f.z, c.z, BOX / 2);
      });
      snow.attr.needsUpdate = true;
      waterTint(tint, c.y, 0.75);
      snow.m.color.copy(tint).multiplyScalar(1.5).addScalar(0.05);
      bub.m.color.copy(tint).multiplyScalar(2).addScalar(0.09);

      shoals.forEach((s) => {
        s.c.x += (flow * 0.55 + s.sp) * dt;
        if (s.c.x < -95) s.c.x += 190;
        if (s.c.x > 95) s.c.x -= 190;
        s.c.y = Math.min(-5, home + s.y + Math.sin(T * 0.11 + s.sp) * 3);
        s.m.visible = home > -95;
        s.f.forEach((f, i) => {
          const a = f.a + T * f.w,
            k = 1.8 + 0.5 * Math.sin(T * 0.17 + s.sp);
          P3.set(
            s.c.x + Math.cos(a) * f.r * k,
            Math.min(-1.4, s.c.y + f.h + Math.sin(a * 2 + f.a) * 0.7),
            s.c.z + Math.sin(a) * f.r,
          );
          E.set(0, Math.atan2(-Math.cos(a) * f.r, -Math.sin(a) * f.r * k), 0);
          s.m.setMatrixAt(i, M4.compose(P3, Q.setFromEuler(E), S.setScalar(f.s)));
        });
        s.m.instanceMatrix.needsUpdate = true;
      });
      /* the squid keep their own way through the water, in quick spurts */
      squidAt.x += (flow * 0.7 + 1.6) * dt;
      if (squidAt.x < -85) squidAt.x += 170;
      if (squidAt.x > 85) squidAt.x -= 170;
      squids.forEach((q, i) => {
        const spurt = Math.pow(Math.max(0, Math.sin(T * 1.7 + q.a)), 3),
          rise = Math.sin(T * 0.5 + q.a) * 0.6;
        P3.set(
          squidAt.x + q.x + spurt * 0.5,
          Math.min(-1.2, Math.max(-139, home - 7 + q.y + rise)),
          squidAt.z + q.z + Math.sin(T * 0.23 + q.a),
        );
        E.set(0, Math.sin(T * 0.3 + q.a) * 0.12, Math.cos(T * 0.5 + q.a) * 0.08);
        squid.setMatrixAt(i, M4.compose(P3, Q.setFromEuler(E), S.setScalar(q.s)));
      });
      squid.instanceMatrix.needsUpdate = true;
      swarms.forEach((s) => {
        s.x += flow * dt;
        if (s.x < -80) s.x += 160;
      });
      krillAt.forEach((k, i) => {
        const s = swarms[i < KN ? 0 : 1];
        krill.a[i * 3] = s.x + k.x + Math.sin(T * 1.3 + k.p) * 0.18;
        krill.a[i * 3 + 1] = Math.min(-0.6, home + s.y + k.y + Math.sin(T * 2.1 + k.p * 3) * 0.12);
        krill.a[i * 3 + 2] = s.z + k.z + Math.cos(T * 1.1 + k.p) * 0.18;
      });
      krill.attr.needsUpdate = true;
      krill.m.color
        .set(0xff9a80)
        .lerp(tint, 0.2)
        .multiplyScalar(lerp(0.15, 1, dayness)); /* unlit dots, so dim them by hand */

      jelly.m.visible = JELLIES;
      jelly.l.forEach((j, i) => {
        j.p.x += flow * dt;
        if (j.p.x < -75) {
          j.p.x += 150;
          j.p.z = rand(8, 45) * (Math.random() < 0.5 ? -1 : 1);
        }
        if (Math.abs(j.p.z) < 8) j.p.z += dt * Math.sign(j.p.z || 1) * 2;
        P3.set(j.p.x, Math.min(-3, Math.max(-139, home + j.y + Math.sin(T * 0.4 + j.a) * 0.8)), j.p.z);
        E.set(Math.sin(T * 0.2 + j.a) * 0.25, j.a, Math.cos(T * 0.17 + j.a) * 0.25);
        jelly.m.setMatrixAt(i, M4.compose(P3, Q.setFromEuler(E), S.setScalar(j.s)));
      });
      jelly.m.instanceMatrix.needsUpdate = true;

      rays.forEach((r) => {
        r.position.x = wrap(r.position.x + flow * 0.25 * dt, c.x, 75);
        r.position.z = wrap(r.position.z, c.z, 75);
        r.rotation.y = Math.atan2(c.x - r.position.x, c.z - r.position.z);
        r.visible = c.y > -75 && dayness > 0.2;
      });
      floorMesh.visible = c.y < -45;
      U.uSink.value = boat.position.y;
      const run = dist % TILE;
      beds.forEach((bed) => {
        bed.m.visible = floorMesh.visible;
        if (!bed.m.visible) return;
        bed.l.forEach((r, i) => {
          const x = wrap(r.x - dist, 0, 160);
          E.set(0, r.a, 0);
          bed.m.setMatrixAt(
            i,
            M4.compose(
              P3.set(x, floorH(x + run, r.z) + r.s * bed.lift, r.z),
              Q.setFromEuler(E),
              S.setScalar(r.s),
            ),
          );
        });
        bed.m.instanceMatrix.needsUpdate = true;
      });
    },
  };
})();

/* parts that only show, or only move, under water */
const rig = (function () {
  const live = (x, y, z) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.userData.live = true;
    boat.add(g);
    return g;
  };
  /* ---- the screws ---- */
  /* From the US Navy design study: three blades, cast steel, 2.15 m across with a 2.13 m pitch and about
     0.56 m2 of blade each, hubs 2.58 m off the centreline, turning outboard when going ahead.
     The blade outline and thickness, the hub and the shaft supports are my own. */
  const RS = 1.075,
    R0 = 0.23,
    PITCH = 2.13,
    SX = -31.75,
    SY = STERN_Y,
    SZ = 2.58;
  const chord = curve([
    [0, 0.4],
    [0.2, 0.63],
    [0.45, 0.78],
    [0.65, 0.81],
    [0.8, 0.74],
    [0.92, 0.55],
    [0.98, 0.3],
    [1, 0.02],
  ]);
  const bladeShape = (hand) => {
    /* a true screw surface, so the twist eases from root to tip */
    const NR = 16,
      NC = 10,
      pos = [],
      idx = [];
    [1, -1].forEach((face) => {
      const at = pos.length / 3;
      for (let i = 0; i <= NR; i++) {
        const t = i / NR,
          r = R0 - 0.04 + (RS - R0 + 0.04) * t,
          c = chord(t),
          phi = Math.atan(PITCH / (TAU * r)),
          thick = lerp(0.085, 0.012, t);
        for (let j = 0; j <= NC; j++) {
          const u = (j / NC) * 2 - 1,
            run = (u * c) / 2 - 0.1 * t * t,
            half = ((face * thick) / 2) * (1 - u * u);
          const x = run * Math.sin(phi) + half * Math.cos(phi),
            turn = (hand * (run * Math.cos(phi) - half * Math.sin(phi))) / r;
          pos.push(x, r * Math.cos(turn), r * Math.sin(turn));
        }
      }
      for (let i = 0; i < NR; i++)
        for (let j = 0; j < NC; j++) {
          const k = at + i * (NC + 1) + j,
            up = k + NC + 1;
          if (face * hand < 0) idx.push(k, k + 1, up, k + 1, up + 1, up);
          else idx.push(k, up, k + 1, k + 1, up, up + 1);
        }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const hubShape = new THREE.LatheGeometry(
    [
      [0.001, -0.66],
      [0.07, -0.6],
      [0.13, -0.47],
      [0.19, -0.3],
      [0.2, -0.27],
      [0.235, -0.25],
      [0.245, 0],
      [0.235, 0.2],
      [0.19, 0.3],
      [0.11, 0.34],
    ].map(([r, x]) => new THREE.Vector2(r, x)),
    20,
  );
  hubShape.rotateZ(-Math.PI / 2);
  const taper = (a, b, ra, rb, m) => {
    const d = b.clone().sub(a),
      o = add(
        new THREE.CylinderGeometry(rb, ra, d.length(), 16),
        m,
        (a.x + b.x) / 2,
        (a.y + b.y) / 2,
        (a.z + b.z) / 2,
      );
    o.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize());
    return o;
  };
  const screws = [-1, 1].map((s) => {
    const g = live(SX, SY, s * SZ),
      shape = bladeShape(s);
    add(hubShape, M.screw, 0, 0, 0, g);
    for (let i = 0; i < 3; i++) {
      const h = new THREE.Group();
      h.rotation.x = (i * TAU) / 3;
      g.add(h);
      add(shape, M.screw, 0, 0, 0, h);
    }
    taper(V3(SX + 0.3, SY, s * SZ), V3(-30.2, SY, s * SZ), 0.11, 0.11, M.screw); /* shaft */
    taper(
      V3(-30.7, SY, s * SZ),
      V3(-28.3, SY, s * SZ),
      0.26,
      0.03,
      M.fin,
    ); /* its bearing, faired into the fixed fin */
    return g;
  });
  /* ---- cavitation ---- */
  /* At Half and Full the blades pull the pressure low enough to boil the water: a corkscrew of bubbles off
     every tip, froth on the blades and a thread off each hub at Full, and a loose wake. Each bubble's place
     follows from its age, so the corkscrews stay in step with the blades. */
  const cav = (function () {
    const pos = [],
      seed = [],
      meta = [];
    [-1, 1].forEach((side) => {
      [
        [0, 1500],
        [1, 220],
        [2, 600],
        [3, 360],
      ].forEach(([kind, n]) => {
        for (let i = 0; i < n; i++) {
          pos.push(0, 0, 0);
          seed.push(Math.random(), Math.random(), Math.random(), Math.random());
          meta.push(side, i % 3, kind);
        }
      });
    });
    const quad = new THREE.PlaneGeometry(1, 1),
      g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute("position", quad.attributes.position);
    g.setAttribute("uv", quad.attributes.uv);
    g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(new Float32Array(seed), 4));
    g.setAttribute("aMeta", new THREE.InstancedBufferAttribute(new Float32Array(meta), 3));
    g.instanceCount = meta.length / 3;
    const u = {
      uSpin: TSL.uniform(0),
      uOmega: TSL.uniform(0),
      uWake: TSL.uniform(0),
      uK: TSL.uniform(0),
      uClock: TSL.uniform(0),
      uCol: TSL.uniform(C(0xffffff)),
    };
    const m = new THREE.NodeMaterial();
    Object.assign(m, { transparent: true, depthWrite: false, fog: false });
    const vA = TSL.varyingProperty("float", "cA");
    m.vertexNode = TSL.Fn(() => {
      const {
        float,
        vec3,
        vec4,
        attribute,
        max,
        min,
        mix,
        pow,
        exp,
        fract,
        sqrt,
        sin,
        cos,
        length,
        smoothstep,
        If,
        positionGeometry,
        modelViewMatrix,
        cameraProjectionMatrix,
      } = TSL;
      const one = float(1),
        aSeed = attribute("aSeed", "vec4"),
        aMeta = attribute("aMeta", "vec3");
      const side = aMeta.x,
        blade = aMeta.y,
        kind = aMeta.z;
      const last = mix(float(0.7), float(2.2), u.uK); /* how long a trail stays */
      const age = fract(aSeed.x.add(u.uClock.div(2.2))).mul(2.2);
      const jit = vec3(aSeed.y, aSeed.z, aSeed.w).sub(0.5).toVar();
      const r = float(0).toVar(),
        turn = float(0).toVar(),
        x = float(0).toVar(),
        lift = float(0).toVar(),
        size = float(0).toVar(),
        a = float(0).toVar();
      const fade = (from, to) => one.sub(smoothstep(from, to, age));
      const third = blade.mul(TAU / 3);
      If(kind.lessThan(0.5), () => {
        /* tip corkscrews */
        r.assign(
          float(0.99)
            .sub(smoothstep(0, 0.9, age).mul(0.2))
            .mul(RS),
        );
        turn.assign(side.mul(u.uSpin.sub(u.uOmega.mul(age)).sub(0.1)).add(third));
        x.assign(float(SX - 0.16).sub(u.uWake.mul(age)));
        lift.assign(age.mul(age).mul(0.12));
        size.assign(age.mul(0.075).add(0.045).mul(aSeed.w.mul(0.8).add(0.6)));
        a.assign(fade(last.mul(0.3), last).mul(0.55));
        jit.mulAssign(age.mul(0.16).add(age.mul(age).mul(0.2)).add(0.035));
      })
        .ElseIf(kind.lessThan(1.5), () => {
          /* off the hub, at Full */
          r.assign(age.mul(aSeed.y).mul(0.12).add(0.04));
          turn.assign(
            side
              .mul(u.uSpin.sub(u.uOmega.mul(age)))
              .mul(0.5)
              .add(aSeed.z.mul(6.283)),
          );
          x.assign(float(SX - 0.66).sub(u.uWake.mul(age)));
          size.assign(age.mul(0.07).add(0.06));
          a.assign(
            smoothstep(0.65, 0.95, u.uK)
              .mul(fade(float(0.3), last.mul(0.6)))
              .mul(0.7),
          );
          jit.mulAssign(age.mul(0.12).add(0.04));
        })
        .ElseIf(kind.lessThan(2.5), () => {
          /* loose wake */
          r.assign(sqrt(aSeed.y).mul(age.mul(0.35).add(0.9)));
          turn.assign(aSeed.z.mul(6.283).add(side.mul(u.uSpin.sub(u.uOmega.mul(age))).mul(0.25)));
          x.assign(float(SX - 0.5).sub(u.uWake.mul(age).mul(aSeed.w.mul(0.3).add(0.8))));
          lift.assign(age.mul(age).mul(0.3));
          size.assign(age.mul(0.05).add(0.04));
          a.assign(
            smoothstep(0.12, 0.5, age)
              .mul(fade(last.mul(0.4), last))
              .mul(0.3),
          );
          jit.mulAssign(age.mul(0.5).add(0.3));
        })
        .Else(() => {
          /* froth riding on the blades */
          r.assign(mix(float(0.62), float(1.05), sqrt(aSeed.y)));
          turn.assign(side.mul(u.uSpin.sub(0.1).add(0.12).sub(aSeed.z.mul(0.55))).add(third));
          x.assign(
            aSeed.w
              .sub(0.5)
              .mul(0.22)
              .add(SX - 0.1),
          );
          size.assign(0.05);
          a.assign(
            smoothstep(0.45, 0.9, u.uK)
              .mul(
                fract(aSeed.x.mul(7).add(u.uClock.mul(9)))
                  .mul(0.6)
                  .add(0.4),
              )
              .mul(0.6),
          );
          jit.mulAssign(0.05);
        });
      const p = vec3(x, r.mul(cos(turn)).add(SY).add(lift), side.mul(SZ).add(r.mul(sin(turn)))).add(jit);
      const mv = modelViewMatrix.mul(vec4(p, 1)),
        depth = mv.z.negate();
      const wide = min(size, max(depth, 1).mul(0.016));
      vA.assign(
        a
          .mul(smoothstep(0, 0.25, u.uK))
          .mul(smoothstep(1.5, 8, depth))
          .mul(exp(length(mv.xyz).mul(U.uMurk).mul(-0.8))),
      );
      const corner = positionGeometry.xy.mul(wide);
      return cameraProjectionMatrix.mul(vec4(mv.x.add(corner.x), mv.y.add(corner.y), mv.z, 1));
    })();
    m.fragmentNode = TSL.Fn(() => {
      const { float, vec4, length, smoothstep, uv, Discard } = TSL;
      const d = length(uv().sub(0.5)).mul(2);
      Discard(d.greaterThan(1).or(vA.lessThan(0.004)));
      const rim = smoothstep(0.35, 0.75, d).mul(float(1).sub(smoothstep(0.75, 1, d)));
      return vec4(u.uCol, vA.mul(float(1).sub(d.mul(d)).mul(0.6).add(rim.mul(0.55))));
    })();
    const pts = new THREE.Mesh(g, m);
    pts.frustumCulled = false;
    pts.renderOrder = 5;
    pts.visible = false;
    pts.userData.live = true;
    boat.add(pts);
    return {
      pts,
      u,
      step(dt, order, kn, depth, spin, below) {
        /* pressure holds the bubbles back the deeper she goes; a trace is kept so the screws still read */
        const sd = depth - 2.9,
          want =
            order === "Full"
              ? clamp(1 - (sd - 12) / 130, 0.35, 1)
              : order === "Half"
                ? 0.62 * clamp(1 - (sd - 12) / 80, 0.3, 1)
                : 0;
        u.uK.value += (want * clamp((kn - 1) / 4, 0, 1) - u.uK.value) * (1 - Math.exp(-dt / 1.2));
        u.uSpin.value = spin;
        u.uOmega.value = kn * 1.25;
        u.uWake.value = kn * 0.514 * 1.25;
        u.uClock.value = (u.uClock.value + dt) % 2200;
        pts.visible = below && u.uK.value > 0.02;
        if (!pts.visible) return;
        const c = waterTint(u.uCol.value, camera.position.y, 0.75).multiplyScalar(1.7).addScalar(0.1),
          grey = c.r * 0.25 + c.g * 0.55 + c.b * 0.2;
        c.setRGB(
          lerp(c.r, grey * 1.15, 0.65),
          lerp(c.g, grey * 1.15, 0.65),
          lerp(c.b, grey * 1.2, 0.65),
        ); /* bubbles scatter nearly white */
      },
    };
  })();
  /* ---- end of the screws ---- */
  const planes = [-1, 1].map((s) => {
    const g = live(27.2, deckY(27.2) - 0.45, 0),
      root = sideZ(27.2, deckY(27.2) - 0.45) - 0.1;
    /* a streamlined section, thinner and narrower outboard, the leading edge raked into a rounded tip */
    const f = slab(
      (u, c) => {
        const v = 1 - (1 - u) ** 2 /* more rings where the tip curves */,
          tip = Math.max(0, v - 0.68) / 0.32,
          round = Math.sqrt(1 - 0.92 * tip * tip),
          fore = lerp(0.72, 0.3, v),
          aft = lerp(-0.62, -0.5, v),
          mid = lerp(fore, aft, 0.6),
          x = mid + (lerp(fore, aft, c) - mid) * round;
        return [[x, 0, s * (root + 2.15 * v)], lerp(0.1, 0.055, v) * round * Math.max(0.1, foil(c, 0.18))];
      },
      1,
      M.fin,
      g,
    );
    return { g, f, s };
  });
  const dome = add(new THREE.SphereGeometry(1, 20, 14), M.fin, 31.2, keelY(31.2) - 0.05, 0);
  dome.scale.set(1.5, 0.62, 0.85); /* listening gear under the bow */
  /* the moving stern planes, in the wash behind the screws, each on its stock out of the boss */
  const tail = [-1, 1].map((s) => {
    const g = live(-33, STERN_Y, 0);
    slab(
      (u, c) => {
        const tip = Math.max(0, u - 0.9) * 1.6; /* rounded off at the corners */
        const x = lerp(0.5 - tip * tip * 3, -0.72 + tip * tip * 3, c);
        return [[x, 0, s * lerp(1.22, 3.99, u)], 0.12 * Math.max(0.12, foil(c, 0.14))];
      },
      1,
      M.fin,
      g,
    );
    add(new THREE.CylinderGeometry(0.15, 0.15, 0.66, 16), M.screw, 0, 0, s * 0.92, g).rotation.x =
      Math.PI / 2;
    return g;
  });
  return { screws, planes, tail, cav };
})();
