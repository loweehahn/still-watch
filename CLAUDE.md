# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Still Watch: a calm voyage aboard Petrel, a Type XXI submarine, drawn in the browser with three.js. It is an original work (own name, art, sounds and music, all made in code). Text shown in the app is British English, without em dashes.

`main` is served as is by GitHub Pages, so a push publishes. `webgl-backup` keeps the last version from before the move to the WebGPU renderer.

## Commands

No build step, package file or test suite.

```bash
python3 -m http.server 8765 --bind 127.0.0.1    # run at http://localhost:8765, add ?webgl to force WebGL 2
for f in js/*.js; do node --check "$f"; done     # syntax check
npx prettier --print-width 110 --write <file>    # format the files you touch
```

The diving model (`js/dive-model.js`) has no DOM or three.js dependencies, so it can be exercised in Node:

```bash
node -e '
const src = require("fs").readFileSync("js/dive-model.js", "utf8");
const makeDive = new Function(src + "; return makeDive")();
const sub = makeDive({ batt: 1 });
sub.away(3600, { under: true, depth: 60, snorkel: false }, "Half"); // one hour
console.log(sub.d, sub.batt, sub.phase);'
```

## Architecture

### Loading and shared scope

`index.html` has a module script that imports three.js (WebGPU build, from jsDelivr), creates the renderer, then injects the files in `js/` as **classic scripts in a fixed order**. They share one global scope: a top-level `const` in one file is used directly by later ones. A new file must be added to the `names` list in `index.html`, after whatever it reads at load time. There are no imports or exports.

`main.js` is last and owns the frame loop, which calls into each system (waves, sky, rough seas, diving, spray, wildlife, camera, waterline, rendering).

### State, time and saving

- `saved-state.js` defines `state` and keeps it in `localStorage` under `still-watch`. The ship's log has its own keys.
- A voyage carries on while the app is closed. `diving.js` restores the boat from `state`, compares `state.at` with now, and `sub.away()` runs the elapsed time. Anything consumed or produced over time therefore belongs in the diving model, not in the frame loop.
- Adding a saved quantity touches several places: `makeDive` (start value and behaviour), the `AIR` ranges and the `makeDive({...})` call in `diving.js` plus the write-back into `state` there, and `readSave` in `save-file.js`, which only accepts known keys within range.
- Existing saves must keep working, so give every new key a default.
- With two windows open, `save()` yields to whichever sailed her more recently.

### Coordinates and drawing

- The boat stays at the origin, bow towards +x, starboard +z. The sea scrolls past her instead. Depth (`sub.d`) is metres to the keel.
- Wave height exists twice and must agree: in script (`waveHeight` in `sea.js`, used for buoyancy and effects) and in shaders (`sky-ocean.js`).
- Shaders are written in TSL. The shader clock wraps every `LOOP` seconds, so tune periodic terms with `beat()` to avoid a jump.
- `gpu-sea.js`, `gpu-wake.js` and `gpu-spray.js` are compute effects for WebGPU only. Changes must still draw correctly with `?webgl`.
- The camera can be above the sea, below it, or half and half. `waterline.js` `setSide()` decides what each side shows, so register new above-only or below-only objects there. `graphics.js` draws the mirror, both halves of a split view and the post effects.
- Colour management is off: colours are written as they should appear.

### Behaviour worth knowing

- Drawing and sound stop when the window loses focus (`main.js`). In automated browsers this shows as a frozen "paused" screen.
- `HOSTED` (a claude.ai copy) disables everything that goes online or asks for location. Live weather and place search use Open-Meteo, with coordinates rounded to one decimal place.
- `VERSION` in `settings.js` is shown under the logo. Raise it by one in every commit that changes the app, and tell the player the new number. The second figure started as the count of commits since the move from WebGL to WebGPU (version 2); a new first figure is for a change that big.
- `js/` and `styles.css` are fetched with `cache: "no-cache"` before loading (the fetched styles replace the linked ones), so a normal reload picks up changes.

## Where things live

| Area | Files |
| --- | --- |
| Diving, engines, battery, air, supplies | `dive-model.js` (rules), `diving.js` (orders, catch-up, masts) |
| Rough seas, speed and heading variation, arrows | `rough-seas.js` |
| Supply boat (Pelican, the "Milk Cow") and crew visits | `supply-boat.js`, `social.js` |
| Submarine and crew models | `submarine.js`, `crew.js` |
| Sea, sky, underwater, split waterline | `sea.js`, `sky-ocean.js`, `underwater.js`, `waterline.js` |
| Spray, wake, mast wash | `spray.js`, `gpu-*.js`, `mast-wash.js` |
| Ice floes and bergs | `ice.js` |
| Animals | `wildlife.js` (gulls, dolphins), `small-life.js`, `sealife.js` and `creature-models.js` |
| Engine order telegraph | `telegraph.js` (floating, the same size as the depth dial, so keep its lettering inside the sectors, cranked by dragging, our own drawing, laid out after a period telegraph and cased, faced and pointed like the depth dial (both take their 3D parts from `gaugeArt` in `depth-gauge.js`): ahead orders, the diesel or electric choice and the live speed on one face, lettered in German only as the real ones were, one line to an order, shortened where needed, with both pointers stopping short of the words; orders go through the hidden `#speeds` and `#drive` buttons; kept under `still-watch-telegraph`; `floatPanel` in `depth-gauge.js` handles both floating instruments, which snap to a `GRID` shown while dragging, with whole squares for their width and height so that their edges line up) |
| Camera, views, panels and buttons | `camera.js`, `controls.js`, `save-file.js`, `depth-gauge.js` (floating ordered depth dial in the style of a period boat gauge, with German face lettering as the real ones had; our own drawing; as wide as the From the Milk Cow box and capped on small screens; its place and whether it is hidden are kept under `still-watch-dial`, outside the save) |
| Weather, clock, moon, lightning, sound, log | `weather.js`, `moon.js`, `storm.js`, `sound.js`, `ships-log.js` |

## How the voyage behaves

These are decisions, not accidents. Change them only when asked.

### Diving and power

- A dive takes about 25 s to get under (a reported Type XXI figure): vents open while the watch is still coming down (bridge clear in 12 s), she sinks level, then takes a modest bow-down angle once the deck is awash. No quick-dive tank. Surfacing pauses at periscope depth for a look round, then blows with compressed air and finishes on diesel exhaust.
- A new dive needs 30% compressed air (`BLOW_NEED`). A flat battery or foul air (CO2 4% or oxygen 16%) brings her up regardless.
- Periscope depth is 15 m to the keel. Both periscopes are up there, each worked up and down with the waves so only the head shows (the drawn keel depth wanders too, `sunk` in `rough-seas.js`), housed on the surface (the Periscope view still raises the attack one) and deeper.
- The depth dial's needle rides the waves every frame (`depthGauge.swell`), at the true amount (on purpose, so a calm sea barely stirs it); it dies away with depth.
- The snorkel mast can be raised and lowered on the surface, where it has no effect on the engines. Ordered while diving, it rises on reaching periscope depth. A wave over its head shuts the valve.
- On the surface the player may run on diesels or motors (`state.motors`, kept through a dive). On motors nothing charges and the still stops; at 10% battery (`MOTOR_RESERVE`) the diesels take back over and the choice returns to Diesel.
- Lighting is part of the hotel load, with no separate switch. The diesels burn oil for that load on the surface; the battery pays for it submerged.
- Hovering a store shows how long it would last from the present state (`timeLeft` in `rough-seas.js`, in our own box `hoverTip`: after 0.5 s, gone at once; a browser `title` never appears over text that keeps changing); for oxygen and CO2 it is the time to the limit that forces her up, if shut down. The header ignores the mouse except over those readings.
- Reading arrows: one to four, stacked, green for improving and red for worsening (`TRENDS` in `rough-seas.js` holds the thresholds).

### Supply boat

- Phases: `passage`, `wait`, `approach`, `rig`, `pump`, `cast`, `company`, `recall`, `leave` (`SECS` gives the timings).
- From the call until parting (every phase but `leave`) we lie stopped and the engine buttons are locked (`hoveTo`, `engineOrder`, `showOrder` in `rough-seas.js`); `state.speed` is kept and applies again afterwards. We never turn to meet her: she comes up from astern at 9 knots. Parting sets a random course.
- Her bow wave and wake (`theirBow` and `theirs` in `sky-ocean.js`) follow her own speed (`way`), so they show while she comes up to us, and broaden when she is far off so her heading can be read.
- Her station (`SHADOW`) is almost dead astern, on purpose: well out to one side, perspective made her seem to steer away from us.
- She shadows from astern, dives when the sea passes 1.35 and surfaces below 1.2. The hose needs both boats surfaced and a sea under 1.3.
- Resupply runs in real time and once per visit: rig 20 min, then everything at once (`FILL`: fuel 3 h, food 4 h, water 30 min, air stores 1 h from empty), then cast off 15 min. These are estimates. It carries on while the app is closed (`meetAway`). Nothing is kept topped up in `company`.
- Visitors cross in the dinghy, three at a time (`social.js`); parting waits until all are home. A dive skips the dinghy.
- Climbing is solved, not swung: `legTo` and `armTo` in `crew.js` put feet and hands on rungs (tower ladder, over the bridge rim, hatches, and the rope ladders down each boat's side built in `social.js`). Keep the rung spacing `RUNG` in step with any ladder that is drawn.
- She never comes up for the player: a dive or a rough sea makes her wait.

### Sea, animals and weather

- Live weather drives sky, wind sea and wind. No sea data is fetched: the long swell is estimated from wind and rain (`swellGuess` in `sea.js`). Temperature also dresses the crew and brings ice (below). At 30°C or more (`tooHot` in `weather.js`, live weather only) the idle hands go below, and visitors still cross but go straight down the other boat's hatch (air conditioning is assumed to be enough). The bridge watch and hose hands stay. In live weather the Sea reading follows that swell alone (`seaWord`; set weathers use the wind sea); the hose, dive and speed rules still use the wind sea (`wx.sea`) alone.
- Warm clothing (`warmth` and `dressCrew` in `crew.js`): in live weather, sweaters at 15°C or less and leather coats at 7°C or less; snow calls for coats in any weather. `sailor()` builds both for every figure and only visibility changes, so anyone new is dressed too.
- Ice (`ice.js`): in live weather poleward of 40°, bergs at 2°C or less and sheet ice at -5°C or less (heavy seas break the sheets up); the Ice set weather shows both, and dresses the crew in coats. Now and then a berg, or at -12°C or less a field of thick ice, lies ahead: she alters course round it through `state.course` and comes back once it is astern (`steer`). Every course change swings the ice round us. Bergs are drawn afresh on each load (random style of tabular, peaked or sloped, size and place, on both sides). They are never grown or shrunk to appear: beyond about 950 m they stand hull down and are out of sight by 1450 m (`down` in `step`), which is where they wrap or are launched; three `hazards` and the thick fields are parked until they are to lie ahead. No effect on speed, diving or the supply boat; loose floes are shouldered out of the lead and left out under the Pelican. The thresholds are our own choice; air temperature is a stand-in for the sea's.
- Whale, turtle and shark (`hidden: true` in `sealife.js`) and jellyfish (`JELLIES` in `underwater.js`) are switched off but kept. Small life shown: dolphins, gulls, flying fish and night sea sparkle (`small-life.js`), and fish, squid and krill under water.
- Snow (`wx.snow`, from the snow weather codes or the Snow set weather) is kept apart from rain: flakes fall (`spray.js`), carried by the wind's strength and, in live weather, its compass direction (`LIVE_WIND`) against the course, snow settles on upward faces of the boat (`uSnow`, not saved, washed off by a dive) and the idle hands go below. It makes no sound.
- Stars are drawn in the sky dome (`sky-ocean.js`) and put out by cloud, overcast, murk and the moon. Lightning (`storm.js`, `wx.thunder`, from the thunderstorm weather codes or the Storm set weather) flashes the cloud and sky light, sometimes with a forked bolt, then thunder follows by distance. Keep it at two pulses a strike, seconds apart, and softer with reduced motion, so the screen never strobes.
- Rain and snow share one wind (`airWind` in `spray.js`): real speed and direction in live weather, a fixed direction otherwise. Waves do not turn with it.
- The sun and moon are placed by compass bearing less the course: east at sunrise, south at noon, west at sunset.
- In live weather at a chosen place the ship's clock and date are that place's (`shipZone`, `shipDate` in `saved-state.js`; `state.place.offset` comes with the weather report). Otherwise they are the player's. Use `shipDate`, not `new Date()`, for anything shown as ship time; log entries keep their offset in `z`.
- Compare times of day with sunrise and sunset through `solarHour`, never assume `rise < set`.
- Log remarks are dealt without repeats until used up.

### Screen

- The lower panel keeps only diving, engines, status and weather on show. Everything else sits in three trays (View, Weather and time, More) opened one at a time from `#menus`; put new settings in a tray, not on the main rows.
- The top panel and branding never auto-hide. The lower panel stays until "Hide controls", which leaves the weather report showing. The log and the mouse pointer fade after 3 s of stillness. `H` clears everything.
- Drift cycles only Orbit, Waterline and Gull.
- Full frame rate: a 30 fps cap was tried and reverted.

## Testing in a browser

- Scripts share global scope, so `state`, `sub`, `cam`, `boat` and `renderer` can be read and set from the console.
- Keep focus or the loop pauses; an automated browser needs `document.hasFocus = () => true` followed by a `focus` event.
- A test server may let the browser cache `js/` and `styles.css`; `fetch(path, { cache: "reload" })` before reloading a test tab.
- Saved state persists in the test origin too. Testing on another port keeps it away from a real voyage.
- Check a phone width (375 px) as well as desktop for any panel change.

## Sources for figures

Diving, battery, fuel, air and water figures come from the US Navy design study of the Type XXI (https://www.uboatarchive.net/Design/DesignStudiesTypeXXI.htm) where it gives them. Comments in `dive-model.js` mark which values are estimates; keep that distinction when changing them. The supply boat tailing a Type XXI is deliberately make-believe.
