"use strict";
/* ---------- cinematic rendering: shadows, mirror image, bloom, light shafts, film grade ---------- */
const cine = (function () {
  const able = renderer.capabilities.isWebGL2;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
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

  const opt = {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
  };
  const LEVELS = 6;
  let other = null,
    merged = null;
  let main = null,
    down = [],
    up = [],
    shafts = null,
    mirror = null;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)),
    qs = new THREE.Scene(),
    qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false;
  qs.add(quad);
  const pass = (uniforms, fs) =>
    new THREE.ShaderMaterial({
      uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `varying vec2 vUv;` + fs,
    });
  const draw = (m, target) => {
    quad.material = m;
    renderer.setRenderTarget(target);
    renderer.render(qs, qc);
  };
  const T2 = () => ({ value: null }),
    V2 = () => ({ value: new THREE.Vector2() }),
    F = (v) => ({ value: v });

  const shrink = pass(
    { tex: T2(), px: V2(), first: F(0) },
    `uniform sampler2D tex;uniform vec2 px;uniform float first;
    void main(){
      vec3 c=texture2D(tex,vUv).rgb*4.;
      c+=texture2D(tex,vUv+px).rgb+texture2D(tex,vUv-px).rgb+texture2D(tex,vUv+vec2(px.x,-px.y)).rgb+texture2D(tex,vUv-vec2(px.x,-px.y)).rgb;
      c/=8.;
      if(first>.5){                                     /* only what is brighter than paper white glows */
        c=min(c,vec3(8.));float b=max(c.r,max(c.g,c.b)), k=clamp(b-.78,0.,.44);
        c*=max(b-1.,k*k/.88)/max(b,1e-4);
      }
      gl_FragColor=vec4(c,1.);
    }`,
  );
  const grow = pass(
    { tex: T2(), base: T2(), px: V2() },
    `uniform sampler2D tex,base;uniform vec2 px;
    void main(){
      vec3 c=vec3(0.);
      for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)c+=texture2D(tex,vUv+vec2(float(i),float(j))*px).rgb*(2.-abs(float(i)))*(2.-abs(float(j)));
      gl_FragColor=vec4(texture2D(base,vUv).rgb+c/16.,1.);
    }`,
  );
  const beam = pass(
    { tex: T2(), at: V2() },
    `uniform sampler2D tex;uniform vec2 at;
    void main(){
      vec2 p=vUv, step_=(at-vUv)*(.9/40.);vec3 sum=vec3(0.);float w=1.;
      float jitter=fract(sin(dot(vUv,vec2(12.9898,78.233)))*43758.5453);
      p+=step_*jitter;
      for(int i=0;i<40;i++){sum+=texture2D(tex,p).rgb*w;w*=.955;p+=step_;}
      gl_FragColor=vec4(sum/18.,1.);
    }`,
  );
  const film = pass(
    { tex: T2(), bloom: T2(), shaft: T2(), res: V2(), shaftK: F(0), time: F(0), night: F(0) },
    `
    uniform sampler2D tex,bloom,shaft;uniform vec2 res;uniform float shaftK,time,night;
    float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){
      vec2 c=vUv-.5;
      vec2 ca=c*dot(c,c)*.006;                             /* a trace of lens fringing */
      vec3 col=vec3(texture2D(tex,vUv+ca).r,texture2D(tex,vUv).g,texture2D(tex,vUv-ca).b);
      col+=texture2D(bloom,vUv).rgb*.16;
      col+=texture2D(shaft,vUv).rgb*shaftK;
      col*=1.+.1*night;
      vec3 over=max(col-.76,0.);col=min(col,vec3(.76))+.24*(1.-exp(-over/.3));   /* soft highlight shoulder */
      col=mix(col,col*col*(3.-2.*col),.24);                /* contrast */
      float l=dot(col,vec3(.2126,.7152,.0722));
      col=mix(vec3(l),col,1.07);
      col+=vec3(-.008,.004,.016)*(1.-smoothstep(0.,.45,l));
      col*=mix(vec3(1.),vec3(1.045,1.008,.95),smoothstep(.45,1.,l));
      col*=1.-.3*smoothstep(.34,.86,length(c*vec2(1.,.88)));
      col+=(hash(vUv*res+fract(time)*91.)-.5)*.022;        /* film grain */
      gl_FragColor=vec4(col,1.);
    }`,
  );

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
    main = new THREE.WebGLMultisampleRenderTarget(w, h, Object.assign({}, opt, { depthBuffer: true }));
    main.samples = 4;
    other = new THREE.WebGLMultisampleRenderTarget(w, h, Object.assign({}, opt, { depthBuffer: true }));
    other.samples = 4;
    merged = new THREE.WebGLRenderTarget(w, h, opt);
    mirror = new THREE.WebGLRenderTarget(w >> 1, h >> 1, Object.assign({}, opt, { depthBuffer: true }));
    for (let i = 0; i < LEVELS; i++) {
      const a = Math.max(1, w >> (i + 1)),
        b = Math.max(1, h >> (i + 1));
      down.push(new THREE.WebGLRenderTarget(a, b, opt));
      if (i < LEVELS - 1) up.push(new THREE.WebGLRenderTarget(a, b, opt));
    }
    shafts = new THREE.WebGLRenderTarget(Math.max(1, w >> 2), Math.max(1, h >> 2), opt);
    film.uniforms.res.value.set(w, h);
  }
  function mirrorPass() {
    camera.updateMatrixWorld();
    camera.getWorldDirection(fwd);
    mcam.position.set(camera.position.x, -camera.position.y, camera.position.z);
    mcam.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    mcam.up.y *= -1;
    look.set(mcam.position.x + fwd.x, mcam.position.y - fwd.y, mcam.position.z + fwd.z);
    mcam.lookAt(look);
    mcam.updateMatrixWorld();
    mcam.projectionMatrix.copy(camera.projectionMatrix);
    U.uMirrorMat.value.copy(bias).multiply(mcam.projectionMatrix).multiply(mcam.matrixWorldInverse);
    U.uMirrorOn.value = 0;
    U.uMirror.value = null;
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
  const merge = pass(
    { over: T2(), under: T2(), line: { value: LENS.line }, time: F(0), light: F(1) },
    `uniform sampler2D over,under;uniform float line[17],time,light;
    void main(){
      float x=vUv.x*16.,h=line[0];
      for(int i=0;i<16;i++)h=mix(h,line[i+1],clamp(x-float(i),0.,1.));
      h+=.0055*sin(vUv.x*13.+time*2.1)+.003*sin(vUv.x*31.-time*3.4)+.0016*sin(vUv.x*67.+time*5.2); /* it laps */
      float d=vUv.y-h, m=exp(-abs(d)*55.);
      vec2 q=vUv+vec2(sin(vUv.x*70.+time*3.1),sin(vUv.x*47.-time*2.3))*.004*m;   /* the water bends what is near */
      vec3 c=d>0.?texture2D(over,q).rgb:texture2D(under,q).rgb;
      float dark=(d+.011)/.01, bright=d/.0042;
      c*=1.-.38*exp(-dark*dark);
      c+=vec3(.16,.22,.25)*exp(-bright*bright)*light;
      gl_FragColor=vec4(c,1.);
    }`,
  );
  /* one side of the surface, seen from a camera nudged just clear of it */
  function side(under, height, target) {
    camera.position.y = height;
    camera.updateMatrixWorld();
    dome.position.copy(camera.position);
    setSide(under);
    if (target !== undefined) {
      if (under) {
        U.uMirrorOn.value = 0;
        U.uMirror.value = null;
      } else mirrorPass();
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
    renderer.setScissorTest(true);
    renderer.setScissor(0, 0, size.x, mid);
    side(true, Math.min(y, LENS.h - 0.2));
    renderer.setScissor(0, mid, size.x, size.y - mid);
    side(false, Math.max(y, LENS.h + 0.35));
    renderer.setScissorTest(false);
    level(y);
  }

  let on = false;
  function use(want) {
    on = able && want;
    renderer.shadowMap.enabled = on;
    sun.castShadow = on;
    U.uHDR.value = on ? 1 : 0;
    if (!on) {
      U.uMirrorOn.value = 0;
      U.uMirror.value = null;
    }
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
    renderer.shadowMap.needsUpdate = true;
    let picture = main;
    if (LENS.split) {
      const y = camera.position.y;
      side(true, Math.min(y, LENS.h - 0.2), other);
      side(false, Math.max(y, LENS.h + 0.35), main);
      level(y);
      merge.uniforms.over.value = main.texture;
      merge.uniforms.under.value = other.texture;
      merge.uniforms.time.value = T % 100;
      merge.uniforms.light.value = 0.25 + 0.75 * dayness;
      draw(merge, merged);
      picture = merged;
    } else {
      if (camUnder) {
        U.uMirrorOn.value = 0;
        U.uMirror.value = null;
      } else mirrorPass();
      renderer.setRenderTarget(main);
      renderer.clear();
      renderer.render(scene, camera);
    }
    for (let i = 0; i < LEVELS; i++) {
      const src = i ? down[i - 1] : picture;
      shrink.uniforms.tex.value = src.texture;
      shrink.uniforms.px.value.set(1 / src.width, 1 / src.height);
      shrink.uniforms.first.value = i ? 0 : 1;
      draw(shrink, down[i]);
    }
    for (let i = LEVELS - 2; i >= 0; i--) {
      const src = i === LEVELS - 2 ? down[LEVELS - 1] : up[i + 1];
      grow.uniforms.tex.value = src.texture;
      grow.uniforms.base.value = down[i].texture;
      grow.uniforms.px.value.set(1 / src.width, 1 / src.height);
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
      beam.uniforms.at.value.set(sunAt.x * 0.5 + 0.5, sunAt.y * 0.5 + 0.5);
      beam.uniforms.tex.value = down[1].texture;
      draw(beam, shafts);
    }
    film.uniforms.tex.value = picture.texture;
    film.uniforms.bloom.value = up[0].texture;
    film.uniforms.shaft.value = shafts.texture;
    film.uniforms.shaftK.value = facing * 0.55;
    film.uniforms.time.value = T % 100;
    film.uniforms.night.value = 1 - dayness;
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
