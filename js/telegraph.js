/* The engine order telegraph: swing the brass handle to ring down an order. The engine room answers with
   the red pointer a moment later. It gives its orders through the hidden buttons in #speeds, so that the
   rules for holding and restoring the engines live in one place. */
const telegraph = (() => {
  const ORDERS = [
      ["Stop", "Stopp", -105],
      ["Slow", "Langsam", -35],
      ["Half", "Halbe", 35],
      ["Full", "Voll", 105],
    ],
    SPAN = 70 /* degrees of face to each order */,
    el = $("tele"),
    at = (d, r) => {
      const a = (d * Math.PI) / 180;
      return [(60 + r * Math.sin(a)).toFixed(2), (60 - r * Math.cos(a)).toFixed(2)];
    },
    sector = (d) => {
      const [a, b, c, e] = [
        at(d - SPAN / 2, 47),
        at(d + SPAN / 2, 47),
        at(d + SPAN / 2, 14),
        at(d - SPAN / 2, 14),
      ];
      return `M${a}A47 47 0 0 1 ${b}L${c}A14 14 0 0 0 ${e}Z`;
    },
    stops = (list) => list.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("");
  /* Drawn to match the depth dial: a bolted case, a plain ivory face, German lettering and a long black
     pointer, which here ends in the brass grip you crank it by */
  let face = "",
    words = "";
  ORDERS.forEach(([name, german, d]) => {
    const [x, y] = at(d, 33);
    face += `<path class="sector" data-order="${name}" d="${sector(d)}"/>`;
    words +=
      `<text class="word" x="${x}" y="${(y - 2.5).toFixed(2)}">${name.toUpperCase()}</text>` +
      `<text class="german" x="${x}" y="${(+y + 5.5).toFixed(2)}">${german}</text>`;
  });
  let screws = "";
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * Math.PI) / 4,
      x = (60 + 54.6 * Math.cos(a)).toFixed(2),
      y = (60 + 54.6 * Math.sin(a)).toFixed(2);
    screws +=
      `<circle class="screw" cx="${x}" cy="${y}" r="2.4"/>` +
      `<path class="slot" d="M${x} ${y}m-1.7 0h3.4" transform="rotate(${(i * 67) % 180} ${x} ${y})"/>`;
  }
  el.innerHTML =
    `<svg viewBox="0 0 120 120" aria-hidden="true"><defs>` +
    `<linearGradient id="teleSteel" x1="0" y1="0" x2="0.6" y2="1">${stops([
      [0, "#4a4f4d"],
      [0.5, "#1c1f1f"],
      [1, "#0b0c0c"],
    ])}</linearGradient>` +
    `<radialGradient id="teleIvory" cx="0.5" cy="0.44" r="0.58">${stops([
      [0, "#e6dcbd"],
      [0.75, "#d6caa6"],
      [1, "#ac9d77"],
    ])}</radialGradient>` +
    `</defs>` +
    `<circle class="case" cx="60" cy="60" r="59"/>` +
    screws +
    `<circle class="bezel" cx="60" cy="60" r="50.6"/><circle class="face" cx="60" cy="60" r="49.6"/>` +
    face +
    `<text class="maker" x="60" y="90">PETREL</text>` +
    `<text class="plate" x="60" y="99">MASCHINENTELEGRAF</text>` +
    `<g class="answer"><path d="M60 14L55 3H65Z"/></g>` +
    `<g class="lever"><path d="M59.4 14H60.6L62.4 60L61.4 70H58.6L57.6 60Z"/>` +
    `<circle class="grip" cx="60" cy="9" r="7"/><circle class="knob" cx="60" cy="9" r="2.6"/></g>` +
    words /* over the pointer, so that the order it lies across can still be read */ +
    `<circle class="hub" cx="60" cy="60" r="5.4"/><circle class="pin" cx="60" cy="60" r="1.6"/>` +
    `<path class="glass" d="M18 40A46 46 0 0 1 102 40Q60 24 18 40Z"/></svg>`;
  const lever = el.querySelector(".lever"),
    answer = el.querySelector(".answer");
  const angle = (e) => {
    const r = el.getBoundingClientRect();
    return (Math.atan2(e.clientX - r.x - r.width / 2, r.y + r.height / 2 - e.clientY) * 180) / Math.PI;
  };
  const nearest = (a) => ORDERS.reduce((best, o) => (Math.abs(o[2] - a) < Math.abs(best[2] - a) ? o : best));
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
  function mark(name) {
    el.querySelectorAll(".sector").forEach((s) => s.classList.toggle("on", s.dataset.order === name));
  }
  /* put the handle where the order stands, whoever gave it */
  function show() {
    const name = engineOrder(),
      d = ORDERS.find((o) => o[0] === name)[2],
      held = hoveTo();
    if (!turning) lever.style.transform = `rotate(${d}deg)`;
    mark(name);
    el.classList.toggle("held", held);
    el.title = held ? "Engines are held while we meet the Milk Cow" : "";
    el.setAttribute("aria-disabled", held);
    el.setAttribute(
      "aria-valuenow",
      ORDERS.findIndex((o) => o[0] === name),
    );
    el.setAttribute("aria-valuetext", name);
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
  function ring(name) {
    if (!hoveTo()) $("speed-" + name).click();
    show();
  }
  function swing(a) {
    last = clamp(a, -130, 130);
    lever.style.transform = `rotate(${last}deg)`;
    const name = nearest(last)[0];
    if (name !== under) bell(1);
    under = name;
    mark(name);
  }
  el.onpointerdown = (e) => {
    e.preventDefault();
    el.focus();
    if (hoveTo()) return;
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
    if (Math.abs(a) <= 140) swing(a);
  };
  /* the order is given once the handle is let go, not at every one it passes */
  el.onpointerup = el.onpointercancel = (e) => {
    if (!turning) return;
    turning = false;
    el.classList.remove("turning");
    if (e.type === "pointerup") ring(nearest(last)[0]);
    else show();
  };
  el.onkeydown = (e) => {
    const i = ORDERS.findIndex((o) => o[0] === engineOrder()),
      to = { ArrowUp: i + 1, ArrowRight: i + 1, ArrowDown: i - 1, ArrowLeft: i - 1, Home: 0, End: 3 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    ring(ORDERS[clamp(to, 0, 3)][0]);
  };
  show();
  return { show };
})();

floatPanel({
  box: $("telegraph"),
  button: $("bTele"),
  close: $("teleClose"),
  face: "#tele",
  key: "still-watch-telegraph",
  what: "the engine telegraph",
  home: (box) => innerWidth - box.offsetWidth - 16,
});
