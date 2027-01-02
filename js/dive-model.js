"use strict";
/* ---- diving model ----
   Depth is measured to the keel in metres, forces in tonnes, battery as a fraction of a full charge.
   Displacement 1,621 t surfaced and 1,819 t submerged, so the main ballast tanks take 198 t.
   Battery: 372 cells, 44 MAL 740, 3 x 11,300 Ah. The US Navy design study gives one charge as
   365 miles at 5 kn or 110 miles at 10 kn, and a 1 h 8 min discharge at full power (about 16.5 kn).
   Design depth 135 m. Valve timings and the hotel load are estimates. The study says the planned negative
   (quick-dive) tank was dropped, so she has none. */
const KM = 1.852; /* kilometres in a nautical mile */
const DRAFT = 6.25,
  PERISCOPE = 15,
  DESIGN = 135,
  BALLAST = 198;
const RUN = {
  diesel: { Stop: 0, Slow: 4, Half: 8, Full: 14 },
  electric: { Stop: 0, Slow: 5, Half: 10, Full: 16.5 },
  snorkel: { Stop: 0, Slow: 5, Half: 6, Full: 12 },
  /* on the surface by choice. The study gives about 18 kn at full power; Slow and Half are estimates */
  motors: { Stop: 0, Slow: 5, Half: 10, Full: 18 },
};
/* Fuel. The study gives 228 t of oil, 250 t with the regulating tank, for 15,500 miles at 10 kn or 11,150 at 12 kn.
   The other points on the curve, and the oil burnt to fill the battery, are estimates. */
const FUEL_T = 250,
  CHARGE_T = 1.6;
const OIL = [
  [0, 0],
  [4, 35],
  [8, 100],
  [10, 161],
  [12, 269],
  [14, 420],
  [15.6, 600],
]; /* kilograms an hour at a given speed */
function oilAt(kn) {
  let i = 1;
  while (i < OIL.length - 1 && kn > OIL[i][0]) i++;
  const [a, p] = OIL[i - 1],
    [b, q] = OIL[i];
  return Math.max(0, p + ((q - p) * (kn - a)) / (b - a));
}
const HOTEL = 1 / 264; /* share of a charge per hour with the motors stopped */
const DRAIN = [
  [5, 1 / 73 - HOTEL],
  [10, 1 / 11 - HOTEL],
  [16.5, 1 / 1.133 - HOTEL],
];
/* The air. The same study gives a complement of 57 and oxygen and CO2 removal stores for 50 men for 150 hours.
   Breathing rates (25 l of oxygen in, 22 l of CO2 out per man an hour), 850 cubic metres of free air and the
   limits at which heads ache or she must come up are estimates. */
const CREW = 57,
  FRESH = { o2: 20.9, co2: 0.04 },
  AIR_M3 = 850;
const CO2_RISE = ((CREW * 0.022) / AIR_M3) * 100,
  O2_FALL = ((CREW * 0.025) / AIR_M3) * 100; /* per cent an hour, boat shut */
const STORES = (50 * 150) / CREW; /* hours the stores can hold the levels */
const CLEAR = 12; /* seconds to get everyone below, or out again */
/* Compressed air. The same study gives 23 flasks, two diesel compressors and one electric one. What a blow takes
   and how fast they are refilled are estimates: a surfacing uses a little under 30%, a full charge takes an hour. */
const FOOD_DAYS = 80; /* provisions for the crew. An estimate: the study gives the stowage, not the days */
/* Fresh water. The study gives about 6,000 l in the drinking water tanks and a still, but not its output. What
   the crew use, what the still makes while the diesels run and the oil it takes are estimates. */
const WATER_L = 6000,
  DRINK = (CREW * 4) / 24,
  STILL = 120 / 24,
  STILL_OIL = 2,
  PUMP_OIL = 20; /* litres an hour, litres an hour, kilograms of oil an hour */
const MOTOR_RESERVE = 0.1; /* on the surface the diesels take back over here, so there is charge to dive on */
const BLOW_NEED = 0.3,
  BLOW_COST = 0.4,
  PUMP = 1; /* shares of a full charge; PUMP is per hour */
function drainAt(kn) {
  /* share of the battery used per hour: a power law through the trial figures */
  if (kn < 0.05) return HOTEL;
  const i = kn > 10 ? 1 : 0,
    [a, p] = DRAIN[i],
    [b, q] = DRAIN[i + 1];
  return HOTEL + p * Math.pow(kn / a, Math.log(q / p) / Math.log(b / a));
}
function chargeAt(level, kn, engine) {
  /* about five hours from flat, slowing as the cells fill */
  if (kn > (engine === "snorkel" ? 7 : 11)) return 0; /* every horsepower is going to the screws */
  return (1 / 4.2) * (level < 0.8 ? 1 : Math.max(0.25, 1 - (level - 0.8) * 3.75));
}
function makeDive(o) {
  const s = {
    d: o.depth || DRAFT,
    v: 0,
    pitch: 0,
    tanks: o.depth ? 1 : 0,
    trim: 0,
    below: o.depth ? 1 : 0,
    engine: "diesel",
    phase: "surfaced",
    batt: o.batt,
    snort: 0,
    look: 0,
    flooding: false,
    blowing: false,
    valve: false,
    dead: false,
    planes: 0,
    motors: false /* on the electric motors by choice, on the surface */,
  };
  if (o.depth) {
    s.phase = "submerged";
    s.engine = "electric";
  }
  const given = (v, d) => (v === undefined ? d : v);
  s.fuel = given(o.fuel, 1);
  s.airing = !o.depth;
  s.air = given(o.air, 1);
  /* too little to blow the tanks. A flat battery or foul air still brings her up, on the emergency reserve */
  s.short = () => s.tanks >= 1 && s.air < BLOW_NEED && !s.dead && !s.foul;
  const diesels = () => s.fuel > 0;
  /* speed through the water for an engine order: with empty bunkers she can only creep on the surface */
  s.knots = (order, ease = 1) => {
    if (s.motors && s.engine === "electric") return s.batt <= 0 ? 0 : RUN.motors[order] * ease;
    if (s.engine === "electric")
      return s.batt <= 0 ? 0 : !diesels() && s.d < 8 ? Math.min(5, RUN.electric[order]) : RUN.electric[order];
    return RUN[s.engine][order] * (s.engine === "diesel" ? ease : 1);
  };
  /* what the motors or diesels use, and put back, over some hours at a speed */
  /* surfaced she makes more knots for the same power, so the drain is capped at the motors' full power */
  s.load = (kn) => (s.motors ? Math.min(kn, RUN.electric.Full) : kn);
  s.hours = 0; /* ship time the model has run, for judging how fast things change */
  s.power = (kn, hours, tell) => {
    s.hours += hours;
    s.run += kn * KM * hours;
    if (s.engine === "electric") {
      s.batt = Math.max(0, s.batt - drainAt(s.load(kn)) * hours);
      if (s.motors && s.batt <= MOTOR_RESERVE && diesels()) {
        s.motors = false;
        s.engine = "diesel";
        tell("reserve");
      }
      return;
    }
    if (s.valve) return;
    if (s.airing && s.air < 1) s.fuel = Math.max(0, s.fuel - (PUMP_OIL * hours) / (FUEL_T * 1000));
    if (s.water < 1 && s.fuel > 0) {
      /* the still runs off the diesels */
      s.water = Math.min(1, s.water + (STILL * hours) / WATER_L);
      s.fuel = Math.max(0, s.fuel - (STILL_OIL * hours) / (FUEL_T * 1000));
    }
    const up = Math.min(1 - s.batt, chargeAt(s.batt, kn, s.engine) * hours);
    s.batt += up;
    s.fuel = Math.max(
      0,
      s.fuel -
        ((oilAt(kn * (s.engine === "snorkel" ? 1.3 : 1)) + HOTEL * CHARGE_T * 1000) * hours +
          CHARGE_T * 1000 * up) /
          (FUEL_T * 1000) /* the diesels carry the hotel load too, even with the screws stopped */,
    );
    if (!diesels()) {
      s.engine = "electric";
      tell("dry");
    }
  };
  s.co2 = given(o.co2, FRESH.co2);
  s.o2 = given(o.o2, FRESH.o2);
  s.lime = given(o.lime, 1);
  s.oxy = given(o.oxy, 1);
  s.food = given(o.food, 1);
  s.water = given(o.water, 1);
  s.run = given(o.run, 0); /* km through the water since the supply boat last came */
  s.foul = s.stuffy = false;
  /* open hatch or snorkel airs the boat in minutes; shut down, absorbers hold CO2 at 1% and bottles hold oxygen at 19% */
  s.breathe = (hours) => {
    s.food = Math.max(0, s.food - hours / (FOOD_DAYS * 24)); /* the crew eat wherever she is */
    s.water = Math.max(0, s.water - (DRINK * hours) / WATER_L); /* and drink */
    if (s.airing) {
      s.air = Math.min(1, s.air + PUMP * hours); /* compressors draw on the open hatch or snorkel */
      const k = 1 - Math.exp(-hours * 15);
      s.co2 += (FRESH.co2 - s.co2) * k;
      s.o2 += (FRESH.o2 - s.o2) * k;
      return;
    }
    s.co2 += CO2_RISE * hours;
    s.o2 -= O2_FALL * hours;
    const soak = Math.max(
        0,
        Math.min(s.co2 - 1, s.lime * STORES * CO2_RISE, 3 * CO2_RISE * hours),
      ) /* working at up to three times the crew's rate */,
      bleed = Math.max(0, Math.min(19 - s.o2, s.oxy * STORES * O2_FALL, 3 * O2_FALL * hours));
    s.co2 -= soak;
    s.lime = Math.max(0, s.lime - soak / (STORES * CO2_RISE));
    s.o2 += bleed;
    s.oxy = Math.max(0, s.oxy - bleed / (STORES * O2_FALL));
  };
  const airCheck = (tell) => {
    if (s.engine === "electric" && s.d > 8 && !s.foul && (s.co2 >= 4 || s.o2 <= 16)) {
      s.foul = true;
      tell("foul");
    }
    const heavy = s.co2 >= 2 || s.o2 <= 17.5;
    if (heavy && !s.stuffy) tell("stuffy");
    s.stuffy = heavy;
  };
  const toward = (a, b, step) => (a < b ? Math.min(b, a + step) : Math.max(b, a - step));
  const surfaceShare = (d) =>
    0.86 * Math.min(1, (d - DRAFT) / 1.75) + 0.14 * Math.min(1, Math.max(0, (d - 8) / 3.35));
  /* want: {under, depth, snorkel}, kn: speed through the water, hours: ship time passing, awash: snorkel head covered */
  s.step = (dt, want, kn, hours, awash, tell) => {
    const U = kn * 0.5144;
    if (s.batt <= 0 && !s.dead && s.engine === "electric" && s.d > 8) {
      s.dead = true;
      tell("dead");
    }
    if (!want.under && s.batt > 0.02) s.dead = false;
    if (!want.under && s.co2 < 1 && s.o2 > 20)
      s.foul = false; /* a flat battery keeps her up until new orders */
    const under = want.under && !s.dead && !s.foul;
    let aim = want.depth;
    s.flooding = s.blowing = false;
    if (under) {
      s.look = 0;
      if (s.below < 1) {
        if (!s.below) tell("alarm");
        s.below = Math.min(1, s.below + dt / CLEAR);
        s.phase = "clearing the bridge"; /* watch below, hatch shut, diesels stopped */
      }
      /* the vents open while the last of the watch are still coming down: under in about 25 seconds */
      if (s.below >= 0.35 && s.tanks < 1) {
        if (!s.tanks) tell("vents");
        s.tanks = toward(s.tanks, 1, dt / 10);
        s.flooding = true;
        if (s.below >= 1) s.phase = "flooding tanks";
        if (s.tanks >= 1) tell("under");
      } else if (s.below >= 1) {
        s.phase = Math.abs(aim - s.d) > 1.2 ? (aim > s.d ? "going deeper" : "coming up") : "submerged";
      }
    } else if (s.below || s.tanks) {
      if (s.short()) {
        aim = PERISCOPE;
        s.phase = "short of air";
      } /* she holds there until there is enough */
      else if (s.d > 11 && s.tanks >= 1 && !s.dead && !s.foul && s.look < 6) {
        /* first a look round at periscope depth */
        aim = PERISCOPE;
        s.phase = "coming up";
        if (Math.abs(s.d - PERISCOPE) < 1) {
          if (!s.look) tell("look");
          s.look += dt;
          s.phase = "looking round";
        }
      } else {
        if (s.tanks >= 1) tell("blow");
        aim = DRAFT;
        const air = s.d > 8.4 || s.tanks > 0.45; /* compressed air first, then the diesels' exhaust */
        const was = s.tanks;
        s.tanks = toward(s.tanks, air ? 0.3 : 0, dt / (air ? 15 : 60));
        if (air) s.air = Math.max(0, s.air - (was - s.tanks) * BLOW_COST);
        s.blowing = s.tanks > 0;
        s.phase = air ? "blowing tanks" : "clearing tanks with exhaust";
        if (s.d < 8 && s.tanks < 0.45) {
          if (s.below === 1) tell("hatch");
          s.below = Math.max(0, s.below - dt / CLEAR);
          if (!s.below && !s.tanks) {
            s.phase = "surfaced";
            s.look = 0;
            tell("surfaced");
          }
        }
      }
    }
    /* snorkel: only at periscope depth, eight seconds to hoist */
    const can = under && want.snorkel && s.tanks >= 1 && aim === PERISCOPE && Math.abs(s.d - PERISCOPE) < 1.6;
    const had = s.snort;
    s.snort = toward(s.snort, can ? 1 : 0, dt / 8);
    if (s.snort === 1 && had < 1) tell("snorkel");
    if (had === 1 && s.snort < 1) tell("unsnorkel");
    const shut = s.snort === 1 && awash;
    if (shut && !s.valve) tell("valve");
    s.valve = shut;
    const open = !under && s.d < 8 && s.tanks < 0.45; /* hatch open to the sky */
    s.airing = open || (s.snort === 1 && !s.valve);
    s.motors = open && diesels() && !!want.motors;
    s.engine = !diesels() || s.motors ? "electric" : open ? "diesel" : s.snort === 1 ? "snorkel" : "electric";

    /* planes only bite with way on; stopped, she is worked up and down with the trim tanks */
    const bite = (U * U) / (U * U + 2.2);
    let wantPitch = 0,
      wantTrim = 0;
    if (s.tanks >= 1) {
      const most = Math.min(2.2, U * 0.2 + 0.32),
        vd = Math.max(-most, Math.min(most, (aim - s.d) * 0.08));
      wantPitch = (-vd / Math.max(U, 1)) * 1.05;
      wantTrim = Math.max(-12, Math.min(12, (vd - s.v) * 45 * (1 - bite * 0.6)));
    } else if (s.blowing && s.d > 8) wantPitch = 0.09;
    /* she settles on an even keel until the deck is awash, then goes down with a modest bow-down angle */
    wantPitch = Math.max(s.d < DRAFT + 1.7 ? 0 : -0.11, Math.min(0.21, wantPitch)) * bite;
    s.planes = toward(s.planes, Math.max(-1, Math.min(1, (wantPitch - s.pitch) * 9)), dt * 0.6);
    s.pitch += (wantPitch - s.pitch) * (1 - Math.exp(-dt / 5));
    s.trim = toward(s.trim, wantTrim, dt * 2.5);
    if (s.tanks < 1) s.trim = toward(s.trim, 0, dt * 4);

    const sink = (s.tanks * BALLAST + s.trim - BALLAST * surfaceShare(s.d)) * 9.81;
    const lift = s.d > 8 ? 215 * U * (-s.pitch * U - s.v) : 0;
    const drag =
      180 * s.v * Math.abs(s.v) +
      (s.d < 11 ? (under ? 400 : 1500) : 60) /* flooding, she drops through the surface freely */ * s.v;
    s.v += ((sink + lift - drag) / (1819 * 1.9)) * dt;
    s.d += s.v * dt;

    s.power(kn, hours, tell);
    s.breathe(hours);
    airCheck(tell);
  };
  /* time nobody watched, in real seconds: manoeuvre in fine steps until she has settled,
     then only the battery and the air move, in minute steps. Says whether either forced her up. */
  s.away = (seconds, want, order, ease = 1, onceUp = order) => {
    let t = 0,
      fine = 900;
    const end = { flat: false, foul: false, dry: false, reserve: false, miles: 0 };
    const orders = Object.assign({}, want);
    const note = (what) => {
      if (what === "dry") end.dry = true;
      if (what === "reserve") {
        end.reserve = true;
        orders.motors = false;
      }
      if (what === "dead" || what === "foul") {
        end[what === "dead" ? "flat" : "foul"] = true;
        orders.under = orders.snorkel = false;
        order = onceUp;
        fine = t + 900;
      }
    };
    seconds = Math.min(seconds, 45 * 86400); /* everything has settled long before this */
    while (t < seconds) {
      const dt = Math.min(t < fine ? 0.1 : 60, seconds - t);
      const kn = s.knots(order, ease);
      end.miles += (kn * dt) / 3600;
      if (t < fine) s.step(dt, orders, kn, dt / 3600, false, note);
      else {
        s.power(kn, dt / 3600, note);
        if (s.engine === "electric" && !s.batt && !s.dead && s.d > 8) {
          s.dead = true;
          note("dead");
        }
        s.breathe(dt / 3600);
        airCheck(note);
      }
      t += dt;
    }
    return end;
  };
  return s;
}
/* ---- end of diving model ---- */
