"use strict";
/* ---------- the shapes and skins of the whale, shark and turtle: our own models ----------
   Bodies and fins are lofted from measured rows. Markings, creases and grain are worked out pixel by pixel
   from where each point sits on the resting animal, so they stay sharp close up and move with the skin. */
const creatures = (function () {
  const rgb = (hex) => {
    const c = C(hex);
    return TSL.vec3(c.r, c.g, c.b);
  };

  /* ---- skin ---- */
  /* what a painter needs to know about the point being painted */
  function canvas() {
    const { attribute, float, step, abs, fwidth, smoothstep, clamp, max, mx_noise_float } = TSL;
    const rest = attribute("rest", "vec3"),
      tag = attribute("tag", "vec4"),
      pixel = max(fwidth(rest).length(), 1e-5);
    return {
      rest,
      tag,
      x: rest.x,
      y: rest.y,
      z: rest.z,
      /* 1 on the named part of the animal, 0 elsewhere */
      part: (id) => float(1).sub(step(0.5, abs(tag.w.sub(id)))),
      noise: (scale, shift = 0) => mx_noise_float(rest.mul(scale).add(shift)),
      /* fades a detail of this size out before it becomes too small to draw cleanly */
      fine: (size) => clamp(float(size).div(pixel.mul(2)).sub(0.5), 0, 1),
      /* a soft-edged line where d is near nought */
      band: (d, wide) => float(1).sub(smoothstep(wide * 0.4, wide, abs(d))),
    };
  }

  /* tilts the shading normal by the slope of a height given in metres */
  function relief(height) {
    const { Fn, positionView, normalViewGeometry, faceDirection } = TSL;
    return Fn(() => {
      const n = normalViewGeometry.mul(faceDirection).normalize(),
        along = positionView.dFdx(),
        down = positionView.dFdy(),
        r1 = down.cross(n),
        r2 = n.cross(along),
        det = along.dot(r1).mul(faceDirection),
        slope = det.sign().mul(height.dFdx().mul(r1).add(height.dFdy().mul(r2)));
      return det.abs().mul(n).sub(slope).normalize();
    })();
  }

  /* a wet hide: lit and tinted like everything else at sea, with its own colour, gloss and creases, and
     moved by its own muscles */
  function hide(scale, paint, move) {
    const { Fn, Discard, positionWorld, clamp } = TSL;
    const m = mat(0xffffff, { side: THREE.DoubleSide, wear: 0, metal: 0, rough: 0.4 }),
      look = paint(canvas());
    m.colorNode = Fn(() => {
      Discard(positionWorld.y.lessThan(uClipY));
      return look.colour;
    })();
    m.roughnessNode = clamp(look.rough, 0.04, 1);
    m.normalNode = relief(look.height.mul(scale));
    m.positionNode = Fn(move)();
    return m;
  }

  /* ---- shape ---- */
  /* a smooth surface in several pieces; each point carries its part and where it lies on that part */
  function sculpt() {
    const pos = [],
      tags = [],
      idx = [],
      quarter = [],
      roots = [],
      pieces = [];
    const point = (p, part, a = 0, b = 0, c = 0, q = p[0]) => {
      pos.push(p[0], p[1], p[2]);
      tags.push(a, b, c, part);
      quarter.push(q);
      return pos.length / 3 - 1;
    };
    /* joins rings of points into a tube */
    const skinOver = (rings) => {
      const from = idx.length;
      for (let i = 0; i < rings.length - 1; i++)
        for (let j = 0, n = rings[i].length; j < n; j++) {
          const a = rings[i][j],
            b = rings[i][(j + 1) % n],
            c = rings[i + 1][j],
            d = rings[i + 1][(j + 1) % n];
          idx.push(a, b, c, b, d, c);
        }
      pieces.push([from, idx.length]);
    };
    /* rows of [x, top, bottom, half width]; dress() may move each point */
    const loft = (rows, stations, around, part, dress) => {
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
            if (dress) dress(p, Math.cos(a), Math.sin(a));
            return point(p, part, Math.cos(a), Math.sin(a));
          });
        }),
      );
      return {
        /* the point on the skin at x, an angle a round from the top */
        at: (x, a) => {
          const mid = (top(x) + bottom(x)) / 2,
            high = (top(x) - bottom(x)) / 2;
          return [x, mid + high * Math.cos(a), wide(x) * Math.sin(a)];
        },
        /* which way out of the body is, so that fins can be shaded as growing from it */
        outward: (p) => {
          const mid = (top(p[0]) + bottom(p[0])) / 2,
            high = Math.max(0.02, (top(p[0]) - bottom(p[0])) / 2),
            half = Math.max(0.02, wide(p[0])),
            v = (p[1] - mid) / high,
            w = p[2] / half;
          return { far: Math.hypot(v, w), n: [0, v / high, w / half] };
        },
      };
    };
    /* a fin with thickness: lead and trail are [along the span 0 to 1, x], flare thickens the root */
    const fin = ({ part, lead, trail, span, thick, flare = 0, joined = false, place }) => {
      const le = curve(lead),
        te = curve(trail),
        S = 56,
        K = 18;
      skinOver(
        Array.from({ length: S + 1 }, (_, i) => {
          const s = i / S,
            swell = flare * Math.exp(-s * 11),
            half = thick * (1 - 0.8 * s) * (i === S ? 0.06 : 1) * (1 + swell * 2.4),
            front = le(s) + swell * 0.45,
            back = te(s) - swell * 0.3;
          return Array.from({ length: K * 2 }, (_, j) => {
            const top = j <= K,
              c = Math.pow((top ? j : K * 2 - j) / K, 1.4),
              h = half * 2.6 * Math.sqrt(c) * (1 - c) * (top ? 1 : -1);
            const p = place(lerp(front, back, c), s * span, h),
              q = place(lerp(front, back, 0.25), s * span, 0)[0];
            const at = point(p, part, c, top ? 1 : -1, s, q);
            if (joined && s < 0.2) roots.push([at, 1 - smooth(0.02, 0.2, s)]);
            return at;
          });
        }),
      );
    };
    /* a small dome facing out to the side: an eye, a lid, a barnacle */
    const bead = (part, at, r, squash = 1) => {
      const rows = 10,
        round = 16;
      skinOver(
        Array.from({ length: rows + 1 }, (_, i) => {
          const a = (i / rows) * Math.PI;
          return Array.from({ length: round }, (_, j) => {
            const b = (j / round) * TAU;
            return point(
              [
                at[0] + r * Math.sin(a) * Math.cos(b),
                at[1] + r * Math.sin(a) * Math.sin(b),
                at[2] + r * squash * Math.cos(a),
              ],
              part,
              Math.abs(Math.cos(a)),
            );
          });
        }),
      );
    };
    const done = (outward, limb = [0, 0]) => {
      /* turn every piece so that its faces look outwards */
      pieces.forEach(([from, to]) => {
        const mid = [0, 0, 0];
        for (let i = from; i < to; i++)
          for (let k = 0; k < 3; k++) mid[k] += pos[idx[i] * 3 + k] / (to - from);
        let volume = 0;
        for (let i = from; i < to; i += 3) {
          const [a, b, c] = [0, 1, 2].map((n) => [0, 1, 2].map((k) => pos[idx[i + n] * 3 + k] - mid[k]));
          volume +=
            a[0] * (b[1] * c[2] - b[2] * c[1]) +
            a[1] * (b[2] * c[0] - b[0] * c[2]) +
            a[2] * (b[0] * c[1] - b[1] * c[0]);
        }
        if (volume < 0)
          for (let i = from; i < to; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("rest", new THREE.Float32BufferAttribute(pos.slice(), 3));
      g.setAttribute("tag", new THREE.Float32BufferAttribute(tags, 4));
      g.setIndex(idx);
      g.computeVertexNormals();
      /* ease the shading of each fin root into the body's, so that no join shows */
      if (outward) {
        const n = g.attributes.normal.array;
        roots.forEach(([at, weight]) => {
          const skin = outward([pos[at * 3], pos[at * 3 + 1], pos[at * 3 + 2]]),
            len = Math.hypot(...skin.n) || 1,
            alike = (n[at * 3 + 1] * skin.n[1] + n[at * 3 + 2] * skin.n[2]) / len,
            k = weight * (1 - smooth(1, 1.6, skin.far)) * clamp(alike * 2, 0, 1);
          for (let j = 0; j < 3; j++) n[at * 3 + j] = lerp(n[at * 3 + j], skin.n[j] / len, k);
        });
      }
      /* for a flipper: which side it is, whether a fore one, and the line it twists about */
      g.setAttribute(
        "limb",
        new THREE.Float32BufferAttribute(
          quarter.flatMap((q) => [limb[0], limb[1], q]),
          3,
        ),
      );
      return g;
    };
    return { point, skinOver, loft, fin, bead, done };
  }

  /* ---- movement ---- */
  /* The graphics chip moves every point afresh from where it rests, normal and all, for every frame, so a
     finely modelled animal costs the processor nothing. */
  function flesh() {
    const { float, abs, step, cos, sin, attribute, positionLocal, normalLocal } = TSL;
    const tag = attribute("tag", "vec4"),
      at = { x: positionLocal.x, y: positionLocal.y, z: positionLocal.z },
      lean = { x: normalLocal.x, y: normalLocal.y, z: normalLocal.z };
    return {
      tag,
      limb: attribute("limb", "vec3"),
      at,
      lean,
      part: (id) => float(1).sub(step(0.5, abs(tag.w.sub(id)))),
      /* rotates point and normal in the plane of axes a and b about (ca, cb) */
      turn(a, b, ca, cb, angle) {
        const c = cos(angle),
          s = sin(angle),
          u = at[a].sub(ca),
          w = at[b].sub(cb),
          nu = lean[a],
          nw = lean[b];
        at[a] = u.mul(c).sub(w.mul(s)).add(ca);
        at[b] = u.mul(s).add(w.mul(c)).add(cb);
        lean[a] = nu.mul(c).sub(nw.mul(s));
        lean[b] = nu.mul(s).add(nw.mul(c));
      },
      done() {
        const { vec3, normalLocal } = TSL;
        normalLocal.assign(vec3(lean.x, lean.y, lean.z).normalize());
        return vec3(at.x, at.y, at.z);
      },
    };
  }
  /* 1 between the two ends of a taper, 0 outside it */
  const within = (v, to) => TSL.step(0.0001, v).mul(TSL.float(1).sub(TSL.step(to, v)));

  function body(geo, material, parent) {
    const o = add(geo, material, 0, 0, 0, parent);
    o.frustumCulled = false;
    return o;
  }

  /* ---- the whale: knobbed head, pleated throat, very long flippers, small hooked back fin, broad flukes */
  function whaleSkin(k) {
    const { rest, tag, x, y, noise, fine, band, part } = k;
    const { float, vec2, vec3, mix, smoothstep, clamp, abs, sin, atan, pow, max, step, mx_noise_float } = TSL;
    const dark = rgb(0x1b252d),
      mid = rgb(0x3f515c),
      pale = rgb(0xc3cac6),
      scar = rgb(0x97a2a6),
      black = rgb(0x05080b);
    const n1 = noise(0.8),
      n2 = noise(2.6, 7),
      n3 = noise(9, 13),
      up = tag.x,
      out = tag.y;
    /* body: slate above, a ragged pale belly, pleats from chin to navel */
    const back = mix(mid, dark, clamp(up.mul(0.8).add(n1.mul(0.7)).add(0.1), 0, 1));
    const under = smoothstep(
      0.36,
      0.5,
      up
        .negate()
        .add(n1.mul(0.3))
        .add(n2.mul(0.14))
        .add(mix(float(-0.2), float(0.14), smoothstep(0, 2, x))),
    );
    const pleats = under.mul(smoothstep(-0.8, 0.6, x)).mul(float(1).sub(smoothstep(5.8, 6.8, x))),
      ridge = pow(abs(sin(atan(out, up.negate()).mul(22))), 0.6);
    const jaw = float(-0.28).sub(pow(clamp(float(6.9).sub(x).div(3.1), 0, 1), 1.5).mul(0.5)),
      lip = band(y.sub(jaw), 0.1).mul(step(3.7, x));
    const streak = smoothstep(0.88, 0.99, float(1).sub(abs(mx_noise_float(rest.mul(vec3(0.6, 4.5, 4.5))))))
        .mul(smoothstep(0.1, 0.5, noise(1.4, 3)))
        .mul(fine(0.06)),
      rings = band(TSL.mx_worley_noise_float(rest.mul(2.4)).sub(0.2), 0.045)
        .mul(smoothstep(0.25, 0.5, noise(0.7, 11)))
        .mul(fine(0.05));
    const grain = n3.mul(fine(0.1));
    let trunk = mix(back, pale, under);
    trunk = mix(trunk, dark, float(1).sub(ridge).mul(pleats).mul(0.75));
    trunk = mix(trunk, scar, max(streak.mul(0.25), rings.mul(0.4)));
    const blow = band(
      vec2(x.sub(4.52).mul(0.45), abs(rest.z).sub(0.075).sub(x.sub(4.5).mul(0.18))).length(),
      0.075,
    ).mul(step(0.7, up));
    trunk = mix(trunk, black, max(lip.mul(0.9), blow)).mul(grain.mul(0.16).add(n2.mul(0.08)).add(1));
    /* fins: the flippers mostly white, each fluke white beneath with a dark edge */
    const c = tag.x,
      top = step(0, tag.y),
      s = tag.z,
      mottle = n1.mul(0.7).add(n2.mul(0.35));
    const flipTop = mix(
        dark,
        pale,
        smoothstep(0.35, 0.8, s.mul(0.9).add(mottle).add(band(c, 0.16).mul(0.35))),
      ),
      flipUnder = mix(pale, dark, smoothstep(0.45, 0.75, mottle.add(noise(5, 2).mul(0.25))).mul(0.55)),
      flipper = mix(mix(pale, back, top), mix(flipUnder, flipTop, top), smoothstep(0, 0.14, s));
    const margin = smoothstep(0.78, 0.95, c.add(n2.mul(0.2))),
      flukeUnder = mix(
        pale,
        dark,
        max(margin, smoothstep(0.1, 0.4, n1.add(n2.mul(0.5)).add(float(0.25).sub(s)))),
      ),
      flukeTop = mix(dark, scar, max(streak, rings).mul(0.45)),
      fluke = mix(mix(mid, dark, n2), mix(flukeUnder, flukeTop, top), smoothstep(0, 0.16, s));
    const dorsal = mix(mix(mid, dark, s), scar, streak.mul(0.4));
    const eye = mix(rgb(0x3a2818), black, smoothstep(0.55, 0.75, tag.x)),
      barnacle = mix(rgb(0xbdbaab), rgb(0x2f322e), smoothstep(0.8, 0.95, tag.x)).mul(
        noise(30, 1).mul(0.25).add(1),
      );
    let colour = mix(trunk, flipper, part(1));
    colour = mix(colour, fluke, part(2));
    colour = mix(colour, dorsal, part(3));
    colour = mix(colour, black, part(4));
    colour = mix(colour, eye, part(5));
    colour = mix(colour, barnacle, part(6));
    const skin = n2
        .mul(0.012)
        .add(grain.mul(0.004))
        .add(noise(28, 5).mul(0.0016).mul(fine(0.035))),
      creases = ridge.sub(1).mul(pleats).mul(0.028).sub(lip.mul(0.05)).mul(part(0));
    const height = mix(skin.add(creases), noise(40, 2).mul(0.006).mul(fine(0.03)), part(6)).mul(
      float(1).sub(part(5)),
    );
    let rough = n2.mul(0.12).add(0.33);
    rough = mix(rough, float(0.05), part(5));
    rough = mix(rough, float(0.85), part(6));
    return { colour, height, rough };
  }

  function whale() {
    const g = new THREE.Group(),
      m = sculpt();
    const knobs = [];
    for (let i = 0; i < 24; i++) {
      const x = 4.95 + (i % 12) * 0.16,
        side = i < 12 ? -1 : 1,
        spread = 0.16 + 0.6 * Math.abs(Math.sin(i * 7.3)) * clamp((6.8 - x) / 1.6, 0.25, 1);
      knobs.push([x, side * spread]);
    }
    const hull = m.loft(
      [
        [7, 0.02, -0.18, 0.04],
        [6.85, 0.16, -0.46, 0.4],
        [6.2, 0.44, -0.9, 0.8],
        [5.3, 0.74, -1.25, 1.08],
        [4.7, 0.98, -1.42, 1.22],
        [4.1, 1.0, -1.54, 1.32],
        [2.5, 1.34, -1.74, 1.5],
        [0.5, 1.55, -1.6, 1.45],
        [-1.5, 1.42, -1.15, 1.14],
        [-3, 1.12, -0.7, 0.72],
        [-4.5, 0.82, -0.3, 0.38],
        [-5.8, 0.57, -0.08, 0.17],
        [-6.6, 0.44, 0.06, 0.13],
        [-7.3, 0.3, 0.16, 0.04],
      ],
      300,
      128,
      0,
      (p, up, out) => {
        const [x, y, z] = p;
        /* knobs on the head, and the guard in front of the blowholes */
        if (x > 4.6 && up > 0.1)
          knobs.forEach(([kx, kz]) => {
            const d = Math.hypot(x - kx, z - kz);
            if (d < 0.11) p[1] += 0.085 * (1 - (d / 0.11) ** 2);
          });
        p[1] += 0.14 * Math.max(0, up) ** 4 * Math.max(0, 1 - Math.abs(x - 4.85) / 0.45);
        /* the knuckled ridge along the top of the tail stock */
        if (up > 0.9 && x < -3.4 && x > -5.9)
          p[1] += 0.06 * Math.max(0, Math.sin((x + 3.4) * 8)) * ((up - 0.9) / 0.1);
        /* the lower jaw stands a little proud of the line of the mouth */
        if (x > 3.7) {
          const jaw = -0.28 - 0.5 * Math.pow(clamp((6.9 - x) / 3.1, 0, 1), 1.5),
            d = y - jaw;
          const lip = Math.exp(-((d / 0.07) ** 2)),
            proud = Math.exp(-(((d + 0.22) / 0.16) ** 2));
          p[2] *= 1 - lip * 0.08 + proud * 0.04;
        }
        /* a swelling where each flipper joins */
        p[2] *= 1 + 0.09 * Math.exp(-(((x - 2.2) / 0.8) ** 2) - ((y + 0.7) / 0.4) ** 2);
      },
    );
    [-1, 1].forEach((s) => {
      /* eye, set in a raised lid */
      m.bead(0, [3.62, -0.6, s * 1.345], 0.12, 0.65);
      m.bead(5, [3.64, -0.595, s * 1.42], 0.052);
      m.fin({
        part: 1,
        flare: 0.55,
        joined: true,
        lead: [
          [0, 3.0],
          [0.1, 2.72],
          [0.18, 2.68],
          [0.28, 2.3],
          [0.38, 2.22],
          [0.48, 1.8],
          [0.58, 1.66],
          [0.68, 1.18],
          [0.78, 0.98],
          [0.9, 0.35],
          [1, -0.38],
        ],
        trail: [
          [0, 1.5],
          [0.15, 1.28],
          [0.45, 0.85],
          [0.75, 0.2],
          [1, -0.43],
        ],
        span: 4.1,
        thick: 0.17,
        place: (x, o, h) => [x, -0.72 - o * 0.33 + h - (o * o) / 90, s * (1.18 + o * 0.86)],
      });
      /* half a fluke each: swept back, notched in the middle and ragged behind */
      m.fin({
        part: 2,
        flare: 0.25,
        joined: true,
        lead: [
          [0, -6.3],
          [0.2, -6.62],
          [0.5, -7.02],
          [0.8, -7.55],
          [1, -8.22],
        ],
        trail: [
          [0, -7.42],
          [0.07, -7.8],
          [0.15, -7.64],
          [0.24, -7.86],
          [0.33, -7.72],
          [0.44, -7.9],
          [0.55, -7.8],
          [0.66, -7.98],
          [0.78, -7.9],
          [0.9, -8.14],
          [1, -8.26],
        ],
        span: 2.55,
        thick: 0.16,
        place: (x, o, h) => [x, 0.25 + h + (o * o) / 40, s * o],
      });
      /* barnacles, half sunk in the skin of the chin and the leading edge of each flipper */
      for (let i = 0; i < 7; i++) {
        const x = 6.72 - i * 0.11,
          around = s * (1.9 + 0.35 * Math.abs(Math.sin(i * 5.1 + s)));
        m.bead(6, hull.at(x, around), 0.022 + 0.018 * Math.abs(Math.sin(i * 3.7 + s)), 0.6);
      }
      [0.18, 0.38, 0.58, 0.78].forEach((u) => {
        const o = u * 4.1,
          x = curve([
            [0, 3.0],
            [0.18, 2.68],
            [0.38, 2.22],
            [0.58, 1.66],
            [0.78, 0.98],
            [1, -0.38],
          ])(u);
        for (let i = 0; i < 3; i++)
          m.bead(
            6,
            [x - 0.03 - i * 0.06, -0.72 - o * 0.33 - (o * o) / 90, s * (1.18 + o * 0.86)],
            0.024 - i * 0.004,
          );
      });
    });
    m.fin({
      part: 3,
      flare: 0.6,
      joined: true,
      lead: [
        [0, -2.3],
        [0.5, -2.95],
        [1, -3.56],
      ],
      trail: [
        [0, -4.0],
        [0.5, -3.52],
        [1, -3.66],
      ],
      span: 0.55,
      thick: 0.11,
      place: (x, o, h) => [x, 1.12 + o - (-2.35 - x) * 0.2, h],
    });
    const time = TSL.uniform(0),
      arching = TSL.uniform(0);
    /* the flukes drive up and down and feather as they go; the flippers scull slowly */
    const swim = () => {
      const { float, abs, sin, cos, sign, clamp, min } = TSL;
      const f = flesh(),
        K = 0.22,
        ROOT = 2,
        TIP = -8,
        phase = time.mul(1.25),
        s = f.tag.z,
        side = sign(f.at.z),
        flipper = f.part(1);
      const scull = sin(time.mul(0.7)).mul(0.15).sub(0.02).mul(s.add(0.3));
      f.turn("y", "z", float(-0.72), side.mul(1.18), flipper.mul(side).mul(scull));
      f.turn(
        "z",
        "x",
        side.mul(1.18),
        float(2.2),
        flipper
          .mul(side)
          .mul(0.09)
          .mul(s)
          .mul(sin(time.mul(0.7).sub(1.4))),
      );
      const feather = cos(phase.sub(7 * K))
        .mul(-0.3)
        .mul(min(s.mul(3).add(0.5), 1));
      f.turn("x", "y", float(-6.5), float(0.25), f.part(2).mul(feather));
      const x = f.at.x,
        tail = clamp(
          float(ROOT)
            .sub(x)
            .div(ROOT - TIP),
          0,
          1.15,
        ),
        wave = sin(phase.add(x.mul(K))),
        growing = tail.mul(-2 / (ROOT - TIP)).mul(within(tail, 1.15)),
        slope = cos(phase.add(x.mul(K)))
          .mul(K)
          .mul(tail)
          .mul(tail)
          .add(wave.mul(growing))
          .mul(0.55)
          .sub(arching.mul(x).div(32));
      f.at.y = f.at.y.add(wave.mul(0.55).mul(tail).mul(tail)).sub(arching.mul(x.div(8)).mul(x.div(8)));
      f.lean.x = f.lean.x.sub(slope.mul(f.lean.y));
      return f.done();
    };
    body(m.done(hull.outward), hide(1.2, whaleSkin, swim), g);
    return {
      g,
      pose(t, arch = 0) {
        time.value = t;
        arching.value = arch;
      },
    };
  }

  /* ---- the shark: grey above and white below, five gills, a crescent mouth with teeth ---- */
  function sharkSkin(k) {
    const { rest, tag, x, y, z, noise, fine, band, part } = k;
    const { float, vec3, mix, smoothstep, clamp, abs, sin, fract, max, step } = TSL;
    const grey = rgb(0x66767f),
      dusk = rgb(0x34424c),
      white = rgb(0xcdd0ca),
      inner = rgb(0x1d1718),
      black = rgb(0x05080a);
    const n1 = noise(1.6),
      n2 = noise(6, 7),
      n3 = noise(24, 13),
      up = tag.x,
      out = tag.y;
    /* the sharp, uneven line between the grey back and the white belly */
    const line = float(-0.16)
        .add(sin(x.mul(3.1)).mul(0.11))
        .add(n2.mul(0.2))
        .add(n3.mul(0.07)),
      above = mix(grey, dusk, clamp(up.mul(0.75).add(n1.mul(0.55)), 0, 1)).mul(
        n2
          .mul(0.1)
          .add(n3.mul(0.09).mul(fine(0.04)))
          .add(1),
      );
    let trunk = mix(white, above, smoothstep(-0.03, 0.03, up.sub(line)));
    const freckle = float(1)
      .sub(smoothstep(0.1, 0.22, TSL.mx_worley_noise_float(rest.mul(30))))
      .mul(band(up.sub(line).add(0.07), 0.17))
      .mul(smoothstep(0.05, 0.4, noise(4, 9)))
      .mul(fine(0.03));
    trunk = mix(trunk, dusk, freckle.mul(0.85));
    trunk = trunk.mul(float(1).sub(band(up.sub(0.05), 0.018).mul(0.14).mul(step(x, 0.6))));
    /* five gill slits, each with a lip behind it */
    let slit = float(0),
      flap = float(0);
    for (let i = 0; i < 5; i++) {
      const at = float(0.72 + i * 0.095)
        .sub(y.mul(y).mul(1.4))
        .add(y.mul(0.12));
      slit = max(slit, band(x.sub(at), 0.015));
      flap = max(flap, band(x.sub(at).add(0.022), 0.019));
    }
    const gills = step(0.5, abs(out))
      .mul(float(1).sub(smoothstep(0.13, 0.19, abs(y.add(0.02)))))
      .mul(step(0.6, x))
      .mul(step(x, 1.25));
    slit = slit.mul(gills);
    flap = flap.mul(gills);
    trunk = mix(trunk, inner, slit.mul(0.8));
    trunk = trunk.add(flap.mul(0.025));
    /* the mouth under the snout, a row of teeth along it, and the nostrils */
    const jaw = x.sub(float(1.66).sub(z.mul(z).mul(8))),
      underneath = step(up, -0.1).mul(float(1).sub(smoothstep(0.16, 0.2, abs(z)))),
      mouth = band(jaw.add(0.012), 0.03).mul(underneath),
      point = abs(fract(z.mul(46)).sub(0.5)).mul(2),
      teeth = step(0.004, jaw.negate())
        .mul(step(jaw.negate(), float(1).sub(point).mul(0.028).add(0.006)))
        .mul(underneath)
        .mul(fine(0.016));
    trunk = mix(trunk, inner, mouth);
    trunk = mix(trunk, rgb(0xf2efe2), teeth);
    const nostril = band(vec3(x.sub(1.87), y.add(0.07), abs(z).sub(0.05)).length(), 0.028);
    trunk = mix(trunk, black, nostril);
    /* fins: dark tips beneath the pectorals */
    const c = tag.x,
      top = step(0, tag.y),
      s = tag.z,
      finGrey = mix(grey, dusk, clamp(s.mul(0.8).add(n1.mul(0.4)), 0, 1)).mul(n2.mul(0.1).add(1));
    const pectoral = mix(
        mix(white, black, smoothstep(0.7, 0.9, s.add(n2.mul(0.15)))),
        mix(finGrey, black, smoothstep(0.85, 0.98, s).mul(0.8)),
        top,
      ),
      root = mix(grey, dusk, clamp(n1.mul(0.55).add(0.75), 0, 1)).mul(n2.mul(0.1).add(1)),
      upright = mix(mix(root, finGrey, smoothstep(0, 0.35, s)), black, smoothstep(0.86, 0.98, c).mul(0.45));
    const eye = mix(rgb(0x39464e), black, smoothstep(0.35, 0.55, tag.x));
    let colour = mix(trunk, pectoral, part(1));
    colour = mix(colour, upright, max(part(2), part(3)));
    colour = mix(colour, eye, part(5));
    const skin = n2.mul(0.0025).add(noise(90, 3).mul(0.00045).mul(fine(0.012))),
      creases = flap.mul(0.01).sub(slit.mul(0.022)).sub(mouth.mul(0.02)).mul(part(0));
    const height = skin.add(creases).mul(float(1).sub(part(5)));
    const rough = mix(n2.mul(0.08).add(0.45), float(0.04), part(5));
    return { colour, height, rough };
  }

  function shark() {
    const g = new THREE.Group(),
      m = sculpt();
    const hull = m.loft(
      [
        [2, -0.025, -0.055, 0.008],
        [1.92, 0.055, -0.095, 0.072],
        [1.68, 0.16, -0.165, 0.17],
        [1.25, 0.29, -0.26, 0.262],
        [0.6, 0.4, -0.355, 0.335],
        [0.1, 0.405, -0.36, 0.325],
        [-0.5, 0.31, -0.27, 0.232],
        [-1.1, 0.175, -0.13, 0.12],
        [-1.55, 0.105, -0.045, 0.088],
        [-1.82, 0.09, -0.02, 0.03],
      ],
      300,
      128,
      0,
      (p, up, out) => {
        const [x, y, z] = p;
        /* a flat underside to the snout, the groove of the mouth and a ridge over each eye */
        if (up < 0 && x > 1.2) p[1] += 0.035 * up * up * smooth(1.2, 1.8, x);
        if (up < -0.1 && Math.abs(z) < 0.21)
          p[1] += 0.022 * Math.exp(-(((x - 1.66 + z * z * 8) / 0.025) ** 2));
        p[2] *= 1 + 0.05 * Math.exp(-(((x - 1.56) / 0.1) ** 2) - ((y - 0.085) / 0.045) ** 2);
      },
    );
    [-1, 1].forEach((s) => {
      m.bead(5, [1.56, 0.035, s * 0.196], 0.034, 0.7);
      m.fin({
        part: 1,
        flare: 0.55,
        joined: true,
        lead: [
          [0, 0.95],
          [0.3, 0.76],
          [0.6, 0.48],
          [0.85, 0.16],
          [1, -0.14],
        ],
        trail: [
          [0, 0.27],
          [0.3, 0.14],
          [0.7, -0.02],
          [1, -0.18],
        ],
        span: 1.08,
        thick: 0.055,
        place: (x, o, h) => [x, -0.18 - o * 0.36 + h - o * o * 0.05, s * (0.22 + o * 0.9)],
      });
      /* small pelvic fins */
      m.fin({
        part: 1,
        flare: 0.4,
        joined: true,
        lead: [
          [0, -0.44],
          [0.6, -0.66],
          [1, -0.8],
        ],
        trail: [
          [0, -0.82],
          [1, -0.84],
        ],
        span: 0.27,
        thick: 0.024,
        place: (x, o, h) => [x, -0.23 - o * 0.45 + h, s * (0.11 + o * 0.7)],
      });
    });
    /* the tall back fin, a little taller than life so that it is seen */
    m.fin({
      part: 3,
      flare: 0.7,
      joined: true,
      lead: [
        [0, 0.82],
        [0.3, 0.5],
        [0.65, 0.16],
        [0.9, -0.1],
        [1, -0.28],
      ],
      trail: [
        [0, -0.24],
        [0.15, -0.3],
        [0.55, -0.34],
        [1, -0.4],
      ],
      span: 0.74,
      thick: 0.075,
      place: (x, o, h) => [x, 0.33 + o, h],
    });
    /* the small second back fin, and its fellow underneath */
    [
      [1, 0.14],
      [-1, -0.09],
    ].forEach(([way, from]) =>
      m.fin({
        part: 3,
        flare: 0.4,
        joined: true,
        lead: [
          [0, -0.98],
          [1, -1.3],
        ],
        trail: [
          [0, -1.3],
          [0.4, -1.27],
          [1, -1.36],
        ],
        span: 0.17,
        thick: 0.018,
        place: (x, o, h) => [x, from + way * o, h],
      }),
    );
    /* the crescent tail, the upper lobe the longer */
    [
      [1, 0.95, -1.52, -2.52, -1.93],
      [-1, 0.64, -1.55, -2.24, -1.88],
    ].forEach(([way, span, root, tip, inner]) =>
      m.fin({
        part: 2,
        flare: 0.3,
        joined: true,
        lead: [
          [0, root],
          [0.25, lerp(root, tip, 0.34)],
          [0.6, lerp(root, tip, 0.7)],
          [1, tip],
        ],
        trail: [
          [0, inner],
          [0.25, lerp(inner, tip, 0.06)],
          [0.6, lerp(inner, tip, 0.45)],
          [1, tip - 0.04],
        ],
        span,
        thick: 0.045,
        place: (x, o, h) => [x, 0.03 + way * o, h],
      }),
    );
    const time = TSL.uniform(0);
    /* a side to side wave that grows towards the tail, with the head swinging a little against it */
    const swim = () => {
      const { float, sin, cos, clamp } = TSL;
      const f = flesh(),
        K = 1.2,
        ROOT = 0.8,
        TIP = -2.45,
        x = f.at.x,
        phase = time.mul(3.2),
        tail = clamp(
          float(ROOT)
            .sub(x)
            .div(ROOT - TIP),
          0,
          1.15,
        ),
        head = clamp(x.sub(0.7).div(1.3), 0, 1),
        reach = tail.mul(tail).add(head.mul(head).mul(0.2)),
        growing = tail
          .mul(-2 / (ROOT - TIP))
          .mul(within(tail, 1.15))
          .add(head.mul(0.4 / 1.3).mul(within(head, 1))),
        wave = sin(phase.add(x.mul(K)));
      f.at.z = f.at.z.add(wave.mul(0.2).mul(reach));
      f.lean.x = f.lean.x.sub(
        cos(phase.add(x.mul(K)))
          .mul(K)
          .mul(reach)
          .add(wave.mul(growing))
          .mul(0.2)
          .mul(f.lean.z),
      );
      return f.done();
    };
    body(m.done(hull.outward), hide(1.8, sharkSkin, swim), g);
    return {
      g,
      pose(t) {
        time.value = t;
      },
    };
  }

  /* ---- the turtle: a shell of plates, a beaked head and long scaled flippers ---- */
  /* the middle of each plate: five down the spine and four down each side */
  const PLATES = [0.45, 0.23, -0.01, -0.25, -0.47].map((x) => [x, 0]);
  [-1, 1].forEach((s) => [0.35, 0.11, -0.15, -0.39].forEach((x) => PLATES.push([x, s * 0.29])));

  function turtleSkin(k) {
    const { rest, tag, x, y, z, noise, fine, band, part } = k;
    const { float, vec2, vec3, mix, smoothstep, abs, sin, atan, max, min, step, select } = TSL;
    const olive = rgb(0x36351b),
      amber = rgb(0x5e4b24),
      seam = rgb(0x17140a),
      cream = rgb(0xaca57f),
      black = rgb(0x05080a);
    /* the shell: find the two nearest plate middles; where they are equal is a seam */
    let one = float(9),
      two = float(9),
      cx = float(0),
      cz = float(0);
    PLATES.forEach(([px, pz]) => {
      const d = vec2(x.sub(px), z.sub(pz).mul(pz ? 0.85 : 1.25)).length(),
        nearer = d.lessThan(one);
      two = select(nearer, one, min(two, d));
      cx = select(nearer, float(px), cx);
      cz = select(nearer, float(pz), cz);
      one = min(one, d);
    });
    const r = tag.x,
      gap = two.sub(one),
      rim = step(0.835, r),
      ang = atan(z, x);
    const edge = max(mix(band(gap, 0.026), band(sin(ang.mul(12)), 0.16), rim), band(r.sub(0.835), 0.018)).mul(
      step(r, 0.985),
    );
    const rays = TSL.mx_noise_float(
        vec3(atan(z.sub(cz), x.sub(cx).add(0.09)).mul(6), cx.mul(9).add(rim.mul(ang.mul(8))), cz.mul(9)),
      ),
      growth = sin(gap.mul(170))
        .mul(float(1).sub(smoothstep(0.05, 0.13, gap)))
        .mul(float(1).sub(rim))
        .mul(fine(0.02));
    let shell = mix(olive, amber, smoothstep(-0.05, 0.45, rays.add(noise(22, 1).mul(0.3))));
    shell = mix(shell, seam, smoothstep(0.15, 0.6, noise(7, 4)).mul(0.55));
    shell = shell.mul(growth.mul(0.12).add(1));
    shell = mix(shell, rgb(0x2b3a1c), smoothstep(0.15, 0.65, noise(3, 8)).mul(0.35));
    shell = mix(shell, seam, edge.mul(0.92));
    shell = mix(shell, cream, smoothstep(0.975, 1, r).mul(0.6));
    const crust = float(1)
      .sub(smoothstep(0.08, 0.14, TSL.mx_worley_noise_float(rest.mul(11))))
      .mul(smoothstep(0.35, 0.55, noise(2.2, 6)))
      .mul(fine(0.03));
    shell = mix(shell, rgb(0xb9b6a2), crust);
    /* the pale underside, crossed by its own seams */
    let lines = band(z, 0.012);
    [0.38, 0.12, -0.16, -0.42].forEach(
      (at) => (lines = max(lines, band(x.sub(at).add(abs(z).mul(0.12)), 0.01))),
    );
    const plastron = mix(cream, rgb(0x8d8250), lines.mul(0.8)).mul(noise(9, 2).mul(0.12).add(1));
    /* scaled skin: dark scales with pale seams between them */
    const cells = (size) => {
      const w = TSL.mx_worley_noise_vec2(rest.div(size));
      return w.y.sub(w.x);
    };
    const onFin = part(3),
      c = tag.x,
      headward = smoothstep(0.82, 0.9, x),
      scale = mix(
        mix(cells(0.042), cells(0.082), headward),
        mix(cells(0.085), cells(0.042), smoothstep(0.25, 0.55, c)),
        onFin,
      ),
      between = float(1).sub(smoothstep(0.02, 0.16, scale)),
      brown = mix(rgb(0x252c12), rgb(0x5a4a1e), noise(17, 2).mul(0.9).add(0.45));
    let flesh = mix(brown, rgb(0xa29864), between.mul(0.72));
    const belly = mix(smoothstep(0.2, -0.45, tag.x), step(tag.y, 0).mul(0.75), onFin);
    flesh = mix(flesh, cream, belly);
    /* horn beak, the line of the mouth, and the leading and trailing edges of the flippers */
    const beak = smoothstep(1.06, 1.12, x).mul(float(1).sub(onFin)),
      gape = band(y.sub(0.008).sub(float(1.17).sub(x).mul(0.07)), 0.011)
        .mul(smoothstep(0.93, 0.99, x))
        .mul(float(1).sub(onFin));
    flesh = mix(flesh, rgb(0x93824a), beak.mul(0.85));
    flesh = mix(flesh, black, gape);
    flesh = mix(flesh, cream, smoothstep(0.82, 0.97, c).mul(onFin).mul(0.55));
    const eye = mix(rgb(0x7a5a22), black, smoothstep(0.62, 0.74, tag.x));
    let colour = mix(shell, plastron, part(1));
    colour = mix(colour, flesh, max(part(2), onFin));
    colour = mix(colour, flesh.mul(0.8), part(4));
    colour = mix(colour, eye, part(5));
    /* raised plates, raised scales and folds in the neck */
    const shellRise = smoothstep(0, 0.07, gap)
      .mul(float(1).sub(rim))
      .mul(0.011)
      .sub(edge.mul(0.006))
      .add(growth.mul(0.0014))
      .add(noise(34, 3).mul(0.0009).mul(fine(0.03)));
    const folds = sin(x.mul(150).add(noise(9, 4).mul(5)))
        .mul(float(1).sub(headward))
        .mul(float(1).sub(onFin))
        .mul(0.0025)
        .mul(fine(0.02)),
      scaleRise = smoothstep(0, 0.28, scale).mul(0.0065).mul(fine(0.04)).mul(float(1).sub(beak)).add(folds);
    let height = mix(shellRise, lines.mul(-0.004), part(1));
    height = mix(height, scaleRise, max(part(2), max(onFin, part(4))));
    height = height.mul(float(1).sub(part(5)));
    let rough = noise(5, 5).mul(0.1).add(0.43);
    rough = mix(rough, float(0.04), part(5));
    return { colour, height, rough };
  }

  function turtle() {
    const g = new THREE.Group(),
      m = sculpt(),
      time = TSL.uniform(0),
      /* 1 when it swims below the surface, where it can beat its flippers in full */
      sunk = TSL.uniform(0),
      nodding = TSL.uniform(0);
    /* the head nods; the fore flippers fly, down and back, then feathered on the way up */
    const swim = () => {
      const { float, sin, cos, mix, step } = TSL;
      const f = flesh(),
        side = f.limb.x,
        fore = f.limb.y,
        s = f.tag.z,
        flipper = f.part(3);
      const head = f.part(2).add(f.part(4)).add(f.part(5)).mul(step(0.55, f.at.x)),
        lift = nodding.mul(head);
      f.at.y = f.at.y.add(f.at.x.sub(0.55).mul(lift));
      f.lean.x = f.lean.x.sub(lift.mul(f.lean.y));
      const beatAt = time.mul(2.1).add(float(1).sub(fore).mul(1.7)),
        beat = sin(beatAt),
        feather = cos(beatAt);
      f.turn(
        "x",
        "y",
        f.limb.z,
        float(0),
        flipper
          .mul(feather)
          .mul(s)
          .mul(mix(0.3, 0.6, fore)),
      );
      /* at the surface they stay low and beat gently, so the water does not cut them off from the body */
      const reach = mix(0.2, 0.55, fore).mul(mix(0.45, 1, sunk)),
        droop = float(1).sub(sunk).mul(0.22);
      f.turn(
        "y",
        "z",
        float(0),
        float(0),
        flipper
          .mul(side)
          .mul(droop.sub(beat.mul(reach)))
          .mul(s.mul(0.75).add(0.45)),
      );
      f.turn(
        "z",
        "x",
        float(0),
        float(0),
        flipper
          .mul(side)
          .mul(feather)
          .mul(mix(0.08, 0.22, fore)),
      );
      return f.done();
    };
    const material = hide(2.1, turtleSkin, swim);
    /* heart shaped, broad at the shoulders, with a saw edge behind */
    const outline = (a) => {
      const c = Math.cos(a),
        s = Math.sin(a),
        saw = c < -0.2 ? 1 + 0.028 * Math.abs(Math.sin(a * 13)) : 1;
      return [(c > 0 ? c * 0.63 : c * 0.73) * saw, s * 0.52 * (1 - 0.22 * Math.max(0, -c) ** 2) * saw];
    };
    const R = 72,
      N = 176,
      edges = [];
    [true, false].forEach((over) => {
      const rings = Array.from({ length: R + 1 }, (_, i) => {
        const r = i / R;
        return Array.from({ length: N }, (_, j) => {
          const [ex, ez] = outline((j / N) * TAU),
            x = ex * r,
            z = ez * r,
            dome = Math.pow(Math.max(0, 1 - r * r), 0.62);
          if (!over) return m.point([x, -0.035 - dome * 0.11, z], 1, r);
          const keel = 0.018 * Math.exp(-((z / 0.04) ** 2)) * dome;
          return m.point([x, dome * 0.27 + keel + 0.012 * (1 - r), z], 0, r);
        });
      });
      edges.push(rings[R]);
      m.skinOver(rings);
    });
    /* close the rim between the two */
    m.skinOver(edges);
    m.loft(
      [
        [1.17, 0.048, 0.004, 0.012],
        [1.12, 0.125, -0.03, 0.084],
        [1.0, 0.205, -0.066, 0.135],
        [0.87, 0.19, -0.077, 0.142],
        [0.74, 0.125, -0.072, 0.098],
        [0.57, 0.12, -0.1, 0.12],
        [0.3, 0.1, -0.1, 0.16],
      ],
      150,
      88,
      2,
      (p) => {
        const [x, y, z] = p;
        /* brow ridges, and a notch along the beak */
        const brow = Math.exp(-(((x - 1.01) / 0.05) ** 2) - ((Math.abs(z) - 0.09) / 0.03) ** 2);
        if (y > 0.1) p[1] += 0.016 * brow;
        if (x > 0.93) p[2] *= 1 - 0.07 * Math.exp(-(((y - 0.008 - (1.17 - x) * 0.07) / 0.012) ** 2));
      },
    );
    [-1, 1].forEach((s) => {
      m.bead(4, [1.005, 0.1, s * 0.11], 0.046, 0.7);
      m.bead(5, [1.01, 0.103, s * 0.132], 0.03, 0.7);
    });
    /* a stub of a tail */
    m.loft(
      [
        [-0.62, 0.02, -0.07, 0.07],
        [-0.88, -0.03, -0.045, 0.006],
      ],
      12,
      24,
      2,
    );
    body(m.done(), material, g);
    /* four flippers, each on its own pivot */
    [
      [0.36, 0.31, true],
      [-0.5, 0.24, false],
    ].forEach(([x, z, fore]) =>
      [-1, 1].forEach((s) => {
        const pivot = new THREE.Group(),
          f = sculpt();
        pivot.position.set(x, -0.035, s * z);
        g.add(pivot);
        f.fin({
          part: 3,
          flare: fore ? 0.35 : 0.25,
          lead: fore
            ? [
                [0, 0.17],
                [0.2, 0.19],
                [0.45, 0.11],
                [0.72, -0.12],
                [1, -0.54],
              ]
            : [
                [0, 0.1],
                [0.6, -0.02],
                [0.85, -0.14],
                [1, -0.3],
              ],
          trail: fore
            ? [
                [0, -0.13],
                [0.3, -0.15],
                [0.6, -0.28],
                [1, -0.57],
              ]
            : [
                [0, -0.11],
                [0.55, -0.34],
                [0.85, -0.39],
                [1, -0.34],
              ],
          span: fore ? 0.88 : 0.42,
          thick: fore ? 0.042 : 0.03,
          place: (bx, o, h) => [bx, h, s * (o - 0.02)],
        });
        body(f.done(null, [s, fore ? 1 : 0]), material, pivot);
      }),
    );
    return {
      g,
      pose(t, arch, deep) {
        time.value = t;
        sunk.value = deep ? 1 : 0;
        /* it lifts its head now and then for a breath */
        nodding.value = 0.05 * Math.sin(t * 1.1) + 0.3 * Math.pow(Math.max(0, Math.sin(t * 0.8)), 8);
      },
    };
  }

  return { whale, shark, turtle };
})();
