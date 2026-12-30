"use strict";
/* ---------- whales, sharks and turtles: our own models, each calling now and then ----------
   Every visit rises out of the dim water, passes by and goes back into it, so nothing pops in or out. Near the
   surface they break it (a whale blows, a shark shows its fin, a turtle pokes its head up); with the boat deep
   they swim about at her depth. */
const sealife = (function () {
  const skin = mat(0xffffff, {
    vertexColors: true,
    side: THREE.DoubleSide,
    rough: 0.42,
    metal: 0.05,
    wear: 0,
  });

  /* smooth value noise, for blotched and mottled skin */
  const hash = (x, y, z) => {
      const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
      return s - Math.floor(s);
    },
    fade = (t) => t * t * (3 - 2 * t);
  function noise(x, y, z) {
    const i = Math.floor(x),
      j = Math.floor(y),
      k = Math.floor(z),
      u = fade(x - i),
      v = fade(y - j),
      w = fade(z - k);
    const edge = (b, c) => lerp(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u),
      face = (c) => lerp(edge(0, c), edge(1, c), v);
    return lerp(face(0), face(1), w);
  }
  /* distance to the border between two patches of a scaly skin */
  function seams(x, y, z, size) {
    const px = x / size,
      py = y / size,
      pz = z / size;
    let near = 9,
      next = 9;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++) {
          const a = Math.floor(px) + i,
            b = Math.floor(py) + j,
            c = Math.floor(pz) + k,
            d = Math.hypot(a + hash(a, b, c) - px, b + hash(b, c, a) - py, c + hash(c, a, b) - pz);
          if (d < near) [near, next] = [d, near];
          else if (d < next) next = d;
        }
    return next - near;
  }
  const tone = (a, b, k) => a.clone().lerp(b, clamp(k, 0, 1));
  const band = (d, wide) => 1 - smooth(wide * 0.4, wide, Math.abs(d));

  /* a smooth skin, built from points that neighbouring faces share */
  function sculpt() {
    const pos = [],
      col = [],
      idx = [];
    const point = (p, c) => {
      pos.push(p[0], p[1], p[2]);
      col.push(c.r, c.g, c.b);
      return pos.length / 3 - 1;
    };
    /* joins rings of points into a tube */
    const skinOver = (rings) => {
      for (let i = 0; i < rings.length - 1; i++)
        for (let j = 0, n = rings[i].length; j < n; j++) {
          const a = rings[i][j],
            b = rings[i][(j + 1) % n],
            c = rings[i + 1][j],
            d = rings[i + 1][(j + 1) % n];
          idx.push(a, b, c, b, d, c);
        }
    };
    /* rows of [x, top, bottom, half width]; dress() may move each point and picks its colour */
    const loft = (rows, stations, around, dress) => {
      const up = rows.slice().sort((a, b) => a[0] - b[0]),
        [top, bottom, wide] = [1, 2, 3].map((k) => curve(up.map((row) => [row[0], row[k]]))),
        from = up[0][0],
        to = up[up.length - 1][0];
      skinOver(
        Array.from({ length: stations + 1 }, (_, i) => {
          const x = lerp(from, to, i / stations),
            mid = (top(x) + bottom(x)) / 2,
            high = (top(x) - bottom(x)) / 2;
          return Array.from({ length: around }, (_, j) => {
            const a = (j / around) * TAU,
              p = [x, mid + high * Math.cos(a), wide(x) * Math.sin(a)];
            const colour = dress(p, Math.cos(a), Math.sin(a));
            return point(p, colour);
          });
        }),
      );
    };
    /* a fin with thickness: lead and trail are [along the span 0 to 1, x] */
    const fin = ({ lead, trail, span, thick, place, colour }) => {
      const le = curve(lead),
        te = curve(trail),
        S = 48,
        K = 16;
      skinOver(
        Array.from({ length: S + 1 }, (_, i) => {
          const s = i / S,
            half = thick * (1 - 0.8 * s) * (i === S ? 0.1 : 1);
          return Array.from({ length: K * 2 }, (_, j) => {
            const top = j <= K,
              c = Math.pow((top ? j : K * 2 - j) / K, 1.4),
              x = lerp(le(s), te(s), c),
              h = half * 2.6 * Math.sqrt(c) * (1 - c) * (top ? 1 : -1);
            const p = place(x, s * span, h);
            return point(p, colour(s, c, top, p));
          });
        }),
      );
    };
    /* a small dome: an eye, a barnacle */
    const bead = (at, r, colour) => {
      skinOver(
        Array.from({ length: 7 }, (_, i) => {
          const a = (i / 6) * Math.PI;
          return Array.from({ length: 10 }, (_, j) => {
            const b = (j / 10) * TAU;
            return point(
              [
                at[0] + r * Math.sin(a) * Math.cos(b),
                at[1] + r * Math.sin(a) * Math.sin(b),
                at[2] + r * Math.cos(a),
              ],
              colour,
            );
          });
        }),
      );
    };
    return { point, skinOver, loft, fin, bead, done: () => tinted(pos, col, idx) };
  }

  function body(geo, parent) {
    const o = add(geo, skin, 0, 0, 0, parent);
    o.frustumCulled = false;
    return o;
  }

  /* a long-flippered whale: knobbed head, pleated throat, small hooked back fin and broad flukes */
  function whale() {
    const g = new THREE.Group(),
      m = sculpt(),
      back = C(0x3d4c57),
      dark = C(0x222c34),
      pale = C(0xc4cbc8),
      scar = C(0x8c979b),
      black = C(0x06090c);
    const rows = [
      [7, 0.04, -0.2, 0.05],
      [6.8, 0.2, -0.52, 0.46],
      [6.2, 0.44, -0.88, 0.8],
      [5.3, 0.74, -1.22, 1.08],
      [4.7, 0.98, -1.38, 1.22],
      [4.1, 1.0, -1.48, 1.32],
      [2.5, 1.34, -1.65, 1.5],
      [0.5, 1.55, -1.55, 1.45],
      [-1.5, 1.42, -1.15, 1.14],
      [-3, 1.12, -0.7, 0.74],
      [-4.5, 0.82, -0.3, 0.42],
      [-5.8, 0.56, -0.06, 0.2],
      [-6.6, 0.43, 0.06, 0.15],
      [-7.3, 0.3, 0.14, 0.05],
    ];
    const knobs = [];
    for (let i = 0; i < 26; i++) {
      const x = 4.9 + (i % 13) * 0.15 + hash(i, 1, 2) * 0.1,
        side = i < 13 ? -1 : 1;
      knobs.push([x, side * (0.18 + hash(i, 3, 4) * 0.55 * clamp((6.6 - x) / 1.4, 0.25, 1))]);
    }
    m.loft(rows, 220, 110, (p, up, out) => {
      const [x, y, z] = p;
      const patchy = noise(x * 1.3, y * 1.3, z * 1.3) - 0.5,
        fine = noise(x * 3, y * 3, z * 3) - 0.5;
      let c = tone(back, dark, up * 0.8 + patchy);
      /* the pale throat and belly, with a ragged edge, pleated from chin to navel */
      const under = smooth(-0.55, -0.3, -up + patchy * 0.5 - 1);
      const belly = smooth(0.3, 0.7, -up + patchy * 0.7 + (x > 1 ? 0.12 : -0.25));
      c = tone(c, pale, Math.max(under, belly));
      const pleat = belly * smooth(-0.6, 0.6, x) * (1 - smooth(5.8, 6.7, x));
      if (pleat > 0) {
        const groove = Math.pow(Math.abs(Math.sin(Math.atan2(out, -up) * 17)), 0.35);
        c = tone(c, dark, (1 - groove) * pleat * 0.85);
        p[1] += (1 - groove) * pleat * 0.07;
      }
      /* the long line of the mouth, bowing down towards the eye */
      if (x > 3.7) {
        const jaw = -0.28 - 0.5 * Math.pow(clamp((6.9 - x) / 3.1, 0, 1), 1.5);
        const lip = band(y - jaw, 0.11);
        c = tone(c, black, lip * 0.85);
        p[2] *= 1 - lip * 0.07;
        c = tone(c, pale, (y < jaw - 0.08 ? 0.25 : 0) * (1 - lip));
      }
      /* knobs on the head, and the guard in front of the blowhole */
      if (x > 4.6 && up > 0.2)
        knobs.forEach(([kx, kz]) => {
          const d = Math.hypot(x - kx, z - kz);
          if (d < 0.1) p[1] += 0.06 * Math.sqrt(1 - (d / 0.1) ** 2);
        });
      p[1] += 0.14 * Math.max(0, up) ** 4 * band(x - 4.85, 0.45);
      /* old scars and speckles */
      c = tone(c, scar, smooth(0.72, 0.92, noise(x * 0.9, y * 3.5, z * 3.5)) * 0.4);
      return tone(c, black, -fine * 0.3);
    });
    /* blowholes */
    [-1, 1].forEach((s) => m.bead([4.55, 1.075, s * 0.09], 0.07, black));
    [-1, 1].forEach((s) => {
      m.bead([3.62, -0.6, s * 1.355], 0.13, tone(dark, black, 0.4));
      m.bead([3.63, -0.6, s * 1.45], 0.062, black);
      /* the very long flippers, knobbed along the front edge */
      m.fin({
        lead: [
          [0, 3.0],
          [0.1, 2.72],
          [0.2, 2.62],
          [0.3, 2.3],
          [0.4, 2.15],
          [0.5, 1.78],
          [0.6, 1.58],
          [0.7, 1.16],
          [0.8, 0.9],
          [0.9, 0.35],
          [1, -0.38],
        ],
        trail: [
          [0, 1.45],
          [0.3, 1.05],
          [0.7, 0.3],
          [1, -0.42],
        ],
        span: 4.1,
        thick: 0.17,
        place: (x, o, h) => [x, -0.72 - o * 0.33 + h - (o * o) / 90, s * (1.18 + o * 0.86)],
        colour: (t, c, top, p) => {
          const n = noise(p[0] * 2.5, p[1] * 2.5, p[2] * 2.5) - 0.5;
          if (!top) return tone(pale, scar, n * 1.2);
          return tone(tone(back, dark, t), pale, smooth(0.45, 0.95, t + n * 0.8) + band(c, 0.12));
        },
      });
      /* half a fluke each: swept back, notched in the middle and ragged behind */
      m.fin({
        lead: [
          [0, -6.3],
          [0.2, -6.65],
          [0.5, -7.05],
          [0.8, -7.55],
          [1, -8.2],
        ],
        trail: [
          [0, -7.45],
          [0.08, -7.78],
          [0.18, -7.66],
          [0.3, -7.86],
          [0.42, -7.74],
          [0.55, -7.94],
          [0.68, -7.86],
          [0.82, -8.08],
          [1, -8.24],
        ],
        span: 2.55,
        thick: 0.17,
        place: (x, o, h) => [x, 0.24 + h + (o * o) / 40, s * o],
        colour: (t, c, top, p) => {
          const n = noise(p[0] * 2, p[1] * 2, p[2] * 2) - 0.5;
          if (top) return tone(back, dark, 0.4 + n);
          return tone(dark, pale, smooth(-0.05, 0.12, n + 0.25 - Math.abs(t - 0.4) * 0.5 - c * 0.3));
        },
      });
      /* barnacles, on the chin and the leading edge of each flipper */
      for (let i = 0; i < 9; i++)
        m.bead(
          [6.75 - i * 0.07 - hash(i, s, 1) * 0.3, -0.45 - hash(i, s, 2) * 0.35, s * (0.45 + i * 0.045)],
          0.035 + hash(i, s, 3) * 0.035,
          scar,
        );
    });
    m.fin({
      lead: [
        [0, -2.35],
        [0.5, -2.95],
        [1, -3.55],
      ],
      trail: [
        [0, -3.95],
        [0.5, -3.5],
        [1, -3.66],
      ],
      span: 0.55,
      thick: 0.11,
      place: (x, o, h) => [x, 1.13 + o - (-2.35 - x) * 0.2, h],
      colour: (t) => tone(back, dark, 0.5 + t),
    });
    const geo = m.done();
    body(geo, g);
    return { g, geo };
  }

  /* a heavy-bodied shark: grey above and white below, with five gills and a crescent mouth */
  function shark() {
    const g = new THREE.Group(),
      m = sculpt(),
      back = C(0x667680),
      dusk = C(0x414f58),
      pale = C(0xe8e8e2),
      black = C(0x05080a);
    m.loft(
      [
        [2, -0.02, -0.05, 0.012],
        [1.9, 0.07, -0.1, 0.09],
        [1.65, 0.17, -0.18, 0.185],
        [1.25, 0.29, -0.26, 0.265],
        [0.6, 0.4, -0.34, 0.33],
        [0.1, 0.4, -0.35, 0.325],
        [-0.5, 0.31, -0.27, 0.235],
        [-1.1, 0.18, -0.13, 0.125],
        [-1.55, 0.105, -0.045, 0.085],
        [-1.8, 0.09, -0.02, 0.035],
      ],
      240,
      96,
      (p, up, out) => {
        const [x, y, z] = p;
        const n = noise(x * 5, y * 5, z * 5) - 0.5,
          line = -0.22 + 0.14 * Math.sin(x * 3.1) + n * 0.4;
        let c = tone(back, dusk, up + n * 0.8);
        c = tone(c, pale, smooth(line + 0.08, line - 0.08, up));
        /* gill slits */
        if (Math.abs(out) > 0.55 && x > 0.6 && x < 1.2)
          for (let i = 0; i < 5; i++) {
            const at = 0.72 + i * 0.095 - y * y * 1.4 + y * 0.12,
              slit = band(x - at, 0.017) * band(y + 0.02, 0.17);
            c = tone(c, black, slit * 0.75);
            p[2] *= 1 - slit * 0.05;
          }
        /* the crescent of the mouth under the snout, and the nostrils */
        if (up < -0.1) {
          const mouth = band(x - (1.66 - z * z * 8), 0.028) * band(z, 0.2);
          c = tone(c, black, mouth * 0.9);
          p[1] += mouth * 0.02;
        }
        c = tone(c, black, band(Math.hypot(x - 1.87, Math.abs(z) - 0.05, y + 0.07), 0.03));
        return c;
      },
    );
    const plain = (t, c, top) => tone(back, dusk, 0.3 + t * 0.7 - c * 0.3);
    /* the tall back fin, a little taller than life so that it is seen */
    m.fin({
      lead: [
        [0, 0.78],
        [0.35, 0.42],
        [0.7, 0.08],
        [1, -0.27],
      ],
      trail: [
        [0, -0.2],
        [0.25, -0.34],
        [0.6, -0.36],
        [1, -0.4],
      ],
      span: 0.74,
      thick: 0.085,
      place: (x, o, h) => [x, 0.32 + o, h],
      colour: plain,
    });
    [-1, 1].forEach((s) => {
      m.bead([1.56, 0.035, s * 0.195], 0.034, black);
      m.fin({
        lead: [
          [0, 0.92],
          [0.4, 0.66],
          [0.75, 0.33],
          [1, -0.13],
        ],
        trail: [
          [0, 0.3],
          [0.3, 0.13],
          [0.7, -0.02],
          [1, -0.17],
        ],
        span: 1.08,
        thick: 0.06,
        place: (x, o, h) => [x, -0.17 - o * 0.36 + h, s * (0.24 + o * 0.9)],
        colour: (t, c, top) =>
          top ? tone(plain(t, c), black, smooth(0.85, 1, t)) : tone(pale, black, smooth(0.72, 0.9, t)),
      });
      /* small pelvic fins */
      m.fin({
        lead: [
          [0, -0.45],
          [1, -0.78],
        ],
        trail: [
          [0, -0.82],
          [1, -0.82],
        ],
        span: 0.27,
        thick: 0.025,
        place: (x, o, h) => [x, -0.23 - o * 0.45 + h, s * (0.12 + o * 0.7)],
        colour: () => tone(back, pale, 0.4),
      });
    });
    /* the small second back fin, and its fellow underneath */
    [
      [1, 0.14],
      [-1, -0.09],
    ].forEach(([way, from]) =>
      m.fin({
        lead: [
          [0, -1.0],
          [1, -1.3],
        ],
        trail: [
          [0, -1.3],
          [1, -1.36],
        ],
        span: 0.17,
        thick: 0.018,
        place: (x, o, h) => [x, from + way * o, h],
        colour: () => dusk,
      }),
    );
    /* the upright tail, the upper lobe the longer */
    [
      [1, 0.95, -1.5, -2.5, -1.95],
      [-1, 0.6, -1.55, -2.22, -1.86],
    ].forEach(([way, span, root, tip, inner]) =>
      m.fin({
        lead: [
          [0, root],
          [0.45, lerp(root, tip, 0.56)],
          [1, tip],
        ],
        trail: [
          [0, inner],
          [0.45, lerp(inner, tip, 0.3)],
          [1, tip - 0.04],
        ],
        span,
        thick: 0.05,
        place: (x, o, h) => [x, 0.03 + way * o, h],
        colour: (t) => tone(back, dusk, 0.4 + t),
      }),
    );
    const geo = m.done();
    body(geo, g);
    return { g, geo };
  }

  /* a sea turtle: a heart-shaped shell of plates, a beaked head and long scaled flippers */
  function turtle() {
    const g = new THREE.Group(),
      m = sculpt(),
      seam = C(0x2a2614),
      olive = C(0x4a461f),
      amber = C(0x8d7236),
      hide = C(0x4f5c38),
      cream = C(0xbdb386),
      black = C(0x05080a);
    /* the middle of each plate: five down the spine and four down each side */
    const plates = [0.45, 0.23, -0.01, -0.25, -0.47].map((x) => [x, 0]);
    [-1, 1].forEach((s) => [0.35, 0.11, -0.15, -0.39].forEach((x) => plates.push([x, s * 0.29])));
    const outline = (a) => {
      const c = Math.cos(a),
        s = Math.sin(a);
      return [c > 0 ? c * 0.63 : c * 0.72, s * 0.52 * (1 - 0.22 * Math.max(0, -c) ** 2)];
    };
    const shell = (over) => {
      const R = 56,
        N = 144;
      m.skinOver(
        Array.from({ length: R + 1 }, (_, i) => {
          const r = i / R;
          return Array.from({ length: N }, (_, j) => {
            const a = (j / N) * TAU,
              [ex, ez] = outline(a),
              x = ex * r,
              z = ez * r;
            const dome = Math.pow(Math.max(0, 1 - r * r), 0.6);
            if (!over) return m.point([x, -0.02 - dome * 0.12, z], tone(cream, amber, (1 - dome) * 0.4));
            let one = 9,
              two = 9,
              mine = plates[0];
            plates.forEach((q) => {
              const d = Math.hypot(x - q[0], (z - q[1]) * (q[1] ? 0.85 : 1.25));
              if (d < one) [one, two, mine] = [d, one, q];
              else if (d < two) two = d;
            });
            const rim = r > 0.83;
            let edge = rim
              ? Math.max(band(r - 0.835, 0.022), band(Math.sin(a * 12), 0.13))
              : band(two - one, 0.026);
            if (r > 0.99) edge = 0;
            /* rays spreading from the back of each plate */
            const ray = noise(Math.atan2(z - mine[1], x - mine[0] + 0.07) * 7, mine[0] * 9, mine[1] * 9),
              speck = noise(x * 28, 0, z * 28) - 0.5;
            let c = tone(olive, amber, smooth(0.35, 0.75, ray) * 0.9 + speck * 0.5);
            if (rim) c = tone(olive, amber, noise(a * 9, 3, 0) * 0.8 + speck);
            c = tone(c, seam, edge * 0.9 - speck * 0.2);
            const y = dome * 0.29 + 0.008 - edge * 0.009 * dome;
            return m.point([x, y, z], r > 0.985 ? tone(amber, cream, 0.5) : c);
          });
        }),
      );
    };
    shell(true);
    shell(false);
    /* scaled skin: dark patches with pale seams, paler underneath */
    const scales = (p, size, pale) => {
      const d = seams(p[0], p[1], p[2], size),
        n = noise(p[0] * 30, p[1] * 30, p[2] * 30) - 0.5;
      return tone(tone(tone(hide, seam, 0.35 + n), cream, (1 - smooth(0.04, 0.2, d)) * 0.7), cream, pale);
    };
    m.loft(
      [
        [1.17, 0.045, 0.005, 0.015],
        [1.11, 0.13, -0.03, 0.09],
        [0.99, 0.2, -0.065, 0.135],
        [0.86, 0.19, -0.075, 0.14],
        [0.73, 0.13, -0.075, 0.1],
        [0.55, 0.12, -0.1, 0.12],
        [0.3, 0.1, -0.1, 0.15],
      ],
      120,
      72,
      (p, up) => {
        const beak = smooth(1.04, 1.13, p[0]);
        let c = scales(p, 0.075, smooth(0.15, -0.5, up));
        c = tone(c, amber, beak * 0.6);
        /* the line of the beak */
        return tone(c, black, band(p[1] - 0.005 - (1.17 - p[0]) * 0.06, 0.012) * smooth(0.9, 0.98, p[0]));
      },
    );
    [-1, 1].forEach((s) => {
      m.bead([1.01, 0.1, s * 0.112], 0.042, tone(cream, hide, 0.4));
      m.bead([1.014, 0.102, s * 0.134], 0.028, black);
    });
    /* a stub of a tail */
    m.loft(
      [
        [-0.62, 0.03, -0.06, 0.07],
        [-0.86, -0.02, -0.035, 0.008],
      ],
      8,
      16,
      (p) => scales(p, 0.05, 0.2),
    );
    body(m.done(), g);
    /* four flippers, each on its own pivot */
    const fins = [
      [0.36, 0.33, true],
      [-0.5, 0.26, false],
    ].flatMap(([x, z, fore]) =>
      [-1, 1].map((s) => {
        const pivot = new THREE.Group(),
          f = sculpt();
        pivot.position.set(x, -0.03, s * z);
        g.add(pivot);
        f.fin({
          lead: fore
            ? [
                [0, 0.19],
                [0.35, 0.16],
                [0.7, -0.09],
                [1, -0.52],
              ]
            : [
                [0, 0.1],
                [0.6, -0.02],
                [1, -0.3],
              ],
          trail: fore
            ? [
                [0, -0.13],
                [0.35, -0.16],
                [0.7, -0.33],
                [1, -0.55],
              ]
            : [
                [0, -0.11],
                [0.6, -0.35],
                [1, -0.34],
              ],
          span: fore ? 0.86 : 0.4,
          thick: fore ? 0.045 : 0.032,
          place: (bx, o, h) => [bx, h, s * (o - 0.04)],
          colour: (t, c, top, p) =>
            tone(scales([p[0] + x, p[1], p[2]], 0.07, top ? 0 : 0.65), cream, c > 0.85 ? 0.45 : 0),
        });
        body(f.done(), pivot);
        return { pivot, s, fore };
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
