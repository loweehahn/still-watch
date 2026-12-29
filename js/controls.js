"use strict";
/* ---------- controls ---------- */
function group(id, names, key, onPick) {
  names.forEach((n) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = n;
    b.id = key + "-" + n.replace(/\s/g, "-");
    b.setAttribute("aria-pressed", state[key] === n);
    b.onclick = () => {
      if (state[key] === n) return;
      state[key] = n;
      [...$(id).children].forEach((c) => c.setAttribute("aria-pressed", c === b));
      save();
      onPick && onPick(n);
    };
    $(id).append(b);
  });
}
group("views", VIEWS, "view", (n) => changeShot(n === "Drift" ? "Orbit" : n));
group("weathers", (HOSTED ? [] : ["Live"]).concat(Object.keys(WEATHER)), "weather", (n) => {
  breaker.wait = Math.min(breaker.wait, 6);
  if (n === "Live") goLive();
  else {
    Object.assign(daylight, { rise: 6, set: 18 });
    showMet();
    log("Weather turning: " + n.toLowerCase() + ".");
  }
});
