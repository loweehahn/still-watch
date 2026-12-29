"use strict";
/* ---------- under water: bubbles, drifting specks, shafts of light, fish, jellyfish, a whale, the sea floor ---------- */
const sea3 = (function () {
  const group = new THREE.Group();
  scene.add(group);
  group.visible = false;
  const shaded = (vertex, colour, extra) =>
    new THREE.ShaderMaterial(
      Object.assign(
        {
          uniforms: U,
          side: THREE.DoubleSide,
          extensions: { derivatives: true },
          vertexShader: `uniform float uTime,uRun;uniform sampler2D uRip;varying vec3 vW,vL;
    void main(){vec3 p=position;vL=position;${vertex}
      gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
          fragmentShader:
            SKY_GLSL +
            `varying vec3 vW,vL;
    void main(){
      vec3 to=vW-cameraPosition;float dw=length(to);to/=dw;
      vec3 n=normalize(cross(dFdx(vW),dFdy(vW)));if(dot(n,to)>0.)n=-n;
      float alpha=1.;vec3 c;${colour}
      c*=sunlit(vW.y)*(.32+.75*max(n.y,0.)+.2*max(-to.y,0.));
      gl_FragColor=vec4(mix(waterGlow(to,cameraPosition.y),c,exp(-dw*uMurk)),alpha);
    }`,
        },
        extra,
      ),
    );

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
  const fishMat = shaded(
    `p.z+=sin(p.x*5.-uTime*${beat(9)}+instanceMatrix[3].y*3.)*.05*(.6-p.x);vW=(modelMatrix*instanceMatrix*vec4(p,1.)).xyz;`,
    `c=mix(vec3(.95,1.,1.),vec3(.16,.3,.36),smoothstep(-.04,.07,vL.y));`,
  );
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
  /* jellyfish: a pulsing bell with trailing threads */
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
        shaded(
          `float ph=uTime*${beat(1.7)}+instanceMatrix[3].z;
      p.xz*=1.+.16*sin(ph)*smoothstep(.5,0.,p.y);p.x+=sin(uTime*${beat(1.1)}+p.y*2.2+ph)*.12*max(-p.y,0.);
      vW=(modelMatrix*instanceMatrix*vec4(p,1.)).xyz;`,
          `if(vL.y>-.08){n=normalize(vec3(vL.x,vL.y*1.2+.05,vL.z));if(dot(n,to)>0.)n=-n;}
       c=vec3(1.05,.95,1.15);alpha=(.2+.5*pow(1.-abs(dot(n,to)),2.))*exp(-dw*uMurk*1.4);`,
          { transparent: true, depthWrite: false },
        ),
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
  /* a whale, now and then: 15 m long, tail beating up and down */
  const whale = new THREE.Mesh(
    loft(
      [
        [7.6, 0.12, 0.1, -0.2],
        [7, 0.62, 0.6, -0.2],
        [5.6, 1.05, 1.12, -0.1],
        [3.4, 1.42, 1.45, 0],
        [1, 1.5, 1.5, 0],
        [-1.6, 1.2, 1.16, 0.05],
        [-4, 0.72, 0.62, 0.14],
        [-5.8, 0.36, 0.24, 0.2],
        [-6.8, 0.2, 0.09, 0.22],
      ],
      22,
      [
        [
          [-6.5, 0.22, 0],
          [-7, 0.22, 0.9],
          [-7.9, 0.22, 2.05],
          [-7.6, 0.22, 0.9],
          [-7.3, 0.22, 0],
        ],
        [
          [-6.5, 0.22, 0],
          [-7, 0.22, -0.9],
          [-7.9, 0.22, -2.05],
          [-7.6, 0.22, -0.9],
          [-7.3, 0.22, 0],
        ],
        [
          [4.3, -0.6, 1.2],
          [3.6, -1.2, 2.4],
          [2.1, -1.8, 3.9],
          [2.3, -1.3, 2.6],
          [3.3, -0.7, 1.25],
        ],
        [
          [4.3, -0.6, -1.2],
          [3.6, -1.2, -2.4],
          [2.1, -1.8, -3.9],
          [2.3, -1.3, -2.6],
          [3.3, -0.7, -1.25],
        ],
        [
          [-2.9, 0.9, 0],
          [-3.7, 1.5, 0],
          [-4.3, 0.65, 0],
        ],
      ],
    ),
    shaded(
      `float tail=max(0.,1.5-p.x);p.y+=sin(uTime*${beat(1.15)}+p.x*.28)*tail*tail*.014;vW=(modelMatrix*vec4(p,1.)).xyz;`,
      `float g=step(vL.y,-.35)*(.55+.45*sin(vL.z*16.))*smoothstep(-1.,3.,vL.x);
       c=mix(vec3(.17,.23,.28),vec3(.62,.68,.7),smoothstep(-.1,-.8,vL.y)*.8);c*=1.-.35*g;
       n=normalize(vec3(n.x,n.y+.25,n.z));`,
    ),
  );
  whale.frustumCulled = false;
  whale.visible = false;
  group.add(whale);
  let nextWhale = 25,
    whaleRun = null;

  /* shafts of sunlight hanging from the surface */
  const rayMat = new THREE.ShaderMaterial({
    uniforms: U,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `uniform vec3 uSunDir;varying vec2 vUv;varying vec3 vW;varying float vS;
    void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vec2 lean=uSunDir.xz/1.333;
      w.xz-=lean/sqrt(max(1.-dot(lean,lean),.2))*-w.y*.8;vS=modelMatrix[3].x*.13+modelMatrix[3].z*.37;vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:
      SKY_GLSL +
      `varying vec2 vUv;varying vec3 vW;varying float vS;
    void main(){
      float s=texture2D(uRip,vec2(vUv.x*.22+vS,uTime*.012+vS)).b*texture2D(uRip,vec2(vUv.x*.5-vS,uTime*.02)).b;
      float a=smoothstep(.2,.55,s)*pow(sin(vUv.x*3.1416),2.)*smoothstep(0.,.6,vUv.y)*smoothstep(1.,.82,vUv.y);
      float dw=length(vW-cameraPosition);
      a*=smoothstep(12.,40.,dw)*exp(-dw*uMurk*.8)*(1.-uOver*.85)*smoothstep(.02,.3,uSunDir.y);
      gl_FragColor=vec4(vec3(.5,.95,1.)*sunlit(vW.y)*a*.22,1.);}`,
  });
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
  const onBed = (mat) => {
    mat.fragmentShader = mat.fragmentShader
      .replace("varying vec3 vW,vL;", "uniform float uRun,uSink;varying vec3 vW,vL;")
      .replace("exp(-dw*uMurk)),alpha)", "exp(-dw*uMurk*.75)),alpha)")
      .replace(
        "gl_FragColor=",
        "c=mix(c,vec3(dot(c,vec3(.25,.55,.45)))*vec3(.82,1.,1.08),.62);\n      gl_FragColor=",
      );
    return mat;
  };
  const floorMesh = new THREE.Mesh(
    (() => {
      const g = new THREE.PlaneGeometry(640, 640, 200, 200);
      g.rotateX(-Math.PI / 2);
      return g;
    })(),
    onBed(
      shaded(
        `p.y=floorH(p.x+uRun,p.z);vW=p;`,
        `float X=vW.x+uRun;
       float grain=texture2D(uRip,vec2(X,vW.z)/32.).b, rocky=smoothstep(.46,.64,texture2D(uRip,vec2(X,vW.z)/128.).b);
       float ripple=.5+.5*sin(${K * 330}*X+vW.z*.7+grain*3.+2.*sin(vW.z*.11));
       c=mix(vec3(.8,.73,.56)*(.91+.16*ripple),vec3(.5,.5,.44),rocky*.7)*(.86+.28*grain);
       float shadow=exp(-(vW.x*vW.x/1500.+vW.z*vW.z/80.))*clamp(1.-(uSink-6.25-vW.y)/45.,0.,1.);   /* her own shadow */
       c*=2.7*(1.-.6*shadow);`,
      ),
    ),
  );
  floorMesh.material.vertexShader = floorMesh.material.vertexShader.replace(
    "void main(){",
    `float floorH(float X,float z){const float K=${K};return -148.5+3.*sin(K*5.*X+2.*sin(z*.017))*sin(z*.041+1.3)+1.7*sin(K*15.*X+z*.071)+.8*sin(K*33.*X-z*.17);}
    void main(){`,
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
    [boulder, "vec3(.5,.52,.48)", 170, 0.8, 5.5, 0.1],
    [sponge, "vec3(1.35,1.3,1.)", 150, 0.8, 2.6, 0],
    [fan, "vec3(1.1,.62,.66)", 120, 1, 2.8, 0],
  ].map(([geo, col, n, lo, hi, lift]) => {
    const m = new THREE.InstancedMesh(
      geo,
      onBed(shaded(`vW=(modelMatrix*instanceMatrix*vec4(p,1.)).xyz;`, `c=${col}*2.3;`)),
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
    const g = new THREE.BufferGeometry(),
      a = new Float32Array(n * 3).fill(-9999);
    g.setAttribute("position", new THREE.BufferAttribute(a, 3));
    const m = new THREE.PointsMaterial({
      map: soft,
      color,
      size,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    const p = new THREE.Points(g, m);
    p.frustumCulled = false;
    p.renderOrder = 5;
    group.add(p);
    return { a, g, m };
  }
  const SN = 1100,
    BOX = 56,
    snow = dots(SN, 0.11, 0xffffff, 0.55),
    flakes = Array.from({ length: SN }, () => V3(rand(0, BOX), rand(0, BOX), rand(0, BOX)));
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
      bub.g.attributes.position.needsUpdate = true;
      flakes.forEach((f, i) => {
        f.x += flow * dt + Math.sin(T * 0.3 + i) * dt * 0.05;
        f.y -= dt * 0.05;
        snow.a[i * 3] = wrap(f.x, c.x, BOX / 2);
        snow.a[i * 3 + 1] = Math.min(wrap(f.y, c.y, BOX / 2), -0.5);
        snow.a[i * 3 + 2] = wrap(f.z, c.z, BOX / 2);
      });
      snow.g.attributes.position.needsUpdate = true;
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

      nextWhale -= dt;
      if (nextWhale < 0 && !whaleRun && home < -12) {
        const side = Math.random() < 0.5 ? -1 : 1;
        whaleRun = { x: -85, z: side * rand(20, 27), y: rand(-5, 4) };
        log("Whale passing on the " + (side < 0 ? "port" : "starboard") + " side. Nobody speaks.");
      }
      whale.visible = !!whaleRun;
      if (whaleRun) {
        whaleRun.x += dt * 3.1;
        whale.position.set(
          whaleRun.x,
          Math.min(-4, home + whaleRun.y + Math.sin(T * 0.13) * 2),
          whaleRun.z + Math.sin(T * 0.09) * 3,
        );
        whale.rotation.z = Math.cos(T * 0.13) * 0.06;
        if (whaleRun.x > 95) {
          whaleRun = null;
          nextWhale = rand(80, 170);
        }
      }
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
     0.56 m2 of blade each, hubs 1.71 m off the centreline, turning outboard when going ahead.
     The blade outline and thickness, the hub and the shaft supports are my own. */
  const RS = 1.075,
    R0 = 0.23,
    PITCH = 2.13,
    SX = -32.7,
    SY = -3.35,
    SZ = 1.71;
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
    taper(V3(SX + 0.3, SY, s * SZ), V3(-28.4, -3.16, s * 1.38), 0.1, 0.1, M.screw); /* shaft */
    taper(
      V3(-29.6, -3.21, s * 1.45),
      V3(-26.4, -3.07, s * 1.2),
      0.11,
      0.36,
      M.fin,
    ); /* bossing where it leaves the hull */
    taper(
      V3(-32.2, -3.34, s * 1.67),
      V3(-31.6, -3.31, s * 1.62),
      0.16,
      0.17,
      M.fin,
    ); /* bearing, on two struts */
    bar(V3(-31.9, -3.32, s * 1.65), V3(-31.5, -2.05, s * 0.7), 0.065, M.fin);
    bar(V3(-31.9, -3.33, s * 1.65), V3(-31.4, -2.95, s * 0.25), 0.065, M.fin);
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
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aSeed", new THREE.Float32BufferAttribute(seed, 4));
    g.setAttribute("aMeta", new THREE.Float32BufferAttribute(meta, 3));
    const u = {
      uSpin: { value: 0 },
      uOmega: { value: 0 },
      uWake: { value: 0 },
      uK: { value: 0 },
      uClock: { value: 0 },
      uPx: { value: 800 },
      uCol: { value: C(0xffffff) },
      uMurk: U.uMurk,
    };
    const m = new THREE.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute vec4 aSeed;attribute vec3 aMeta;
        uniform float uSpin,uOmega,uWake,uK,uClock,uPx,uMurk;varying float vA;
        void main(){
          float side=aMeta.x, blade=aMeta.y, kind=aMeta.z;
          float last=mix(.7,2.2,uK);                              /* how long a trail stays */
          float age=fract(aSeed.x+uClock/2.2)*2.2;
          vec3 jit=(vec3(aSeed.y,aSeed.z,aSeed.w)-.5);
          float r, turn, x, lift=0., size, a;
          if(kind<.5){                                             /* tip corkscrews */
            r=${RS.toFixed(3)}*(.99-.2*smoothstep(0.,.9,age));
            turn=side*(uSpin-uOmega*age-.1)+blade*${(TAU / 3).toFixed(5)};
            x=${(SX - 0.16).toFixed(2)}-uWake*age; lift=.12*age*age;
            size=(.045+.075*age)*(.6+.8*aSeed.w); a=.55*(1.-smoothstep(last*.3,last,age));
            jit*=.035+.16*age+.2*age*age;
          }else if(kind<1.5){                                      /* off the hub, at Full */
            r=.04+.12*age*aSeed.y; turn=side*(uSpin-uOmega*age)*.5+aSeed.z*6.283;
            x=${(SX - 0.66).toFixed(2)}-uWake*age;
            size=.06+.07*age; a=.7*smoothstep(.65,.95,uK)*(1.-smoothstep(.3,last*.6,age));
            jit*=.04+.12*age;
          }else if(kind<2.5){                                      /* loose wake */
            r=sqrt(aSeed.y)*(.9+.35*age); turn=aSeed.z*6.283+side*(uSpin-uOmega*age)*.25;
            x=${(SX - 0.5).toFixed(2)}-uWake*age*(.8+.3*aSeed.w); lift=.3*age*age;
            size=.04+.05*age; a=.3*smoothstep(.12,.5,age)*(1.-smoothstep(last*.4,last,age));
            jit*=.3+.5*age;
          }else{                                                   /* froth riding on the blades */
            r=mix(.62,1.05,sqrt(aSeed.y));
            turn=side*(uSpin-.1+.12-aSeed.z*.55)+blade*${(TAU / 3).toFixed(5)};
            x=${SX.toFixed(2)}+(aSeed.w-.5)*.22-.1;
            size=.05; a=.6*smoothstep(.45,.9,uK)*(.4+.6*fract(aSeed.x*7.+uClock*9.));
            jit*=.05;
          }
          vec3 p=vec3(x,${SY.toFixed(2)}+r*cos(turn)+lift,side*${SZ.toFixed(2)}+r*sin(turn))+jit;
          vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
          gl_PointSize=min(uPx*.016,size*uPx/max(1.,-mv.z));
          vA=a*smoothstep(0.,.25,uK)*smoothstep(1.5,8.,-mv.z)*exp(-length(mv.xyz)*uMurk*.8);
        }`,
      fragmentShader: `uniform vec3 uCol;varying float vA;
        void main(){
          float d=length(gl_PointCoord-.5)*2.;if(d>1.||vA<.004)discard;
          float rim=smoothstep(.35,.75,d)*(1.-smoothstep(.75,1.,d));
          gl_FragColor=vec4(uCol,vA*((1.-d*d)*.6+rim*.55));
        }`,
    });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    pts.renderOrder = 5;
    pts.visible = false;
    pts.userData.live = true;
    boat.add(pts);
    const size = new THREE.Vector2();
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
        u.uPx.value = (renderer.getDrawingBufferSize(size).y * 0.5) / Math.tan((camera.fov * Math.PI) / 360);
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
    const g = live(27.2, deckY(27.2) - 0.45, 0);
    const f = add(
      new THREE.BoxGeometry(1.25, 0.13, 2.1),
      M.fin,
      0,
      0,
      s * (sideZ(27.2, deckY(27.2) - 0.45) + 0.95),
      g,
    );
    return { g, f, s };
  });
  const dome = add(new THREE.SphereGeometry(1, 20, 14), M.fin, 31.2, keelY(31.2) - 0.05, 0);
  dome.scale.set(1.5, 0.62, 0.85); /* listening gear under the bow */
  return { screws, planes, cav };
})();
