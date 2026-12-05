// The screenshot scenes behind ?shot=explore|scan|station|complete. Each one plays the
// real rules forward from a fresh world, the ship steered by the same driveInput a pilot
// uses, so the frame is what a real survey looks like and the same seed always gives the
// same frame. The cover (explore) is the ship closing on a planet with the full HUD and
// the log open; scan is the beam mid-survey; station is a docked refuel; complete is the
// mission-done screen after all five planets and the flight home.

import { SCAN, STEP } from './config.js';
import { EVENT_COMPLETE, PHASE_COMPLETE } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';


/** Refuel first if the tank cannot reach the next planet and come home. */
function needsFuel(world) {
  return world.state.ship.fuel < 55;
}

/** Fly to `point` with the autopilot until `until(state, events)` is true. */
function flyTo(world, point, seconds, until, opts) {
  const steps = Math.floor(seconds / STEP);
  let events = 0;
  for (let i = 0; i < steps; i += 1) {
    events |= world.step(STEP, world.driveInput(point, opts));
    if (until && until(world.state, events)) break;
  }
  return events;
}

/** Survey one body: hold at scan distance, beam on, until it is surveyed. */
function surveyBody(world, body) {
  const steps = Math.floor(90 / STEP);
  let events = 0;
  for (let i = 0; i < steps; i += 1) {
    const point = world.holdPoint(body);
    const input = world.driveInput(point, { scanTarget: body });
    events |= world.step(STEP, input);
    const done = body.surveyed !== undefined ? body.surveyed : body.scanned;
    if (done) break;
  }
  return events;
}

/** Fly home and dock, refuelling on the way in. */
function goHome(world) {
  const station = world.state.station;
  flyTo(world, { x: station.x, y: station.y }, 90, (state) => state.ship.docked, { dock: true });
}

/**
 * Set `world` to the named scene (explore, scan, station or complete; any other name is
 * the title screen) and return the screen to draw over it and the best mission score.
 */
export function stageShot(name, world) {
  world.reset();
  const ship = world.state.ship;
  const station = world.state.station;
  if (name !== 'explore' && name !== 'scan' && name !== 'station' && name !== 'complete') {
    return { screen: SCREEN_TITLE, best: 0 };
  }

  if (name === 'explore') {
    // VESKAR already surveyed, closing on THALOR: the cover shows the ship, a
    // planet worth reaching, resources already earned and a log that is talking.
    surveyBody(world, world.state.planets[0]);
    const target = world.state.planets[1];
    flyTo(world, world.holdPoint(target), 20, (state) => {
      const d = Math.hypot(target.x - state.ship.x, target.y - state.ship.y) - target.radius;
      return d < SCAN.range + 120;
    });
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'scan') {
    // VESKAR surveyed first, then mid-survey on THALOR: the beam is running, the
    // progress ring is half drawn, and the log already holds a discovery.
    surveyBody(world, world.state.planets[0]);
    const planet = world.state.planets[1];
    const steps = Math.floor(120 / STEP);
    for (let i = 0; i < steps; i += 1) {
      const input = world.driveInput(world.holdPoint(planet), { scanTarget: planet });
      world.step(STEP, input);
      if (world.state.ship.scanProgress >= 0.55) break;
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'station') {
    // VESKAR surveyed, then docked at HAVEN STATION with a low tank, refuelling:
    // the dock banner and the climbing fuel bar on the frame, the log already full.
    surveyBody(world, world.state.planets[0]);
    ship.fuel = 18;
    goHome(world);
    // Let the refuel run just over a second, so the tank is visibly mid-climb and the
    // DOCKED banner is still on the frame (the clamps hold the ship in the ring).
    const steps = Math.floor(1.2 / STEP);
    for (let i = 0; i < steps; i += 1) world.step(STEP, { up: false, down: false, left: false, right: false, scan: false });
    return { screen: SCREEN_PLAY, best: 0 };
  }

  // Complete: survey all five planets (refuelling on the way when the tank runs low),
  // then fly home and dock — the mission-complete screen with the score.
  let events = 0;
  for (const planet of world.state.planets) {
    if (needsFuel(world)) goHome(world);
    events |= surveyBody(world, planet);
    if (world.state.phase === PHASE_COMPLETE) break;
  }
  goHome(world);
  // Wait for the dock to finish the mission (a few seconds of refuel at most).
  const steps = Math.floor(20 / STEP);
  for (let i = 0; i < steps; i += 1) {
    events |= world.step(STEP, { up: false, down: false, left: false, right: false, scan: false });
    if (events & EVENT_COMPLETE) break;
  }
  void events;
  const best = world.state.mission.score;
  return { screen: SCREEN_OVER, best: Number.isFinite(best) && best > 0 ? best : 0 };
}
