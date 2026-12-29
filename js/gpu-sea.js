"use strict";
/* ---------- finer sea on the graphics chip (WebGPU only) ----------
   Two more tiles of waves, rebuilt every frame by inverse FFT in compute shaders: ripples down to a hand's
   width, and short steep waves that break into whitecaps which linger. The boat still floats on the sea that
   the processor works out, so these only add detail a few centimetres high. With WebGL 2, or with cinematic
   graphics off, the sea is as it was. */
const GPU = { on: !!(renderer.backend && renderer.backend.isWebGPUBackend) };
if (GPU.on) GPU.rich = TSL.uniform(1); /* 0 while cinematic graphics are off */

/* a square texture that compute shaders paint and the sea reads */
function paintable(w, h) {
  const t = new THREE.StorageTexture(w, h);
  t.type = THREE.HalfFloatType;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  return t;
}

if (GPU.on)
  GPU.sea = (function () {
    const N = 256,
      CELLS = N * N;
    /* L metres across. Waves from short to long metres, leaning this much on the wind, with this mean slope */
    function tile({ L, short, long, slope, whitecaps }) {
      const h0 = new Float32Array(CELLS * 4),
        wave = new Float32Array(CELLS * 4);
      const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random());
      const own = new Float32Array(CELLS * 2);
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const c = j * N + i,
            kx = (TAU * (i < N / 2 ? i : i - N)) / L,
            kz = (TAU * (j < N / 2 ? j : j - N)) / L,
            k = Math.hypot(kx, kz);
          wave.set([kx, kz, k, Math.sqrt(9.8 * k)], c * 4);
          if (!k || i === N / 2 || j === N / 2) continue;
          const d = (kx * -0.83 + kz * 0.56) / k,
            spread = 0.08 + d * d * (d < 0 ? 0.15 : 1),
            band = clamp((k * long) / TAU - 1, 0, 1) * Math.exp(-Math.pow((k * short) / TAU, 2)) * spread,
            a = Math.sqrt(band / (k * k * k * k) / 2);
          own[c * 2] = gauss() * a;
          own[c * 2 + 1] = gauss() * a;
        }
      let sum = 0;
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const c = j * N + i,
            m = ((N - j) % N) * N + ((N - i) % N),
            k = wave[c * 4 + 2];
          h0.set([own[c * 2], own[c * 2 + 1], own[m * 2], own[m * 2 + 1]], c * 4);
          sum += k * k * (own[c * 2] ** 2 + own[c * 2 + 1] ** 2 + own[m * 2] ** 2 + own[m * 2 + 1] ** 2);
        }
      const scale = slope / Math.sqrt(sum);
      for (let i = 0; i < h0.length; i++) h0[i] *= scale;

      const {
        Fn,
        float,
        uint,
        vec2,
        vec4,
        uvec2,
        instanceIndex,
        instancedArray,
        textureStore,
        select,
        cos,
        sin,
        max,
        clamp: limit,
      } = TSL;
      const H0 = instancedArray(h0, "vec4"),
        WAVE = instancedArray(wave, "vec4"),
        buffers = () => [instancedArray(CELLS, "vec4"), instancedArray(CELLS, "vec4")];
      const A = buffers(),
        B = whitecaps ? buffers() : null;
      const clock = TSL.uniform(0),
        gain = TSL.uniform(1),
        fade = TSL.uniform(1),
        breaksAt = TSL.uniform(0);

      /* the waves as they stand now. Each complex number carries two real fields */
      const spectrum = Fn(() => {
        const h = H0.element(instanceIndex),
          w = WAVE.element(instanceIndex);
        const cs = cos(w.w.mul(clock)),
          sn = sin(w.w.mul(clock));
        const re = h.x.add(h.z).mul(cs).add(h.y.add(h.w).mul(sn)),
          im = h.y.sub(h.w).mul(cs).add(h.z.sub(h.x).mul(sn));
        const k = max(w.z, 1e-6),
          xx = w.x.mul(w.x).div(k).negate(),
          zz = w.y.mul(w.y).div(k).negate(),
          xz = w.x.mul(w.y).div(k).negate();
        const slopes = vec2(w.x.negate().mul(im).sub(w.y.mul(re)), w.x.mul(re).sub(w.y.mul(im)));
        A[0].element(instanceIndex).assign(vec4(slopes, re.sub(xz.mul(im)), im.add(xz.mul(re))));
        if (B)
          B[0]
            .element(instanceIndex)
            .assign(vec4(xx.mul(re).sub(zz.mul(im)), xx.mul(im).add(zz.mul(re)), 0, 0));
      })().compute(CELLS);

      /* Stockham's FFT: sixteen passes, along the rows then down the columns, ending where it began */
      function passes([x, y]) {
        const list = [];
        let src = x,
          dst = y;
        for (const down of [false, true])
          for (let step = 1; step < N; step *= 2) {
            const from = src,
              to = dst;
            list.push(
              Fn(() => {
                const n = uint(N),
                  col = instanceIndex.mod(n),
                  row = instanceIndex.div(n),
                  o = down ? row : col;
                const pos = o.mod(uint(step * 2)),
                  k = pos.mod(uint(step)),
                  j = o
                    .div(uint(step * 2))
                    .mul(uint(step))
                    .add(k);
                const at = (m) => (down ? m.mul(n).add(col) : row.mul(n).add(m));
                const a = from.element(at(j)),
                  b = from.element(at(j.add(uint(N / 2))));
                const angle = float(k).mul(TAU / (step * 2)),
                  c = cos(angle),
                  s = sin(angle);
                const turned = vec4(
                  b.x.mul(c).sub(b.y.mul(s)),
                  b.x.mul(s).add(b.y.mul(c)),
                  b.z.mul(c).sub(b.w.mul(s)),
                  b.z.mul(s).add(b.w.mul(c)),
                );
                to.element(instanceIndex).assign(
                  a.add(turned.mul(select(pos.lessThan(uint(step)), float(1), float(-1)))),
                );
              })().compute(CELLS),
            );
            [src, dst] = [dst, src];
          }
        return list;
      }

      const texture = paintable(N, N),
        foam = whitecaps ? instancedArray(CELLS, "float") : null;
      const paint = Fn(() => {
        const a = A[0].element(instanceIndex);
        const at = uvec2(instanceIndex.mod(uint(N)), instanceIndex.div(uint(N)));
        let white = float(0),
          height = float(0);
        if (B) {
          const b = B[0].element(instanceIndex),
            squeeze = gain.mul(1.8);
          const shear = a.w.mul(squeeze),
            J = b.x.mul(squeeze).add(1).mul(b.y.mul(squeeze).add(1)).sub(shear.mul(shear));
          const born = limit(breaksAt.sub(J).mul(5), 0, 1);
          white = max(foam.element(instanceIndex).mul(fade), born).toVar();
          foam.element(instanceIndex).assign(white);
          height = a.z.mul(gain);
        }
        textureStore(texture, at, vec4(a.x.mul(gain), a.y.mul(gain), white, height));
      })().compute(CELLS);

      const work = [spectrum, ...passes(A), ...(B ? passes(B) : []), paint];
      return { texture, work, clock, gain, fade, breaksAt };
    }

    const ripple = tile({ L: 16, short: 0.16, long: 2, slope: 0.085 }),
      chop = tile({ L: 64, short: 1.3, long: 10.5, slope: 0.075, whitecaps: true });
    return {
      ripple: ripple.texture,
      chop: chop.texture,
      step(dt) {
        ripple.clock.value = chop.clock.value = seaT;
        ripple.gain.value = clamp(0.35 + wx.wind * 0.9 + wx.rain * 0.2, 0.35, 1.5);
        chop.gain.value = clamp(wx.sea, 0.15, 2);
        chop.fade.value = Math.exp(-dt / 2.2);
        chop.breaksAt.value = lerp(0.05, 0.4, smooth(0.8, 1.9, wx.sea));
        renderer.compute(ripple.work);
        renderer.compute(chop.work);
      },
    };
  })();
