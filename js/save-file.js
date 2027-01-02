"use strict";
/* ---------- the save file: take her to another browser or address ---------- */
const exportName = () => "still-watch-" + new Date().toLocaleDateString("en-CA") + ".json";
$("bExport").onclick = async () => {
  save();
  const data = JSON.stringify(
    { app: "still-watch", format: 1, exported: new Date().toISOString(), state, log: kept() },
    null,
    1,
  );
  try {
    if (window.claude) {
      /* the claude.ai page has to ask its host to save */
      const d = await window.claude.use("downloads");
      if (!d) throw 0;
      await d.save({ filename: exportName(), data });
    } else {
      const url = URL.createObjectURL(new Blob([data], { type: "application/json" })),
        a = document.createElement("a");
      a.href = url;
      a.download = exportName();
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
    log("Save file written.");
  } catch (e) {
    log("The save file was not written.");
  }
};
/* only known settings, of the right kind and within range, are taken from a file */
function readSave(text) {
  const file = JSON.parse(text),
    from = file && file.state;
  if (!file || file.app !== "still-watch" || !from || typeof from !== "object") throw 0;
  const to = { v: 2 },
    num = (k, lo, hi) => {
      if (Number.isFinite(from[k])) to[k] = clamp(from[k], lo, hi);
    };
  const pick = (k, list) => {
    if (list.includes(from[k])) to[k] = from[k];
  };
  pick("view", VIEWS);
  pick("weather", Object.keys(WEATHER).concat("Live"));
  pick("speed", Object.keys(SPEEDS));
  pick("surfaceSpeed", Object.keys(SPEEDS));
  pick("rate", Object.keys(RATES));
  pick("dive", ["Surface", "Periscope depth", "Set depth"]);
  num("hour", 0, 24);
  num("course", 0, 360);
  if (isDate(from.date)) to.date = from.date;
  num("depth", 20, DESIGN);
  num("batt", 0, 1);
  num("at", 0, Date.now());
  Object.entries(AIR).forEach(([k, [lo, hi]]) => num(k, lo, hi));
  ["snort", "motors", "captain", "cine"].forEach((k) => {
    if (typeof from[k] === "boolean") to[k] = from[k];
  });
  const pl = from.place;
  if (pl && Number.isFinite(pl.lat) && Number.isFinite(pl.lon))
    to.place = {
      lat: clamp(pl.lat, -90, 90),
      lon: clamp(pl.lon, -180, 180),
      name: String(pl.name || "").slice(0, 80),
    };
  if (to.place && Number.isFinite(pl.offset)) to.place.offset = clamp(pl.offset, -43200, 50400);
  const meet = checkMeet(from.meet);
  if (meet) to.meet = meet;
  const entries = (Array.isArray(file.log) ? file.log : [])
    .filter((e) => e && Number.isFinite(e.at) && typeof e.text === "string")
    .slice(-500)
    .map((e) => ({
      at: e.at,
      text: e.text.slice(0, 300),
      ...(Number.isFinite(e.z) ? { z: clamp(e.z, -43200, 50400) } : {}),
    }));
  return { state: to, log: entries };
}
let incoming = null;
const closeAsk = () => {
  incoming = null;
  $("ask").hidden = true;
};
$("bImport").onclick = () => {
  $("saveFile").value = "";
  $("saveFile").click();
};
$("saveFile").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    if (f.size > 1e6) throw 0;
    incoming = readSave(await f.text());
  } catch (err) {
    closeAsk();
    log("That is not a Still Watch save file.");
    return;
  }
  const at = incoming.state.at,
    pc = (v) => (Number.isFinite(v) ? Math.round(v * 100) + "%" : "unknown");
  $("askText").textContent =
    "Replace this boat with the save" +
    (at ? " of " + new Date(at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "") +
    " (fuel " +
    pc(incoming.state.fuel === undefined ? 1 : incoming.state.fuel) +
    ", battery " +
    pc(incoming.state.batt) +
    ")? Time since then will be counted.";
  $("ask").hidden = false;
  wake();
};
$("bKeep").onclick = closeAsk;
$("bReplace").onclick = () => {
  if (!incoming) return;
  try {
    frozen = true;
    localStorage.setItem("still-watch", JSON.stringify(incoming.state));
    localStorage.setItem(LOGKEY, JSON.stringify(incoming.log));
    location.reload();
  } catch (e) {
    frozen = false;
    closeAsk();
    log("This browser would not store the save.");
  }
};
$("bCine").onclick = () => {
  if (!cine.able) {
    log("This browser cannot draw the cinematic effects.");
    return;
  }
  state.cine = state.cine === false;
  save();
  cine.use(state.cine);
  $("bCine").setAttribute("aria-pressed", state.cine);
};
$("bFull").onclick = () => {
  const d = document;
  try {
    const p = d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen();
    p && p.catch(() => log("Full screen is not available in this view."));
  } catch (e) {
    log("Full screen is not available in this view.");
  }
};
let idleTimer,
  hidden = false;
function wake() {
  if (hidden) return;
  document.body.classList.remove("idle");
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (!$("dock").matches(":hover") && !$("dock").querySelector(":focus-visible"))
      document.body.classList.add("idle");
    else wake();
  }, 3000);
}
function hide(v) {
  hidden = v;
  clearTimeout(idleTimer);
  document.body.classList.toggle("idle", v);
  document.body.classList.toggle("bare", v);
  if (!v) wake();
}
$("bHide").onclick = () => hide(true);
function fold(v) {
  state.folded = v;
  $("dock").classList.toggle("folded", v);
  $("bDock").setAttribute("aria-expanded", !v);
  $("bDock").textContent = v ? "Show controls" : "Hide controls";
}
$("bDock").onclick = () => {
  fold(!state.folded);
  save();
};
fold(!!state.folded);
/* the log and the button sit just above the controls, whatever height they are */
new ResizeObserver(() => {
  const h = $("dock").offsetHeight;
  document.body.style.setProperty("--dock", (h ? h + 28 : 60) + "px");
}).observe($("dock"));
addEventListener("keydown", (e) => {
  if (e.target.id === "metPlace") {
    wake();
    return;
  }
  if (e.key === "h" || e.key === "H") hide(!hidden);
  else if (e.key === "Escape" && hidden) hide(false);
  else wake();
});
addEventListener("pointermove", wake);

const pointers = new Map();
let pinch = 0,
  moved = 0;
canvas.addEventListener("pointerdown", (e) => {
  if (hidden) {
    hide(false);
    return;
  }
  wake();
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  pinch = 0;
});
canvas.addEventListener("pointermove", (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x,
    dy = e.clientY - p.y;
  p.x = e.clientX;
  p.y = e.clientY;
  if (pointers.size > 1) {
    const [a, b] = [...pointers.values()],
      d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch) {
      if (cam.shot === "Screws") cam.sd = clamp((cam.sd * pinch) / d, 8, 32);
      else if (cam.shot === "Bridge") cam.bd = clamp((cam.bd * pinch) / d, 4, 22);
      else cam.dist = clamp((cam.dist * pinch) / d, 35, 200);
    }
    pinch = d;
    return;
  }
  if (cam.shot === "Tower" || (cam.shot === "Periscope" && scopeUp())) {
    cam.lookYaw -= dx * 0.004;
    cam.lookPitch = clamp(cam.lookPitch + dy * 0.003, -0.6, 0.7);
  } else if (cam.shot === "Bridge") {
    cam.by += dx * 0.005;
    cam.bp = clamp(cam.bp + dy * 0.004, 0.05, 1.4);
  } else if (cam.shot === "Screws") {
    cam.sy += dx * 0.005;
    cam.sp = clamp(cam.sp + dy * 0.004, -0.7, 0.45);
  } else {
    cam.yaw += dx * 0.005;
    cam.pitch = clamp(cam.pitch + dy * 0.003, cam.under ? -0.7 : 0.015, 1.2);
  }
});
["pointerup", "pointercancel"].forEach((t) =>
  canvas.addEventListener(t, (e) => {
    pointers.delete(e.pointerId);
    pinch = 0;
  }),
);
canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    const f = Math.exp(e.deltaY * 0.001);
    if (cam.shot === "Screws") cam.sd = clamp(cam.sd * f, 8, 32);
    else if (cam.shot === "Bridge") cam.bd = clamp(cam.bd * f, 4, 22);
    else cam.dist = clamp(cam.dist * f, 35, 200);
  },
  { passive: false },
);
