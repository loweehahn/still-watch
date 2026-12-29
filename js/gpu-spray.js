"use strict";
/* ---------- fine spray on the graphics chip (WebGPU only) ----------
   Every splash the boat already makes scatters a handful of much smaller drops round itself. The processor only
   says where; the graphics chip flies them, so there can be tens of thousands. */
if (GPU.on)
  GPU.spray = (function () {
    const DROPS = 98304,
      EVENTS = 512,
      EACH = 12;
    const {
      Fn,
      If,
      float,
      uint,
      vec2,
      vec3,
      vec4,
      instanceIndex,
      instancedArray,
      hash,
      max,
      min,
      mix,
      exp,
      pow,
      dot,
      length,
      normalize,
      smoothstep,
      sqrt,
    } = TSL;
    const where = new Float32Array(EVENTS * 4),
      going = new Float32Array(EVENTS * 4);
    const eventAt = instancedArray(where, "vec4"),
      eventGo = instancedArray(going, "vec4"),
      place = instancedArray(DROPS, "vec4") /* xyz and age 0..1 */,
      flight = instancedArray(DROPS, "vec4"); /* velocity and how many seconds it lasts */
    const count = TSL.uniform(0, "uint"),
      first = TSL.uniform(0, "uint"),
      salt = TSL.uniform(0, "uint"),
      dt = TSL.uniform(0),
      flow = TSL.uniform(0),
      drift = TSL.uniform(0);

    const clear = Fn(() => {
      place.element(instanceIndex).assign(vec4(0, -99, 0, 2));
    })().compute(DROPS);

    const spawn = Fn(() => {
      const e = instanceIndex.div(uint(EACH));
      If(e.lessThan(count), () => {
        const slot = first.add(instanceIndex).mod(uint(DROPS)),
          seed = instanceIndex.add(salt);
        const r = (k) => hash(seed.add(uint(k * 7919))).sub(0.5);
        const at = eventAt.element(e),
          go = eventGo.element(e);
        const scatter = vec3(r(1), r(2), r(3)),
          speed = length(go.xyz).mul(0.35).add(0.7);
        place.element(slot).assign(vec4(at.xyz.add(vec3(r(4), r(5), r(6)).mul(0.7)), 0));
        flight
          .element(slot)
          .assign(vec4(go.xyz.mul(r(7).mul(0.7).add(0.95)).add(scatter.mul(speed)), go.w.mul(r(8).add(1.1))));
      });
    })().compute(EVENTS * EACH);

    const fly = Fn(() => {
      const p = place.element(instanceIndex);
      If(p.w.lessThan(1), () => {
        const f = flight.element(instanceIndex),
          slow = exp(dt.mul(-0.9));
        const swirl = vec3(
          hash(instanceIndex.add(salt)).sub(0.5),
          0,
          hash(instanceIndex.add(salt).add(uint(31))).sub(0.5),
        ).mul(dt.mul(5));
        const v = vec3(
          mix(flow.mul(0.6), f.x, slow),
          f.y.mul(slow).sub(dt.mul(9.8)),
          mix(drift, f.z, slow),
        ).add(swirl);
        const at = p.xyz.add(v.mul(dt));
        const gone = v.y.lessThan(0).and(at.y.lessThan(seaHeight(at.xz).sub(0.1)));
        f.assign(vec4(v, f.w));
        p.assign(vec4(at, gone.select(float(2), p.w.add(dt.div(f.w)))));
      });
    })().compute(DROPS);

    /* each drop is a short streak along its flight */
    const mat = new THREE.NodeMaterial();
    Object.assign(mat, { transparent: true, depthWrite: false, fog: false });
    const vLit = TSL.varyingProperty("float", "dLit"),
      vAt = TSL.varyingProperty("vec2", "dAt"),
      vRay = TSL.varyingProperty("vec3", "dRay"),
      vAlpha = TSL.varyingProperty("float", "dA");
    mat.vertexNode = TSL.Fn(() => {
      const {
        attribute,
        positionGeometry,
        cameraViewMatrix,
        cameraProjectionMatrix,
        cameraWorldMatrix,
        cameraPosition,
      } = TSL;
      const p = place.toAttribute(),
        f = flight.toAttribute();
      const live = float(1).sub(TSL.step(1, p.w));
      const mv = cameraViewMatrix.mul(vec4(p.xyz, 1)),
        depth = max(mv.z.negate(), 0.1);
      const size = hash(instanceIndex).mul(0.045).add(0.025),
        least = depth.mul(0.0011),
        wide = max(size, least).mul(live);
      const v = cameraViewMatrix.mul(vec4(f.x.sub(flow.mul(0.6)), f.y, f.z, 0)).xy,
        speed = length(v),
        dir = v.div(max(speed, 0.05)),
        stretch = min(speed.mul(0.028), wide.mul(6));
      const corner = positionGeometry.xy,
        side = vec2(dir.y, dir.x.negate());
      const off = side
        .mul(corner.x)
        .mul(wide)
        .add(dir.mul(corner.y).mul(wide.add(stretch.mul(live))));
      const view = vec4(mv.x.add(off.x), mv.y.add(off.y), mv.z, 1);
      vAt.assign(corner);
      vRay.assign(cameraWorldMatrix.mul(view).xyz.sub(cameraPosition));
      vLit.assign(
        hash(instanceIndex.add(uint(5)))
          .mul(0.3)
          .add(0.8),
      );
      vAlpha.assign(
        float(1)
          .sub(smoothstep(0.55, 1, p.w))
          .mul(min(size.div(least), 1).mul(0.6).add(0.15))
          .mul(smoothstep(1, 5, depth))
          .mul(live),
      );
      return cameraProjectionMatrix.mul(view);
    })();
    mat.fragmentNode = TSL.Fn(() => {
      const one = float(1),
        ray = normalize(vRay),
        d = length(vAt).mul(2);
      const sun = U.uSunCol
        .mul(one.sub(U.uOver.mul(0.8)))
        .mul(smoothstep(-0.06, 0.12, U.uSunDir.y))
        .mul(
          pow(max(dot(ray, U.uSunDir), 0), 7)
            .mul(0.85)
            .add(0.2),
        );
      let col = mix(U.uHorizon, U.uZenith, 0.3).mul(0.74).add(U.uDay.mul(0.13).add(0.04)).add(sun).mul(vLit);
      col = mix(col, U.uHorizon, one.sub(exp(pow(length(vRay).mul(U.uFog), 1.6).negate())));
      return vec4(min(col, vec3(0.98)), vAlpha.mul(one.sub(smoothstep(0.5, 1, d))).mul(0.75));
    })();
    const quad = new THREE.PlaneGeometry(1, 1),
      g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute("position", quad.attributes.position);
    g.instanceCount = DROPS;
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    mesh.visible = false;
    scene.add(mesh);

    let waiting = 0,
      next = 0,
      idle = 99,
      cleared = false;
    return {
      mesh,
      /* a splash at p, thrown at v, lasting life seconds */
      burst(p, v, life) {
        if (waiting >= EVENTS) return;
        where.set([p.x, p.y, p.z, 0], waiting * 4);
        going.set([v.x, v.y, v.z, life], waiting * 4);
        waiting++;
      },
      get live() {
        return idle < 4;
      },
      step(seconds) {
        if (!cleared) {
          renderer.compute(clear);
          cleared = true;
        }
        idle = waiting ? 0 : idle + seconds;
        if (idle >= 4) return;
        dt.value = Math.min(seconds, 0.05);
        flow.value = -speed * 0.514;
        drift.value = wx.wind * 1.2;
        salt.value = (salt.value + 104729) >>> 0;
        count.value = waiting;
        first.value = next;
        if (waiting) {
          eventAt.value.needsUpdate = eventGo.value.needsUpdate = true;
          renderer.compute(spawn);
          next = (next + waiting * EACH) % DROPS;
          waiting = 0;
        }
        renderer.compute(fly);
      },
    };
  })();

/* the graphics chip's share of a frame */
function stepGpu(dt) {
  if (!GPU.on) return;
  const rich = cine.able && state.cine !== false;
  GPU.rich.value = rich ? 1 : 0;
  GPU.spray.mesh.visible = rich && !camUnder && GPU.spray.live;
  if (!rich) return;
  GPU.sea.step(dt);
  GPU.wake.step(dt);
  GPU.spray.step(dt);
}
