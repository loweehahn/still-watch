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

/* ---------- the panel's menus ---------- */
let openTray = "";
function showTray(id) {
  openTray = id === openTray ? "" : id;
  [...$("menus").children].forEach((b) => {
    const open = b.dataset.tray === openTray;
    b.setAttribute("aria-expanded", open);
    $(b.dataset.tray).hidden = !open;
  });
  $("dock").classList.toggle("open", !!openTray);
  $("dock").scrollTop = 0;
}
[...$("menus").children].forEach((b) => {
  b.onclick = () => showTray(b.dataset.tray);
});
/* a click on the sea, or Escape, puts the menu away */
addEventListener("pointerdown", (e) => {
  if (openTray && !e.target.closest("#dock, #bDock, #dial, #telegraph, #book")) showTray("");
});
addEventListener("keydown", (e) => {
  if (openTray && e.key === "Escape") showTray("");
});
