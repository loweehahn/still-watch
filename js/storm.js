"use strict";
/* ---------- lightning: only in a thunderstorm, from the live weather or the Storm setting ----------
   A strike is at most two quick pulses, well apart from the next one, so the screen never strobes. */
const bolt = (() => {
  const MAX = 48 * 6,
    points = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3);
  points.setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", points);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      color: 0xdfe8ff,
      fog: false,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);

  let wait = 4,
    age = 9,
    forked = false,
    told = false,
    on = false;

  /* a jagged ribbon from the cloud base to the sea, with two short forks */
  function draw(bearing, far) {
    const sx = -Math.sin(bearing),
      sz = Math.cos(bearing);
    let n = 0;
    const put = (x, y, side) => {
      points.setXYZ(
        n++,
        Math.cos(bearing) * far + sx * (x + side),
        y,
        Math.sin(bearing) * far + sz * (x + side),
      );
    };
    const run = (x, y, steps, drop, lean, width) => {
      const path = [[x, y]];
      for (let i = 1; i <= steps; i++) {
        x += lean + rand(-17, 17);
        y -= drop * rand(0.7, 1.3);
        path.push([x, Math.max(0, y)]);
      }
      for (let i = 0; i < steps; i++) {
        const [ax, ay] = path[i],
          [bx, by] = path[i + 1],
          wa = width * (1 - (0.6 * i) / steps),
          wb = width * (1 - (0.6 * (i + 1)) / steps);
        put(ax, ay, -wa);
        put(ax, ay, wa);
        put(bx, by, wb);
        put(ax, ay, -wa);
        put(bx, by, wb);
        put(bx, by, -wb);
      }
      return path;
    };
    const main = run(0, 430, 24, 18, 0, 2.6);
    for (const at of [7, 13]) run(main[at][0], main[at][1], 7, 13, Math.random() < 0.5 ? -14 : 14, 1.1);
    points.needsUpdate = true;
    geometry.setDrawRange(0, n);
  }

  function thunder(far) {
    const x = snd.ctx;
    if (!x || !snd.on) return;
    const at = x.currentTime + far / 340,
      source = x.createBufferSource(),
      low = x.createBiquadFilter(),
      gain = x.createGain(),
      length = rand(4, 7);
    source.buffer = snd.noise;
    source.loop = true;
    low.type = "lowpass";
    low.frequency.setValueAtTime(clamp(420000 / far, 140, 600), at);
    low.frequency.exponentialRampToValueAtTime(70, at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(camUnder ? 0.12 : clamp(900 / far, 0.25, 0.8), at + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.08, at + 0.7);
    gain.gain.exponentialRampToValueAtTime(0.22, at + 1.3); /* the roll coming back off the cloud */
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(low);
    low.connect(gain);
    gain.connect(snd.fx);
    source.start(at, rand(0, 1.5));
    source.stop(at + length + 0.1);
  }

  function strike() {
    const bearing = rand(-Math.PI, Math.PI),
      far = rand(700, 2200);
    forked = Math.random() < 0.6; /* the rest is sheet lightning, inside the cloud */
    age = 0;
    mesh.position.set(camera.position.x, 0, camera.position.z);
    if (forked) draw(bearing, far);
    U.uBoltDir.value.set(Math.cos(bearing), 0.22, Math.sin(bearing)).normalize();
    thunder(far);
    if (!told) log("Lightning to " + (Math.sin(bearing) < 0 ? "port" : "starboard") + ". Thunder follows.");
    told = true;
  }

  const pulse = (t, start) => (t < start ? 0 : Math.exp(-(t - start) * 13));

  return {
    mesh,
    get on() {
      return on;
    },
    strike,
    step(dt) {
      if (wx.thunder > 0.3) {
        wait -= dt;
        if (wait <= 0) {
          strike();
          wait = rand(7, 24) / wx.thunder;
        }
      } else {
        wait = Math.min(wait, 4);
        if (wx.thunder < 0.05) told = false;
      }
      age += dt;
      const flash = Math.max(pulse(age, 0), 0.7 * pulse(age, 0.22)) * (reduced ? 0.3 : 1);
      const lit = flash > 0.01 ? flash : 0;
      U.uFlash.value = lit;
      amb.intensity += lit * 3.5; /* the sky light was set afresh for this frame */
      on = forked && lit > 0.05;
      mesh.material.opacity = Math.min(1, lit * 1.6);
      mesh.visible = on && !camUnder;
    },
  };
})();
