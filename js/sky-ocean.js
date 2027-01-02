"use strict";
/* ---------- ripple texture: tileable slopes and foam noise ---------- */
function rippleTexture() {
  const N = 256,
    hs = new Float32Array(N * N),
    comps = [];
  for (let i = 0; i < 48; i++) {
    const a = rand(0, TAU),
      f = rand(3, 28);
    comps.push([
      Math.round(Math.cos(a) * f),
      Math.round(Math.sin(a) * f),
      rand(0, TAU),
      1 / Math.pow(f, 1.25),
    ]);
  }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let v = 0;
      for (const c of comps) v += c[3] * Math.sin((TAU * (c[0] * x + c[1] * y)) / N + c[2]);
      hs[y * N + x] = v;
    }
  const d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4,
        h = hs[y * N + x];
      d[i] = clamp(128 + (hs[y * N + ((x + 1) % N)] - h) * 900, 0, 255);
      d[i + 1] = clamp(128 + (hs[((y + 1) % N) * N + x] - h) * 900, 0, 255);
      d[i + 2] = clamp(128 + h * 260, 0, 255);
      d[i + 3] = 255;
    }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
const ripples = rippleTexture();

/* ---------- shared sky ---------- */
/* a stand-in until there is a mirror picture to show */
const blankPicture = new THREE.RenderTarget(1, 1, { type: THREE.HalfFloatType }).texture;
const num = (v) => TSL.uniform(v);
const U = {
  uZenith: num(C(0)),
  uHorizon: num(C(0)),
  uSunCol: num(C(0)),
  uCloudCol: num(C(0)),
  uSunDir: num(V3(0, 1, 0)),
  uMoonDir: num(V3(0, -1, 0)),
  uNight: num(0),
  uMoon: num(0),
  uPhase: num(0),
  uCloud: num(0.4),
  uOver: num(0),
  uFog: num(0.0006),
  uTime: num(0),
  uSea: num(1),
  uDist: num(0),
  uRun: num(0),
  uSpeed: num(0),
  uRain: num(0),
  uFlash: num(0) /* lightning, from 0 to 1, and the way it lies */,
  uBoltDir: num(V3(1, 0.2, 0)),
  uWaves: TSL.uniformArray(waveUniform, "vec4"),
  uDay: num(1),
  uUnder: num(0),
  uLight: num(1),
  uEye: num(1),
  uFill: num(0) /* a soft lamp beside the watcher, for looking over the stern */,
  uMurk: num(0.016),
  uTop: num(1),
  uSink: num(0),
  uHDR: num(1),
  uBreak: num(V3(999, 0, 0)),
  uCow: num(V3(-480, -18, 0)) /* where the supply boat is, and how much wake she throws */,
  uMirror: TSL.texture(blankPicture),
  uMirrorMat: num(new THREE.Matrix4()),
  uMirrorOn: num(0),
};
/* The shaders are written in three.js's own shading language, which it turns into WGSL for WebGPU, or into
   GLSL where the browser has no WebGPU. */

/* daylight left at a depth: red goes first, blue last. uEye is the watcher's sight adjusting to the gloom */
function sunlit(y) {
  const { float, vec3, exp, min, mix } = TSL;
  return exp(min(float(y), 0).mul(vec3(0.085, 0.021, 0.0125)))
    .mul(U.uEye)
    .mul(mix(float(0.3), float(1), U.uLight));
}
function waterGlow(d, y) {
  const { float, vec3, exp, min, max, mix, dot, sqrt, step, pow } = TSL;
  const top = mix(
    vec3(0.008, 0.06, 0.105),
    vec3(0.06, 0.52, 0.68).mul(float(1).sub(U.uOver.mul(0.35))),
    U.uLight,
  );
  const up = d.y.mul(0.5).add(0.5);
  const r0 = U.uSunDir.div(1.333),
    r = vec3(r0.x, sqrt(max(float(1).sub(dot(r0.xz, r0.xz)), 0.02)), r0.z);
  const toSun = max(dot(d, r), 0).mul(step(0, U.uSunDir.y));
  return top
    .mul(exp(min(float(y), 0).mul(vec3(0.085, 0.021, 0.0125))))
    .mul(U.uEye)
    .mul(up.mul(up).mul(0.95).add(0.3))
    .add(
      vec3(0.25, 0.75, 0.8)
        .mul(sunlit(y))
        .mul(pow(toSun, 5).mul(0.16).add(pow(toSun, 40).mul(0.2)))
        .mul(float(1).sub(U.uOver))
        .mul(U.uLight),
    )
    .add(vec3(0.001, 0.005, 0.011));
}
function skyClouds(d) {
  const { float, vec2, max, smoothstep, texture } = TSL;
  const p = d.xz.div(max(d.y.add(0.16), 0.02)),
    t = U.uTime,
    rip = (uv) => texture(ripples, uv).b;
  const n = rip(p.mul(0.055).add(vec2(t.mul(0.0011), 0)))
    .mul(0.55)
    .add(rip(p.mul(0.16).add(vec2(t.mul(0.0023), 0.31))).mul(0.3))
    .add(rip(p.mul(0.47).add(vec2(float(0.7), t.mul(0.0031)))).mul(0.15));
  return smoothstep(float(0.72).sub(U.uCloud.mul(0.36)), float(0.86).sub(U.uCloud.mul(0.2)), n).mul(
    smoothstep(0, 0.14, d.y),
  );
}
function skyColour(d) {
  const {
    float,
    vec2,
    vec3,
    max,
    min,
    mix,
    dot,
    pow,
    sin,
    cos,
    sqrt,
    step,
    clamp,
    cross,
    normalize,
    smoothstep,
    texture,
  } = TSL;
  const one = float(1);
  let col = mix(U.uHorizon, U.uZenith, pow(max(d.y, 0), 0.55));
  const s = max(dot(d, U.uSunDir), 0),
    clear = one.sub(U.uOver);
  col = col.add(
    U.uSunCol
      .mul(pow(s, 6).mul(0.22).add(pow(s, 80).mul(0.35)))
      .mul(clear)
      .mul(smoothstep(-0.15, 0.05, U.uSunDir.y)),
  );
  col = col.add(
    U.uSunCol
      .mul(smoothstep(0.99955, 0.99975, s))
      .mul(mix(float(2.2), float(9), U.uHDR))
      .mul(clear),
  );
  /* the moon, lit from the side its phase calls for, with its grey seas */
  const m = max(dot(d, U.uMoonDir), 0),
    turn = U.uPhase.mul(6.2831853),
    full = float(0.5).sub(cos(turn).mul(0.5));
  const up = smoothstep(-0.02, 0.03, U.uMoonDir.y),
    seen = mix(float(0.35), one, U.uNight).mul(clear).mul(up);
  col = col.add(
    vec3(0.75, 0.82, 0.92)
      .mul(pow(m, 300).mul(0.22).add(pow(m, 24).mul(0.04)))
      .mul(full.mul(full))
      .mul(U.uNight)
      .mul(clear)
      .mul(up),
  );
  const mx = normalize(cross(U.uMoonDir, vec3(0, 1, 0))),
    my = cross(mx, U.uMoonDir);
  const q = vec2(dot(d, mx), dot(d, my)).div(0.022),
    r2 = dot(q, q),
    seas = texture(ripples, q.mul(0.13).add(0.37)).b;
  const inside = step(0.9, m).mul(step(r2, 1)),
    nz = sqrt(max(one.sub(r2), 0)),
    face = smoothstep(-0.04, 0.14, dot(vec3(q, nz), vec3(sin(turn), 0, cos(turn).negate())));
  const disc = vec3(0.86, 0.89, 0.93)
    .mul(one.sub(smoothstep(0.45, 0.72, seas).mul(0.4)))
    .mul(nz.mul(0.25).add(0.75))
    .mul(mix(one, float(1.6), U.uHDR.mul(U.uNight)));
  const edge = one.sub(smoothstep(0.86, 1, r2)).mul(inside);
  col = col.add(
    vec3(0.012, 0.016, 0.026).mul(one.sub(face)).mul(edge).mul(seen).mul(U.uNight),
  ); /* the dark side */
  col = mix(col, disc, face.mul(edge).mul(seen));
  const c = skyClouds(d);
  const toward = skyClouds(normalize(d.add(U.uSunDir.sub(d).mul(0.07)))); /* cloud between here and the sun */
  const rim = clamp(c.sub(toward), 0, 1);
  let cc = U.uCloudCol.mul(float(1.06).sub(toward.mul(0.3).mul(one.sub(U.uOver.mul(0.6))))).add(
    U.uSunCol
      .mul(
        rim
          .mul(0.4)
          .add(
            pow(s, 5)
              .mul(0.45)
              .mul(one.sub(c.mul(0.45))),
          )
          .add(pow(s, 24).mul(rim).mul(1.6).mul(U.uHDR)),
      )
      .mul(clear),
  );
  /* silver round the cloud by the moon */
  cc = cc.add(
    vec3(0.22, 0.27, 0.36)
      .mul(pow(m, 14))
      .mul(one.sub(c.mul(0.6)))
      .mul(U.uMoon)
      .mul(U.uNight),
  );
  /* lightning lights the cloud from within, brightest the way the strike lies */
  const struck = pow(max(dot(d, U.uBoltDir), 0), 6)
    .mul(0.9)
    .add(0.25)
    .mul(U.uFlash);
  cc = cc.add(vec3(0.6, 0.66, 0.85).mul(struck));
  return mix(col, cc, c.mul(0.9)).add(vec3(0.07, 0.08, 0.12).mul(struck));
}

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x88a0ad, 0.0006);
const camera = new THREE.PerspectiveCamera(52, 1, 0.3, 6000);

/* the sky and the sea each come in two materials, one for each side of the surface */
function skinned(colour, extra) {
  const m = new THREE.NodeMaterial();
  Object.assign(m, { fog: false }, extra);
  m.fragmentNode = TSL.Fn(colour)();
  return m;
}
const domeAbove = skinned(
    () => {
      const {
        float,
        vec3,
        vec4,
        floor,
        fract,
        sin,
        dot,
        step,
        mix,
        clamp,
        normalize,
        smoothstep,
        positionGeometry,
        length,
      } = TSL;
      const d = normalize(positionGeometry);
      const hash = (p) => fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))).mul(43758.5453));
      /* stars: mostly faint, a few bright, each a small round point. Cloud, murk and the moon put them out. */
      const grid = d.mul(240),
        cell = floor(grid);
      const tw = sin(U.uTime.mul(+beat(2)).add(hash(cell.add(1)).mul(40)))
        .mul(0.25)
        .add(0.75);
      const magnitude = hash(cell.add(7));
      const star = mix(vec3(0.75, 0.84, 1), vec3(1, 0.9, 0.76), hash(cell.add(3)))
        .mul(step(0.989, hash(cell)))
        .mul(float(1).sub(smoothstep(0.2, 0.62, length(fract(grid).sub(0.5)))))
        .mul(magnitude.mul(magnitude).mul(magnitude).mul(2.2).add(0.55))
        .mul(tw)
        .mul(U.uNight)
        .mul(float(1).sub(U.uMoon.mul(0.7)))
        .mul(step(dot(d, U.uMoonDir), 0.99975))
        .mul(float(1).sub(U.uOver))
        .mul(float(1).sub(skyClouds(d)))
        .mul(smoothstep(0.02, 0.2, d.y));
      const haze = clamp(U.uFog.mul(90).sub(0.1), 0, 1).mul(float(1).sub(smoothstep(0, 0.5, d.y)));
      return vec4(mix(skyColour(d).add(star), U.uHorizon, haze), 1);
    },
    { side: THREE.BackSide, depthWrite: false },
  ),
  domeBelow = skinned(
    () => TSL.vec4(waterGlow(TSL.normalize(TSL.positionGeometry), TSL.cameraPosition.y), 1),
    { side: THREE.BackSide, depthWrite: false },
  );
const dome = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 24), domeAbove);
dome.frustumCulled = false;
scene.add(dome);

/* ---------- ocean ---------- */
/* hull outline and the waves the boat makes */
const sq = (a) => a.mul(a);
function breakOffsetNode(p) {
  const { sin } = TSL,
    b = U.uBreak;
  return p.x.sub(
    b.x
      .sub(sq(p.y).mul(0.004))
      .add(sin(p.y.mul(0.23).add(b.z)).mul(1.6))
      .add(sin(p.y.mul(0.61).add(b.z.mul(2))).mul(0.7)),
  );
}
function breakHeightNode(p) {
  const { float, sin, exp, select, step } = TSL,
    b = U.uBreak,
    d = breakOffsetNode(p),
    w = select(d.lessThan(0), float(3.4), float(9));
  return b.y
    .mul(
      sin(p.y.mul(0.17).add(b.z.mul(3)))
        .mul(0.2)
        .add(0.8),
    )
    .mul(exp(sq(d).div(sq(w)).negate()))
    .mul(exp(sq(p.y).div(2500).negate()))
    .mul(step(0.001, b.y));
}
function hullW(x) {
  const { float, abs, min, max, pow, select } = TSL;
  const u = min(abs(x.div(38.35)), 1);
  return max(float(1).sub(pow(u, select(x.greaterThan(0), float(2.6), float(1.9)))), 0).mul(3.25);
}
function kelvin(p, src, kk) {
  const { float, abs, max, cos, exp, sqrt, smoothstep } = TSL;
  const s = max(float(src).sub(p.x), 0),
    az = abs(p.y),
    wedge = s.mul(0.354).add(2);
  const arm = exp(sq(az.sub(s.mul(0.33)).sub(1.2).div(s.mul(0.06).add(1.6))).negate());
  const diverging = cos(kk.mul(1.5).mul(s.mul(0.58).add(az.mul(0.81))));
  const across = cos(kk.mul(s)).mul(float(1).sub(smoothstep(wedge.mul(0.45), wedge, az)));
  return arm
    .mul(diverging)
    .add(across.mul(0.35))
    .mul(smoothstep(0, 9, s))
    .div(sqrt(s.div(28).add(1)))
    .mul(exp(s.div(280).negate()));
}
function wakeH(p) {
  const { float, abs, max, exp, clamp, smoothstep, select } = TSL;
  const u = clamp(U.uSpeed.div(14), 0, 1).mul(U.uTop),
    knots = U.uSpeed.mul(0.514),
    kk = float(9.8).div(max(knots.mul(knots), 7));
  const d = abs(p.y).sub(hullW(p.x));
  const clear = select(abs(p.x).lessThan(38), smoothstep(0, 3.5, d), float(1));
  const arms = kelvin(p, 39, kk)
    .add(kelvin(p, -32, kk).mul(0.6))
    .mul(0.75)
    .mul(sq(u))
    .mul(clear);
  const bow = exp(sq(d.sub(0.9).div(0.9)).negate())
    .mul(exp(sq(p.x.sub(32.5).div(4.5)).negate()))
    .mul(sq(u))
    .mul(1.25);
  return arms.add(bow);
}
function oceanGeometry(n, half) {
  const g = new THREE.PlaneGeometry(2, 2, n, n),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i),
      v = p.getY(i);
    const f = (t) => Math.sign(t) * (Math.abs(t) * 0.055 + Math.pow(Math.abs(t), 3.3) * 0.945) * half;
    p.setXYZ(i, f(u), 0, -f(v));
  }
  return g;
}

/* the height of the sea at a point given along and across the boat, as drawn */
function seaHeight(p) {
  const { float, vec2, sin, pow, length, smoothstep, texture } = TSL;
  const r = length(p),
    far = float(1).sub(smoothstep(500, 1600, r)),
    near = float(1).sub(smoothstep(260, 900, r));
  const d = texture(
    texDisp,
    vec2(p.x.add(U.uDist), p.y)
      .div(256)
      .add(0.5 / 128),
  ).level(0);
  let h = float(0);
  for (let i = 0; i < 3; i++) {
    const w = U.uWaves.element(i),
      s = sin(w.x.mul(p.x).add(w.y.mul(p.y)).sub(w.w))
        .mul(0.5)
        .add(0.5);
    h = h.add(w.z.mul(pow(s, 1.4).mul(2).sub(0.83)));
  }
  return h
    .mul(U.uSea)
    .add(wakeH(p))
    .add(breakHeightNode(p))
    .mul(far)
    .add(
      d.r
        .sub(0.50196)
        .mul(2.0079 * 4)
        .mul(near),
    );
}

/* where each point of the sea stands */
const seaShape = TSL.Fn(() => {
  const { float, vec2, vec3, length, smoothstep, texture, positionGeometry } = TSL;
  const p = positionGeometry,
    r = length(p.xz),
    near = float(1).sub(smoothstep(260, 900, r));
  const d = texture(
    texDisp,
    vec2(p.x.add(U.uDist), p.z)
      .div(256)
      .add(0.5 / 128),
  )
    .level(0)
    .rgb.sub(0.50196)
    .mul(2.0079 * 4);
  let y = seaHeight(p.xz);
  if (GPU.on) {
    const chop = texture(
      GPU.sea.chop,
      vec2(p.x.add(U.uDist), p.z)
        .div(64)
        .add(0.5 / 256),
    ).level(0);
    y = y.add(chop.a.mul(GPU.rich).mul(float(1).sub(smoothstep(60, 240, r))));
  }
  return vec3(p.x.add(d.y.mul(near)), y, p.z.add(d.z.mul(near)));
})();

/* slopes, foam and everything both sides of the surface need to know about a point on it */
function seaSkin(detailed) {
  const {
    float,
    vec2,
    vec3,
    abs,
    max,
    sin,
    cos,
    pow,
    exp,
    sqrt,
    length,
    clamp,
    normalize,
    smoothstep,
    texture,
    positionGeometry,
    positionWorld,
    cameraPosition,
  } = TSL;
  const one = float(1),
    vPos = positionWorld,
    vBase = positionGeometry.xz;
  const toEye = cameraPosition.sub(vPos),
    dist = length(toEye),
    V = toEye.div(dist);
  const q = vPos.xz,
    wp = vec2(vBase.x.add(U.uDist), vBase.y);
  const spd = clamp(U.uSpeed.div(14), 0, 1).mul(U.uTop),
    moving = smoothstep(0.01, 0.2, spd);
  const az = abs(q.y),
    d = az.sub(hullW(q.x)),
    alongside = one.sub(smoothstep(36.5, 39, abs(q.x))).mul(U.uTop);
  const broad = texture(texFoam, wp.div(64)).g,
    ragged = texture(texFoam, wp.yx.div(16)).g;

  /* where the screws have churned the water */
  const behind = q.x.negate().sub(31),
    aft0 = max(behind, 0);
  const width = sqrt(aft0).mul(1.25).add(2.6);
  const zr = q.y.add(broad.sub(0.5).mul(width).mul(0.9)).add(ragged.sub(0.5).mul(2.4));
  const trail = smoothstep(-6, 5, behind).mul(moving);
  const core = exp(sq(sq(zr.div(width))).negate())
    .mul(trail)
    .mul(exp(aft0.div(spd.mul(320).add(70)).negate()));
  const edges = exp(sq(abs(zr).sub(width.mul(0.85)).div(width.mul(0.2))).negate())
    .mul(trail)
    .mul(exp(aft0.div(spd.mul(200).add(60)).negate()));

  /* slopes: swell, two sizes of wind wave, then fine ripples */
  const far = one.sub(smoothstep(500, 1600, length(vBase)));
  let slope = vec2(0, 0);
  for (let i = 0; i < 3; i++) {
    const w = U.uWaves.element(i),
      a = w.x.mul(vBase.x).add(w.y.mul(vBase.y)).sub(w.w),
      s = sin(a).mul(0.5).add(0.5);
    slope = slope.add(w.xy.mul(w.z).mul(1.4).mul(pow(s, 0.4)).mul(cos(a)));
  }
  slope = slope.mul(U.uSea).mul(far);
  const slopeOf = (t) => t.rg.sub(0.50196).mul(2.0079 * 1.5);
  const A = texture(texNrmA, wp.div(256).add(0.5 / 128)),
    B = texture(texNrmB, wp.div(32).add(0.5 / 64));
  const gust = texture(texFoam, wp.div(512).add(vec2(U.uTime.mul(0.004), 0)))
    .g.mul(1.1)
    .add(0.45); /* cat's paws */
  const slick = one.sub(core.mul(0.7));
  slope = slope.add(slopeOf(A).mul(one.sub(smoothstep(900, 2600, dist).mul(0.5))));
  slope = slope.add(slopeOf(texture(texNrmA, wp.yx.div(1024).add(0.37))).yx.mul(0.3));
  slope = slope.add(slopeOf(B).mul(gust).mul(slick));
  const fineness = texture(ripples, wp.div(8).add(vec2(U.uTime.mul(-0.05), U.uTime.mul(0.035)))).rg.sub(0.5);
  slope = slope.add(
    fineness
      .mul(TSL.min(U.uSea, 1.2).mul(0.1).add(0.06).add(U.uRain.mul(0.3)))
      .mul(one.sub(smoothstep(20, 160, dist)))
      .mul(slick),
  );
  let caps = float(0),
    wakeFoam = vec2(0, 0);
  /* the finer waves and the lasting wake are only seen from above; underneath stays calm */
  if (GPU.on && detailed) {
    const fineTile = texture(GPU.sea.ripple, wp.div(16).add(0.5 / 256)),
      chopTile = texture(GPU.sea.chop, wp.div(64).add(0.5 / 256));
    slope = slope.add(
      fineTile.rg
        .mul(one.sub(smoothstep(25, 170, dist)))
        .add(chopTile.rg.mul(one.sub(smoothstep(160, 700, dist))))
        .mul(slick)
        .mul(GPU.rich),
    );
    caps = chopTile.b.mul(GPU.rich).mul(one.sub(smoothstep(300, 900, dist)));
    const field = GPU.wake.at(vBase),
      seen = GPU.wake.cover(vBase).mul(GPU.rich);
    wakeFoam = texture(GPU.wake.texture, field).rg.mul(seen);
  }
  const h0 = wakeH(vBase).add(breakHeightNode(vBase)),
    qx = vBase.add(vec2(0.7, 0)),
    qz = vBase.add(vec2(0, 0.7));
  const boatWaves = vec2(
    wakeH(qx).add(breakHeightNode(qx)).sub(h0),
    wakeH(qz).add(breakHeightNode(qz)).sub(h0),
  ).div(0.7);
  slope = slope.add(boatWaves.mul(TSL.step(length(vBase), 520)));
  slope = slope.add(vec2(broad, ragged).sub(0.5).mul(core).mul(0.5));
  const N = normalize(vec3(slope.x.negate(), 1, slope.y.negate()));
  return {
    vPos,
    vBase,
    dist,
    V,
    q,
    wp,
    spd,
    moving,
    az,
    d,
    alongside,
    broad,
    ragged,
    behind,
    core,
    edges,
    far,
    A,
    B,
    N,
    caps,
    wakeFoam,
  };
}

/* the surface seen from below */
const seaBelow = skinned(
  () => {
    const {
      float,
      vec3,
      vec4,
      max,
      min,
      mix,
      dot,
      pow,
      exp,
      clamp,
      normalize,
      reflect,
      refract,
      select,
      cameraPosition,
    } = TSL;
    const { V, N, d, A, B, core, alongside, ragged, dist } = seaSkin();
    const I = V.negate();
    let Nd = N.negate();
    Nd = select(dot(Nd, V).lessThan(0.02), normalize(Nd.add(V.mul(float(0.04).sub(dot(Nd, V))))), Nd);
    const T2 = refract(I, Nd, float(1.333));
    const inside = waterGlow(reflect(I, Nd), -1.5).mul(0.9); /* total reflection outside the bright window */
    const ct = max(dot(T2, Nd.negate()), 0),
      F = pow(float(1).sub(ct), 5).mul(0.98).add(0.02);
    const out = skyColour(normalize(vec3(T2.x, max(T2.y, 0.01), T2.z))).mul(vec3(0.72, 0.95, 1));
    let c = select(dot(T2, T2).greaterThan(0.01), mix(out, inside, F), inside);
    const white = max(
      max(A.b.mul(0.8), B.b.mul(0.4)),
      max(core, exp(max(d, 0).div(2).negate()).mul(alongside).mul(0.5)),
    ).mul(ragged.add(0.5));
    c = mix(c, U.uHorizon.mul(0.55).add(U.uLight.mul(0.1)), clamp(white, 0, 0.75));
    return vec4(
      mix(waterGlow(I, cameraPosition.y), c.mul(min(U.uEye, 1.6)), exp(dist.mul(U.uMurk).negate())),
      1,
    );
  },
  { side: THREE.DoubleSide },
);

/* and from above */
const seaAbove = skinned(
  () => {
    const {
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
      step,
      clamp,
      normalize,
      reflect,
      select,
      smoothstep,
      sin,
      texture,
    } = TSL;
    const one = float(1);
    const {
      vPos,
      vBase,
      dist,
      V,
      q,
      wp,
      spd,
      moving,
      az,
      d,
      alongside,
      broad,
      ragged,
      behind,
      core,
      edges,
      far,
      A,
      B,
      N,
      caps,
      wakeFoam,
    } = seaSkin(true);
    const nv = max(dot(N, V), 0);
    let fres = pow(one.sub(nv), 5).mul(0.98).add(0.02);
    fres = fres.mul(one.sub(smoothstep(40, 900, dist).mul(0.32))); /* distant wave faces darken the horizon */
    const R0 = reflect(V.negate(), N),
      R = vec3(R0.x, abs(R0.y), R0.z);
    const refl = skyColour(R);
    const deep = mix(vec3(0.01, 0.03, 0.052), vec3(0.01, 0.1, 0.132), U.uDay)
      .mul(one.sub(U.uOver.mul(0.15)))
      .mul(texture(texFoam, wp.div(1024)).g.mul(0.36).add(0.82));
    const toSun = dot(V, U.uSunDir.negate());
    const through = clamp(vPos.y.mul(0.4).add(0.2), 0, 1).mul(pow(clamp(toSun.mul(0.5).add(0.62), 0, 1), 3));
    let body = deep.add(
      vec3(0, 0.15, 0.13)
        .mul(through)
        .mul(U.uDay)
        .mul(one.sub(U.uOver.mul(0.7))),
    );
    body = body.add(
      vec3(0, 0.028, 0.034)
        .mul(nv)
        .mul(U.uDay)
        .mul(one.sub(U.uOver.mul(0.6))),
    );
    const peak = smoothstep(0.1, 1.7, vPos.y).mul(far); /* thin crests glow green */
    body = body.add(
      vec3(0.004, 0.085, 0.072)
        .mul(peak)
        .mul(
          pow(clamp(toSun.mul(0.5).add(0.55), 0, 1), 2)
            .mul(0.7)
            .add(0.3),
        )
        .mul(U.uDay)
        .mul(one.sub(U.uOver.mul(0.65))),
    );
    let col = mix(body, refl, clamp(fres, 0, 1));

    const high = U.uSunDir.y.greaterThan(-0.04),
      L = select(high, U.uSunDir, U.uMoonDir),
      lc = select(high, U.uSunCol, vec3(0.55, 0.66, 0.85).mul(U.uMoon).mul(1.7));
    const tight = mix(float(900), float(90), smoothstep(10, 700, dist)).div(U.uSea.mul(0.35).add(1));
    col = col.add(
      lc
        .mul(
          min(
            pow(max(dot(R, L), 0), tight)
              .mul(tight)
              .mul(0.0042),
            mix(float(1.3), float(5), U.uHDR),
          ),
        )
        .mul(one.sub(U.uOver))
        .mul(smoothstep(-0.02, 0.06, L.y)),
    );
    const mp = U.uMirrorMat.mul(vec4(vPos.x, 0, vPos.z, 1)),
      muv = mp.xy.div(max(mp.w, 0.0001)).add(N.xz.mul(vec2(0.045, 0.085)));
    const seen = step(0.5, U.uMirrorOn)
      .mul(step(dist, 450))
      .mul(step(0.0001, mp.w))
      .mul(step(0, muv.x))
      .mul(step(muv.x, 1))
      .mul(step(0, muv.y))
      .mul(step(muv.y, 1));
    const img = U.uMirror.sample(vec2(muv.x, one.sub(muv.y))); /* pictures are stored top row first */
    col = mix(
      col,
      img.rgb.mul(vec3(0.82, 0.9, 0.93)),
      min(img.a, 1)
        .mul(clamp(fres.mul(2.4).add(0.12), 0, 0.72))
        .mul(seen),
    );

    /* how much foam lies here */
    const f1 = texture(texFoam, wp.div(16).add(vec2(U.uTime.mul(0.006), 0))),
      f2 = texture(texFoam, wp.yx.div(8).sub(vec2(U.uTime.mul(0.011), 0))),
      streak = texture(texFoam, vec2(wp.x.div(128), wp.y.div(8))).g;
    let cover = max(A.b.mul(0.9), B.b.mul(0.55))
      .mul(broad.mul(0.8).add(0.6))
      .mul(one.sub(smoothstep(500, 1500, dist)));
    const age = smoothstep(0, 110, behind);
    let churn = core
      .mul(spd.mul(0.5).add(0.16))
      .mul(streak.mul(1.3).add(0.35))
      .mul(one.sub(age.mul(0.45)))
      .add(edges.mul(spd.mul(0.4).add(0.15)).mul(ragged.add(0.4)));
    churn = churn.add(
      exp(sq(q.x.add(37).div(5)).negate())
        .mul(exp(sq(q.y).div(2.8).negate()))
        .mul(spd)
        .mul(0.6),
    ); /* boil */
    const aft = clamp(float(38).sub(q.x).div(76), 0, 1);
    const reach = spd.mul(aft.mul(2.4).add(1)).mul(ragged.add(0.6)).add(0.35);
    const wash = exp(max(d, 0).div(reach).negate())
      .mul(alongside)
      .mul(spd.mul(0.55).add(0.34))
      .mul(ragged.mul(0.8).add(0.6))
      .mul(max(moving, 0.35));
    /* the bow wave starts at the stem, lies against the plating and only then peels away */
    const sb = float(38.4).sub(q.x),
      sb0 = max(sb, 0),
      off = az.sub(hullW(q.x));
    const arm = exp(
      sq(
        off
          .sub(sb0.mul(sb0).div(sb0.add(8)).mul(0.33))
          .sub(0.25)
          .div(sb0.mul(0.045).add(0.45)),
      ).negate(),
    )
      .mul(exp(sb0.div(spd.mul(38).add(10)).negate()))
      .mul(1.25);
    const pile = exp(sq(off.sub(0.3).div(sb0.mul(0.09).add(0.55))).negate()).mul(
      exp(sb0.div(7).negate()),
    ); /* heaped at the stem */
    const roll = max(arm, pile.mul(ragged.mul(0.6).add(0.7)))
      .mul(spd)
      .mul(smoothstep(-0.7, 0.5, sb));
    const bd = breakOffsetNode(q);
    const crest = smoothstep(0.3, 2, U.uBreak.y)
      .mul(exp(sq(bd.add(0.2).div(select(bd.lessThan(-0.2), float(2.6), float(8)))).negate()))
      .mul(exp(sq(q.y.div(45)).negate()))
      .mul(ragged.mul(0.8).add(0.62));
    /* the supply boat's own wake, so that she can be picked out a long way off */
    const behind2 = max(U.uCow.x.sub(30).sub(q.x), 0);
    const theirs = exp(sq(q.y.sub(U.uCow.y).div(behind2.mul(0.05).add(3))).negate())
      .mul(exp(behind2.div(70).negate()))
      .mul(step(q.x, U.uCow.x.sub(30)))
      .mul(U.uCow.z)
      .mul(ragged.mul(0.7).add(0.5));
    /* her bow wave: white water at the stem, peeling off down both sides, so you can see which way she heads */
    const ahead = U.uCow.x.add(32).sub(q.x),
      aft2 = max(ahead, 0),
      side2 = q.y.sub(U.uCow.y).abs(),
      flank = float(1)
        .sub(exp(aft2.div(10).negate()))
        .mul(2.9)
        .add(0.3),
      distant = smoothstep(150, 420, U.uCow.x.negate()); /* broader when far off, or it is lost to the eye */
    const theirBow = exp(
      sq(
        side2
          .sub(flank)
          .sub(0.4)
          .sub(aft2.mul(0.28))
          .div(aft2.mul(0.05).add(distant.mul(2.2)).add(0.8)),
      ).negate(),
    )
      .mul(exp(aft2.div(distant.mul(40).add(30)).negate()))
      .mul(smoothstep(-1.5, 0.5, ahead))
      .mul(U.uCow.z)
      .mul(distant.mul(0.8).add(1.5))
      .mul(ragged.mul(0.6).add(0.6));
    cover = max(max(cover, crest), max(churn, max(max(wash, roll), max(theirs, theirBow))));
    cover = clamp(
      max(
        cover,
        max(
          caps.mul(broad.mul(0.6).add(0.45)).min(0.75),
          wakeFoam.x
            .min(0.85)
            .mul(ragged.mul(0.7).add(0.25))
            .mul(texture(texFoam, wp.div(9)).g.mul(0.9).add(0.45)),
        ),
      ),
      0,
      1,
    );

    /* lacy where thin, solid where freshly broken */
    const clumps = texture(texFoam, wp.div(64).add(vec2(0, U.uTime.mul(0.002)))).r;
    const pattern = f1.r.mul(0.4).add(f2.r.mul(0.22)).add(clumps.mul(0.26)).add(f2.b.mul(0.12));
    let foam = smoothstep(one.sub(cover), one.sub(cover).add(0.24), pattern).mul(
      smoothstep(0.02, 0.16, cover),
    );
    foam = max(foam, smoothstep(0.86, 1.3, cover).mul(f1.r.mul(0.6).add(0.4)));
    const aerated = clamp(
      core
        .mul(0.55)
        .add(max(wash, roll).mul(0.45))
        .add(max(A.b, B.b.mul(0.5)).mul(0.3))
        .add(wakeFoam.y.mul(0.6)),
      0,
      0.85,
    );
    col = mix(
      col,
      mix(vec3(0.02, 0.07, 0.09), vec3(0.09, 0.32, 0.34), U.uDay).mul(one.sub(U.uOver.mul(0.3))),
      aerated.mul(f1.g.mul(0.45).add(0.55)),
    );

    const hug = exp(max(d, 0).div(1.6).negate())
      .mul(alongside)
      .mul(smoothstep(-0.9, 0, d)); /* not above the deck */
    col = col.mul(one.sub(hug.mul(0.38).mul(one.sub(foam)))); /* shade close under the hull */

    const lit = max(dot(N, U.uSunDir), 0).mul(one.sub(U.uOver.mul(0.8)));
    let foamCol = mix(U.uHorizon, U.uZenith, 0.35)
      .mul(0.62)
      .add(U.uSunCol.mul(lit.mul(0.5).add(0.18)).mul(smoothstep(-0.05, 0.1, U.uSunDir.y)))
      .add(U.uDay.mul(0.12).add(0.045));
    foamCol = foamCol.mul(f2.b.mul(0.2).add(pattern.mul(0.18)).add(0.68));
    col = mix(col, min(foamCol, vec3(0.95)), foam.mul(0.9));

    let f = one.sub(exp(pow(dist.mul(U.uFog), 1.6).negate()));
    f = max(f, smoothstep(1500, 3400, dist));
    const farSky = skyColour(normalize(vec3(V.x.negate(), 0.002, V.z.negate())));
    col = mix(col, mix(farSky, U.uHorizon, clamp(U.uFog.mul(90).sub(0.1), 0, 1)), f);
    return vec4(col, 1);
  },
  { side: THREE.DoubleSide },
);
seaAbove.positionNode = seaBelow.positionNode = seaShape;

const fine = Math.min(screen.width, screen.height) > 700;
const ocean = new THREE.Mesh(oceanGeometry(fine ? 380 : 240, 3600), seaAbove);
ocean.frustumCulled = false;
scene.add(ocean);
/* which side of the surface the next picture is taken from */
function skySide(under) {
  dome.material = under ? domeBelow : domeAbove;
  ocean.material = under ? seaBelow : seaAbove;
}
