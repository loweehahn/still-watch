/* The engine order telegraph: swing the pointer by its brass knob to ring down an order. Ahead orders lie on one side of
   the face and the choice of diesels or motors on the other; the speed she is making shows at the foot. The
   engine room answers with the small red pointer a moment later. Orders go through the hidden buttons in
   #speeds and #drive, so that the rules for holding, refusing and restoring the engines live in one place. */
const telegraph = (() => {
  /* name, centre of its sector in degrees from the top, and how wide that is */
  const ORDERS = [
      ["Stop", -130.5, 35],
      ["Slow", -95.5, 35],
      ["Half", -60.5, 35],
      ["Full", -25.5, 35],
    ],
    DRIVES = [
      ["bDiesel", 43, 70],
      ["bMotors", 113, 70],
    ],
    ALL = [...ORDERS, ...DRIVES],
    /* drawn pointing up: a square to stop, one to three chevrons for speed, a drop of oil and a bolt */
    SYMBOLS = {
      Stop: '<rect x="-16" y="-16" width="32" height="32" rx="4"/>',
      Slow: '<path class="chevron" d="M-17 8L0 -8L17 8"/>',
      Half: '<path class="chevron" d="M-18 1L0 -15L18 1M-18 16L0 0L18 16"/>',
      Full: '<path class="chevron" d="M-19 -6L0 -22L19 -6M-19 9L0 -7L19 9M-19 24L0 8L19 24"/>',
      bDiesel: '<path d="M0 -30C9 -15 20 -3 20 10A20 20 0 0 1 -20 10C-20 -3 -9 -15 0 -30Z"/>',
      bMotors: '<path d="M6 -32L-18 5H-2L-8 32L19 -7H3Z"/>',
    },
    el = $("tele"),
    at = (d, r) => {
      const a = (d * Math.PI) / 180;
      return [(60 + r * Math.sin(a)).toFixed(2), (60 - r * Math.cos(a)).toFixed(2)];
    },
    sector = (d, span) => {
      const [a, b, c, e] = [
        at(d - span / 2, 49.4),
        at(d + span / 2, 49.4),
        at(d + span / 2, 10),
        at(d - span / 2, 10),
      ];
      return `M${a}A49.4 49.4 0 0 1 ${b}L${c}A10 10 0 0 0 ${e}Z`;
    };
  /* Laid out after the telegraphs of the boats, and cased, faced and pointed like the depth dial beside it,
     with symbols where the real ones were lettered. Our own drawing. */
  let face = "",
    signs = "";
  /* the orders' symbols point out along their spokes; the engines' stay upright */
  const sign = (key, d, turn) => {
    const [x, y] = at(d, 32);
    signs += `<g class="symbol ${key}" transform="translate(${x} ${y}) rotate(${turn}) scale(0.36)">${SYMBOLS[key]}</g>`;
  };
  ORDERS.forEach(([name, d, span]) => {
    face += `<path class="sector" data-key="${name}" d="${sector(d, span)}"/>`;
    sign(name, d, d);
  });
  DRIVES.forEach(([id, d, span]) => {
    face += `<path class="sector" data-key="${id}" d="${sector(d, span)}"><title></title></path>`;
    sign(id, d, 0);
  });
  const art = gaugeArt("tele");
  el.innerHTML =
    `<svg viewBox="0 0 120 120" aria-hidden="true">` +
    art.body +
    face +
    `<text class="knots" x="60" y="87"></text>` +
    `<text class="unit" x="60" y="94.5">FAHRT</text>` +
    `<text class="plate" x="60" y="101.5">MASCHINENTELEGRAF</text>` +
    art.shade +
    /* a black pointer like the depth dial's, kept short of the lettering, and the brass knob at the rim it is
       cranked by */
    `<g class="lift"><g class="lever"><path d="M59.7 48.6H60.3L61.8 54L60.8 56.5L61 66H59L59.2 56.5L58.2 54Z"/>` +
    `<circle class="index" cx="60" cy="6" r="5.9" fill="${art.url("Knob")}"/>` +
    `<circle cx="60" cy="6" r="1.8" fill="#3b2a09"/></g></g>` +
    signs +
    `<g class="lift"><g class="answer"><path d="M60 49.4L62.3 56H57.7Z"/></g></g>` +
    art.hub +
    art.glass +
    `</svg>`;
  const lever = el.querySelector(".lever"),
    answer = el.querySelector(".answer"),
    knots = el.querySelector(".knots");
  const angle = (e) => {
    const r = el.getBoundingClientRect();
    return (Math.atan2(e.clientX - r.x - r.width / 2, r.y + r.height / 2 - e.clientY) * 180) / Math.PI;
  };
  const nearest = (a) => ALL.reduce((best, o) => (Math.abs(o[1] - a) < Math.abs(best[1] - a) ? o : best));
  /* the gong inside the telegraph, heard only with sea sounds on */
  function bell(times) {
    if (!snd.on || !snd.ctx) return;
    for (let i = 0; i < times; i++) {
      const when = snd.ctx.currentTime + i * 0.16;
      tone(1480, when, 0.004, 0.02, 0.7, 0.09, "sine", [snd.fx]);
      tone(3990, when, 0.004, 0.01, 0.3, 0.035, "sine", [snd.fx]);
    }
  }
  let turning = false,
    last = 0,
    under = "",
    shown = "",
    replying = 0;
  const lit = (key, on) => el.querySelector(`[data-key="${key}"]`).classList.toggle("on", on);
  const current = () => ORDERS.find((o) => o[0] === engineOrder());
  /* put the handle where the order stands, whoever gave it, and light the engines in use */
  function show() {
    const [name, d] = current(),
      held = hoveTo();
    if (!turning) lever.style.transform = `rotate(${d}deg)`;
    ORDERS.forEach((o) => lit(o[0], o[0] === name));
    DRIVES.forEach(([id]) => {
      const b = $(id),
        s = el.querySelector(`[data-key="${id}"]`);
      lit(id, b.getAttribute("aria-pressed") === "true");
      s.classList.toggle("off", b.disabled);
      s.firstChild.textContent = b.title;
    });
    el.classList.toggle("held", held);
    el.title = held ? "Engines are held while we meet the Milk Cow" : "";
    el.setAttribute(
      "aria-valuenow",
      ORDERS.findIndex((o) => o[0] === name),
    );
    el.setAttribute(
      "aria-valuetext",
      name + ", on " + ($("bMotors").getAttribute("aria-pressed") === "true" ? "electric motors" : "diesels"),
    );
    if (name === shown) return;
    const first = !shown;
    shown = name;
    clearTimeout(replying);
    const reply = () => {
      answer.style.transform = `rotate(${d}deg)`;
      if (!first) bell(2);
    };
    if (first) reply();
    else replying = setTimeout(reply, 1100);
  }
  /* what letting go of the handle, or a key, asks for */
  function ring(key) {
    if (DRIVES.some((o) => o[0] === key)) {
      const b = $(key);
      if (!b.disabled && b.getAttribute("aria-pressed") !== "true") {
        bell(2);
        b.click();
      }
    } else if (!hoveTo()) $("speed-" + key).click();
    show();
  }
  function swing(a) {
    last = a;
    lever.style.transform = `rotate(${a}deg)`;
    const key = nearest(a)[0];
    if (key !== under) bell(1);
    under = key;
    ALL.forEach((o) => lit(o[0], o[0] === key));
  }
  el.onpointerdown = (e) => {
    e.preventDefault();
    el.focus();
    el.setPointerCapture(e.pointerId);
    turning = true;
    el.classList.add("turning");
    under = engineOrder();
    swing(angle(e));
  };
  el.onpointermove = (e) => {
    if (!turning) return;
    const a = angle(e);
    /* in the gap at the foot the handle stays put; elsewhere it goes where it is pulled */
    if (Math.abs(a) <= 150) swing(a);
  };
  /* the order is given once the handle is let go, not at every one it passes. A drive order rung, the handle
     goes back to the speed that stands */
  el.onpointerup = el.onpointercancel = (e) => {
    if (!turning) return;
    turning = false;
    el.classList.remove("turning");
    if (e.type === "pointerup" && Math.abs(last) <= 150) ring(nearest(last)[0]);
    else show();
  };
  el.onkeydown = (e) => {
    const i = ORDERS.indexOf(current()),
      to = { ArrowUp: i + 1, ArrowRight: i + 1, ArrowDown: i - 1, ArrowLeft: i - 1, Home: 0, End: 3 }[e.key],
      drive = { d: "bDiesel", e: "bMotors" }[e.key.toLowerCase()];
    if (to === undefined && !drive) return;
    e.preventDefault();
    e.stopPropagation();
    ring(drive || ORDERS[clamp(to, 0, 3)][0]);
  };
  show();
  return {
    show,
    /* the speed she is making, written at the foot of the dial */
    speed(text) {
      if (knots.textContent !== text) knots.textContent = text;
    },
  };
})();

floatPanel({
  box: $("telegraph"),
  button: $("bTele"),
  close: $("teleClose"),
  face: "#tele",
  key: "still-watch-telegraph",
  what: "the engine telegraph",
  home: (box) => innerWidth - box.offsetWidth - GRID,
});
