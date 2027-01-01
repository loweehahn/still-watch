"use strict";
/* ---------- spray, smoke, rain ---------- */
/* how wide a sprite must be to cover what a dot of this size does, whatever the lens */
function spanOf(size) {
  return TSL.float(size).div(TSL.cameraProjectionMatrix.element(1).element(1));
}
function particles(n, color, size) {
  const pos = new Float32Array(n * 3).fill(-999),
    attr = new THREE.InstancedBufferAttribute(pos, 3);
  attr.setUsage(THREE.DynamicDrawUsage);
  const m = new THREE.SpriteNodeMaterial({
    map: soft,
    color,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
  });
  m.positionNode = TSL.instancedDynamicBufferAttribute(attr, "vec3");
  m.scaleNode = spanOf(size);
  const pts = new THREE.Sprite(m);
  pts.count = n;
  pts.frustumCulled = false;
  scene.add(pts);
  const list = Array.from({ length: n }, () => ({ life: 0, v: V3(0, 0, 0), p: V3(0, -999, 0) }));
  let next = 0;
  return {
    m,
    pts,
    attr,
    emit(p, v, life) {
      const q = list[(next = (next + 1) % n)];
      q.p.copy(p);
      q.v.copy(v);
      q.life = life;
    },
    step(dt, grav, flow) {
      for (let i = 0; i < n; i++) {
        const q = list[i];
        if (q.life > 0) {
          q.life -= dt;
          q.v.y -= grav * dt;
          if (flow !== undefined) q.v.x += (flow - q.v.x) * dt * 0.9;
          q.p.addScaledVector(q.v, dt);
        } else q.p.y = -999;
        pos[i * 3] = q.p.x;
        pos[i * 3 + 1] = q.p.y;
        pos[i * 3 + 2] = q.p.z;
      }
      attr.needsUpdate = true;
    },
  };
}
const smoke = particles(90, 0x9aa4a8, 2.4);
smoke.m.opacity = 0.16;

/* ---------- flying water ---------- */
/* four shapes, drawn once: a scatter of drops, a ragged sheet, a puff of mist, a single drop */
const waterAtlas = (function () {
  const C2 = 256,
    N = 512,
    a = new Float32Array(N * N);
  const vnoise = (G) => {
    const g = Array.from({ length: G * G }, Math.random);
    return (x, y) => {
      const u = x * G,
        v = y * G,
        i = Math.floor(u),
        j = Math.floor(v),
        s = smooth(0, 1, u - i),
        t = smooth(0, 1, v - j);
      const at = (p, q) => g[(((q % G) + G) % G) * G + (((p % G) + G) % G)];
      return lerp(lerp(at(i, j), at(i + 1, j), s), lerp(at(i, j + 1), at(i + 1, j + 1), s), t);
    };
  };
  const n1 = vnoise(5),
    n2 = vnoise(11),
    n3 = vnoise(23),
    n4 = vnoise(47);
  const fbm = (x, y) => n1(x, y) * 0.45 + n2(x, y) * 0.27 + n3(x, y) * 0.18 + n4(x, y) * 0.1;
  const put = (ox, oy, x, y, val) => {
    if (x < 0 || y < 0 || x >= C2 || y >= C2) return;
    const i = (oy + y) * N + ox + x;
    a[i] = Math.max(a[i], val);
  };
  function dot(ox, oy, cx, cy, rx, ry, ang, val) {
    const c = Math.cos(ang),
      sn = Math.sin(ang),
      R = Math.ceil(Math.max(rx, ry)) + 1;
    for (let y = -R; y <= R; y++)
      for (let x = -R; x <= R; x++) {
        const d = Math.hypot((x * c + y * sn) / rx, (-x * sn + y * c) / ry);
        if (d < 1) put(ox, oy, Math.round(cx + x), Math.round(cy + y), val * smooth(1, 0.45, d));
      }
  }
  for (let k = 0; k < 230; k++) {
    /* 0: scattered drops, thrown outward */
    const ang = rand(0, TAU),
      r = Math.pow(Math.random(), 0.7) * 104,
      big = Math.pow(Math.random(), 3);
    dot(
      0,
      0,
      128 + Math.cos(ang) * r,
      128 + Math.sin(ang) * r,
      (1.5 + big * 7) * (1 + r / 90),
      1.4 + big * 4,
      ang,
      rand(0.55, 1),
    );
  }
  for (let y = 0; y < C2; y++)
    for (let x = 0; x < C2; x++) {
      /* 1: a torn sheet with holes and threads */
      const u = x / C2,
        v = y / C2,
        dx = u - 0.5,
        dy = v - 0.5,
        edge = (n2(u + 0.3, v + 0.7) - 0.5) * 0.22;
      const fall = smooth(0.47, 0.1, Math.hypot(dx, dy * 0.85) + edge);
      const threads = 1 - Math.abs(n3(u * 1.6, v * 0.55) * 2 - 1);
      const body = clamp((fbm(u, v) - 0.36) * 3.1, 0, 1) * 0.85 + smooth(0.72, 0.97, threads) * 0.55;
      put(C2, 0, x, y, clamp(body * fall * 1.15, 0, 1));
      const mist = smooth(0.48, 0, Math.hypot(dx, dy)) * (0.35 + 0.95 * fbm(u + 0.2, v + 0.4));
      put(0, C2, x, y, clamp(mist * mist * 1.5, 0, 1));
    }
  for (let k = 0; k < 420; k++) {
    /* fine drops fringing the sheet */
    const ang = rand(0, TAU),
      r = rand(40, 112);
    dot(
      C2,
      0,
      128 + Math.cos(ang) * r,
      128 + Math.sin(ang) * r,
      rand(1, 3.4),
      rand(1, 2.6),
      ang,
      rand(0.35, 0.95),
    );
  }
  dot(C2, C2, 128, 128, 62, 100, 0, 0.85);
  dot(C2, C2, 118, 146, 30, 52, 0, 1);
  const d = new Uint8ClampedArray(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = a[i] * 255;
    d[i * 4 + 3] = 255;
  }
  return dataTex(d, N);
})();

/* camera-facing quads that stretch along their flight, break up with age and thin near the sea */
function water(n, o) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3),
  );
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const attr = (name, size) => {
    const b = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size);
    b.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(name, b);
    return b;
  };
  const aPos = attr("iPos", 3),
    aVel = attr("iVel", 3),
    aData = attr("iData", 4);
  const mat = new THREE.NodeMaterial();
  Object.assign(mat, { transparent: true, depthWrite: false, fog: false });
  const vUv = TSL.varyingProperty("vec2", "wUv"),
    vLocal = TSL.varyingProperty("vec2", "wLocal"),
    vRay = TSL.varyingProperty("vec3", "wRay"),
    vAge = TSL.varyingProperty("float", "wAge"),
    vThin = TSL.varyingProperty("float", "wThin"),
    vAbove = TSL.varyingProperty("float", "wAbove"),
    vDist = TSL.varyingProperty("float", "wDist"),
    vShade = TSL.varyingProperty("float", "wShade");
  mat.vertexNode = TSL.Fn(() => {
    const {
      float,
      vec2,
      vec4,
      attribute,
      abs,
      max,
      min,
      mod,
      floor,
      fract,
      step,
      length,
      sin,
      cos,
      select,
      smoothstep,
      positionGeometry,
      cameraViewMatrix,
      cameraWorldMatrix,
      cameraProjectionMatrix,
      cameraPosition,
    } = TSL;
    const iPos = attribute("iPos", "vec3"),
      iVel = attribute("iVel", "vec3"),
      iData = attribute("iData", "vec4"); /* age 0..1, size, seed, sea height below */
    const age = iData.x,
      seed = iData.z,
      corner = positionGeometry.xy;
    const mv = cameraViewMatrix.mul(vec4(iPos, 1)),
      depth = max(mv.z.negate(), 0.1);
    const flown = iData.y.mul(age.mul(o.grow).add(1)),
      least = depth.mul(0.0016),
      thin = min(flown.div(least), 1),
      size = max(flown, least);
    const vv = cameraViewMatrix.mul(vec4(iVel, 0)).xy,
      speed = length(vv),
      a = seed.mul(6.283).add(age.mul(seed.sub(0.5)).mul(1.6));
    const streaking = o.streak > 0 ? speed.greaterThan(0.05) : float(0).greaterThan(1),
      dir = select(streaking, vv.div(max(speed, 0.05)), vec2(cos(a), sin(a))),
      stretch = select(streaking, min(speed.mul(o.streak), size.mul(7)), float(0));
    const side = vec2(dir.y, dir.x.negate()),
      off = side
        .mul(corner.x)
        .mul(size)
        .add(dir.mul(corner.y).mul(size.add(stretch)));
    const view = vec4(mv.x.add(off.x), mv.y.add(off.y), mv.z, 1),
      world = cameraWorldMatrix.mul(view).xyz;
    const cell = o.tear >= 0 ? float(o.tear).add(step(0.55, seed).mul(o.tear <= 0.5 ? 1 : 0)) : float(3);
    const flip = vec2(select(fract(seed.mul(7)).greaterThan(0.5), float(1), float(-1)), 1);
    vUv.assign(
      vec2(mod(cell, 2), floor(cell.div(2)))
        .add(0.5)
        .add(corner.mul(flip).mul(0.98))
        .mul(0.5),
    );
    vLocal.assign(corner);
    vRay.assign(world.sub(cameraPosition));
    vAge.assign(age);
    const near = o.tear < 0 ? smoothstep(6, 24, depth).mul(0.65).add(0.35) : float(1);
    vThin.assign(
      thin
        .mul(size.add(stretch.mul(0.35)))
        .div(size.add(stretch))
        .mul(smoothstep(1.2, 7, depth))
        .mul(near),
    );
    vAbove.assign(world.y.sub(iData.w));
    vDist.assign(depth);
    vShade.assign(fract(seed.mul(13.7)).mul(0.36).add(0.82));
    return cameraProjectionMatrix.mul(view);
  })();
  mat.fragmentNode = TSL.Fn(() => {
    const { float, vec3, vec4, max, min, mix, dot, pow, exp, normalize, smoothstep, texture, Discard } = TSL;
    const one = float(1),
      t = texture(waterAtlas, vUv).r,
      tear = vAge.mul(vAge).mul(0.5).add(0.08); /* thin parts vanish first */
    const a = smoothstep(tear, tear.add(0.3), t)
      .mul(one.sub(smoothstep(0.65, 1, vAge)))
      .mul(smoothstep(0, 0.06, vAge.add(0.02)))
      .mul(o.alpha)
      .mul(vThin)
      .mul(smoothstep(-0.35, 0.3, vAbove));
    Discard(a.lessThan(0.012));
    const ray = normalize(vRay),
      clear = one.sub(U.uOver.mul(0.8)),
      up = smoothstep(-0.06, 0.12, U.uSunDir.y);
    let col = mix(U.uHorizon, U.uZenith, 0.3).mul(0.74).add(U.uDay.mul(0.13).add(0.04));
    col = col.add(
      U.uSunCol
        .mul(clear)
        .mul(up)
        .mul(
          pow(max(dot(ray, U.uSunDir), 0), 7)
            .mul(0.85)
            .add(0.2),
        ) /* glows against the sun */,
    );
    col = col.mul(
      vShade.mul(t.mul(0.46).add(vLocal.y.mul(0.16)).add(0.66)),
    ); /* broken light through the water */
    col = mix(col, U.uHorizon, one.sub(exp(pow(vDist.mul(U.uFog), 1.6).negate())));
    return vec4(min(col, vec3(0.98)), a);
  })();
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  g.instanceCount = 0;
  scene.add(mesh);
  const flown = mesh;
  const list = Array.from({ length: n }, () => ({
    age: 9,
    life: 1,
    size: 1,
    seed: 0,
    sea: -99,
    p: V3(0, 0, 0),
    v: V3(0, 0, 0),
  }));
  let next = 0,
    tick = 0;
  return {
    mesh: flown,
    emit(p, v, life, scale) {
      const q = list[(next = (next + 1) % n)];
      q.p.copy(p);
      q.v.copy(v);
      q.age = 0;
      q.life = life * (o.life || 1);
      q.size = rand(o.size[0], o.size[1]) * (scale || 1);
      q.seed = Math.random();
      q.sea = -99;
      if (o.fine && GPU.on && Math.random() < o.fine) GPU.spray.burst(p, v, q.life);
    },
    step(dt, flow) {
      let k = 0;
      tick++;
      const slow = Math.exp(-o.drag * dt),
        deckTop = boat.position.y;
      for (let i = 0; i < n; i++) {
        const q = list[i];
        if (q.age >= 1) continue;
        q.age += dt / q.life;
        if (q.age >= 1) continue;
        const v = q.v,
          p = q.p;
        v.x = flow * 0.6 + (v.x - flow * 0.6) * slow;
        v.z = wx.wind * o.drift + (v.z - wx.wind * o.drift) * slow;
        v.y = v.y * slow - o.gravity * dt;
        p.addScaledVector(v, dt);
        if (q.sea < -90 || (i + tick) % 4 === 0) q.sea = p.y < 9 ? waveHeight(p.x, p.z) : -9;
        /* falling water ends at the sea or on the casing */
        if (
          v.y < 0 &&
          (p.y < q.sea - 0.2 ||
            (Math.abs(p.x) < 36 &&
              Math.abs(p.z) < deckHalf(p.x) &&
              p.y < deckTop + deckY(p.x) + p.x * boat.rotation.z - 0.05))
        ) {
          q.age = 1;
          continue;
        }
        aPos.array[k * 3] = p.x;
        aPos.array[k * 3 + 1] = p.y;
        aPos.array[k * 3 + 2] = p.z;
        aVel.array[k * 3] = v.x - flow * 0.6;
        aVel.array[k * 3 + 1] = v.y;
        aVel.array[k * 3 + 2] = v.z;
        aData.array[k * 4] = q.age;
        aData.array[k * 4 + 1] = q.size;
        aData.array[k * 4 + 2] = q.seed;
        aData.array[k * 4 + 3] = q.sea;
        k++;
      }
      g.instanceCount = k;
      aPos.needsUpdate = aVel.needsUpdate = aData.needsUpdate = true;
    },
  };
}
const droplets = water(9000, {
  fine: 0.6,
  size: [0.1, 0.27],
  grow: 0.3,
  alpha: 0.95,
  streak: 0.055,
  tear: -1,
  drag: 0.3,
  gravity: 9.8,
  drift: 1,
});
const sheets = water(2600, {
  fine: 1,
  size: [0.8, 1.9],
  grow: 0.8,
  alpha: 0.72,
  streak: 0.075,
  tear: 0,
  drag: 0.9,
  gravity: 8,
  drift: 1.5,
});
const mist = water(1300, {
  size: [1.1, 2.4],
  grow: 1.1,
  alpha: 0.11,
  streak: 0,
  tear: 2,
  drag: 2,
  gravity: 1.4,
  drift: 5,
});

/* green water on the casing: a sheet that floods, streams aft and pours off the edges */
const deck = (function () {
  const NX = 104,
    F = [-1.3, -1, -0.66, -0.33, 0, 0.33, 0.66, 1, 1.3],
    NZ = F.length,
    X0 = -35,
    DX = 71 / (NX - 1),
    n = NX * NZ;
  const pos = new Float32Array(n * 3),
    wet = new Float32Array(n * 2),
    idx = [];
  const depth = new Float32Array(n),
    froth = new Float32Array(n),
    prev = new Float32Array(n).fill(-1);
  for (let i = 0; i < NX; i++)
    for (let j = 0; j < NZ; j++) {
      const x = X0 + i * DX,
        f = F[j],
        k = (i * NZ + j) * 3;
      pos[k] = x;
      pos[k + 2] = f * deckHalf(x) + (Math.abs(f) > 1 ? Math.sign(f) * 0.12 : 0);
    }
  for (let i = 0; i < NX - 1; i++)
    for (let j = 0; j < NZ - 1; j++) {
      const a = i * NZ + j,
        b = a + NZ;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("wet", new THREE.BufferAttribute(wet, 2));
  g.setIndex(idx);
  const m = new THREE.NodeMaterial();
  Object.assign(m, { transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide });
  m.fragmentNode = TSL.Fn(() => {
    const {
      float,
      vec2,
      vec3,
      vec4,
      max,
      min,
      mix,
      pow,
      exp,
      length,
      smoothstep,
      texture,
      attribute,
      varying,
      positionGeometry,
      positionView,
      Discard,
    } = TSL;
    const one = float(1),
      wetness = varying(attribute("wet", "vec2")),
      at = positionGeometry.xz;
    const a = texture(texFoam, at.add(vec2(U.uTime.mul(3.2), 0)).div(8)),
      b = texture(
        texFoam,
        at.yx
          .mul(1.7)
          .add(vec2(0, U.uTime.mul(5)))
          .div(16),
      );
    const pattern = a.r.mul(0.55).add(b.r.mul(0.25)).add(b.b.mul(0.2));
    const froth = smoothstep(one.sub(wetness.y), one.sub(wetness.y).add(0.3), pattern).mul(
      smoothstep(0.02, 0.2, wetness.y),
    );
    const body = smoothstep(0.015, 0.35, wetness.x);
    const water = mix(U.uHorizon, U.uZenith, 0.6)
        .mul(0.35)
        .add(vec3(0.02, 0.12, 0.13).mul(U.uDay)),
      white = mix(U.uHorizon, U.uZenith, 0.35)
        .mul(0.62)
        .add(U.uSunCol.mul(0.3).mul(U.uDay))
        .add(U.uDay.mul(0.12).add(0.05));
    let col = mix(
      water.add(a.g.mul(0.08).mul(U.uDay)),
      min(white, vec3(0.95)).mul(a.b.mul(0.25).add(0.75)),
      froth,
    );
    const alpha = max(body.mul(a.g.mul(0.3).add(0.45)), froth.mul(0.92));
    Discard(alpha.lessThan(0.02));
    col = mix(col, U.uHorizon, one.sub(exp(pow(length(positionView).mul(U.uFog), 1.6).negate())));
    return vec4(col, alpha);
  })();
  const sheet = new THREE.Mesh(g, m);
  sheet.frustumCulled = false;
  sheet.renderOrder = 2;
  boat.add(sheet);

  const w = V3(0, 0, 0),
    v = V3(0, 0, 0);
  const toWorld = (x, y, z) => w.set(x, y, z).applyMatrix4(boat.matrixWorld);
  const jets = [],
    jv = V3(0, 0, 0),
    jp = V3(0, 0, 0);
  function throwUp(count, strength, out, up, forward) {
    const tongues = Math.max(1, Math.round(count / 13));
    for (let k = 0; k < tongues && jets.length < 260; k++) {
      const at = w.clone();
      at.x += rand(-0.9, 0.9);
      at.z += rand(-0.5, 0.5);
      at.y = Math.max(at.y, waveHeight(at.x, at.z) + 0.15); /* leaves from the top of the water */
      const vel = V3(
        forward + rand(-2.6, 1.6),
        rand(0.35, 1) * up * (0.55 + strength),
        out * rand(0.2, 1) + rand(-1.7, 1.7),
      );
      const t = rand(0.14, 0.34);
      jets.push({ at, vel, t, full: t, s: strength, d: 0, h: Math.random() });
    }
  }
  function pour(dt) {
    for (let k = jets.length - 1; k >= 0; k--) {
      const j = jets[k];
      j.t -= dt;
      if (j.t <= 0) {
        jets[k] = jets[jets.length - 1];
        jets.pop();
        continue;
      }
      const push = 0.55 + (0.45 * j.t) / j.full; /* the tail of a tongue is slower */
      for (j.d += dt * 120; j.d >= 1; j.d--) {
        const f = push * rand(0.7, 1.12);
        jp.copy(j.at);
        jp.x += rand(-0.25, 0.25);
        jp.z += rand(-0.25, 0.25);
        jp.y += rand(-0.2, 0.3);
        droplets.emit(
          jp,
          jv.set(j.vel.x * f + rand(-0.8, 0.8), j.vel.y * f + rand(-0.6, 0.6), j.vel.z * f + rand(-0.8, 0.8)),
          rand(0.8, 2.1),
          0.8 + j.s * 0.5,
        );
      }
      j.h += dt * 34;
      while (j.h >= 1) {
        j.h--;
        const f = push * rand(0.55, 0.9);
        sheets.emit(j.at, jv.copy(j.vel).multiplyScalar(f), rand(0.7, 1.5), 1 + j.s * 0.8);
        if (Math.random() < 0.3)
          mist.emit(j.at, jv.copy(j.vel).multiplyScalar(f * 0.6), rand(1.1, 2.4), 0.8 + j.s * 0.5);
      }
    }
  }
  const faces = [
    [36.5, 0, 7],
    [9.1, -0.7, 12],
    [9.1, 0, 13],
    [9.1, 0.7, 12],
    [5, -1.75, 8],
    [5, 1.75, 8],
  ].map(([x, z, up]) => ({ x, z, up, was: -1 }));
  let hardest = 0;
  return {
    sheet,
    step(dt) {
      hardest = 0;
      const carry = Math.min(0.9, ((3.5 + speed * 0.45) * dt) / DX),
        pitch = boat.rotation.z;
      for (let i = 0; i < NX; i++)
        for (let j = 0; j < NZ; j++) {
          const c = i * NZ + j,
            up = c + NZ,
            x = X0 + i * DX,
            z = pos[c * 3 + 2],
            edge = Math.abs(F[j]) >= 1,
            over1 = Math.abs(F[j]) > 1;
          const y = deckY(x) + 0.06,
            p = toWorld(x, y, z),
            over = waveHeight(p.x, p.z) - p.y;
          /* carried aft from the cell ahead, faster when the bow is up */
          const k = clamp(carry + pitch * dt * 3, 0, 0.95);
          let d = depth[c],
            f = froth[c];
          if (i < NX - 1) {
            d += (depth[up] - d) * k;
            f += (froth[up] - f) * k;
          } else {
            d *= 1 - k;
            f *= 1 - k;
          }
          d *= Math.exp(-dt * (edge ? 1.5 : 0.75));
          f *= Math.exp(-dt * 0.42);
          if (over > 0) {
            d = Math.max(d, Math.min(over, 1.1));
            f = Math.max(f, 0.5 + Math.min(over, 1) * 0.45);
          }
          const rise = (over - prev[c]) / Math.max(dt, 0.001);
          if (edge && !over1 && prev[c] <= 0 && over > 0 && rise > 0.9 && dt > 0) {
            const s = clamp((rise - 0.9) / 5, 0, 1);
            hardest = Math.max(hardest, s);
            throwUp(6 + Math.round(s * 30), s, Math.sign(F[j]) * 3.8, 8.5, -speed * 0.25);
          }
          if (edge && !over1 && d > 0.1 && over < 0 && Math.random() < dt * d * 9) {
            /* pouring back off the side */
            toWorld(x, y, z * 1.08);
            droplets.emit(
              w,
              v.set(-speed * 0.3, rand(-0.4, 0.6), Math.sign(F[j]) * rand(0.6, 1.8)),
              rand(0.4, 0.9),
              1.2,
            );
            if (Math.random() < 0.08) sheets.emit(w, v, rand(0.3, 0.6), 0.35);
          }
          prev[c] = over;
          depth[c] = d;
          froth[c] = f;
          wet[c * 2] = d;
          wet[c * 2 + 1] = f;
          pos[c * 3 + 1] =
            deckY(x) +
            0.07 +
            (over1 ? -0.62 : Math.min(d, 1) * 0.45 * (1 + 0.25 * Math.sin(T * 7 + x * 1.7 + z * 2.3)));
        }
      /* solid water meeting the stem or the front of the tower flies high */
      faces.forEach((o) => {
        const p = toWorld(o.x, deckY(o.x) + 0.35, o.z),
          over = waveHeight(p.x, p.z) - p.y;
        const rise = (over - o.was) / Math.max(dt, 0.001);
        if (over > 0 && o.was <= 0 && rise > 0.7 && dt > 0) {
          const s = clamp((rise - 0.7) / 4, 0.1, 1);
          hardest = Math.max(hardest, s);
          throwUp(70 + Math.round(s * 240), s, o.z * 2.2, o.up * 1.25, 2.5);
        }
        o.was = over;
      });
      pour(dt);
      g.attributes.position.needsUpdate = g.attributes.wet.needsUpdate = true;
      return hardest;
    },
  };
})();
let lastBoom = 0;
function crash(strength) {
  const x = snd.ctx;
  if (!x || !snd.on || x.currentTime - lastBoom < 0.9) return;
  lastBoom = x.currentTime;
  const src = x.createBufferSource(),
    f = x.createBiquadFilter(),
    g = x.createGain(),
    t = x.currentTime;
  src.buffer = snd.noise;
  f.type = "lowpass";
  f.frequency.setValueAtTime(900 + strength * 2600, t);
  f.frequency.exponentialRampToValueAtTime(220, t + 1.8);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.35 + strength * 0.55, t + 0.07);
  g.gain.exponentialRampToValueAtTime(0.001, t + 2.1);
  src.connect(f);
  f.connect(g);
  g.connect(snd.fx);
  src.start(t, rand(0, 1.5));
  src.stop(t + 2.2);
}
const RN = 1400,
  rainPos = new Float32Array(RN * 6),
  drops = Array.from({ length: RN }, () => V3(rand(-45, 45), rand(0, 35), rand(-45, 45)));
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
const rain = new THREE.LineSegments(
  rainGeo,
  new THREE.LineBasicMaterial({ color: 0xbcd0da, transparent: true, opacity: 0.3 }),
);
rain.frustumCulled = false;
scene.add(rain);

/* ---------- falling snow ---------- */
const FLAKES = 3600,
  FLAKE_BOX = 52,
  snowfall = particles(FLAKES, 0xffffff, 0.22),
  flakes = Array.from({ length: FLAKES }, () => ({
    x: rand(0, FLAKE_BOX),
    y: rand(0, 30),
    z: rand(0, FLAKE_BOX),
    fall: rand(0.8, 1.7),
    sway: rand(0, TAU),
  }));
snowfall.pts.visible = false;
snowfall.pts.renderOrder = 5;
/* which way the air carries rain and snow, as metres a second towards the bow (x) and to starboard (z) */
const airWind = { x: -7, z: 2.8 };
function windAboard() {
  const ms = wx.wind * 13; /* the wind is held as a share of a strong breeze, 13 metres a second */
  if (state.weather !== "Live" || LIVE_WIND.from === null) return [-0.93 * ms, 0.37 * ms];
  const off = ((LIVE_WIND.from + 180 - course) * Math.PI) / 180;
  return [Math.cos(off) * ms, Math.sin(off) * ms];
}
/* eased, so that a new report swings the weather round and does not jerk it */
function stepWind(dt) {
  const [x, z] = windAboard(),
    turn = 1 - Math.exp(-dt / 2);
  airWind.x += (x - airWind.x) * turn;
  airWind.z += (z - airWind.z) * turn;
}
/* they fill a box that travels with the camera, drifting downwind and astern as she moves */
function stepSnow(dt) {
  snowfall.pts.visible = wx.snow > 0.03;
  if (!snowfall.pts.visible) return;
  const attr = snowfall.attr,
    a = attr.array,
    n = Math.round(FLAKES * clamp(wx.snow, 0, 1)),
    wrap = (v, c) => c + ((((v - c) % FLAKE_BOX) + FLAKE_BOX * 1.5) % FLAKE_BOX) - FLAKE_BOX / 2;
  for (let i = 0; i < n; i++) {
    const f = flakes[i];
    f.sway += dt * 1.4;
    f.y -= f.fall * dt;
    if (f.y < 0) f.y += 30;
    /* the wind, less her own way through it, and a flutter */
    f.x = wrap(f.x + (airWind.x - speed * 0.514 + Math.sin(f.sway) * 0.35) * dt, camera.position.x);
    f.z = wrap(f.z + (airWind.z + Math.cos(f.sway) * 0.35) * dt, camera.position.z);
    a[i * 3] = f.x;
    a[i * 3 + 1] = f.y;
    a[i * 3 + 2] = f.z;
  }
  snowfall.pts.count = n;
  attr.needsUpdate = true;
  /* snow shows only by the light that falls on it */
  snowfall.m.color.setScalar(lerp(0.2, 1, dayness));
  snowfall.m.opacity = 0.9;
}
