"use strict";
/* ---------- live weather ---------- */
const met = { at: 0, busy: false, seq: 0, report: null, words: "" };
const round1 = (v) => Math.round(v * 10) / 10;
function showMet(message) {
  const on = state.weather === "Live";
  $("met").hidden = !on && !HOSTED;
  if (HOSTED) {
    $("metForm").hidden = $("metNote").hidden = true;
    $("metText").textContent =
      "Live weather is only in the downloaded copy, because this page is not allowed to go online. Your clock works here.";
  } else if (message !== undefined) $("metText").textContent = message;
  $("metHere").hidden = !state.place;
  resize();
}
const whereAmI = () =>
  new Promise((done, fail) => {
    if (!navigator.geolocation) return fail(new Error("no location"));
    navigator.geolocation.getCurrentPosition(
      (p) => done({ lat: round1(p.coords.latitude), lon: round1(p.coords.longitude), name: "your location" }),
      fail,
      { timeout: 12000, maximumAge: 3600000 },
    );
  });
/* from this temperature nobody stays on deck without a job to do. Only live weather has a temperature */
const HOT_DECK = 30;
const tooHot = () => state.weather === "Live" && Math.round(LIVE.temp) >= HOT_DECK;

async function getJSON(url) {
  const ctl = new AbortController(),
    t = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(url, { signal: ctl.signal, referrerPolicy: "no-referrer" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}
/* turns a report into the numbers the sea and sky are drawn from */
function seaFromWind(u) {
  /* wind in m/s */
  const T_ = [
    [0, 0.28],
    [3, 0.5],
    [5, 0.75],
    [8, 1.1],
    [11, 1.55],
    [15, 2.1],
    [20, 2.3],
  ];
  for (let i = 1; i < T_.length; i++)
    if (u <= T_[i][0]) return lerp(T_[i - 1][1], T_[i][1], (u - T_[i - 1][0]) / (T_[i][0] - T_[i - 1][0]));
  return 2.3;
}
const RAIN = {
  51: 0.25,
  53: 0.35,
  55: 0.5,
  56: 0.25,
  57: 0.5,
  61: 0.5,
  63: 0.85,
  65: 1,
  66: 0.6,
  67: 1,
  80: 0.6,
  81: 0.9,
  82: 1,
  95: 0.9,
  96: 1,
  99: 1,
};
const SNOW = { 71: 0.35, 73: 0.65, 75: 1, 77: 0.25, 85: 0.5, 86: 0.85 };
const SKY = {
  0: "clear",
  1: "mostly clear",
  2: "partly cloudy",
  3: "overcast",
  45: "fog",
  48: "freezing fog",
  51: "light drizzle",
  53: "drizzle",
  55: "heavy drizzle",
  56: "freezing drizzle",
  57: "freezing drizzle",
  61: "light rain",
  63: "rain",
  65: "heavy rain",
  66: "freezing rain",
  67: "freezing rain",
  71: "light snow",
  73: "snow",
  75: "heavy snow",
  77: "snow grains",
  80: "light showers",
  81: "showers",
  82: "violent showers",
  85: "snow showers",
  86: "snow showers",
  95: "thunderstorm",
  96: "thunderstorm with hail",
  99: "thunderstorm with hail",
};
/* the forecast's swell, or null inland */
function swellReport(c) {
  if (!c) return null;
  const height = c.swell_wave_height,
    period = c.swell_wave_period,
    from = c.swell_wave_direction;
  return [height, period, from].every(Number.isFinite) && period > 0 ? { height, period, from } : null;
}
function toScene(now, waves) {
  const code = now.weather_code,
    u = now.wind_speed_10m || 0,
    cloud = clamp((now.cloud_cover || 0) / 100, 0, 1);
  const fog = code === 45 || code === 48,
    rain = RAIN[code] || 0,
    snow = SNOW[code] || 0,
    falling = Math.max(rain, snow);
  const over = Math.max(
    smooth(0.6, 0.95, cloud),
    falling ? clamp(0.45 + falling * 0.55, 0, 1) : 0,
    fog ? 0.7 : 0,
  );
  return {
    sea:
      typeof waves === "number"
        ? clamp(waves / 1.17, 0.25, 2.3)
        : seaFromWind(u) /* real wave height where there is sea nearby */,
    cloud: clamp(0.12 + cloud * 0.85, 0, 0.97),
    over,
    rain,
    snow,
    fog: fog ? 0.0105 : lerp(0.00048, 0.0014, over) + rain * 0.001 + snow * 0.002,
    wind: clamp(u / 13, 0.12, 1),
  };
}
/* the hour on the ship's clock at a moment given in seconds */
const localHour = (unix) => {
  const d = shipDate(unix * 1000);
  return d.getHours() + d.getMinutes() / 60;
};
async function goLive() {
  const seq = ++met.seq;
  met.busy = true;
  showMet(
    state.place
      ? "Fetching the weather for " + state.place.name + "..."
      : "Asking where you are. Allow it, or type a town or city.",
  );
  try {
    let at = state.place;
    if (!at) {
      try {
        at = await whereAmI();
      } catch (e) {
        if (seq === met.seq) showMet("Your location is not available here. Type a town or city instead.");
        return;
      }
    }
    if (seq !== met.seq) return;
    showMet("Fetching the weather...");
    const q = "latitude=" + at.lat + "&longitude=" + at.lon;
    const [air, sea] = await Promise.all([
      getJSON(
        "https://api.open-meteo.com/v1/forecast?" +
          q +
          "&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m&daily=sunrise,sunset&wind_speed_unit=ms&timeformat=unixtime&timezone=auto&forecast_days=1",
      ),
      getJSON(
        "https://marine-api.open-meteo.com/v1/marine?" +
          q +
          "&current=wave_height,swell_wave_height,swell_wave_period,swell_wave_direction",
      ).catch(() => null) /* inland has no waves */,
    ]);
    if (seq !== met.seq || state.weather !== "Live") return;
    const now = air.current,
      waves = sea && sea.current ? sea.current.wave_height : null;
    Object.assign(LIVE, toScene(now, waves));
    LIVE_WIND.from = Number.isFinite(now.wind_direction_10m) ? now.wind_direction_10m : null;
    LIVE.swell = swellReport(sea && sea.current);
    const wasHot = tooHot();
    LIVE.temp = now.temperature_2m;
    if (tooHot() !== wasHot)
      log(
        tooHot()
          ? "Hot on deck, " +
              Math.round(LIVE.temp) +
              " degrees. Off-watch hands stay below with the air conditioning."
          : "Cooler on deck. The off-watch hands may come up again.",
      );
    /* a chosen place brings its own time with it, and the ship's clock goes over to it */
    if (at === state.place && Number.isFinite(air.utc_offset_seconds)) {
      const was = shipZone();
      at.offset = air.utc_offset_seconds;
      save();
      if (shipZone() !== was) log("Ship's clock set to the time at " + at.name.split(",")[0] + ".");
    }
    const rise = air.daily && air.daily.sunrise && air.daily.sunrise[0],
      set = air.daily && air.daily.sunset && air.daily.sunset[0];
    if (rise && set) Object.assign(daylight, { rise: localHour(rise), set: localHour(set) });
    met.at = Date.now();
    const words =
      (SKY[now.weather_code] || "unsettled") +
      ", wind " +
      Math.round((now.wind_speed_10m || 0) * 1.944) +
      " kn";
    if (words !== met.words) {
      met.words = words;
      breaker.wait = Math.min(breaker.wait, 6);
      log("Weather report: " + words + ".");
    }
    showMet(
      "Now at " +
        at.name +
        ": " +
        Math.round(now.temperature_2m) +
        "\u00b0C, " +
        words +
        (typeof waves === "number" ? ", waves " + waves.toFixed(1) + " m" : "") +
        (LIVE.swell
          ? ", swell " + LIVE.swell.height.toFixed(1) + " m every " + Math.round(LIVE.swell.period) + " s"
          : ", no sea data here, swell about " +
            swellGuess(LIVE.wind, precipitation()).toFixed(1) +
            " m from wind and rain") +
        (rise && set ? ". Sunrise " + clock(daylight.rise) + ", sunset " + clock(daylight.set) : "") +
        ". Read at " +
        clock(nowHour()) +
        "." +
        (shipZone() !== null && shipZone() !== -new Date().getTimezoneOffset() * 60
          ? " Times are local to " + at.name.split(",")[0] + ", as is the ship's clock."
          : ""),
    );
  } catch (e) {
    if (seq === met.seq)
      showMet(
        "Could not reach the weather service, so the sea keeps its last conditions. It will try again.",
      );
    met.at = Date.now() - 14 * 60000; /* retry in about a minute */
  } finally {
    if (seq === met.seq) met.busy = false;
  }
}
$("metForm").onsubmit = async (e) => {
  e.preventDefault();
  const name = $("metPlace").value.trim();
  if (!name) return;
  const seq = ++met.seq;
  showMet("Looking for " + name + "...");
  try {
    const r = await getJSON(
      "https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=" + encodeURIComponent(name),
    );
    if (seq !== met.seq) return;
    const hit = r.results && r.results[0];
    if (!hit) {
      showMet("No place called " + name + " was found.");
      return;
    }
    state.place = {
      lat: round1(hit.latitude),
      lon: round1(hit.longitude),
      name: hit.name + (hit.country ? ", " + hit.country : ""),
    };
    save();
    $("metPlace").value = "";
    met.words = "";
    goLive();
  } catch (e) {
    if (seq === met.seq) showMet("Could not look that up. Check your connection.");
  }
};
$("metHere").onclick = () => {
  state.place = null;
  save();
  met.words = "";
  goLive();
};
let paused = false;
function refreshLive() {
  if (!paused && !HOSTED && state.weather === "Live" && !met.busy && Date.now() - met.at > 15 * 60000)
    goLive();
}
setInterval(refreshLive, 60000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshLive();
});
group("speeds", Object.keys(SPEEDS), "speed", (n) =>
  log(
    n === "Stop"
      ? "Engines stopped. Drifting."
      : sub.engine === "electric"
        ? "Motor room answers: " + n.toLowerCase() + " ahead."
        : "Engine room answers: " + n.toLowerCase() + " ahead.",
  ),
);
group("rates", Object.keys(RATES), "rate", (n) => {
  if (n === "My clock") {
    state.hour = nowHour();
    state.date = today();
    save();
  }
});
$("hour").value = state.hour;
$("hour").oninput = (e) => {
  state.hour = +e.target.value % 24;
  if (state.rate === "My clock") $("rate-Held").click(); /* otherwise the clock would pull it straight back */
  save();
};
$("date").value = state.date;
$("date").onchange = (e) => {
  if (!isDate(e.target.value)) return;
  if (state.rate === "My clock") $("rate-Held").click(); /* a chosen date would not survive my clock */
  state.date = e.target.value;
  save();
};
function toggle(id, key) {
  $(id).onclick = () => {
    if (!audio()) {
      log("This browser cannot play sound here.");
      return;
    }
    snd[key] = !snd[key];
    $(id).setAttribute("aria-pressed", snd[key]);
  };
}
toggle("bSound", "on");
toggle("bMusic", "music");
$("bCaptain").setAttribute("aria-pressed", state.captain !== false);
$("bCaptain").onclick = () => {
  state.captain = state.captain === false;
  save();
  $("bCaptain").setAttribute("aria-pressed", state.captain);
  showPlant();
};
