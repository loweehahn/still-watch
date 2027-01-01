"use strict";
/* ---------- the waterline: a lens that can be half in and half out of the sea ----------
   The lens is treated as a small upright port, R metres from its middle to its top. Wave heights across it give
   a wavy line: the screen above the line is drawn as if in air, below it as if in water. */
const LENS = {
  R: 0.9,
  line: new Array(17).fill(-1),
  split: false,
  h: 0,
  share: 0,
  rain: false,
  snow: false,
  gulls: [],
};
const lensRight = V3(0, 0, 0);
function readLens() {
  camera.updateMatrixWorld();
  const { x, y, z } = camera.position;
  LENS.h = waveHeight(x, z);
  camUnder = y < LENS.h;
  if (Math.abs(y - LENS.h) > 8) {
    LENS.line.fill(camUnder ? 2 : -1); /* nowhere near the surface */
  } else {
    lensRight.setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
    const half = LENS.R * camera.aspect;
    for (let i = 0; i < 17; i++) {
      const side = (i / 8 - 1) * half;
      const h = waveHeight(x + lensRight.x * side, z + lensRight.z * side);
      LENS.line[i] = 0.5 + (0.5 * (h - y)) / LENS.R; /* screen height, 0 at the bottom and 1 at the top */
    }
  }
  LENS.split = !LENS.line.every((v) => v <= 0) && !LENS.line.every((v) => v >= 1);
  LENS.share = LENS.line.reduce((sum, v) => sum + clamp(v, 0, 1), 0) / 17; /* how much is under water */
}
/* show the world as seen from one side of the surface */
function setSide(under) {
  U.uUnder.value = under ? 1 : 0;
  skySide(under);
  sea3.show(under);
  smallLife.show(!under);
  [droplets, sheets, mist].forEach((w) => {
    w.mesh.visible = !under;
  });
  smoke.pts.visible = !under;
  if (GPU.on) GPU.spray.mesh.visible = !under && GPU.rich.value > 0 && GPU.spray.live;
  rain.visible = !under && LENS.rain;
  bolt.mesh.visible = !under && bolt.on;
  snowfall.pts.visible = !under && LENS.snow;
  gulls.forEach((b, i) => {
    b.g.visible = !under && LENS.gulls[i];
  });
  rig.cav.pts.visible = under && rig.cav.u.uK.value > 0.02;
  if (under) {
    waterTint(scene.fog.color, camera.position.y, 0.5);
    scene.fog.density = 0.018;
  } else {
    scene.fog.color.copy(U.uHorizon.value);
    scene.fog.density = wx.fog * 0.8;
  }
}
