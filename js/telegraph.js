/* The engine order telegraph: swing the red handle to ring down an order. Ahead orders lie on one side of
   the face and the choice of diesels or motors on the other; the speed she is making shows at the top. The
   engine room answers with the small brass pointer a moment later. Orders go through the hidden buttons in
   #speeds and #drive, so that the rules for holding, refusing and restoring the engines live in one place. */
const telegraph = (() => {
  /* name, German lettering, centre of its sector in degrees from the top, and how wide that is */
  const ORDERS = [
      ["Stop", "Stopp", -118.5, 27],
      ["Slow", "Langsame Fahrt", -91.5, 27],
      ["Half", "Halbe Fahrt", -64.5, 27],
      ["Full", "Große Fahrt", -37.5, 27],
    ],
    DRIVES = [
      ["bDiesel", "Dieselmotoren", 51, 54, "Diesel"],
      ["bMotors", "E-Maschinen", 105, 54, "Electric"],
    ],
    ALL = [...ORDERS, ...DRIVES],
    el = $("tele"),
    at = (d, r) => {
      const a = (d * Math.PI) / 180;
      return [(60 + r * Math.sin(a)).toFixed(2), (60 - r * Math.cos(a)).toFixed(2)];
    },
    sector = (d, span) => {
      const [a, b, c, e] = [
        at(d - span / 2, 48),
        at(d + span / 2, 48),
        at(d + span / 2, 13),
        at(d - span / 2, 13),
      ];
      return `M${a}A48 48 0 0 1 ${b}L${c}A13 13 0 0 0 ${e}Z`;
    },
    stops = (list) => list.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("");
  /* Drawn after the telegraphs of the boats: a painted green case, a white face lettered round the spokes,
     and a red handle reaching out past the rim. Our own drawing. */
  let face = "",
    words = "";
  const label = (key, d, r, big, small) => {
    const [x, y] = at(d, r);
    /* lettering runs along the spoke, the right way up on either side */
    words +=
      `<g transform="translate(${x} ${y}) rotate(${(d < 0 ? d + 90 : d - 90).toFixed(2)})">` +
      `<text class="word ${key}" y="-2.4">${big}</text><text class="german ${key}" y="3.6">${small}</text></g>`;
  };
  ORDERS.forEach(([name, german, d, span]) => {
    face += `<path class="sector" data-key="${name}" d="${sector(d, span)}"/>`;
    label(name.toLowerCase(), d, 32, name.toUpperCase(), german);
  });
  DRIVES.forEach(([id, german, d, span, name]) => {
    face += `<path class="sector" data-key="${id}" d="${sector(d, span)}"><title></title></path>`;
    label(id, d, 31, name.toUpperCase(), german);
  });
  let screws = "";
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * Math.PI) / 4,
      x = (60 + 54 * Math.cos(a)).toFixed(2),
      y = (60 + 54 * Math.sin(a)).toFixed(2);
    screws +=
      `<circle class="screw" cx="${x}" cy="${y}" r="2.4"/>` +
      `<path class="slot" d="M${x} ${y}m-1.7 0h3.4" transform="rotate(${(i * 67) % 180} ${x} ${y})"/>`;
  }
  el.innerHTML =
    `<svg viewBox="0 0 120 120" aria-hidden="true"><defs>` +
    `<linearGradient id="teleGreen" x1="0" y1="0" x2="0.6" y2="1">${stops([
      [0, "#8d9c72"],
      [0.5, "#55633f"],
      [1, "#2b3420"],
    ])}</linearGradient>` +
    `<radialGradient id="teleWhite" cx="0.5" cy="0.44" r="0.58">${stops([
      [0, "#f6f3e6"],
      [0.75, "#e5e0cc"],
      [1, "#b9b39b"],
    ])}</radialGradient>` +
    `</defs>` +
    `<circle class="case" cx="60" cy="60" r="59"/>` +
    screws +
    `<circle class="bezel" cx="60" cy="60" r="50"/><circle class="face" cx="60" cy="60" r="48.6"/>` +
    face +
    `<text class="knots" x="60" y="27"></text>` +
    `<text class="unit" x="60" y="35.5">SPEED</text>` +
    `<text class="maker" x="60" y="90">PETREL</text>` +
    `<text class="plate" x="60" y="99">MASCHINENTELEGRAF</text>` +
    `<g class="lever"><path class="arm" d="M58.6 5H61.4L65 60H55Z"/>` +
    `<circle class="grip" cx="60" cy="5" r="7.4"/><circle class="knob" cx="60" cy="5" r="3.6"/></g>` +
    words /* over the handle, so that the order it lies across can still be read */ +
    `<g class="answer"><path d="M60 37L63.2 60H56.8Z"/></g>` +
    `<circle class="hub" cx="60" cy="60" r="7"/><circle class="pin" cx="60" cy="60" r="2.2"/>` +
    `<path class="glass" d="M18 40A46 46 0 0 1 102 40Q60 24 18 40Z"/></svg>`;
  const lever = el.querySelector(".lever"),
    answer = el.querySelector(".answer"),
    knots = el.querySelector(".knots");
  const angle = (e) => {
    const r = el.getBoundingClientRect();
    return (Math.atan2(e.clientX - r.x - r.width / 2, r.y + r.height / 2 - e.clientY) * 180) / Math.PI;
  };
  const nearest = (a) => ALL.reduce((best, o) => (Math.abs(o[2] - a) < Math.abs(best[2] - a) ? o : best));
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
    const [name, , d] = current(),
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
    if (Math.abs(a) <= 140) swing(a);
  };
  /* the order is given once the handle is let go, not at every one it passes. A drive order rung, the handle
     goes back to the speed that stands */
  el.onpointerup = el.onpointercancel = (e) => {
    if (!turning) return;
    turning = false;
    el.classList.remove("turning");
    if (e.type === "pointerup" && Math.abs(last) <= 140) ring(nearest(last)[0]);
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
    /* the speed she is making, written at the head of the dial */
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
  /* its lettering needs more room than the depth dial's figures */
  scale: 1.4,
  home: (box) => innerWidth - box.offsetWidth - (innerWidth > 620 ? 16 : 4),
});
