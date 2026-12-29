"use strict";
/* ---------- the moon: phase from the ship's date, and the light it gives once cloud is allowed for ---------- */
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14) / 864e5 /* a known new moon, in days */,
  SYNODIC = 29.530589;
const moon = { phase: 0, lit: 0, cover: 0, light: 0, seen: -1 };
/* 0 is new, 0.5 is full. A mean month, so it can be out by some hours. */
function moonPhase(date, hour) {
  const utc = Date.parse(date + "T00:00:00Z") / 864e5 + hour / 24 + new Date().getTimezoneOffset() / 1440;
  const months = (utc - NEW_MOON) / SYNODIC;
  return months - Math.floor(months);
}
function moonName(p) {
  const lit = Math.round((1 - Math.cos(p * TAU)) * 50);
  if (lit <= 1) return "New";
  if (lit >= 99) return "Full";
  return (p < 0.5 ? "Waxing " : "Waning ") + lit + "%";
}
/* the sky shader's cloud noise read back here, so the light fails when the cloud you can see crosses the moon */
function cloudNoise(u, v) {
  const N = 256,
    d = ripples.image.data,
    x = u * N - 0.5,
    y = v * N - 0.5,
    i = Math.floor(x),
    j = Math.floor(y);
  const at = (i, j) => d[((((j % N) + N) % N) * N + (((i % N) + N) % N)) * 4 + 2] / 255;
  return lerp(lerp(at(i, j), at(i + 1, j), x - i), lerp(at(i, j + 1), at(i + 1, j + 1), x - i), y - j);
}
function cloudAt(x, y, z) {
  const px = x / (y + 0.16),
    py = z / (y + 0.16),
    t = T % LOOP;
  const n =
    cloudNoise(px * 0.055 + t * 0.0011, py * 0.055) * 0.55 +
    cloudNoise(px * 0.16 + t * 0.0023, py * 0.16 + 0.31) * 0.3 +
    cloudNoise(px * 0.47 + 0.7, py * 0.47 + t * 0.0031) * 0.15;
  return smooth(0.72 - wx.cloud * 0.36, 0.86 - wx.cloud * 0.2, n);
}
/* places the moon in the sky and works out how much it lights the night, from 0 to 1 */
function updateMoon(turn) {
  moon.phase = moonPhase(state.date, state.hour);
  moon.lit = (1 - Math.cos(moon.phase * TAU)) / 2;
  /* it trails the sun by its phase: a new moon goes round with the sun, a full one rises as the sun sets */
  const { e, a } = skyAngles((solarHour(state.hour) - moon.phase * 24 + 48) % 24),
    height = e * 0.6 /* kept low enough to be seen from the deck */,
    az = a - turn,
    dir = U.uMoonDir.value.set(
      Math.cos(height) * Math.cos(az),
      Math.sin(height),
      Math.cos(height) * Math.sin(az),
    );
  let cloud = 0;
  for (const [dx, dy] of [
    [0, 0],
    [0.02, 0],
    [-0.02, 0],
    [0, 0.02],
    [0, -0.02],
  ])
    cloud += cloudAt(dir.x + dx, Math.max(dir.y + dy, 0.02), dir.z) / 5;
  const cover = Math.max(cloud, wx.over),
    jumped = moon.seen < 0 || Math.abs(T - moon.seen) > 1;
  moon.cover += (cover - moon.cover) * (jumped ? 1 : 1 - Math.exp(-(T - moon.seen) / 1.5));
  moon.seen = T;
  /* a half moon gives far less than half the light of a full one */
  moon.light = Math.pow(moon.lit, 1.8) * smooth(-0.02, 0.2, dir.y) * (1 - 0.88 * moon.cover);
  U.uPhase.value = moon.phase;
  U.uMoon.value = moon.light;
}
