"use strict";
/* shown under the logo, so the player can tell which copy has loaded: raise it with every change pushed */
const VERSION = "2.69";
document.getElementById("version").textContent = "v" + VERSION;
const $ = (id) => document.getElementById(id);
const canvas = $("sea");
const TSL = THREE.TSL; /* three.js's shading language */
const renderer = window.gfx; /* made and started by the page, see index.html */

const TAU = Math.PI * 2,
  clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const rand = (a, b) => a + Math.random() * (b - a);
/* The shaders' clock starts over every LOOP seconds, to stay precise however long the app runs.
   Nothing jumps: texture drifts are multiples of 1/LOOP, and beat() tunes each sine to whole cycles. */
const LOOP = 10000,
  beat = (r) => ((Math.round((r * LOOP) / (Math.PI * 2)) * Math.PI * 2) / LOOP).toFixed(8);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z),
  C = (h) => new THREE.Color(h);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- settings ---------- */
const WEATHER = {
  Glassy: { sea: 0.28, cloud: 0.22, over: 0, fog: 0.00045, rain: 0, snow: 0, wind: 0.15, thunder: 0 },
  Fair: { sea: 0.75, cloud: 0.45, over: 0, fog: 0.0006, rain: 0, snow: 0, wind: 0.4, thunder: 0 },
  Overcast: { sea: 1.0, cloud: 0.85, over: 0.8, fog: 0.0011, rain: 0, snow: 0, wind: 0.55, thunder: 0 },
  Rain: { sea: 1.15, cloud: 0.95, over: 1, fog: 0.0024, rain: 1, snow: 0, wind: 0.65, thunder: 0 },
  Snow: { sea: 0.9, cloud: 0.95, over: 1, fog: 0.003, rain: 0, snow: 0.8, wind: 0.45, thunder: 0 },
  Ice: { sea: 0.45, cloud: 0.6, over: 0.5, fog: 0.0009, rain: 0, snow: 0, wind: 0.25, thunder: 0 },
  Fog: { sea: 0.4, cloud: 0.6, over: 0.7, fog: 0.0105, rain: 0, snow: 0, wind: 0.2, thunder: 0 },
  "Heavy swell": { sea: 2.1, cloud: 0.9, over: 0.85, fog: 0.0014, rain: 0.25, snow: 0, wind: 1, thunder: 0 },
  Storm: { sea: 1.6, cloud: 0.97, over: 1, fog: 0.0022, rain: 1, snow: 0, wind: 0.9, thunder: 1 },
};
