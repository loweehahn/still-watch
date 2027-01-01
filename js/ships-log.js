"use strict";
/* ---------- ship's log ---------- */
const clock = (h) => {
  const m = Math.floor(h * 60) % 1440;
  return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
};
/* every line is also kept, so that a missed one can be read later */
const LOGKEY = "still-watch-log";
const kept = () => {
  try {
    const a = JSON.parse(localStorage.getItem(LOGKEY));
    return Array.isArray(a) ? a : [];
  } catch (e) {
    return [];
  }
};
let past = kept();
function writeBook() {
  const list = $("entries");
  list.textContent = "";
  let day = "";
  const line = (cls, ...parts) => {
    const li = document.createElement("li");
    li.className = cls;
    li.append(...parts);
    list.append(li);
  };
  for (let i = past.length - 1; i >= 0; i--) {
    /* newest first */
    const e = past[i],
      d = shipDate(e.at, Number.isFinite(e.z) ? e.z : null) /* as the ship's clock read then */,
      name = d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
    if (name !== day) {
      day = name;
      line("day", name);
    }
    const t = document.createElement("time");
    t.textContent = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    line("", t, String(e.text));
  }
}
function openBook(v) {
  $("book").hidden = !v;
  $("bLog").setAttribute("aria-expanded", v);
  if (v) {
    const a = kept();
    if (a.length) past = a;
    writeBook();
  }
}
$("bLog").onclick = () => openBook($("book").hidden);
$("bShut").onclick = () => openBook(false);
addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("book").hidden) openBook(false);
});
function log(text) {
  const saved = kept();
  const zone = shipZone(),
    entry = zone === null ? { at: Date.now(), text } : { at: Date.now(), text, z: zone };
  past = (saved.length ? saved : past).concat(entry).slice(-500);
  if (!frozen)
    try {
      localStorage.setItem(LOGKEY, JSON.stringify(past));
    } catch (e) {}
  if (!$("book").hidden) writeBook();
  const li = document.createElement("li"),
    t = document.createElement("time");
  t.textContent = clock(state.hour);
  li.append(t, text);
  $("log").append(li);
  while ($("log").children.length > 3) $("log").firstChild.remove();
  setTimeout(() => (li.style.opacity = 0), 14000);
  setTimeout(() => li.remove(), 16500);
}
/* the ship's log chatter: hand-written lines that suit the moment */
const REMARKS = {
  any: [
    "Bilges checked. All dry.",
    "Navigator pencils our position on the chart.",
    "Laundry strung up in the after compartment.",
    "Someone below is tuning a harmonica.",
    "Cook promises soup at the change of watch.",
    "Kettle on in the control room.",
    "A game of draughts, paused at a bad moment.",
    "The gyro hums to itself.",
    "Chief taps a gauge, and seems satisfied.",
    "Fresh coffee. Nobody asks how fresh.",
    "A sock has been found. Its owner has not.",
    "The off watch sleeps in shifts, and snores in them.",
    "Potatoes peeled for tomorrow.",
    "The radio man sharpens a pencil, carefully.",
    "Someone is writing a long letter home.",
    "Bread is holding up better than expected.",
    "The engineer wipes down a valve wheel.",
    "Boots swapped, argument to follow.",
    "A card game ends without a winner.",
    "Log written up. Nothing to add.",
  ],
  top: [
    "Lookout reports nothing but water, and likes it.",
    "The watch trades places without much talk.",
    "Binoculars wiped on a dry corner of a scarf.",
    "A mug goes round on the bridge.",
    "Spray on the casing, gone as quickly.",
    "The horizon is empty all the way round.",
    "Someone comes up for air and stays for the view.",
    "A gull considers the periscope as a perch.",
    "Two of the watch disagree about what that cloud looks like.",
    "The deck gratings drain and fill again.",
    "The wake runs straight as a ruled line.",
    "Fresh air drawn down the hatch.",
  ],
  under: [
    "Quiet boat. Only the clock and the gyro.",
    "Hydrophones report shrimp, and nothing else.",
    "Cook serves tinned peaches by lamplight.",
    "Trim checked. Forty litres pumped aft.",
    "Not a ripple down here.",
    "Someone turns a page in the forward compartment.",
    "The planesman yawns, and holds her level.",
    "Condensation drips on the same bunk as always.",
    "Voices drop without anyone asking.",
    "The depth gauge needle has not moved.",
    "A spoon rings on a plate, and everyone looks.",
    "Lamps turned low to spare the battery.",
    "The sonar man closes his eyes to listen.",
    "Feet up, where there is room for feet.",
  ],
  night: [
    "Stars out. The watch names the ones it knows.",
    "Red lamps in the control room for the night watch.",
    "A sea of small green sparks along the hull.",
    "The middle watch is quiet and long.",
    "The moon is somebody else's business tonight.",
  ],
  moonlit: [
    "The moon has laid a road across the water.",
    "Bright enough on the bridge to read the chart by.",
    "The watch can pick out every crest tonight.",
    "Moonlight on the casing. Nobody wants a lamp.",
  ],
  moonless: [
    "No moon to speak of. The watch goes by the stars.",
    "So dark that the bow is only a rumour.",
    "The stars have the sky to themselves tonight.",
  ],
  dawn: [
    "Sky turning grey in the east.",
    "First light. The cook is already up.",
    "The long shadows are back on the casing.",
  ],
  rain: [
    "Rain drums on the tower. Oilskins all round.",
    "The watch turns its collars up.",
    "Water runs off noses faster than it can be wiped.",
  ],
  snow: [
    "Snow on the casing. The watch leaves footprints.",
    "Flakes settle on the binoculars. Wipe, look, wipe again.",
    "The sea swallows the snow without a sound.",
    "A lookout wears a white cap he did not ask for.",
  ],
  fog: [
    "Fog close all round. Everyone listens.",
    "The bow is more a rumour than a sight.",
    "Droplets bead on the rails.",
  ],
  rough: [
    "Soup served in mugs; plates were a poor idea.",
    "Everything not lashed down has made itself known.",
    "She lifts, hangs a moment, and drops.",
    "The watch clips on and holds tight.",
  ],
  glass: ["The sea is flat enough to shave in.", "Not a breath of wind. The wake is the only mark."],
  snorkel: [
    "Diesels on the snorkel. Ears pop now and then.",
    "Fresh air through the boat, with a hint of exhaust.",
  ],
  peri: ["A careful turn of the periscope. All clear.", "Periscope dripping, view clear again."],
  deep: [
    "The hull gives a small groan and settles.",
    "Down here there is no weather at all.",
    "Cold creeps in through the plating.",
  ],
  lowfuel: [
    "The engineer dips the bunkers twice, to be sure.",
    "Talk turns to when the supply boat might come.",
  ],
  lowfood: [
    "The cook weighs the flour twice and says nothing.",
    "Portions are a little smaller than last week.",
  ],
  lowwater: ["Washing is put off until further notice.", "The cook measures the soup water by the cup."],
  meet: ["Someone makes a list of things to ask the supply boat for.", "Hopes are high for real butter."],
};
/* Small moments made from a person, a pastime and an ending: thousands of sentences, far more than three days of
   entries. They are walked in a scattered order, and the place reached is remembered. */
const WHO = [
  "The cook",
  "The chief",
  "The navigator",
  "The radio man",
  "The youngest seaman",
  "The bosun",
  "The planesman",
  "The helmsman",
  "The medic",
  "The electrician",
  "The hydrophone man",
  "The first watch officer",
  "The second engineer",
  "The quartermaster",
  "The captain",
  "The steward",
  "A stoker",
  "An old hand",
  "The midshipman",
  "The torpedo mate",
];
const DOES = [
  "winds a watch",
  "darns a thick sock",
  "sharpens a stub of pencil",
  "counts the tins in the locker",
  "polishes a brass fitting",
  "reads a creased letter",
  "sketches a lighthouse from memory",
  "sorts a jar of spare screws",
  "mends a torn glove",
  "brews a very strong coffee",
  "checks a row of valves",
  "shuffles a worn deck of cards",
  "oils a stiff hinge",
  "whittles a small wooden fish",
  "folds a blanket into a neat square",
  "studies an old postcard",
  "taps a stubborn gauge",
  "trims a ragged beard",
  "copies figures into a notebook",
  "labels a box of fuses",
  "rinses out a row of mugs",
  "solves half a crossword",
  "ties a knot and unties it again",
  "cuts the bread into even slices",
  "hunts for a missing button",
  "wipes the fog from a dial",
  "hums an old waltz",
  "tallies the potatoes",
  "tightens a loose bracket",
  "naps with a cap over both eyes",
];
const ENDS = [
  "",
  ", without a word",
  ", for the second time today",
  ", looking rather pleased about it",
  ", while the kettle boils",
  ", and nobody interrupts",
  ", in no hurry at all",
  ", then does it all over again",
];
const YARNS = WHO.length * DOES.length * ENDS.length,
  STRIDE = 1009; /* STRIDE shares no factor with YARNS, so all come up once */
const SAIDKEY = "still-watch-said",
  KEEP = 3 * 86400000;
let said = {};
try {
  said = JSON.parse(localStorage.getItem(SAIDKEY)) || {};
} catch (e) {}
if (!(said.n >= 0) || !(said.from >= 0) || typeof said.at !== "object" || !said.at)
  said = { n: 0, from: Math.floor(rand(0, YARNS)), at: {} };
function yarn() {
  const i = (said.from + said.n++ * STRIDE) % YARNS,
    w = WHO.length;
  return (
    WHO[i % w] + " " + DOES[Math.floor(i / w) % DOES.length] + ENDS[Math.floor(i / w / DOES.length)] + "."
  );
}
function remark() {
  const h = state.hour,
    top = sub.d < 8,
    sun = solarHour(h) /* 6 at sunrise and 18 at sunset, whatever the clock says */,
    dark = sun < 5.5 || sun > 18.5;
  const fits = {
    any: true,
    top,
    under: sub.d > 9,
    night: top && dark,
    moonlit: top && dark && moon.light > 0.45,
    moonless: top && dark && moon.light < 0.06 && wx.over < 0.3 && wx.cloud < 0.6,
    dawn: top && sun > 5.5 && sun < 7.5,
    rain: top && wx.rain > 0.3,
    snow: top && wx.snow > 0.3,
    fog: top && wx.fog > 0.008,
    rough: top && wx.sea > 1.3,
    glass: top && wx.sea < 0.4 && wx.rain < 0.2,
    snorkel: sub.engine === "snorkel",
    peri: sub.d > 11 && sub.d < 18,
    deep: sub.d > 60,
    lowfuel: sub.fuel < 0.2,
    lowfood: sub.food < 0.15,
    lowwater: sub.water < 0.15,
    meet: !!state.meet && state.meet.phase === "passage",
  };
  /* one entry in four is a hand-written line about where she is, if one has not been used these three days */
  const now = Date.now(),
    fresh = Object.keys(REMARKS)
      .filter((k) => fits[k])
      .flatMap((k) => REMARKS[k])
      .filter((t) => !(now - said.at[t] < KEEP));
  let line;
  if (fresh.length && Math.random() < 0.25) {
    line = fresh[Math.floor(rand(0, fresh.length))];
    said.at[line] = now;
  } else line = yarn();
  try {
    localStorage.setItem(SAIDKEY, JSON.stringify(said));
  } catch (e) {}
  return line;
}
let nextRemark = 22;
