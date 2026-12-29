"use strict";
/* ---------- a wake that remembers (WebGPU only) ----------
   A field of foam and churned water around the boat, kept in cells that stay with the sea while she moves
   through them. So the trail really is where she has been: it lingers when she stops and thins with time. */
if (GPU.on)
  GPU.wake = (function () {
    const W = 768,
      H = 320,
      LONG = 240,
      WIDE = 96,
      BACK = -190; /* metres: the field runs from BACK to BACK + LONG along the boat */
    const texture = paintable(W, H);
    texture.wrapT = THREE.ClampToEdgeWrapping;
    const {
      Fn,
      float,
      int,
      uint,
      vec2,
      vec4,
      uvec2,
      instanceIndex,
      instancedArray,
      textureStore,
      abs,
      max,
      min,
      mix,
      pow,
      exp,
      smoothstep,
      step,
    } = TSL;
    const cells = instancedArray(W * H, "vec2") /* x: foam on top, y: air churned in below */,
      run = TSL.uniform(0),
      dt = TSL.uniform(0),
      way = TSL.uniform(0) /* how hard she is driving, 0 to 1 */,
      afloat = TSL.uniform(1),
      screws = TSL.uniform(0),
      wrapAt = (i, n) => i.add(int(n)).mod(int(n)).toUint();

    const work = Fn(() => {
      const col = instanceIndex.mod(uint(W)),
        row = instanceIndex.div(uint(W));
      /* where this cell is now, along and across the boat */
      const world = float(col)
          .add(0.5)
          .mul(LONG / W),
        x = world.sub(run).sub(BACK).mod(LONG).add(LONG).mod(LONG).add(BACK),
        z = float(row)
          .add(0.5)
          .mul(WIDE / H)
          .sub(WIDE / 2),
        side = abs(z);
      const near = (i, j) =>
        cells.element(
          wrapAt(int(row).add(int(j)), H)
            .mul(uint(W))
            .add(wrapAt(int(col).add(int(i)), W)),
        );
      const here = near(0, 0),
        round = near(1, 0).add(near(-1, 0)).add(near(0, 1)).add(near(0, -1)).mul(0.25);
      const spread = mix(here, round, min(dt.mul(1.4), 0.5));
      const patch = TSL.texture(texFoam, vec2(world.div(12), z.div(12))).level(0).g,
        ragged = TSL.texture(texFoam, vec2(z.div(5), world.div(20))).level(0).g,
        broken = smoothstep(0.25, 0.85, patch.mul(ragged).mul(2));
      const band = (v, at, half) => float(1).sub(smoothstep(half * 0.4, half, abs(v.sub(at))));
      /* the screws, the stern, the water sliding off the flanks and the wave shed by the bow */
      const prop = band(x, -31, 4)
          .mul(band(side, 1.5, 1.4))
          .mul(screws)
          .mul(0.8),
        stern = band(x, -37, 4)
          .mul(band(z, 0, 3))
          .mul(way)
          .mul(0.35),
        gap = side.sub(hullW(x)),
        flank = band(gap, 0.45, 0.8)
          .mul(step(abs(x), 37))
          .mul(way)
          .mul(float(38).sub(x).div(76).add(0.35))
          .mul(0.45),
        back = max(float(39).sub(x), 0),
        shed = band(gap, back.mul(0.3).add(0.7), 1.1)
          .mul(step(x, 39))
          .mul(exp(back.negate().div(way.mul(34).add(6))))
          .mul(way)
          .mul(0.7);
      const d = breakOffsetNode(vec2(x, z)),
        surf = exp(d.mul(d).div(3).negate())
          .mul(exp(z.mul(z).div(2500).negate()))
          .mul(smoothstep(0.5, 2.5, U.uBreak.y))
          .mul(3);
      const born = prop
          .add(stern)
          .add(flank)
          .add(shed)
          .mul(afloat)
          .mul(broken.mul(1.6).add(0.1))
          .add(surf.mul(broken)),
        deep = prop.add(stern.mul(2)).mul(afloat).add(surf.mul(0.5));
      const next = vec2(
        min(spread.x.mul(exp(dt.div(-15))).add(born.mul(dt)), 1.1),
        min(spread.y.mul(exp(dt.div(-24))).add(deep.mul(dt)), 1),
      );
      /* cells coming round again ahead of the bow start clean */
      const kept = next.mul(step(x, 45));
      here.assign(kept);
      textureStore(texture, uvec2(col, row), vec4(kept, 0, 1));
    })().compute(W * H);

    return {
      texture,
      /* where to look up a point given along and across the boat */
      at: (p) => vec2(p.x.add(run).div(LONG), p.y.div(WIDE).add(0.5)),
      cover: (p) =>
        smoothstep(BACK, BACK + 60, p.x)
          .mul(step(p.x, 44))
          .mul(float(1).sub(smoothstep(WIDE / 2 - 6, WIDE / 2 - 1, abs(p.y)))),
      step(seconds) {
        const kn = speed * 0.514;
        run.value = (run.value + kn * seconds) % LONG;
        dt.value = Math.min(seconds, 0.05);
        way.value = clamp(speed / 14, 0, 1);
        screws.value = clamp(speed / 10, 0, 1);
        afloat.value = 1 - smooth(6.6, 9.5, sub.d);
        renderer.compute(work);
      },
    };
  })();
