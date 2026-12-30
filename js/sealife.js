"use strict";
/* ---------- whales, sharks and turtles: our own models, each calling now and then ----------
   Every visit rises out of the dim water, passes by and goes back into it, so nothing pops in or out. Near the
   surface they break it (a whale blows, a shark shows its fin, a turtle pokes its head up); with the boat deep
   they swim about at her depth. */
const sealife = (function () {
  const skin = mat(0xffffff, {
    vertexColors: true,
    side: THREE.DoubleSide,
    rough: 0.5,
    metal: 0.05,
    wear: 0,
  });

  /* a shape built from coloured triangles */
  function shape(build) {
    const pos = [],
      col = [];
    const tri = (a, b, c, colour) =>
      [a, b, c].forEach((v) => {
        pos.push(v[0], v[1], v[2]);
        col.push(colour.r, colour.g, colour.b);
      });
    /* rows of [x, half height, half width, centre height], nose first */
    const loft = (rows, back, belly, blotch) => {
      /* round the outline off between the measured rows */
      const up = rows.slice().reverse(),
        along = [1, 2, 3].map((k) => curve(up.map((row) => [row[0], row[k]]))),
        fine = [];
      rows.forEach((row, i) => {
        const next = rows[i + 1];
        for (let k = 0; k < (next ? 4 : 1); k++) {
          const x = next ? lerp(row[0], next[0], k / 4) : row[0];
          fine.push([x, ...along.map((f) => f(x))]);
        }
      });
      const N = 28,
        rings = fine.map(([x, ry, rz, yc]) =>
          Array.from({ length: N }, (_, j) => {
            const a = (j / N) * TAU;
            return [x, yc + ry * Math.cos(a), rz * Math.sin(a)];
          }),
        );
      for (let i = 0; i < rings.length - 1; i++)
        for (let j = 0; j < N; j++) {
          const a = rings[i][j],
            b = rings[i][(j + 1) % N],
            c = rings[i + 1][j],
            d = rings[i + 1][(j + 1) % N];
          let colour = Math.cos(((j + 0.5) / N) * TAU) > -0.3 ? back : belly;
          if (blotch && Math.sin((i >> 2) * 12.9 + (j >> 2) * 7.7) > 0.45) colour = blotch;
          tri(a, c, b, colour);
          tri(b, c, d, colour);
        }
    };
    /* a thin blade from an outline, laid into place */
    const blade = (outline, place, colour) => {
      const pts = new THREE.SplineCurve(outline.map((q) => new THREE.Vector2(q[0], q[1]))).getPoints(36);
      THREE.ShapeUtils.triangulateShape(pts, []).forEach((f) =>
        tri(...f.map((i) => place(pts[i].x, pts[i].y)), colour),
      );
    };
    build(loft, blade);
    return rounded(tinted(pos, col));
  }

  function body(geo, parent) {
    const o = add(geo, skin, 0, 0, 0, parent);
    o.frustumCulled = false;
    return o;
  }

  function whale() {
    const g = new THREE.Group(),
      back = C(0x4a5b66),
      pale = C(0xaab4b4);
    const geo = shape((loft, blade) => {
      loft(
        [
          [7, 0.05, 0.1, -0.1],
          [6.4, 0.45, 0.7, -0.15],
          [5, 0.95, 1.2, -0.1],
          [3, 1.45, 1.5, 0],
          [0.5, 1.55, 1.45, 0],
          [-2, 1.15, 1, 0.1],
          [-4.2, 0.65, 0.5, 0.15],
          [-5.8, 0.3, 0.2, 0.2],
          [-6.6, 0.2, 0.12, 0.2],
        ],
        back,
        pale,
      );
      blade(
        [
          [-2.6, 1.15],
          [-3.4, 1.65],
          [-3.6, 1.05],
        ],
        (x, y) => [x, y, 0],
        back,
      );
      [-1, 1].forEach((s) =>
        blade(
          [
            [2.9, 0],
            [1.4, 2.2],
            [-0.3, 3.9],
            [0.4, 2.2],
            [1.5, 0],
          ],
          (x, o) => [x, -0.6 - o * 0.3, s * (1.2 + o * 0.85)],
          pale,
        ),
      );
      blade(
        [
          [-6.3, 0],
          [-7, 1.2],
          [-8.1, 2.3],
          [-7.8, 0.9],
          [-7.4, 0],
          [-7.8, -0.9],
          [-8.1, -2.3],
          [-7, -1.2],
        ],
        (x, z) => [x, 0.2, z],
        back,
      );
      [-1, 1].forEach((s) =>
        blade(
          [
            [5.1, -0.15],
            [4.9, 0.05],
            [4.7, -0.15],
          ],
          (x, y) => [x, y, s * 1.23],
          C(0x05080a),
        ),
      );
    });
    body(geo, g);
    return { g, geo };
  }

  function shark() {
    const g = new THREE.Group(),
      back = C(0xa7b4ba),
      pale = C(0xd8dcd8);
    const geo = shape((loft, blade) => {
      loft(
        [
          [2, 0.02, 0.02, -0.02],
          [1.75, 0.13, 0.14, -0.02],
          [1.3, 0.27, 0.26, 0],
          [0.5, 0.38, 0.32, 0],
          [-0.4, 0.31, 0.25, 0],
          [-1.2, 0.16, 0.12, 0.02],
          [-1.75, 0.07, 0.05, 0.04],
        ],
        back,
        pale,
      );
      /* a tall fin with some thickness, so that it shows from any side */
      [-1, 1].forEach((s) =>
        blade(
          [
            [0.7, 0.3],
            [-0.1, 1.3],
            [-0.4, 1.28],
            [-0.45, 0.28],
          ],
          (x, y) => [x, y, s * 0.11 * (1.35 - y)],
          back,
        ),
      );
      [-1, 1].forEach((s) =>
        blade(
          [
            [0.9, 0],
            [0.2, 0.85],
            [0, 0.9],
            [0.3, 0],
          ],
          (x, o) => [x, -0.18 - o * 0.35, s * (0.26 + o * 0.9)],
          back,
        ),
      );
      /* an upright tail, the upper lobe the longer */
      blade(
        [
          [-1.6, 0.06],
          [-2.45, 0.85],
          [-2.2, 0.15],
          [-2.05, 0],
          [-2.3, -0.45],
          [-1.65, -0.05],
        ],
        (x, y) => [x, y, 0],
        back,
      );
      [-1, 1].forEach((s) =>
        blade(
          [
            [1.55, 0.03],
            [1.48, 0.1],
            [1.41, 0.03],
          ],
          (x, y) => [x, y, s * 0.215],
          C(0x05080a),
        ),
      );
    });
    body(geo, g);
    return { g, geo };
  }

  function turtle() {
    const g = new THREE.Group(),
      shell = C(0x7d7a3a),
      plate = C(0xb39a52),
      soft = C(0xa9b888),
      under = C(0xa49c72);
    body(
      shape((loft) => {
        loft(
          [
            [0.62, 0.05, 0.16, 0],
            [0.52, 0.17, 0.36, 0.03],
            [0.15, 0.27, 0.5, 0.05],
            [-0.25, 0.23, 0.45, 0.04],
            [-0.55, 0.11, 0.24, 0.02],
            [-0.7, 0.02, 0.04, 0],
          ],
          shell,
          under,
          plate,
        );
        loft(
          [
            [1.14, 0.03, 0.03, 0.03],
            [1.05, 0.11, 0.11, 0.05],
            [0.9, 0.15, 0.15, 0.06],
            [0.74, 0.1, 0.1, 0.04],
            [0.5, 0.1, 0.12, 0],
          ],
          soft,
          under,
          plate,
        );
      }),
      g,
    );
    [-1, 1].forEach((side) => {
      const eye = body(paint(new THREE.SphereGeometry(0.028, 8, 6), 0x05080a), g);
      eye.position.set(0.98, 0.09, side * 0.12);
    });
    /* four paddles, each on its own pivot */
    const fins = [
      [0.35, 0.34, 0.75, 0.2],
      [-0.45, 0.28, 0.36, 0.16],
    ].flatMap(([x, z, long, wide]) =>
      [-1, 1].map((s) => {
        const pivot = new THREE.Group();
        pivot.position.set(x, -0.02, s * z);
        g.add(pivot);
        body(
          shape((loft, blade) =>
            blade(
              [
                [wide * 0.6, 0],
                [-long * 0.15, long * 0.7],
                [-long * 0.55, long],
                [-wide - long * 0.2, long * 0.55],
                [-wide * 0.6, 0],
              ],
              (bx, o) => [bx, 0, s * o],
              soft,
            ),
          ),
          pivot,
        );
        return { pivot, s, fore: x > 0 };
      }),
    );
    return { g, fins };
  }

  /* bends the spine: a beat that grows from the root of the tail to its tip, up and down for a whale and side
     to side for a shark, with an arch over the whole back when it rolls to dive */
  function wave(a, axis, amp, phase, arch = 0) {
    const at = a.geo.attributes.position,
      p = at.array,
      base = a.base;
    const offset = axis === "y" ? 1 : 2;
    for (let i = 0; i < p.length; i += 3) {
      const x = base[i],
        tail = clamp((a.root - x) / (a.root - a.tip), 0, 1.15);
      p[i + offset] = base[i + offset] + Math.sin(phase + x * a.wave) * amp * tail * tail;
      if (arch) p[i + 1] -= arch * (x / 8) * (x / 8);
    }
    at.needsUpdate = true;
  }

  const make = (name, model, extra) => {
    const a = Object.assign(
      { name, t: null, next: 0, x: 0, z: 0, side: 1, deep: false, prev: V3(0, 0, 0) },
      model,
      extra,
    );
    if (a.geo) a.base = a.geo.attributes.position.array.slice();
    a.g.rotation.order = "YXZ";
    a.g.visible = false;
    scene.add(a.g);
    return a;
  };
  const animals = [
    make("whale", whale(), {
      life: 66,
      root: 2,
      tip: -8,
      wave: 0.22,
      first: 14,
      every: [150, 320],
      scale: 1.2,
    }),
    make("shark", shark(), {
      life: 60,
      root: 0.8,
      tip: -2.45,
      wave: 1.2,
      first: 26,
      every: [110, 260],
      scale: 1.8,
    }),
    make("turtle", turtle(), { life: 48, first: 6, every: [70, 180], scale: 2.1 }),
  ];
  animals.forEach((a) => {
    a.g.scale.setScalar(a.scale);
    a.next = a.first;
  });

  const SEEN = {
    whale: "Whale blowing off the ",
    shark: "A shark's fin off the ",
    turtle: "A turtle paddling past to ",
  };
  /* how a whale moves past the boat: its own two metres a second or so, less the boat's */
  const WHALE_PACE = 2.2,
    drift = () => clamp(WHALE_PACE - speed * 0.514, -3, WHALE_PACE);
  /* a turtle only paddles along, so the boat goes by it at very nearly her own speed */
  const TURTLE_PACE = 0.7,
    turtleDrift = () => TURTLE_PACE - speed * 0.514;
  /* three breaths, then the dive: when each begins, in seconds into the visit */
  const BREATHS = [13, 24, 35],
    DIVE = 48;
  /* where its back is in the cycle: depth of its middle, nose up or down, and the arch as it rolls under */
  function roll(t) {
    let y = -2.6,
      pitch = 0,
      arch = 0;
    BREATHS.forEach((from) => {
      const s = (t - from) / 7;
      if (s <= 0 || s >= 1) return;
      const up = Math.sin(Math.PI * s);
      y += 1.9 * up * up;
      pitch = 0.1 * Math.sin(TAU * s) * up;
      const late = Math.sin(Math.PI * clamp((s - 0.35) / 0.65, 0, 1));
      arch = 0.55 * late * late;
    });
    const s = (t - DIVE) / 10;
    if (s > 0) {
      /* head down, flukes up and over, and away */
      const up = Math.sin(Math.PI * clamp(s / 0.6, 0, 1));
      y += 1.6 * up * up - 10 * smooth(0.6, 1.3, s);
      pitch = -0.66 * smooth(0.08, 0.6, s);
    }
    return { y, pitch, arch };
  }

  /* seconds spent swimming in from outside the frame, and out again */
  const ENTER = 14;
  /* how far, and which way, a spot must move to be just off the edge of what the watcher sees */
  function offstage(x, z) {
    const ahead = camera
        .getWorldDirection(V3(0, 0, 0))
        .setY(0)
        .normalize(),
      right = V3(-ahead.z, 0, ahead.x),
      to = V3(x, 0, z).sub(camera.position).setY(0);
    const half = Math.max(10, to.dot(ahead)) * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect,
      across = to.dot(right);
    return right.multiplyScalar(
      (across < 0 ? -1 : 1) * Math.min(150, Math.max(0, half - Math.abs(across)) + 20),
    );
  }

  function visit(a) {
    a.t = 0;
    a.deep = sub.d >= 17.5;
    /* on whichever side the watcher is looking from */
    a.side = camera.position.z < 0 ? -1 : 1;
    a.seed = rand(0, TAU);
    if (a.name === "whale") {
      /* far enough ahead (or astern, if she lies stopped) to be abeam half-way through the visit */
      a.x = -drift() * (a.life / 2) + rand(-12, 4);
      a.z = a.side * rand(20, 27);
    } else if (a.name === "shark") {
      a.x = rand(-6, 14);
      a.z = a.side * rand(13, 17);
    } else {
      /* ahead by enough to be abeam a third of the way into the visit */
      a.x = -turtleDrift() * 14 + rand(-6, 6);
      a.z = a.side * rand(9, 13);
    }
    a.blown = 0;
    /* where it will be once it has arrived, and the way out of the frame from there */
    const due = a.name === "whale" ? drift() : a.name === "turtle" ? turtleDrift() : 0;
    a.from = offstage(a.x + due * ENTER * 0.5, a.z);
    const where = a.side < 0 ? "port" : "starboard";
    log(a.deep ? "Hydrophones: something large and alive to " + where + "." : SEEN[a.name] + where + ".");
    place(a, 0);
    a.prev.copy(a.g.position);
  }

  function place(a, dt) {
    const t = a.t;
    /* 1 out of the frame, 0 once arrived; a whale leaves by diving, the others the way they came */
    const coming = 1 - smooth(0, ENTER, t),
      going = a.name === "whale" && !a.deep ? 0 : smooth(a.life - ENTER, a.life, t);
    let x, y, z;
    if (a.name === "whale") {
      a.x += drift() * dt;
      x = a.x;
      z = a.z + Math.sin(t * 0.07 + a.seed) * 2;
      /* its back stays awash from the edge of the frame until its first breath is over, so that it is
         seen all the way in instead of popping up */
      const awash = 1 - smooth(BREATHS[0] + 3, BREATHS[0] + 7, t);
      y = a.deep ? 2 + Math.sin(t * 0.12 + a.seed) * 2 : lerp(roll(t).y, Math.max(roll(t).y, -0.9), awash);
    } else if (a.name === "shark") {
      const turn = t * 0.17 + a.seed;
      x = a.x + Math.cos(turn) * 12;
      z = a.z + Math.sin(turn) * 4 * a.side;
      y = a.deep ? Math.sin(t * 0.2 + a.seed) * 2.5 : -0.28 + Math.sin(t * 0.21 + a.seed) * 0.15;
    } else {
      a.x += turtleDrift() * dt;
      x = a.x;
      z = a.z + Math.sin(t * 0.13 + a.seed) * 1.5;
      y = a.deep ? Math.sin(t * 0.3 + a.seed) : -0.15 + Math.sin(t * 0.5 + a.seed) * 0.15;
    }
    const level = a.deep ? boat.position.y : waveHeight(x, z);
    y += level;
    x += a.from.x * (coming + going);
    z += a.from.z * (coming + going);
    if (a.deep) y = Math.min(y, -3); /* never out into the air */
    a.g.position.set(x, y, z);
  }

  /* broken water where one cuts the surface, which is what catches the eye; and the whale's blow */
  const WAKE = {
    shark: [0.3, 9],
    turtle: [0.8, 6],
  }; /* how far ahead of its middle, how often */
  function splash(x, z, lift, size) {
    tmpP.set(x, waveHeight(x, z) + 0.1, z);
    sheets.emit(tmpP, tmpV.set(rand(-0.6, 0.6), rand(0.2, lift), rand(-0.6, 0.6)), rand(0.4, 0.9), size);
  }
  function disturb(a, dt) {
    const p = a.g.position,
      yaw = a.g.rotation.y;
    if (a.name === "whale") return broach(a, dt);
    const [ahead, rate] = WAKE[a.name];
    for (let n = dt * rate + Math.random(); n >= 1; n--)
      splash(
        p.x + Math.cos(yaw) * ahead + rand(-0.7, 0.7),
        p.z - Math.sin(yaw) * ahead + rand(-0.7, 0.7),
        1.4,
        0.7,
      );
  }
  function broach(a, dt) {
    a.g.updateMatrixWorld();
    const above = (v) => v.applyMatrix4(a.g.matrixWorld),
      clear = (v) => v.y - waveHeight(v.x, v.z);
    /* water washing along its back while that is clear */
    for (let n = dt * 16 + Math.random(); n >= 1; n--) {
      const v = above(V3(rand(-3, 5), 1.4, rand(-1, 1)));
      if (clear(v) > 0) splash(v.x, v.z, 0.9, 0.7);
    }
    /* and streaming from the flukes as they lift */
    for (let n = dt * 30 + Math.random(); n >= 1; n--) {
      const v = above(V3(-7.8, -0.4, rand(-2, 2)));
      if (a.t > DIVE && clear(v) > 0.3)
        sheets.emit(v, tmpV.set(rand(-0.2, 0.2), rand(-0.5, 0.2), rand(-0.2, 0.2)), rand(0.5, 0.9), 0.55);
    }
    if (a.blown >= BREATHS.length || a.t < BREATHS[a.blown] + 1.4) return;
    a.blown++;
    const hole = above(V3(4.8, 1.1, 0));
    tmpP.set(hole.x, Math.max(hole.y, waveHeight(hole.x, hole.z)) + 0.3, hole.z);
    for (let n = 0; n < 260; n++)
      mist.emit(tmpP, tmpV.set(rand(-0.8, 0.8), rand(3, 9), rand(-0.8, 0.8)), rand(0.9, 2.4), 1.4);
  }

  function heading(a, dt, vx, vy, vz, flat) {
    const k = a.t <= dt * 1.5 ? 1 : 1 - Math.exp(-dt * 2),
      yaw = Math.atan2(-vz, vx);
    const d = (((yaw - a.g.rotation.y) % TAU) + TAU * 1.5) % TAU;
    a.g.rotation.y += (d - Math.PI) * k;
    let pitch = clamp(Math.atan2(vy, flat), -0.55, 0.55);
    if (a.name === "whale") pitch = a.deep ? Math.cos(a.t * 0.12 + a.seed) * 0.05 : roll(a.t).pitch;
    else if (a.name === "turtle") pitch = a.deep ? Math.cos(a.t * 0.3 + a.seed) * 0.15 : 0;
    a.g.rotation.z += (pitch - a.g.rotation.z) * k;
  }

  function step(dt) {
    animals.forEach((a) => {
      if (a.t === null) {
        a.next -= dt;
        if (a.next > 0) return;
        a.next = rand(a.every[0], a.every[1]);
        /* turtles keep to the shallows */
        if (a.name !== "turtle" || sub.d < 25) visit(a);
        return;
      }
      a.t += dt;
      /* if the boat has gone deep, or come up, since this visit began, let it end */
      if (a.deep !== sub.d >= 17.5) a.t = Math.max(a.t, a.life - ENTER);
      if (a.t >= a.life) {
        a.t = null;
        a.g.visible = false;
        return;
      }
      a.g.visible = true;
      place(a, dt);
      const vx = a.g.position.x - a.prev.x + speed * 0.514 * dt,
        vy = a.g.position.y - a.prev.y,
        vz = a.g.position.z - a.prev.z,
        flat = Math.hypot(vx, vz);
      if (dt > 0 && flat > 1e-4) heading(a, dt, vx, vy, vz, flat);
      a.prev.copy(a.g.position);
      if (a.name === "whale") wave(a, "y", 0.55, a.t * 1.25, a.deep ? 0 : roll(a.t).arch);
      else if (a.name === "shark") wave(a, "z", 0.2, a.t * 3.2);
      else
        a.fins.forEach((f) => {
          const beat = Math.sin(a.t * 2.4 + (f.fore ? 0 : 1.6));
          f.pivot.rotation.x = -f.s * beat * (f.fore ? 0.5 : 0.2);
          f.pivot.rotation.y = f.s * beat * 0.2;
        });
      if (!a.deep) disturb(a, dt);
    });
  }
  return { step, animals, visit };
})();
