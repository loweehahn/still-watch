"use strict";
/* ---------- long swell (tile of 1024 m so the voyage never loses precision) ---------- */
const TILE = 1024;
/* Three swells running together. These are the gentle ones used by the set weathers; in live weather they are
   rebuilt from the forecast's swell height, period and direction. n and m are whole waves across the tile. */
const SWELL_BASE = [
  [9, 4, 0.3],
  [14, -3, 0.17],
  [11, 15, 0.08],
]; /* about a metre from trough to crest */
function fitWave(w) {
  w.kx = (TAU * w.n) / TILE;
  w.kz = (TAU * w.m) / TILE;
  w.w = Math.sqrt(9.8 * Math.hypot(w.kx, w.kz));
}
const WAVES = SWELL_BASE.map(([n, m, a]) => {
  const w = { n, m, a, ph: 0 };
  fitWave(w);
  return w;
});
/* Where the forecast has no sea data (inland, or too sheltered for it), a height in metres made up from the
   live wind (0 to 1) and rain (0 to 1). Real swell comes from distant storms: this is for the look of it. */
const swellGuess = (wind, rain) => 0.35 + 1.6 * wind + 0.5 * rain;
/* snow stirs the estimate as the light rain it was once counted as */
const precipitation = () => Math.max(LIVE.rain, LIVE.snow * 0.45);
/* the Sea reading: in live weather it follows the swell alone (forecast, or the estimate). The set
   weathers have no swell of their own, so there it follows the wind sea. */
function seaWord(sea) {
  const live = state.weather === "Live" && LIVE.swell;
  const swell = live
    ? live.height
    : state.weather === "Live" && LIVE.swell === null
      ? swellGuess(LIVE.wind, precipitation())
      : null;
  const value = swell === null ? sea : swell;
  const marks = swell === null ? [0.45, 0.95, 1.6] : [0.7, 1.2, 1.8]; /* the swell marks are metres */
  return ["Smooth", "Slight", "Moderate", "Rough"][marks.filter((m) => value >= m).length];
}
/* what the three swells should be now. from: the compass bearing the swell comes from */
function swellWanted() {
  const live = state.weather === "Live" && LIVE.swell;
  return SWELL_BASE.map(([n, m, a], i) => {
    if (!live) {
      const guess = state.weather === "Live" && LIVE.swell === null;
      return [n, m, guess ? a * swellGuess(LIVE.wind, precipitation()) : a];
    }
    const rel = ((live.from - course + [0, -12, 14][i]) * Math.PI) / 180,
      period = clamp(live.period, 5, 18) * [1, 0.87, 1.15][i],
      long = 1.56 * period * period /* deep water wavelength */,
      waves = TILE / long;
    return [
      Math.round(-Math.cos(rel) * waves),
      Math.round(-Math.sin(rel) * waves),
      Math.min(a * clamp(live.height, 0.1, 4), 0.02 * long) /* never steeper than a real swell */,
    ];
  });
}
const waveUniform = WAVES.map(() => new THREE.Vector4());
function stepWaves(dt = 0) {
  const want = swellWanted();
  WAVES.forEach((w, i) => {
    /* a swell that changes its length or direction dies away first, then builds again, so nothing jumps */
    const [n, m, a] = want[i],
      turning = n !== w.n || m !== w.m,
      aim = turning ? 0 : a;
    w.a += clamp(aim - w.a, -0.12 * dt, 0.12 * dt);
    if (turning && w.a < 0.002) {
      w.n = n;
      w.m = m;
      fitWave(w);
    }
    w.ph = (w.w * seaT - w.kx * (seaRun % TILE)) % TAU;
    waveUniform[i].set(w.kx, w.kz, w.a, w.ph);
  });
}

/* ---- sea simulation: wind waves from a directional spectrum, rebuilt by inverse FFT ---- */
function makeFFT(N) {
  const bits = Math.log2(N),
    rev = new Uint16Array(N),
    co = new Float32Array(N / 2),
    si = new Float32Array(N / 2);
  for (let i = 0; i < N; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }
  for (let i = 0; i < N / 2; i++) {
    co[i] = Math.cos((TAU * i) / N);
    si[i] = Math.sin((TAU * i) / N);
  }
  const lr = new Float32Array(N),
    li = new Float32Array(N);
  function line(re, im, off, stride) {
    for (let i = 0; i < N; i++) {
      const a = off + rev[i] * stride;
      lr[i] = re[a];
      li[i] = im[a];
    }
    for (let len = 2; len <= N; len <<= 1) {
      const half = len >> 1,
        step = N / len;
      for (let s = 0; s < N; s += len)
        for (let k = 0; k < half; k++) {
          const a = s + k,
            b = a + half,
            wr = co[k * step],
            wi = si[k * step];
          const tr = lr[b] * wr - li[b] * wi,
            ti = lr[b] * wi + li[b] * wr;
          lr[b] = lr[a] - tr;
          li[b] = li[a] - ti;
          lr[a] += tr;
          li[a] += ti;
        }
    }
    for (let i = 0; i < N; i++) {
      const a = off + i * stride;
      re[a] = lr[i];
      im[a] = li[i];
    }
  }
  return (re, im) => {
    for (let y = 0; y < N; y++) line(re, im, y * N, 1);
    for (let x = 0; x < N; x++) line(re, im, x, N);
  };
}
/* one tile of sea, L metres across. o: wind speed, shortest and longest detail, choppiness */
function makeCascade(N, L, o) {
  const n = N * N,
    fft = makeFFT(N),
    arr = () => new Float32Array(n);
  const h0r = arr(),
    h0i = arr(),
    KX = arr(),
    KZ = arr(),
    K = arr(),
    W = arr(),
    hr = arr(),
    hi = arr();
  const P = [
    [arr(), arr()],
    [arr(), arr()],
    [arr(), arr()],
    [arr(), arr()],
  ];
  const foam = arr(),
    height = arr();
  const disp = new Uint8ClampedArray(n * 4),
    nrm = new Uint8ClampedArray(n * 4);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random());
  const Lw = (o.wind * o.wind) / 9.8,
    wdx = -0.83,
    wdz = 0.56;
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const c = j * N + i,
        kx = (TAU * (i < N / 2 ? i : i - N)) / L,
        kz = (TAU * (j < N / 2 ? j : j - N)) / L,
        k = Math.hypot(kx, kz);
      KX[c] = kx;
      KZ[c] = kz;
      K[c] = k;
      W[c] = Math.sqrt(9.8 * k);
      if (!k || i === N / 2 || j === N / 2) continue;
      const d = (kx * wdx + kz * wdz) / k,
        spread = 0.04 + d * d * (d < 0 ? 0.1 : 1);
      let ph =
        (Math.exp(-1 / (k * Lw * k * Lw)) / (k * k * k * k)) * spread * Math.exp(-k * k * o.small * o.small);
      if (o.highpass) {
        const t = clamp((k - o.highpass) / o.highpass, 0, 1);
        ph *= t * t * (3 - 2 * t);
      }
      const a = Math.sqrt(ph / 2);
      h0r[c] = gauss() * a;
      h0i[c] = gauss() * a;
    }
  function spectrum(t) {
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const c = j * N + i,
          m = ((N - j) % N) * N + ((N - i) % N),
          cs = Math.cos(W[c] * t),
          sn = Math.sin(W[c] * t);
        hr[c] = (h0r[c] + h0r[m]) * cs + (h0i[c] + h0i[m]) * sn;
        hi[c] = (h0i[c] - h0i[m]) * cs + (h0r[m] - h0r[c]) * sn;
      }
  }
  /* wavenumber factors, worked out once */
  const xx = arr(),
    zz = arr(),
    xz2 = arr(),
    ux = arr(),
    uz = arr();
  for (let c = 0; c < n; c++) {
    const k = K[c] || 1;
    xx[c] = (-KX[c] * KX[c]) / k;
    zz[c] = (-KZ[c] * KZ[c]) / k;
    xz2[c] = (-KX[c] * KZ[c]) / k;
    ux[c] = KX[c] / k;
    uz[c] = KZ[c] / k;
  }
  function step(t, amp, dt, foamAt) {
    spectrum(t);
    /* each transform carries two real fields: the second rides in the imaginary part */
    const [p0, p1, p2, p3] = P;
    for (let c = 0; c < n; c++) {
      const r = hr[c],
        i = hi[c];
      p0[0][c] = -KX[c] * i - KZ[c] * r;
      p0[1][c] = KX[c] * r - KZ[c] * i; /* slopes */
      p1[0][c] = xx[c] * r - zz[c] * i;
      p1[1][c] = xx[c] * i + zz[c] * r; /* squeeze */
    }
    fft(p0[0], p0[1]);
    fft(p1[0], p1[1]);
    if (o.displace) {
      for (let c = 0; c < n; c++) {
        const r = hr[c],
          i = hi[c];
        p2[0][c] = r - xz2[c] * i;
        p2[1][c] = i + xz2[c] * r; /* height, shear */
        p3[0][c] = -ux[c] * i - uz[c] * r;
        p3[1][c] = ux[c] * r - uz[c] * i; /* sideways */
      }
      fft(p2[0], p2[1]);
      fft(p3[0], p3[1]);
    }
    const lam = o.chop * amp,
      fade = Math.exp(-dt / o.foamLife);
    for (let c = 0; c < n; c++) {
      const xz = o.displace ? P[2][1][c] * lam : 0;
      const J = (1 + P[1][0][c] * lam) * (1 + P[1][1][c] * lam) - xz * xz;
      const born = clamp((foamAt - J) * 2.6, 0, 1);
      foam[c] = Math.max(foam[c] * fade, born);
      const q = c * 4;
      nrm[q] = 128 + (P[0][0][c] * amp * 127) / 1.5;
      nrm[q + 1] = 128 + (P[0][1][c] * amp * 127) / 1.5;
      nrm[q + 2] = foam[c] * 255;
      nrm[q + 3] = 255;
      if (o.displace) {
        height[c] = P[2][0][c] * amp;
        disp[q] = 128 + (height[c] * 127) / 4;
        disp[q + 1] = 128 + (P[3][0][c] * lam * 127) / 4;
        disp[q + 2] = 128 + (P[3][1][c] * lam * 127) / 4;
        disp[q + 3] = 255;
      }
    }
  }
  /* scale the random spectrum so that amp = 1 means exactly the wanted roughness */
  step(0, 1, 0, -9);
  let sum = 0;
  for (let c = 0; c < n; c++)
    sum += o.displace ? height[c] * height[c] : P[0][0][c] * P[0][0][c] + P[0][1][c] * P[0][1][c];
  const gain = o.rms / Math.sqrt(sum / n);
  for (let c = 0; c < n; c++) {
    h0r[c] *= gain;
    h0i[c] *= gain;
  }
  foam.fill(0); /* the unscaled trial run would otherwise leave foam everywhere */
  return { N, L, step, disp, nrm, height, foam };
}
/* ---- end of sea simulation ---- */

const seaA = makeCascade(128, 256, {
  wind: 8.5,
  small: 0.6,
  chop: 1.25,
  rms: 0.27,
  displace: true,
  foamLife: 3.5,
});
const seaB = makeCascade(64, 32, {
  wind: 5,
  small: 0.07,
  highpass: TAU / 9,
  chop: 1.1,
  rms: 0.19,
  displace: false,
  foamLife: 1.2,
});
function dataTex(data, N) {
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
const texDisp = dataTex(seaA.disp, 128),
  texNrmA = dataTex(seaA.nrm, 128),
  texNrmB = dataTex(seaB.nrm, 64);
/* the two tiles take turns, so each is rebuilt every other frame */
let seaTurn = 0,
  waitA = 0,
  waitB = 0;
function stepSea(dt) {
  waitA += dt;
  waitB += dt;
  seaTurn ^= 1;
  /* whitecaps only break once the sea gets up */
  if (seaTurn || !dt) {
    seaA.step(seaT, wx.sea, waitA, lerp(-0.2, 0.76, smooth(0.75, 1.9, wx.sea)));
    waitA = 0;
    texDisp.needsUpdate = texNrmA.needsUpdate = true;
  }
  if (!seaTurn || !dt) {
    seaB.step(seaT, 0.25 + wx.wind * 1.05 + wx.rain * 0.25, waitB, lerp(-0.4, 0.22, smooth(0.8, 2, wx.sea)));
    waitB = 0;
    texNrmB.needsUpdate = true;
  }
}
const breaker = { x: 999, amp: 0, peak: 0, seed: 0, wait: 3, told: -99 };
function breakH(x, z) {
  /* must match breakH in the shaders */
  if (breaker.amp < 0.001) return 0;
  const c =
    breaker.x -
    0.004 * z * z +
    1.6 * Math.sin(z * 0.23 + breaker.seed) +
    0.7 * Math.sin(z * 0.61 + breaker.seed * 2);
  const d = x - c,
    w = d < 0 ? 3.4 : 9;
  return (
    breaker.amp *
    (0.8 + 0.2 * Math.sin(z * 0.17 + breaker.seed * 3)) *
    Math.exp((-d * d) / (w * w)) *
    Math.exp((-z * z) / 2500)
  );
}
function waveHeight(x, z) {
  let h = 0;
  for (const w of WAVES) {
    const s = Math.sin(w.kx * x + w.kz * z - w.ph) * 0.5 + 0.5;
    h += w.a * (2 * Math.pow(s, 1.4) - 0.83);
  }
  const N = seaA.N,
    u = ((x + (seaRun % TILE)) / seaA.L) * N,
    v = (z / seaA.L) * N,
    i = Math.floor(u),
    j = Math.floor(v),
    a = u - i,
    b = v - j;
  const at = (p, q) => seaA.height[(((q % N) + N) % N) * N + (((p % N) + N) % N)];
  return (
    h * wx.sea +
    lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), b) +
    breakH(x, z)
  );
}

/* lacy foam: the walls between random bubbles, tileable */
function foamTexture() {
  const N = 512,
    d = new Uint8ClampedArray(N * N * 4);
  const cells = (G) => {
    const pts = Array.from({ length: G * G }, () => [Math.random(), Math.random()]);
    return (x, y) => {
      const u = (x / N) * G,
        v = (y / N) * G,
        i = Math.floor(u),
        j = Math.floor(v);
      let a = 9,
        b = 9;
      for (let q = -1; q <= 1; q++)
        for (let p = -1; p <= 1; p++) {
          const pt = pts[((j + q + G) % G) * G + ((i + p + G) % G)],
            dd = Math.hypot(i + p + pt[0] - u, j + q + pt[1] - v);
          if (dd < a) {
            b = a;
            a = dd;
          } else if (dd < b) b = dd;
        }
      return [a, b - a];
    };
  };
  const big = cells(11),
    mid = cells(29),
    fine = cells(83);
  const value = (G) => {
    const g = Array.from({ length: G * G }, Math.random);
    return (x, y) => {
      const u = (x / N) * G,
        v = (y / N) * G,
        i = Math.floor(u),
        j = Math.floor(v),
        a = smooth(0, 1, u - i),
        b = smooth(0, 1, v - j);
      const at = (p, q) => g[(q % G) * G + (p % G)];
      return lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), b);
    };
  };
  const n1 = value(6),
    n2 = value(17),
    n3 = value(47);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      /* bend the lookup so the bubbles are not tidy polygons */
      const wxp = x + (n3(x, y) - 0.5) * 26 + N,
        wyp = y + (n3((x + 211) % N, (y + 97) % N) - 0.5) * 26 + N;
      const X = wxp % N,
        Y = wyp % N;
      const lace = Math.max(1 - big(X, Y)[1] * 3.2, (1 - mid(X, Y)[1] * 3) * 0.85, 0);
      const noise = n1(x, y) * 0.5 + n2(x, y) * 0.32 + n3(x, y) * 0.18;
      const i = (y * N + x) * 4;
      d[i] = clamp(lace * 0.8 + (noise - 0.5) * 0.7 + 0.1, 0, 1) * 255;
      d[i + 1] = noise * 255;
      d[i + 2] = (1 - fine(X, Y)[0]) * 255;
      d[i + 3] = 255;
    }
  return dataTex(d, N);
}
const texFoam = foamTexture();
