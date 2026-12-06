[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200) [![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200/onichan179/best-space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200) [![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200/onichan179/best-space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

# STARFALL SURVEY — a 2D space exploration game

Fly a survey skiff across a living sector of space. Scan all five planets — rocky
VESKAR, ocean THALOR, volcanic CINDER, ice NIVARA and ringed gas giant ZEPHYR —
then bring the data home to HAVEN STATION. Thrust burns fuel, so plan your route:
dock at the station to refuel, thread (or go around) the asteroid belt, and detour
for the strange ECHO anomalies, which pay extra Data. Derelict wrecks hold salvage,
loose Helium-3 canisters are worth scooping up on the way, and every planet has its
own discovery to log — the sector is alive with a sun, comets, moons and drifting
debris. Bonus goals pay extra score: sweep all 3 ECHO anomalies (ECHO SWEEP +50),
salvage both wrecks (SALVAGE CREW +40), scoop all 6 canisters (CANISTER RUN +30)
— and a stranded escape pod waits on the VESKAR–THALOR lane, its SOS light
blinking, worth +20 Data to whoever flies close enough to rescue it. Every
discovery lands in the ship's LOG. An original space game built for make.fun's
[Make the best space exploration game](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
bounty: plain static files, no library, no network request, desktop keyboard + mouse.

## How to play

- **Thrust / retro-burn** — ↑ / W and ↓ / S (or arrow keys). Thrust accelerates and
  the ship keeps its momentum — turn and you will feel the drift slide.
- **Steer** — ← → or A D.
- **Scan** — hold **E** (or Space) near an unsurveyed planet, anomaly or derelict
  wreck, slow and close: the beam runs, the ring fills, and the survey pays
  Helium-3 and Data. Wrecks pay both; anomalies pay Data.
- **Salvage & scoops** — derelict wrecks (KESTREL, MERIDIAN) scan slower but pay
  Helium-3 too; gold Helium-3 canisters along the lanes are scooped up just by
  flying through them (+6 each).
- **Bonus goals** — the HUD tracks a second layer of objectives: ECHO SWEEP (scan
  all 3 anomalies, +50), SALVAGE CREW (salvage both wrecks, +40), CANISTER RUN
  (scoop all 6 canisters, +30). They are scored on top of the mission total and
  listed on the mission-complete screen.
- **Rescue the pod** — a stranded escape pod drifts on the VESKAR–THALOR lane,
  flashing SOS. Fly within range to bring the survivor aboard (+20 Data). It
  shows on the sector map as a white diamond.
- **Mission checklist** — the top of the screen lists all five planets and checks
  them off as they are surveyed, so you always know what is left.
- **Fuel** — thrust and scanning burn it. Below 25 the warning flashes; dock at
  HAVEN STATION (slow, inside the dashed ring) to refuel.
- **Mission** — survey all 5 planets, then dock home. Score = Data × 10 +
  Helium-3 × 5 + fuel left × 2 + bonus goals. The sector map, the gold arrow and the LOG keep
  you pointed at what is next.
- **Hazards** — planets are solid, asteroids knock you off course, and the sector's
  edge bounces you back in. A long leg across the belt is safer around its north side.
- **Pause** — **P** or Esc. **M** mutes the synth engine hum and effects.

## Run it locally

```sh
node serve.ts
# open http://localhost:8080
```

## Files

- `game/` — the game: `index.html` plus `src/` modules (`config` for tuning, the
  planets and the sector, `random` for the seeded generator, `world` for the
  sector, ship physics, scanning, fuel, docking and the mission, `render` for the
  camera, planets, ship, scan beam, HUD, LOG and sector map, `input`, `audio` for
  WebAudio synth effects, `shots` for the deterministic screenshot scenes, `main`
  for the loop).
- `tests/logic.test.mjs` — headless rule tests: `node --test tests/logic.test.mjs`.
- `screenshots/` — 4 real renders of the game (exploration cover, mid-scan, docked
  refuel, mission complete).
- `main.ts` — the hand-in program: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` via `vendor/makefun-game.ts`.
- `shots.json` — the four screenshot scenes (`?shot=explore|scan|station|complete&seed=1`).

## Screenshot scenes

`?shot=explore` closing on THALOR with VESKAR already surveyed, resources earned
and the log talking (the cover), `?shot=scan` the beam mid-survey on THALOR after
the first discovery, `?shot=station` docked at HAVEN STATION with a low tank
refuelling after the first survey, `?shot=complete` the mission-complete screen
after all five planets and the flight home. Each is staged by playing the real
rules forward from a seeded world with the same autopilot a pilot uses, so the
same seed always gives the same frame.
