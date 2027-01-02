/* The ordered depth dial: turn the brass marker to order a depth; the needle shows where the keel is now. */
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
  let screws = "";
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * Math.PI) / 4,
      x = (60 + 54.6 * Math.cos(a)).toFixed(2),
      y = (60 + 54.6 * Math.sin(a)).toFixed(2);
    screws +=
      `<circle class="screw" cx="${x}" cy="${y}" r="2.4"/>` +
      `<path class="slot" d="M${x} ${y}m-1.7 0h3.4" transform="rotate(${(i * 67) % 180} ${x} ${y})"/>`;
  }
  const stops = (list) => list.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("");
  const [ax, ay] = at(DESIGN, 48.6),
    [bx, by] = at(TOP, 48.6),
    pointer =
      `<path d="M59.75 13H60.25L61.9 45L60.8 55L61 72H59L59.2 55L58.1 45Z"/>` +
      `<path d="M60 68a5 5 0 1 0 .01 0ZM60 71.4a2.2 2.2 0 1 1-.01 0Z" fill-rule="evenodd"/>`;
  el.innerHTML =
    `<svg viewBox="0 0 120 120" aria-hidden="true"><defs>` +
    `<linearGradient id="dialSteel" x1="0" y1="0" x2="0.6" y2="1">${stops([
      [0, "#4a4f4d"],
      [0.5, "#1c1f1f"],
      [1, "#0b0c0c"],
    ])}</linearGradient>` +
    `<radialGradient id="dialIvory" cx="0.5" cy="0.44" r="0.58">${stops([
      [0, "#e6dcbd"],
      [0.75, "#d6caa6"],
      [1, "#ac9d77"],
    ])}</radialGradient>` +
    `</defs>` +
    `<circle class="case" cx="60" cy="60" r="59"/>` +
    screws +
    `<circle class="bezel" cx="60" cy="60" r="50.6"/><circle class="face" cx="60" cy="60" r="49.6"/>` +
    face +
    `<path class="limit" d="M${ax} ${ay}A48.6 48.6 0 0 1 ${bx} ${by}"/>` +
    line(DESIGN, 40.5, 49.6, "danger") +
    `<text class="cap" x="60" y="44">TIEFENMESSER</text>` +
    `<text class="unit" x="60" y="77">Meter Wassersäule</text>` +
    `<text class="maker" x="60" y="93">PETREL</text>` +
    `<g class="mark"><path d="M60 14L54.6 2.6H65.4Z"/></g>` +
    `<g class="ghost">${pointer}</g>` +
    `<g class="needle">${pointer}</g>` +
    `<circle class="hub" cx="60" cy="60" r="4.2"/><circle class="pin" cx="60" cy="60" r="1.3"/>` +
    `<path class="glass" d="M18 40A46 46 0 0 1 102 40Q60 24 18 40Z"/></svg>`;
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
function floatPanel({ box, button, close, face, key, what, home, scale = 1 }) {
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
      const most = Math.min(innerWidth * (scale > 1 ? 0.48 : 0.45), innerHeight * 0.5),
        squares = Math.min(Math.round((wide * scale) / col), Math.floor(most / col));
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
