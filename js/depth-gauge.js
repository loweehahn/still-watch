/* The ordered depth dial: turn the brass marker to order a depth; the needle shows where the keel is now. */
/* The solid parts both instruments are built from, lit from the upper left: a thick case, domed screws, a
   raised bezel round a sunken face, a domed hub and curved glass. Each dial names its own gradients, as one
   that is hidden cannot lend them to the other. */
function gaugeArt(id) {
  const stops = (list) =>
    list.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("");
  /* across from the upper left to the lower right */
  const slope = (name, list) =>
    `<linearGradient id="${id}${name}" x1="0.15" y1="0.1" x2="0.85" y2="0.9">${stops(list)}</linearGradient>`;
  const dome = (name, list, cx = 0.5, cy = 0.5, r = 0.5) =>
    `<radialGradient id="${id}${name}" cx="${cx}" cy="${cy}" r="${r}">${stops(list)}</radialGradient>`;
  const url = (name) => `url(#${id}${name})`;
  const disc = (r, fill, more = "") => `<circle cx="60" cy="60" r="${r}" fill="${url(fill)}" ${more}/>`;
  let screws = "";
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * Math.PI) / 4,
      x = 60 + 55.2 * Math.cos(a),
      y = 60 + 55.2 * Math.sin(a),
      at = (dx, dy) => `cx="${(x + dx).toFixed(2)}" cy="${(y + dy).toFixed(2)}"`;
    screws +=
      `<circle ${at(0.5, 0.8)} r="2.7" fill="#000" opacity="0.6"/>` +
      `<circle ${at(0, 0)} r="2.4" fill="${url("Screw")}"/>` +
      `<path d="M${x.toFixed(2)} ${y.toFixed(2)}m-1.8 0h3.6" stroke="#1a1c1b" stroke-width="0.8" ` +
      `transform="rotate(${(i * 67) % 180} ${x.toFixed(2)} ${y.toFixed(2)})"/>`;
  }
  const body =
    `<defs>` +
    slope("Rim", [
      [0, "#aab0ab"],
      [0.3, "#4d524f"],
      [0.7, "#1a1c1b"],
      [1, "#050606"],
    ]) +
    slope("Flange", [
      [0, "#434846"],
      [1, "#17191a"],
    ]) +
    slope("Bezel", [
      [0, "#f4f6f1"],
      [0.35, "#99a098"],
      [0.65, "#3d413d"],
      [1, "#131413"],
    ]) +
    slope("Chamfer", [
      [0, "#020303"],
      [0.55, "#2e312f"],
      [1, "#c3c8c1"],
    ]) +
    dome(
      "Ivory",
      [
        [0, "#ece3c5"],
        [0.7, "#d9cda8"],
        [1, "#b3a37d"],
      ],
      0.42,
      0.38,
      0.66,
    ) +
    /* centred low and to the right, so the bezel's shadow lies deepest along the upper left */
    dome(
      "Shade",
      [
        [0.72, "#000", 0],
        [0.9, "#1a1204", 0.2],
        [1, "#0c0801", 0.72],
      ],
      0.54,
      0.57,
      0.56,
    ) +
    dome(
      "Screw",
      [
        [0, "#eef0ea"],
        [0.45, "#8b908a"],
        [1, "#2b2e2b"],
      ],
      0.35,
      0.3,
      0.75,
    ) +
    dome(
      "Brass",
      [
        [0, "#fff0bf"],
        [0.4, "#d8ad52"],
        [0.85, "#86621f"],
        [1, "#4e370d"],
      ],
      0.4,
      0.34,
      0.7,
    ) +
    /* even all round, for the knob that turns with its pointer */
    dome("Knob", [
      [0, "#fbe6a6"],
      [0.45, "#d8ad52"],
      [0.8, "#9a7229"],
      [1, "#4a340c"],
    ]) +
    `<linearGradient id="${id}Glare" x1="0" y1="0" x2="0" y2="1">${stops([
      [0, "#fff", 0.42],
      [1, "#fff", 0.02],
    ])}</linearGradient>` +
    `</defs>` +
    disc(59, "Rim", `stroke="#030404" stroke-width="1"`) +
    disc(57.3, "Flange") +
    screws +
    `<circle cx="60.4" cy="60.9" r="52.6" fill="#000" opacity="0.55"/>` +
    disc(52.4, "Bezel") +
    disc(50.9, "Chamfer") +
    disc(49.4, "Ivory");
  return {
    body,
    /* over the face and its lettering, under the pointers */
    shade: disc(49.4, "Shade", `pointer-events="none"`),
    hub:
      `<circle cx="60.9" cy="61.5" r="5.4" fill="#000" opacity="0.4"/>` +
      `<circle cx="60" cy="60" r="5" fill="${url("Brass")}" stroke="#3a2a0b" stroke-width="0.6"/>` +
      `<circle cx="60" cy="60" r="1.7" fill="${url("Screw")}" stroke="#2a1f0a" stroke-width="0.4"/>`,
    glass:
      `<g pointer-events="none">` +
      `<path d="M16.5 46A45.5 45.5 0 0 1 103.5 46Q60 25 16.5 46Z" fill="${url("Glare")}" opacity="0.5"/>` +
      `<path d="M31 99.5A48 48 0 0 0 89 99.5" fill="none" stroke="#fff" stroke-width="1.3" ` +
      `stroke-linecap="round" opacity="0.22"/></g>`,
    url,
  };
}
const depthGauge = (() => {
  const MIN = 20,
    TOP = 140,
    el = $("depth"),
    deg = (m) => -135 + (clamp(m, 0, TOP) / TOP) * 270,
    at = (m, r) => {
      const a = (deg(m) * Math.PI) / 180;
      return [(60 + r * Math.sin(a)).toFixed(2), (60 - r * Math.cos(a)).toFixed(2)];
    },
    line = (m, r1, r2, cls) => {
      const [x1, y1] = at(m, r1),
        [x2, y2] = at(m, r2);
      return `<line class="${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    };
  /* Drawn after the boat gauges of the time: a bolted case, a plain ivory face and a long black pointer */
  let face = "";
  for (let m = 0; m <= TOP; m += 2) {
    const major = m % 20 === 0,
      ten = m % 10 === 0;
    face += line(m, major ? 40.5 : ten ? 42.5 : 44.5, 47, major ? "tick major" : ten ? "tick ten" : "tick");
  }
  for (let m = 0; m <= TOP; m += 20) {
    const [x, y] = at(m, 33.5);
    face += `<text class="num" x="${x}" y="${y}">${m}</text>`;
  }
  const art = gaugeArt("dial");
  const [ax, ay] = at(DESIGN, 48.6),
    [bx, by] = at(TOP, 48.6),
    pointer =
      `<path d="M59.75 13H60.25L61.9 45L60.8 55L61 72H59L59.2 55L58.1 45Z"/>` +
      `<path d="M60 68a5 5 0 1 0 .01 0ZM60 71.4a2.2 2.2 0 1 1-.01 0Z" fill-rule="evenodd"/>`;
  el.innerHTML =
    `<svg viewBox="0 0 120 120" aria-hidden="true">` +
    art.body +
    face +
    `<path class="limit" d="M${ax} ${ay}A48.6 48.6 0 0 1 ${bx} ${by}"/>` +
    line(DESIGN, 40.5, 49.6, "danger") +
    `<text class="cap" x="60" y="44">TIEFENMESSER</text>` +
    `<text class="unit" x="60" y="77">Meter Wassersäule</text>` +
    `<text class="maker" x="60" y="93">PETREL</text>` +
    art.shade +
    `<g class="mark"><path d="M60 14L54.6 2.6H65.4Z" fill="${art.url("Brass")}"/></g>` +
    `<g class="ghost">${pointer}</g>` +
    /* the shadow is cast by the group outside, so that it falls the same way wherever the pointer lies */
    `<g class="lift"><g class="needle">${pointer}</g></g>` +
    art.hub +
    art.glass +
    `</svg>`;
  const mark = el.querySelector(".mark"),
    needle = el.querySelector(".needle"),
    ghost = el.querySelector(".ghost");
  let wash = 0; /* metres of water coming and going over the keel as the waves pass */
  function show(actual = 0) {
    needle.style.transform = `rotate(${deg(actual + wash)}deg)`;
    mark.style.transform = `rotate(${deg(state.depth)}deg)`;
    el.classList.toggle("idle", state.dive !== "Set depth");
    el.setAttribute("aria-valuenow", state.depth);
    el.setAttribute("aria-valuetext", "Ordered " + state.depth + " metres, now " + Math.round(actual));
  }
  let now = 0,
    turning = false,
    last = 0;
  function choose(m) {
    state.depth = clamp(Math.round(m), MIN, DESIGN);
    show(now);
  }
  /* the dive is ordered once the marker is let go, not at every metre it passes */
  function give() {
    if (state.dive !== "Set depth") order("Set depth");
    else log("New depth, " + state.depth + " metres.");
    save();
    show(now);
  }
  const angle = (e) => {
    const r = el.getBoundingClientRect();
    return (Math.atan2(e.clientX - r.x - r.width / 2, r.y + r.height / 2 - e.clientY) * 180) / Math.PI;
  };
  const turn = (a) => choose(((clamp(a, -135, 135) + 135) / 270) * TOP);
  /* a mouse resting on the face shows where a click would put the order, without giving it */
  function preview(e) {
    const on = !!e && !turning && e.pointerType !== "touch";
    if (on) {
      const m = clamp(Math.round(((clamp(angle(e), -135, 135) + 135) / 270) * TOP), MIN, DESIGN);
      ghost.style.transform = `rotate(${deg(m)}deg)`;
    }
    ghost.classList.toggle("on", on);
  }
  el.onpointerleave = () => preview();
  el.onpointerdown = (e) => {
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    el.focus();
    turning = true;
    preview();
    last = clamp(angle(e), -135, 135);
    turn(last);
  };
  el.onpointermove = (e) => {
    if (!turning) return preview(e);
    const a = angle(e);
    /* crossing the gap at the foot of the dial must not swing from one end to the other */
    if (Math.abs(a - last) > 180) return;
    last = clamp(a, -135, 135);
    turn(a);
  };
  el.onpointerup = el.onpointercancel = () => {
    if (turning) give();
    turning = false;
  };
  el.onkeydown = (e) => {
    const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[
      e.key
    ];
    if (e.key === "Enter" || e.key === " ") give();
    else if (step) choose(state.depth + step);
    else if (e.key === "Home") choose(MIN);
    else if (e.key === "End") choose(DESIGN);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  show();
  return {
    show(actual) {
      now = actual;
      show(actual);
    },
    /* every frame, so that the needle lives with the sea */
    swell(m) {
      wash = m;
      needle.style.transform = `rotate(${deg(now + wash)}deg)`;
    },
  };
})();

/* Instruments that float over the sea: drag one by its rim or title to put it anywhere, or hide it. The
   place and whether it is hidden are kept under their own key, outside the save. */
const GRID = 16; /* the pitch of the grid they snap to, and its margin from the edge of the screen */
const snapGrid = document.createElement("div");
snapGrid.id = "snapGrid";
snapGrid.hidden = true;
$("dial").before(snapGrid);
/* columns are stretched a hair so that a whole number of them spans the window between its margins */
const column = () => {
  const wide = innerWidth - 2 * GRID;
  return wide / Math.round(wide / GRID);
};
function floatPanel({ box, button, close, face, key, what, home }) {
  const supply = document.querySelector("#readout .supply");
  let at = {};
  try {
    at = JSON.parse(localStorage.getItem(key)) || {};
  } catch {}
  const keep = () => {
    try {
      localStorage.setItem(key, JSON.stringify(at));
    } catch {}
  };
  /* Each is a whole number of grid squares wide and high, and sits on the lines, so that all its edges line
     up with its neighbour's. It is kept on screen, whatever the window has shrunk to since it was put there. */
  function place() {
    const col = column();
    /* as wide as the Milk Cow's box, but no more than a phone or a low window can spare */
    const wide = supply.offsetWidth;
    if (wide) {
      const most = Math.min(innerWidth * 0.45, innerHeight * 0.5),
        squares = Math.min(Math.round(wide / col), Math.floor(most / col));
      box.style.width = squares * col + "px";
    }
    box.style.height = "";
    box.style.height = Math.ceil(box.offsetHeight / GRID) * GRID + "px";
    /* the nearest line to where it was put, but never off the screen */
    const snap = (v, pitch, room) =>
      GRID + pitch * clamp(Math.round((v - GRID) / pitch), 0, Math.max(0, Math.floor((room + 1) / pitch)));
    const under = $("readout").getBoundingClientRect().bottom,
      x = Number.isFinite(at.x) ? at.x : home(box),
      /* left to itself it takes the first line clear of the top panel */
      y = Number.isFinite(at.y) ? at.y : GRID + Math.ceil((under + 4 - GRID) / GRID) * GRID;
    box.style.left = snap(x, col, innerWidth - 2 * GRID - box.offsetWidth) + "px";
    box.style.top = snap(y, GRID, innerHeight - 2 * GRID - box.offsetHeight) + "px";
  }
  function open(v) {
    at.off = !v;
    box.hidden = !v;
    button.setAttribute("aria-pressed", v);
    button.title = (v ? "Hide " : "Show ") + what;
    if (v) place();
  }
  let grab = null;
  box.onpointerdown = (e) => {
    if (e.target.closest(face + ", button")) return;
    e.preventDefault();
    box.setPointerCapture(e.pointerId);
    grab = [e.clientX - box.offsetLeft, e.clientY - box.offsetTop];
    snapGrid.style.backgroundSize = `${column()}px ${GRID}px`;
    snapGrid.hidden = false;
  };
  box.onpointermove = (e) => {
    if (!grab) return;
    at.x = e.clientX - grab[0];
    at.y = e.clientY - grab[1];
    place();
  };
  box.onpointerup = box.onpointercancel = () => {
    if (!grab) return;
    grab = null;
    snapGrid.hidden = true;
    at.x = box.offsetLeft;
    at.y = box.offsetTop;
    keep();
  };
  const toggle = (v) => {
    open(v);
    keep();
  };
  button.onclick = () => toggle(box.hidden);
  close.onclick = () => toggle(false);
  addEventListener("resize", () => !box.hidden && place());
  new ResizeObserver(() => !box.hidden && place()).observe(supply);
  open(!at.off);
  /* the top panel has its readings, and so its height, only once everything has loaded */
  requestAnimationFrame(() => !box.hidden && place());
  return { toggle };
}

(() => {
  const dial = floatPanel({
    box: $("dial"),
    button: $("bDial"),
    close: $("dialClose"),
    face: "#depth",
    key: "still-watch-dial",
    what: "the depth dial",
    home: () => GRID,
  });
  /* with the dial put away there would be no way to choose a depth, so asking for one brings it back */
  document.addEventListener("click", (e) => {
    if (e.isTrusted && e.target.id === "dive-Set-depth" && $("dial").hidden) dial.toggle(true);
  });
})();
