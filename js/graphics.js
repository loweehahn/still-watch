"use strict";
/* ---------- cinematic rendering: shadows, mirror image, bloom, light shafts, film grade ---------- */
const cine = (function () {
  const able = true; /* WebGPU and WebGL 2 both do everything here */
  renderer.shadowMap.type = THREE.PCFShadowMap;
  sun.shadow.autoUpdate = false;
  sun.shadow.radius = 1.6;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 40, far: 170 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0009;
  sun.shadow.normalBias = 0.14;
  /* layer 1 holds what the water mirrors: the boat, its lamps and the lights on them */
  boat.traverse((o) => {
    if (o.isSprite) {
      o.layers.enable(1);
      return;
    }
    if (o.isMesh && !o.material.transparent) {
      o.layers.enable(1);
      o.receiveShadow = true;
      o.castShadow = o.material !== M.deck; /* the flat casing would only shade itself */
    }
  });
  scene.add(sun.target);
  [sun, amb, fill, deckLight].forEach((l) => l.layers.enable(1));

  const opt = { type: THREE.HalfFloatType, depthBuffer: false };
  const LEVELS = 6;
  let other = null,
    merged = null;
  let main = null,
    down = [],
    up = [],
    shafts = null,
    mirror = null;
  /* each pass paints the whole target. Textures are read with v running down from the top */
  const quad = new THREE.QuadMesh();
  const pass = (colour) => {
    const m = new THREE.NodeMaterial();
    Object.assign(m, { depthTest: false, depthWrite: false, fog: false });
    m.fragmentNode = TSL.Fn(colour)();
    return m;
  };
  const draw = (m, target) => {
    quad.material = m;
    renderer.setRenderTarget(target);
    quad.render(renderer);
  };
  const picture0 = () => TSL.texture(blankPicture),
    hash = (p) => TSL.fract(TSL.sin(TSL.dot(p, TSL.vec2(12.9898, 78.233))).mul(43758.5453));

  const shrinkIn = { tex: picture0(), px: TSL.uniform(new THREE.Vector2()), first: TSL.uniform(0) };
  const shrink = pass(() => {
    const { float, vec2, vec3, vec4, max, min, mix, clamp, uv } = TSL;
    const q = uv(),
      px = shrinkIn.px,
      across = vec2(px.x, px.y.negate()),
      at = (p) => shrinkIn.tex.sample(p).rgb;
    let c = at(q)
      .mul(4)
      .add(at(q.add(px)))
      .add(at(q.sub(px)))
      .add(at(q.add(across)))
      .add(at(q.sub(across)))
      .div(8);
    /* on the first step, only what is brighter than paper white glows */
    const held = min(c, vec3(8)),
      b = max(held.r, max(held.g, held.b)),
      k = clamp(b.sub(0.78), 0, 0.44);
    const glowing = held.mul(max(b.sub(1), k.mul(k).div(0.88)).div(max(b, 1e-4)));
    return vec4(mix(c, glowing, shrinkIn.first), 1);
  });

  const growIn = { tex: picture0(), base: picture0(), px: TSL.uniform(new THREE.Vector2()) };
  const grow = pass(() => {
    const { vec2, vec3, vec4, uv } = TSL;
    const q = uv();
    let c = vec3(0);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        c = c.add(
          growIn.tex.sample(q.add(vec2(i, j).mul(growIn.px))).rgb.mul((2 - Math.abs(i)) * (2 - Math.abs(j))),
        );
    return vec4(growIn.base.sample(q).rgb.add(c.div(16)), 1);
  });

  const beamIn = { tex: picture0(), at: TSL.uniform(new THREE.Vector2()) };
  const beam = pass(() => {
    const { vec3, vec4, uv } = TSL;
    const q = uv(),
      stride = beamIn.at.sub(q).mul(0.9 / 40);
    let p = q.add(stride.mul(hash(q))),
      sum = vec3(0),
      w = 1;
    for (let i = 0; i < 40; i++) {
      sum = sum.add(beamIn.tex.sample(p).rgb.mul(w));
      w *= 0.955;
      p = p.add(stride);
    }
    return vec4(sum.div(18), 1);
  });

  const filmIn = {
    tex: picture0(),
    bloom: picture0(),
    shaft: picture0(),
    res: TSL.uniform(new THREE.Vector2()),
    shaftK: TSL.uniform(0),
    time: TSL.uniform(0),
    night: TSL.uniform(0),
  };
  const film = pass(() => {
    const { float, vec2, vec3, vec4, max, min, mix, dot, exp, fract, length, smoothstep, uv } = TSL;
    const q = uv(),
      c = q.sub(0.5),
      ca = c.mul(dot(c, c)).mul(0.006); /* a trace of lens fringing */
    let col = vec3(filmIn.tex.sample(q.add(ca)).r, filmIn.tex.sample(q).g, filmIn.tex.sample(q.sub(ca)).b);
    col = col.add(filmIn.bloom.sample(q).rgb.mul(0.16));
    col = col.add(filmIn.shaft.sample(q).rgb.mul(filmIn.shaftK));
    col = col.mul(filmIn.night.mul(0.1).add(1));
    const over = max(col.sub(0.76), 0); /* soft highlight shoulder */
    col = min(col, vec3(0.76)).add(
      float(1)
        .sub(exp(over.negate().div(0.3)))
        .mul(0.24),
    );
    col = mix(col, col.mul(col).mul(vec3(3).sub(col.mul(2))), 0.24); /* contrast */
    const l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(l), col, 1.07);
    col = col.add(vec3(-0.008, 0.004, 0.016).mul(float(1).sub(smoothstep(0, 0.45, l))));
    col = col.mul(mix(vec3(1), vec3(1.045, 1.008, 0.95), smoothstep(0.45, 1, l)));
    col = col.mul(float(1).sub(smoothstep(0.34, 0.86, length(c.mul(vec2(1, 0.88)))).mul(0.3)));
    col = col.add(
      hash(q.mul(filmIn.res).add(fract(filmIn.time).mul(91)))
        .sub(0.5)
        .mul(0.022),
    ); /* film grain */
    return vec4(col, 1);
  });

  const mcam = new THREE.PerspectiveCamera();
  mcam.layers.set(1);
  const fwd = V3(0, 0, 0),
    look = V3(0, 0, 0),
    sunAt = V3(0, 0, 0);
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const size = new THREE.Vector2();
  function dispose() {
    [main, other, merged, shafts, mirror].concat(down, up).forEach((t) => t && t.dispose());
    down = [];
    up = [];
    main = other = merged = shafts = mirror = null;
  }
  function resize() {
    if (!able) return;
    dispose();
    renderer.getDrawingBufferSize(size);
    const w = Math.max(2, size.x),
      h = Math.max(2, size.y);
    const solid = Object.assign({}, opt, { depthBuffer: true });
    main = new THREE.RenderTarget(w, h, Object.assign({ samples: 4 }, solid));
    other = new THREE.RenderTarget(w, h, Object.assign({ samples: 4 }, solid));
    merged = new THREE.RenderTarget(w, h, opt);
    mirror = new THREE.RenderTarget(w >> 1, h >> 1, solid);
    for (let i = 0; i < LEVELS; i++) {
      const a = Math.max(1, w >> (i + 1)),
        b = Math.max(1, h >> (i + 1));
      down.push(new THREE.RenderTarget(a, b, opt));
      if (i < LEVELS - 1) up.push(new THREE.RenderTarget(a, b, opt));
    }
    shafts = new THREE.RenderTarget(Math.max(1, w >> 2), Math.max(1, h >> 2), opt);
    renderer.initRenderTarget(shafts); /* read before it is first painted */
    renderer.initRenderTarget(mirror);
    filmIn.res.value.set(w, h);
  }
  const noMirror = () => {
    U.uMirrorOn.value = 0;
    U.uMirror.value = blankPicture;
  };
  function mirrorPass() {
    if (camera.coordinateSystem !== renderer.coordinateSystem) {
      camera.coordinateSystem = renderer.coordinateSystem;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    camera.getWorldDirection(fwd);
    mcam.position.set(camera.position.x, -camera.position.y, camera.position.z);
    mcam.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    mcam.up.y *= -1;
    look.set(mcam.position.x + fwd.x, mcam.position.y - fwd.y, mcam.position.z + fwd.z);
    mcam.lookAt(look);
    mcam.updateMatrixWorld();
    mcam.coordinateSystem = camera.coordinateSystem; /* or the renderer would rebuild the projection */
    mcam.projectionMatrix.copy(camera.projectionMatrix);
    mcam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    U.uMirrorMat.value.copy(bias).multiply(mcam.projectionMatrix).multiply(mcam.matrixWorldInverse);
    noMirror();
    uClipY.value = -0.02;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(mirror);
    renderer.clear();
    renderer.render(scene, mcam);
    uClipY.value = -1e5;
    U.uMirror.value = mirror.texture;
    U.uMirrorOn.value = 1;
  }
  /* above the wavy line comes one picture, below it the other, with the water's skin between them */
  const mergeIn = {
    over: picture0(),
    under: picture0(),
    line: TSL.uniformArray(LENS.line, "float"),
    time: TSL.uniform(0),
    light: TSL.uniform(1),
  };
  const merge = pass(() => {
    const { float, vec2, vec3, vec4, exp, mix, sin, clamp, select, uv } = TSL;
    const q0 = uv(),
      up = float(1).sub(q0.y) /* screen height, 0 at the bottom */,
      x = q0.x.mul(16),
      time = mergeIn.time;
    let h = mergeIn.line.element(0);
    for (let i = 0; i < 16; i++) h = mix(h, mergeIn.line.element(i + 1), clamp(x.sub(i), 0, 1));
    h = h
      .add(sin(q0.x.mul(13).add(time.mul(2.1))).mul(0.0055))
      .add(sin(q0.x.mul(31).sub(time.mul(3.4))).mul(0.003))
      .add(sin(q0.x.mul(67).add(time.mul(5.2))).mul(0.0016)); /* it laps */
    const d = up.sub(h),
      m = exp(d.abs().mul(-55));
    const q = q0.add(
      vec2(sin(q0.x.mul(70).add(time.mul(3.1))), sin(q0.x.mul(47).sub(time.mul(2.3))).negate())
        .mul(0.004)
        .mul(m),
    ); /* the water bends what is near */
    let c = select(d.greaterThan(0), mergeIn.over.sample(q).rgb, mergeIn.under.sample(q).rgb);
    const dark = d.add(0.011).div(0.01),
      bright = d.div(0.0042);
    c = c.mul(float(1).sub(exp(dark.mul(dark).negate()).mul(0.38)));
    c = c.add(
      vec3(0.16, 0.22, 0.25)
        .mul(exp(bright.mul(bright).negate()))
        .mul(mergeIn.light),
    );
    return vec4(c, 1);
  });
  /* one side of the surface, seen from a camera nudged just clear of it */
  function side(under, height, target) {
    camera.position.y = height;
    camera.updateMatrixWorld();
    dome.position.copy(camera.position);
    setSide(under);
    if (target !== undefined) {
      if (under) noMirror();
      else mirrorPass();
      renderer.setRenderTarget(target);
      renderer.clear();
    }
    renderer.render(scene, camera);
  }
  function level(y) {
    camera.position.y = y;
    camera.updateMatrixWorld();
    dome.position.copy(camera.position);
    setSide(camUnder);
  }
  /* without the cinematic effects the line is level: each side is drawn into its own strip of the screen */
  function plainSplit() {
    renderer.getSize(size);
    const y = camera.position.y,
      mid = Math.round(clamp(LENS.line[8], 0, 1) * size.y);
    renderer.clear();
    renderer.autoClear = false;
    renderer.setScissorTest(true);
    renderer.setScissor(0, size.y - mid, size.x, mid);
    side(true, Math.min(y, LENS.h - 0.2));
    renderer.setScissor(0, 0, size.x, size.y - mid);
    side(false, Math.max(y, LENS.h + 0.35));
    renderer.setScissorTest(false);
    renderer.autoClear = true;
    level(y);
  }

  let on = false;
  function use(want) {
    on = able && want;
    renderer.shadowMap.enabled = on;
    sun.castShadow = on;
    U.uHDR.value = on ? 1 : 0;
    if (!on) noMirror();
  }
  function render() {
    boat.updateMatrixWorld();
    uBoatInv.value.copy(boat.matrixWorld).invert();
    uWet.value = clamp(wx.rain * 0.8 + smooth(0.9, 1.9, wx.sea) * 0.55, 0, 1);
    if (!on) {
      renderer.setRenderTarget(null);
      if (LENS.split) plainSplit();
      else renderer.render(scene, camera);
      return;
    }
    sun.shadow.needsUpdate = true;
    let picture = main;
    if (LENS.split) {
      const y = camera.position.y;
      side(true, Math.min(y, LENS.h - 0.2), other);
      side(false, Math.max(y, LENS.h + 0.35), main);
      level(y);
      mergeIn.over.value = main.texture;
      mergeIn.under.value = other.texture;
      mergeIn.time.value = T % 100;
      mergeIn.light.value = 0.25 + 0.75 * dayness;
      draw(merge, merged);
      picture = merged;
    } else {
      if (camUnder) noMirror();
      else mirrorPass();
      renderer.setRenderTarget(main);
      renderer.clear();
      renderer.render(scene, camera);
    }
    for (let i = 0; i < LEVELS; i++) {
      const src = i ? down[i - 1] : picture;
      shrinkIn.tex.value = src.texture;
      shrinkIn.px.value.set(1 / src.width, 1 / src.height);
      shrinkIn.first.value = i ? 0 : 1;
      draw(shrink, down[i]);
    }
    for (let i = LEVELS - 2; i >= 0; i--) {
      const src = i === LEVELS - 2 ? down[LEVELS - 1] : up[i + 1];
      growIn.tex.value = src.texture;
      growIn.base.value = down[i].texture;
      growIn.px.value.set(1 / src.width, 1 / src.height);
      draw(grow, up[i]);
    }
    /* shafts of light when the sun is in front of the camera */
    const sd = U.uSunDir.value;
    camera.getWorldDirection(fwd);
    const facing =
      smooth(0.35, 0.85, fwd.dot(sd)) *
      smooth(-0.03, 0.05, sd.y) *
      (1 - wx.over) *
      lerp(1, 0.35, smooth(0.2, 0.7, sd.y)) *
      (1 - LENS.share);
    if (facing > 0.01) {
      sunAt.copy(sd).multiplyScalar(1000).add(camera.position).project(camera);
      beamIn.at.value.set(sunAt.x * 0.5 + 0.5, 0.5 - sunAt.y * 0.5);
      beamIn.tex.value = down[1].texture;
      draw(beam, shafts);
    }
    filmIn.tex.value = picture.texture;
    filmIn.bloom.value = up[0].texture;
    filmIn.shaft.value = shafts.texture;
    filmIn.shaftK.value = facing * 0.55;
    filmIn.time.value = T % 100;
    filmIn.night.value = 1 - dayness;
    draw(film, null);
  }
  return { able, use, resize, render };
})();
cine.use(state.cine !== false);
$("bCine").setAttribute("aria-pressed", cine.able && state.cine !== false);

let lift = 0,
  sized = true;
const bufNow = new THREE.Vector2(),
  bufWas = new THREE.Vector2();
function resize() {
  sized = true;
  const w = innerWidth,
    h = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  baseFov = w < h ? 64 : 52;
  cam.fov = camera.fov = baseFov;
  camera.updateProjectionMatrix();
  document.body.style.setProperty("--dock", $("dock").offsetHeight + 28 + "px");
  renderer.getDrawingBufferSize(bufNow);
  if (bufNow.x !== bufWas.x || bufNow.y !== bufWas.y) {
    bufWas.copy(bufNow);
    cine.resize();
  }
}
addEventListener("resize", resize);
resize();
