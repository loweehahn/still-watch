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
  let face = "";
  for (let m = 0; m <= TOP; m += 5) face += line(m, m % 20 ? 47 : 44, 51, m % 20 ? "tick" : "tick major");
  for (let m = 0; m <= TOP; m += 20) {
    const [x, y] = at(m, 35);
    face += `<text class="num" x="${x}" y="${y}">${m}</text>`;
  }
  const [ax, ay] = at(DESIGN, 54),
    [bx, by] = at(TOP, 54);
  el.innerHTML =
    `<svg viewBox="0 0 120 120" aria-hidden="true">` +
    `<circle class="case" cx="60" cy="60" r="58"/><circle class="face" cx="60" cy="60" r="54"/>` +
    face +
    `<path class="limit" d="M${ax} ${ay}A54 54 0 0 1 ${bx} ${by}"/>` +
    `<text class="cap" x="60" y="45">METRES</text>` +
    `<g class="mark"><path d="M60 13L54.5 2.5H65.5Z"/></g>` +
    `<g class="ghost"><path d="M58.6 70L59.4 16H60.6L61.4 70Z"/></g>` +
    `<g class="needle"><path d="M58.6 70L59.4 16H60.6L61.4 70Z"/></g>` +
    `<circle class="hub" cx="60" cy="60" r="4.5"/></svg>`;
  const mark = el.querySelector(".mark"),
    needle = el.querySelector(".needle"),
    ghost = el.querySelector(".ghost");
  function show(actual = 0) {
    needle.style.transform = `rotate(${deg(actual)}deg)`;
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
  };
})();

/* The dial floats over the sea: drag it by its rim or title to put it anywhere, or hide it. */
(() => {
  const box = $("dial"),
    button = $("bDial"),
    supply = document.querySelector("#readout .supply"),
    KEY = "still-watch-dial";
  let at = {};
  try {
    at = JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {}
  const keep = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(at));
    } catch {}
  };
  /* kept wholly on screen, whatever the window has shrunk to since it was put there */
  function place() {
    /* as wide as the Milk Cow's box, but no more than a phone or a low window can spare */
    const wide = supply.offsetWidth;
    if (wide) box.style.width = Math.min(wide, innerWidth * 0.45, innerHeight * 0.5) + "px";
    const under = $("readout").getBoundingClientRect().bottom,
      x = Number.isFinite(at.x) ? at.x : 16,
      y = Number.isFinite(at.y) ? at.y : under + 12;
    box.style.left = clamp(x, 0, Math.max(0, innerWidth - box.offsetWidth)) + "px";
    box.style.top = clamp(y, 0, Math.max(0, innerHeight - box.offsetHeight)) + "px";
  }
  function open(v) {
    at.off = !v;
    box.hidden = !v;
    button.setAttribute("aria-pressed", v);
    button.title = v ? "Hide the depth dial" : "Show the depth dial";
    if (v) place();
  }
  let grab = null;
  box.onpointerdown = (e) => {
    if (e.target.closest("#depth, button")) return;
    e.preventDefault();
    box.setPointerCapture(e.pointerId);
    grab = [e.clientX - box.offsetLeft, e.clientY - box.offsetTop];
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
    at.x = box.offsetLeft;
    at.y = box.offsetTop;
    keep();
  };
  const toggle = (v) => {
    open(v);
    keep();
  };
  button.onclick = () => toggle(box.hidden);
  $("dialClose").onclick = () => toggle(false);
  /* with the dial put away there would be no way to choose a depth, so asking for one brings it back */
  document.addEventListener("click", (e) => {
    if (e.isTrusted && e.target.id === "dive-Set-depth" && box.hidden) toggle(true);
  });
  addEventListener("resize", () => !box.hidden && place());
  new ResizeObserver(() => !box.hidden && place()).observe(supply);
  open(!at.off);
  /* the top panel has its readings, and so its height, only once everything has loaded */
  requestAnimationFrame(() => !box.hidden && place());
})();
