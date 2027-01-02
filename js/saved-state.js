"use strict";
const SPEEDS = RUN.diesel;
const RATES = { "My clock": 0, Held: 0, Gentle: 1 / 120, Quick: 1 / 10 }; /* ship hours per real second */
/* the hosted copy may not go online or ask where you are, so live weather is for the downloaded file */
const HOSTED = !!window.claude || /claude/i.test(location.hostname);
/* In live weather at a chosen place the ship keeps that place's time, its offset from UTC arriving with the
   weather report; otherwise she keeps yours. shipDate reads as the ship's wall clock */
const shipZone = () =>
  state.weather === "Live" && state.place && Number.isFinite(state.place.offset) ? state.place.offset : null;
const shipDate = (ms = Date.now(), zone = shipZone()) => {
  const d = new Date(ms);
  return zone === null ? d : new Date(ms + (zone + d.getTimezoneOffset() * 60) * 1000);
};
const nowHour = () => {
  const d = shipDate();
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
};
const isoDay = (d) =>
  d.getFullYear() +
  "-" +
  String(d.getMonth() + 1).padStart(2, "0") +
  "-" +
  String(d.getDate()).padStart(2, "0");
const today = () => isoDay(shipDate());
const nextDay = (date) => {
  const d = new Date(date + "T12:00:00");
  d.setDate(d.getDate() + 1);
  return isoDay(d);
};
const isDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
const LIVE = Object.assign({}, WEATHER.Fair); /* replaced by each weather report */
/* the compass bearing the reported wind blows from; null until there is a report */
const LIVE_WIND = { from: null };
const VIEWS = ["Drift", "Orbit", "Tower", "Bridge", "Waterline", "Gull", "Periscope", "Screws", "Rendezvous"];
const state = {
  view: "Orbit",
  folded: false,
  weather: "Fair",
  speed: "Half",
  surfaceSpeed: "" /* the engine order to go back to when she surfaces */,
  rate: "My clock",
  hour: 17.5,
  date: "",
  place: null,
  dive: "Surface",
  depth: 60,
  snort: false,
  motors: false,
  batt: 1,
  co2: 0.04,
  o2: 20.9,
  lime: 1,
  oxy: 1,
  air: 1,
  food: 1,
};
try {
  Object.assign(state, JSON.parse(localStorage.getItem("still-watch") || "{}"));
} catch (e) {}
if (!(state.weather === "Live" && !HOSTED) && !WEATHER[state.weather]) state.weather = "Fair";
if (!state.v) {
  state.v = 2;
  state.rate = "My clock";
} /* settings saved before the clock followed yours */
if (!(state.speed in SPEEDS)) state.speed = "Half";
if (!(state.surfaceSpeed in SPEEDS)) state.surfaceSpeed = "";
if (!(state.rate in RATES)) state.rate = "My clock";
if (!VIEWS.includes(state.view)) state.view = "Orbit";
state.hour = state.rate === "My clock" ? nowHour() : clamp(+state.hour || 17.5, 0, 24);
state.date = state.rate === "My clock" || !isDate(state.date) ? today() : state.date;
const stored = () => {
  try {
    return JSON.parse(localStorage.getItem("still-watch")) || {};
  } catch (e) {
    return {};
  }
};
const newer = (at) => at > state.at && at <= Date.now(); /* another window has sailed her since */
let frozen = false; /* set while an imported save is taking over */
const save = () => {
  if (frozen) return;
  try {
    if (!newer(stored().at)) localStorage.setItem("still-watch", JSON.stringify(state));
  } catch (e) {}
};

const target = () => (state.weather === "Live" ? LIVE : WEATHER[state.weather]);
const wx = Object.assign({}, target());
let speed = SPEEDS[state.speed],
  dist = 0,
  T = 0;
let seaT = 0,
  seaRate = 1; /* the waves keep their own time, slower while seen from below */
const UNDER_RATE = 0.25;
let seaRun = 0,
  seaWay = 1; /* how far the surface has streamed past: her true run, less from below */
const UNDER_WAY = 0.2;
let revs = speed; /* what the engines are doing; speed is what she makes through the water */
const rough = { eased: false, loss: 0, race: 0, brace: 0, lid: 0, shut: 0, lastShut: -99, lastRace: -99 };
