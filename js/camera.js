"use strict";
/* ---------- camera ---------- */
let baseFov = 52;
/* at periscope depth the Orbit view can be dragged anywhere, above or below; this is where a dive leaves it */
const DIVE_PITCH = 0.02;
const cam = {
  yaw: 0,
  pitch: 0.17,
  dist: 74,
  lookYaw: 0,
  lookPitch: -0.09,
  blend: 1,
  from: V3(0, 0, 0),
  fromT: V3(0, 0, 0),
  pos: V3(0, 14, 60),
  target: V3(0, 4, 0),
  shot: "Orbit",
  shotAge: 0,
  under: false,
  fov: 52,
  mode: "above",
  sy: 1.9,
  sp: -0.04,
  sd: 12,
  by: -1.2,
  bp: 0.98,
  bd: 7.5,
}; /* sy, sp, sd: the look round the screws */
const daylight = { rise: 6, set: 18 };
/* clock time on a day where sunrise reads as 6 and sunset as 18 */
function solarHour(clockHour) {
  const len = (daylight.set - daylight.rise + 24) % 24 || 12,
    since = (clockHour - daylight.rise + 24) % 24;
  return (since < len ? 6 + (12 * since) / len : 18 + (12 * (since - len)) / (24 - len)) % 24;
}
const skyAngles = (h) => ({
  e: Math.sin(((h - 6) / 12) * Math.PI) * 0.85,
  /* a compass bearing, clockwise from north: rises in the east, south at noon, sets in the west */
  a: Math.PI + ((h - 12) / 12) * Math.PI,
});
const sunAngles = (clockHour) => skyAngles(solarHour(clockHour));
/* `course` is not set up until a later file, so the first look towards the sun reads the saved one */
cam.yaw =
  sunAngles(state.hour).a -
  ((Number.isFinite(state.course) ? state.course : 247) * Math.PI) / 180 +
  Math.PI +
  0.55;
function changeShot(name) {
  cam.shot = name;
  cam.shotAge = 0;
  cam.blend = 0;
  cam.from.copy(cam.pos);
  cam.fromT.copy(cam.target);
  if (name === "Tower" || name === "Periscope") {
    cam.lookYaw = 0;
    cam.lookPitch = -0.09;
  }
}
const wantP = V3(0, 0, 0),
  wantT = V3(0, 0, 0);
const scopeUp = () => sub.d < 17.5;
function updateCamera(dt) {
  /* which side of the surface to watch from; crossing it takes a few seconds */
  const below =
    cam.shot === "Screws"
      ? true
      : cam.shot === "Periscope" && scopeUp()
        ? false
        : cam.shot === "Orbit" || cam.shot === "Tower" || cam.shot === "Bridge" || cam.shot === "Periscope"
          ? sub.d > (cam.under ? 10.4 : 11.5)
          : sub.d > (cam.under ? 18 : 21);
  const was = cam.mode === "free";
  const free = cam.shot === "Orbit" && sub.d > (was ? 10.4 : 11.5) && sub.d < (was ? 18 : 17.5);
  const mode = free ? "free" : below ? "under" : "above";
  cam.under = free || below;
  if (mode !== cam.mode) {
    if (mode === "free") cam.pitch = Math.min(cam.pitch, DIVE_PITCH);
    else if (was && mode === "above") cam.pitch = Math.max(cam.pitch, 0.17);
    cam.mode = mode;
    cam.blend = 0;
    cam.from.copy(cam.pos);
    cam.fromT.copy(cam.target);
  }
  if (state.view === "Drift") {
    if (cam.shotAge > 26) {
      const o = ["Orbit", "Waterline", "Gull"].filter((v) => v !== cam.shot);
      changeShot(o[Math.floor(rand(0, o.length))]);
    }
    if (!reduced) cam.yaw += dt * 0.025;
  }
  cam.shotAge += dt;
  const s = cam.shot === "Periscope" && !scopeUp() ? "Orbit" : cam.shot;
  let fov = baseFov;
  /* the Pelican view looks a long way astern through a lens, as a lookout would */
  if (s === "Rendezvous" && cow.g.position.x < -150) fov = baseFov * 0.45;
  if (s === "Periscope") {
    wantP.set(3.95, YT + 8.25 + hoist.attack.position.y, 0).applyMatrix4(boat.matrixWorld);
    const cp = Math.cos(cam.lookPitch * 0.5);
    fov = baseFov * 0.62; /* the horizon is held level by the operator */
    wantT.set(
      wantP.x + Math.cos(cam.lookYaw) * cp * 50,
      wantP.y + Math.sin(cam.lookPitch * 0.5) * 50,
      wantP.z + Math.sin(cam.lookYaw) * cp * 50,
    );
  } else if (s === "Tower") {
    wantP.set(4.3, 7.15, -0.55).applyMatrix4(boat.matrixWorld);
    const cp = Math.cos(cam.lookPitch);
    wantT
      .set(
        4.3 + Math.cos(cam.lookYaw) * cp * 20,
        7.15 + Math.sin(cam.lookPitch) * 20,
        -0.55 + Math.sin(cam.lookYaw) * cp * 20,
      )
      .applyMatrix4(boat.matrixWorld);
  } else if (s === "Bridge") {
    /* looking down on the hatch */
    const d = cam.bd * Math.max(1, Math.min(1.7, 1.1 / camera.aspect)),
      cp = Math.cos(cam.bp);
    wantP
      .set(
        HATCH.x + Math.cos(cam.by) * cp * d,
        HATCH.y + 0.55 + Math.sin(cam.bp) * d,
        Math.sin(cam.by) * cp * d,
      )
      .applyMatrix4(boat.matrixWorld);
    wantT.set(HATCH.x, HATCH.y + 0.55, 0).applyMatrix4(boat.matrixWorld);
    const top = waveHeight(wantP.x, wantP.z);
    wantP.y = below ? Math.min(wantP.y, top - 1) : Math.max(wantP.y, top + 1);
  } else if (s === "Screws") {
    /* under the stern, whatever the boat is doing */
    const d = cam.sd * Math.max(1, Math.min(1.7, 1.1 / camera.aspect)),
      cp = Math.cos(cam.sp);
    wantP
      .set(-33.2 + Math.cos(cam.sy) * cp * d, -2.8 + Math.sin(cam.sp) * d, Math.sin(cam.sy) * cp * d)
      .applyMatrix4(boat.matrixWorld);
    wantT.set(-33.4, -2.7, 0).applyMatrix4(boat.matrixWorld);
    wantP.y = Math.min(wantP.y, waveHeight(wantP.x, wantP.z) - 1);
  } else if (free) {
    /* one unbroken sweep from deep below, through the surface, to high above: distance and aim change smoothly
       with height, and the camera slows near the water so it can be rested half in and half out */
    const wide = Math.max(1, Math.min(1.7, 1.1 / camera.aspect)),
      sp = Math.sin(cam.pitch),
      under = cam.dist * 0.74 * wide,
      over = cam.dist * lerp(1, 0.5, smooth(10, 14, sub.d)) * wide,
      w = smooth(-4, 6, sinkY + 0.5 + sp * under),
      d = lerp(under, over, w),
      ty = lerp(sinkY + 0.5, Math.max(sinkY + 4, 1.2), w),
      y = ty + sp * d,
      across = Math.cos(cam.pitch) * d;
    wantP.set(Math.cos(cam.yaw) * across, y - 0.88 * 6 * Math.tanh(y / 6), Math.sin(cam.yaw) * across);
    wantT.set(lerp(0, lerp(0, 3, 1 - topside), w), ty, 0);
  } else {
    let d = cam.dist,
      p = cam.pitch,
      ty = 4;
    if (s === "Waterline") {
      d *= 0.7;
      p = sub.d > 21 ? -0.22 : 0.012;
      ty = 3.2;
    }
    if (s === "Gull") {
      d *= 1.7;
      p = 0.62;
      ty = 0;
    }
    if (below) d *= 0.74;
    else if (sub.d > 10) d *= lerp(1, 0.5, smooth(10, 14, sub.d)); /* closer when only the masts show */
    ty = below ? sinkY + (s === "Gull" ? -1 : 0.5) : Math.max(sinkY + ty, 1.2);
    d *= Math.max(1, Math.min(1.7, 1.1 / camera.aspect));
    wantP.set(Math.cos(cam.yaw) * Math.cos(p) * d, ty + Math.sin(p) * d, Math.sin(cam.yaw) * Math.cos(p) * d);
    wantT.set(below ? 0 : lerp(0, 3, 1 - topside), ty, 0);
    if (s === "Rendezvous" && cow.g.position.x < -150) {
      /* she is far astern: look at her over our own boat, as a lookout would */
      const x = cow.g.position.x,
        z = cow.g.position.z,
        back = (95 * cam.dist) / 74 / Math.hypot(x, z);
      wantP.set(-x * back, 26 * (cam.dist / 74), -z * back);
      wantT.set(x * 0.35, 0, z * 0.35);
    } else if (s === "Rendezvous") {
      /* both boats in one frame */
      const mx = Math.min(cow.g.position.x * 0.5, 90),
        mz = cow.g.position.z * 0.5;
      const more = Math.max(1, Math.min(2.6, (Math.abs(cow.g.position.x) + 60) / (cam.dist * 1.35)));
      const near = state.meet && state.meet.phase === "company" ? 0.7 : 1; /* close enough to see faces */
      wantP.x = wantP.x * 1.3 * more * near + mx;
      wantP.z = wantP.z * 1.3 * more * near + mz;
      wantP.y *= more * near;
      wantT.x += mx;
      wantT.z += mz;
    }
    const top = waveHeight(wantP.x, wantP.z);
    wantP.y = below ? Math.max(-139.5, Math.min(wantP.y, top - 1.6)) : Math.max(wantP.y, top + 1);
  }
  if (Math.abs(cam.fov - fov) > 0.05) {
    cam.fov += (fov - cam.fov) * (1 - Math.exp(-dt * 4));
    camera.fov = cam.fov;
    camera.updateProjectionMatrix();
  }
  cam.blend = Math.min(1, cam.blend + dt / (reduced ? 0.01 : 3.5));
  const k = smooth(0, 1, cam.blend);
  cam.pos.lerpVectors(cam.from, wantP, k);
  cam.target.lerpVectors(cam.fromT, wantT, k);
  camera.position.copy(cam.pos);
  camera.lookAt(cam.target);
  $("scope").classList.toggle("on", s === "Periscope" && cam.blend > 0.93);
  U.uFill.value = s === "Screws" ? cam.blend : 0;
  readLens();
  U.uEye.value =
    (1 + Math.max(0, -cam.pos.y) * 0.032) * (1 + (1 - dayness) * 1.6); /* eyes adjust to depth and to night */
  fill.position.copy(cam.pos);
  fill.position.y += 25;
  dome.position.copy(camera.position);
}

/* ---------- sky state by the hour ---------- */
const KEYS = [
  /* sun elevation, zenith, horizon, sun colour, cloud */ [-0.5, 0x0a1730, 0x233a57, 0x000000, 0x2a3b55],
  [-0.14, 0x13244a, 0x364a70, 0x6a3a30, 0x2a3350],
  [0, 0x2b4474, 0xdb8a66, 0xff7a3a, 0x8a6676],
  [0.16, 0x3d6ea3, 0xf0c795, 0xffc070, 0xe9c4ab],
  [0.45, 0x2f70b5, 0xb4d3e4, 0xfff0d0, 0xf2f4f4],
  [0.9, 0x2464ad, 0xa9cbe0, 0xfff6e2, 0xf5f7f8],
].map((k) => [k[0], ...k.slice(1).map(C)]);
const outCols = [U.uZenith, U.uHorizon, U.uSunCol, U.uCloudCol],
  greyTmp = C(0);
let dayness = 1;
function updateSky() {
  const { e, a } = sunAngles(state.hour),
    el = Math.sin(e);
  const turn = (course * Math.PI) / 180,
    az = a - turn; /* off the bow, starboard positive: the sky swings round as she turns */
  U.uSunDir.value.set(Math.cos(e) * Math.cos(az), el, Math.cos(e) * Math.sin(az));
  updateMoon(turn);
  let i = 0;
  while (i < KEYS.length - 2 && el > KEYS[i + 1][0]) i++;
  const A = KEYS[i],
    B = KEYS[i + 1],
    t = clamp((el - A[0]) / (B[0] - A[0]), 0, 1);
  outCols.forEach((u, j) => u.value.copy(A[j + 1]).lerp(B[j + 1], t));
  dayness = smooth(-0.14, 0.32, el);
  const grey = lerp(0.05, 0.6, dayness);
  greyTmp.setRGB(grey * 0.93, grey, grey * 1.06);
  U.uZenith.value.lerp(greyTmp, wx.over * 0.85);
  U.uHorizon.value.lerp(greyTmp.clone().multiplyScalar(1.12), wx.over * 0.8);
  U.uCloudCol.value.lerp(greyTmp.clone().multiplyScalar(0.82), wx.over * 0.8);
  U.uNight.value = 1 - smooth(-0.2, 0.02, el);
  /* after dark the moon sets how bright the night is: under half as bright without it, about twice with it full */
  const night = 1 - smooth(-0.14, 0.1, el),
    m = moon.light,
    glow = lerp(1, lerp(0.6, 2.1, m), night);
  outCols.forEach((u, j) => j !== 2 && u.value.multiplyScalar(glow)); /* all but the sun's own colour */
  U.uDay.value = dayness;
  U.uLight.value = dayness + 0.14 * m * night;
  const day = el > -0.04,
    lamp = lerp(0.1, 0.85, m),
    moonward = U.uMoonDir.value;
  sun.position.copy(day ? U.uSunDir.value : moonward).multiplyScalar(100);
  if (!day) sun.position.y = Math.max(sun.position.y, 6);
  sun.color.copy(day ? U.uSunCol.value : C(0x8fa8d0));
  sun.intensity = (day ? lerp(lamp, 1.05, smooth(-0.04, 0.2, el)) : lamp) * (1 - wx.over * 0.65) * Math.PI;
  amb.color.copy(U.uZenith.value).lerp(U.uHorizon.value, 0.5);
  amb.groundColor.setHex(0x0e232c).multiplyScalar(0.4 + dayness);
  amb.intensity = lerp(0.7, 1.05, dayness) * lerp(1, lerp(0.7, 1.3, m), night) * Math.PI;
  fill.intensity = lerp(0.25, 0.38, dayness) * lerp(1, lerp(0.5, 1.3, m), night) * Math.PI;
  scene.fog.color.copy(U.uHorizon.value);
}
