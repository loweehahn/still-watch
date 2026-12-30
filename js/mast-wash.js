"use strict";
/* ---------- the sea breaking round whatever pokes through it: periscopes, snorkel, radar mast ----------
   Each gets a feather of spray up its leading face, which grows with her speed, and a patch of disturbed
   water lying on the waves: a collar of foam, two ripples spreading away and a ragged trail astern. */
const mastWash = (function () {
  const NL = 48,
    NW = 8,
    LONGEST = 16;
  const {
    float,
    uniform,
    attribute,
    texture,
    vec2,
    vec3,
    abs,
    max,
    exp,
    sin,
    smoothstep,
    mix,
    clamp: cl,
  } = TSL;
  const masts = [
    { g: hoist.attack, x: 3.55, z: 0, top: 8.1, r: 0.07, size: 1 },
    { g: hoist.night, x: 1.89, z: 0, top: 7.36, r: 0.07, size: 1 },
    { g: hoist.snorkel, x: 1.55, z: 0.95, top: 6.05, r: 0.4, size: 1.7 },
    { g: hoist.aerials, x: 0.8, z: -0.92, top: 4.69, r: 0.06, size: 0.7 },
  ];
  const probe = V3(0, 0, 0),
    from = V3(0, 0, 0),
    pace = V3(0, 0, 0);

  /* air dragged down by each mast: a trail of bubbles, which is what shows from under the sea */
  /* mostly fine ones, with a few fat ones among them */
  const fizz = [particles(2600, 0xffffff, 0.26), particles(800, 0xffffff, 0.5)];
  fizz.forEach((f) => {
    f.m.fog = false;
  });

  masts.forEach((m) => {
    const pos = new Float32Array((NL + 1) * (NW + 1) * 3),
      at = new Float32Array((NL + 1) * (NW + 1) * 2) /* metres aft of the mast, metres to the side */,
      idx = [];
    for (let i = 0; i < NL; i++)
      for (let j = 0; j < NW; j++) {
        const a = i * (NW + 1) + j,
          b = a + NW + 1;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("spot", new THREE.BufferAttribute(at, 2).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);

    const strength = uniform(0),
      way = uniform(0) /* 0 barely moving, 1 at ten knots */,
      run = uniform(0),
      length = uniform(4),
      below = uniform(0); /* 1 when we are looking up at it from under the sea */
    const mat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    const spot = attribute("spot", "vec2"),
      back = spot.x,
      aft = max(back, 0),
      along = back.add(0.45).div(length.add(0.45)),
      /* the trail wanders a little as it is left behind */
      side = spot.y.add(sin(back.mul(1.7).sub(run.mul(1.7))).mul(aft.mul(0.018))),
      /* a bell curve: squared by hand, since pow is undefined below nought on the graphics chip */
      bell = (v) => exp(v.mul(v).negate());
    const grain = texture(texFoam, vec2(back.sub(run).div(2.6), side.div(1.7))).g,
      fine = texture(texFoam, vec2(side.div(0.8), back.sub(run.mul(0.9)).div(1.3))).g,
      broken = smoothstep(0.25, 0.85, grain.mul(fine).mul(2));
    /* foam piled against the mast */
    const near = vec2(back.mul(1.4), spot.y).length(),
      collar = bell(near.sub(m.r + 0.08).div(0.2)).mul(0.8);
    /* the two ripples of its own small wake */
    const ripples = bell(abs(side).sub(aft.mul(0.34).add(m.r)).div(aft.mul(0.03).add(0.07)))
      .mul(
        sin(aft.mul(5.5).sub(run.mul(5.5)))
          .mul(0.35)
          .add(0.65),
      )
      .mul(float(1).sub(along))
      .mul(smoothstep(-0.2, 0.3, back));
    /* and the churned water drawn out behind */
    const trail = bell(side.div(aft.mul(0.07).add(m.r + 0.08)))
      .mul(float(1).sub(along).pow(1.8))
      .mul(smoothstep(-0.05, 0.35, back));
    const foam = collar
      .mul(broken.mul(0.6).add(0.45))
      .add(trail.mul(broken.mul(1.1).add(0.03)).mul(way.mul(0.6).add(0.35)))
      .add(ripples.mul(broken.mul(0.6).add(0.2)).mul(way).mul(0.8));
    const lit = U.uLight.mul(0.9).add(0.06),
      onTop = mix(vec3(0.05, 0.08, 0.1), vec3(0.8, 0.86, 0.88), lit),
      /* from below the churn is a bright, green-blue patch against the surface */
      fromUnder = mix(vec3(0.02, 0.09, 0.12), vec3(0.45, 0.8, 0.85), lit);
    mat.colorNode = mix(onTop, fromUnder, below);
    /* its own haze: the air's from above, the water's murk from below */
    const away = TSL.positionView.z.negate(),
      haze = away.mul(TSL.reference("density", "float", scene.fog)),
      clear = mix(exp(haze.mul(haze).negate()), exp(away.mul(U.uMurk).mul(-0.2)), below);
    mat.opacityNode = cl(foam.mul(strength).mul(mix(float(1.2), float(1.8), below)), 0, 0.85).mul(clear);
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    Object.assign(m, { mesh, pos, at, strength, way, run, length, below, owed: 0, fizz: 0, on: 0 });
  });

  function step(dt) {
    const flow = speed * 0.514,
      light = U.uLight.value * 0.85 + 0.12,
      /* further off they are dimmer, as anything is in water */
      dim = camUnder ? Math.exp(-camera.position.distanceTo(boat.position) * U.uMurk.value * 0.18) : 1;
    fizz.forEach((f) => {
      /* the colour of the water round them, paler as there is more light: a plain grey looks brown at night */
      waterTint(f.m.color, -2, 0.8);
      f.m.color.r += 0.65 * light;
      f.m.color.g += 0.8 * light;
      f.m.color.b += 0.8 * light;
      f.m.opacity = 0.95 * dim;
      f.pts.visible = camUnder; /* they belong under the sea */
      f.step(dt, -0.22);
    });
    masts.forEach((m) => {
      probe.set(m.x, YT + m.top + m.g.position.y, m.z);
      boat.localToWorld(probe);
      from.set(m.x, YT + 3, m.z);
      boat.localToWorld(from);
      const sea = waveHeight(probe.x, probe.z);
      /* only while the head is out and the bridge is well under */
      const cutting = probe.y > sea + 0.05 && from.y < sea - 0.5 && flow > 0.15;
      m.on += clamp((cutting ? 1 : 0) - m.on, -dt * 2.5, dt * 4);
      m.mesh.visible = m.on > 0.01;
      if (!m.mesh.visible) return;
      const way = clamp(flow / 5.1, 0, 1);
      m.strength.value = m.on * smooth(0.15, 1.2, flow);
      m.way.value = way;
      m.run.value = (m.run.value + flow * dt) % 1040;
      const long = 2 + way * (LONGEST - 2) * Math.min(1, m.size);
      m.length.value = long;
      const under = camUnder && !LENS.split;
      m.below.value = under ? 1 : 0;
      /* lay the patch on the waves as they are now */
      for (let i = 0, k = 0; i <= NL; i++) {
        const back = -0.45 + (long + 0.45) * Math.pow(i / NL, 1.5),
          half = m.r + 0.5 + Math.max(0, back) * 0.42;
        for (let j = 0; j <= NW; j++, k++) {
          const side = half * ((j / NW) * 2 - 1),
            x = probe.x - back,
            z = probe.z + side * (under ? 1.6 : 1);
          m.pos[k * 3] = x;
          m.pos[k * 3 + 1] = waveHeight(x, z) + (under ? -0.14 : 0.11); /* clear of the fine ripples */
          m.pos[k * 3 + 2] = z;
          m.at[k * 2] = back;
          m.at[k * 2 + 1] = side;
        }
      }
      m.mesh.geometry.attributes.position.needsUpdate = true;
      m.mesh.geometry.attributes.spot.needsUpdate = true;
      if (!cutting || flow < 0.8) return;
      /* dragged down as they are shed, then rising: a ragged cone, not a slab */
      for (m.fizz += dt * (80 + 240 * way) * m.size; m.fizz >= 1; m.fizz--) {
        from.set(probe.x - rand(0, 0.8), sea - rand(0.1, 0.45), probe.z + rand(-1, 1) * (m.r + 0.08));
        pace.set(-flow * rand(0.7, 1), -(Math.random() ** 2) * (0.5 + 0.9 * way), rand(-0.35, 0.35));
        fizz[Math.random() < 0.18 ? 1 : 0].emit(from, pace, 0.3 + Math.random() ** 1.5 * 1.9);
      }
      /* the feather: water climbs the leading face about as high as her speed would lift it, then falls aft */
      const climb = Math.sqrt(2 * 9.8 * Math.min(1.5, (flow * flow) / 19.6)) * (0.8 + 0.2 * m.size);
      for (m.owed += dt * (10 + 55 * way) * m.size; m.owed >= 1; m.owed--) {
        const s = Math.random() < 0.5 ? -1 : 1;
        from.set(probe.x + m.r * rand(0.2, 1), sea + 0.05, probe.z + s * m.r * rand(0.3, 1));
        pace.set(-flow * rand(0.25, 0.6), climb * rand(0.35, 1), s * rand(0.15, 0.5 + way * 0.5));
        droplets.emit(from, pace, rand(0.25, 0.4 + way * 0.4), 0.45 + 0.3 * way);
        if (Math.random() < 0.05 + 0.1 * way) {
          pace.y *= 0.6;
          sheets.emit(from, pace, rand(0.25, 0.55), 0.22 + 0.18 * way);
        }
      }
    });
  }
  return { step, masts };
})();
