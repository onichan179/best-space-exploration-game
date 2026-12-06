// Headless tests for STARFALL SURVEY's rules (node:test, no browser): mission start,
// thrust and fuel, the empty-tank lock, scanning a planet and an anomaly, the scan-range
// rule, docking and refuel, the retro-burn, asteroid bumps, and finishing the mission.
// The world is pure logic — no canvas, no audio, no window — so it runs in plain Node.
//   node --test tests/logic.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DOCK, FUEL, SCAN, SHIP, STEP, SURVEY_TARGET } from '../game/src/config.js';
import { createRandom } from '../game/src/random.js';
import { EVENT_ANOMALY, EVENT_COMPLETE, EVENT_DERELICT, EVENT_DOCK, EVENT_PICKUP, EVENT_POD, EVENT_SURVEY, PHASE_COMPLETE, PHASE_PLAYING, createWorld } from '../game/src/world.js';

const IDLE = { up: false, down: false, left: false, right: false, scan: false };
const THRUST = { up: true, down: false, left: false, right: false, scan: false };

function freshWorld(seed = 1) {
  return createWorld(createRandom(seed));
}

/** Park the ship at a point, aimed at `target`, with no velocity. */
function park(world, x, y, target) {
  const s = world.state.ship;
  s.x = x;
  s.y = y;
  s.vx = 0;
  s.vy = 0;
  if (target) s.angle = Math.atan2(target.y - y, target.x - x);
}

/** Hold the ship at scan distance from `body` and run the beam until it is done. */
function scanBody(world, body, seconds = 30) {
  const steps = Math.floor(seconds / STEP);
  let events = 0;
  for (let i = 0; i < steps; i += 1) {
    const input = world.driveInput(world.holdPoint(body), { scanTarget: body });
    events |= world.step(STEP, input);
    const done = body.surveyed !== undefined ? body.surveyed : body.scanned;
    if (done) break;
  }
  return events;
}

test('reset starts a fresh mission: ship by the station, full tank, 5 planets to survey, log open', () => {
  const world = freshWorld();
  world.reset();
  const s = world.state;
  assert.equal(s.planets.length, SURVEY_TARGET);
  assert.ok(s.planets.every((p) => !p.surveyed));
  assert.equal(s.anomalies.length, 3);
  assert.equal(s.ship.fuel, FUEL.max);
  assert.equal(s.ship.helium, 0);
  assert.equal(s.ship.data, 0);
  assert.equal(s.mission.surveyed, 0);
  assert.equal(s.phase, PHASE_PLAYING);
  const stationDist = Math.hypot(s.ship.x - s.station.x, s.ship.y - s.station.y);
  assert.ok(stationDist < 300, `ship starts near the station, got ${stationDist.toFixed(0)}`);
  assert.ok(s.log.length >= 2, 'the log opens with the mission briefing');
  assert.ok(s.log.some((l) => l.includes('Survey 5 planets')), 'the log names the mission');
  assert.equal(s.pod.rescued, false, 'the escape pod starts unrescued');
  assert.deepEqual(s.mission.bonuses, { echo: 0, wreck: 0, canister: 0 }, 'bonus goals start at zero');
  assert.equal(s.mission.bonusScore, 0);
});

test('thrust moves the ship forward and burns fuel', () => {
  const world = freshWorld();
  world.reset();
  const s = world.state;
  const startX = s.ship.x;
  const startFuel = s.ship.fuel;
  for (let i = 0; i < 60; i += 1) world.step(STEP, THRUST);
  assert.ok(s.ship.x > startX + 50, `thrust should move the ship forward, x moved ${(s.ship.x - startX).toFixed(0)}`);
  assert.ok(s.ship.speed > 100, `thrust should build speed, got ${s.ship.speed.toFixed(0)}`);
  assert.ok(s.ship.fuel < startFuel, 'thrust burns fuel');
  assert.ok(Math.abs(s.ship.fuel - (startFuel - FUEL.thrustCost * 1)) < 0.5, `one second of thrust costs ${FUEL.thrustCost} fuel, got ${(startFuel - s.ship.fuel).toFixed(2)}`);
});

test('an empty tank locks the thrust: the ship coasts, it does not accelerate', () => {
  const world = freshWorld();
  world.reset();
  const s = world.state;
  s.ship.fuel = 0;
  park(world, 1800, 1300, { x: 2000, y: 1300 });
  const before = s.ship.speed;
  for (let i = 0; i < 60; i += 1) world.step(STEP, THRUST);
  assert.ok(s.ship.speed <= before + 1, `no fuel, no thrust: speed ${before.toFixed(1)} -> ${s.ship.speed.toFixed(1)}`);
  assert.equal(s.ship.fuel, 0);
  assert.equal(s.ship.thrusting, false);
});

test('turning while moving leaves a visible slide: the ship drifts', () => {
  const world = freshWorld();
  world.reset();
  const s = world.state;
  // Build speed straight ahead, then turn hard: momentum keeps carrying the old line.
  for (let i = 0; i < 90; i += 1) world.step(STEP, THRUST);
  assert.ok(s.ship.speed > 200, `need speed to drift, got ${s.ship.speed.toFixed(0)}`);
  let drifted = false;
  for (let i = 0; i < 60; i += 1) {
    world.step(STEP, { up: true, down: false, left: true, right: false, scan: false });
    if (s.ship.drifting) drifted = true;
  }
  assert.ok(drifted, 'a hard turn at speed should drift');
});

test('scanning a planet to the end surveys it and pays Helium-3 and Data into the log', () => {
  const world = freshWorld();
  world.reset();
  const s = world.state;
  const planet = s.planets[0];
  // Park at scan distance first, so no canister is scooped on the way in.
  park(world, planet.x + planet.radius + 100, planet.y, planet);
  const events = scanBody(world, planet);
  assert.ok(events & EVENT_SURVEY, 'finishing a scan fires EVENT_SURVEY');
  assert.equal(planet.surveyed, true);
  assert.equal(s.ship.helium, planet.helium);
  assert.equal(s.ship.data, planet.data);
  assert.equal(s.mission.surveyed, 1);
  assert.ok(s.log.some((l) => l.includes(`SURVEYED ${planet.name}`)), 'the log records the discovery');
});

test('the beam only runs close and slow: far away or too fast, no progress', () => {
  const world = freshWorld();
  world.reset();
  const s = world.state;
  const planet = s.planets[0];
  // Far away: hold the scan key for 3 seconds, nothing happens.
  park(world, 1800, 1300, planet);
  for (let i = 0; i < 180; i += 1) world.step(STEP, { ...IDLE, scan: true });
  assert.equal(s.ship.scanProgress, 0, 'no scan progress out of range');
  assert.equal(planet.surveyed, false);
  // Close but too fast: the beam refuses to lock.
  const near = world.holdPoint(planet);
  park(world, near.x, near.y, planet);
  s.ship.vx = 400;
  s.ship.vy = 0;
  for (let i = 0; i < 60; i += 1) world.step(STEP, { ...IDLE, scan: true });
  assert.ok(s.ship.scanProgress < 0.2, `too fast to scan, progress ${s.ship.scanProgress.toFixed(2)}`);
  assert.equal(planet.surveyed, false);
});

test('scanning an anomaly pays Data without counting toward the five planets', () => {
  const world = freshWorld();
  world.reset();
  const s = world.state;
  const anomaly = s.anomalies[0];
  const events = scanBody(world, anomaly);
  assert.ok(events & EVENT_ANOMALY, 'finishing an anomaly scan fires EVENT_ANOMALY');
  assert.equal(anomaly.scanned, true);
  assert.equal(s.ship.data, anomaly.data);
  assert.equal(s.mission.surveyed, 0, 'anomalies do not count as planets');
});

test('scanning a derelict wreck salvages Helium-3 and Data without counting as a planet', () => {
  const world = freshWorld();
  world.reset();
  const s = world.state;
  const wreck = s.derelicts[0];
  // Park at scan distance first, so no canister is scooped on the way in.
  park(world, wreck.x + 100, wreck.y, wreck);
  const events = scanBody(world, wreck);
  assert.ok(events & EVENT_DERELICT, 'finishing a wreck scan fires EVENT_DERELICT');
  assert.equal(wreck.scanned, true);
  assert.equal(s.ship.data, wreck.data);
  assert.equal(s.ship.helium, wreck.helium);
  assert.equal(s.mission.surveyed, 0, 'wrecks do not count as planets');
  assert.ok(s.log.some((l) => l.includes(`SALVAGED ${wreck.name}`)), 'the log records the salvage');
});

test('flying through a Helium-3 canister scoops it up, once only', () => {
  const world = freshWorld();
  world.reset();
  const s = world.state;
  const canister = s.pickups[0];
  park(world, canister.x, canister.y);
  const events = world.step(STEP, IDLE);
  assert.ok(events & EVENT_PICKUP, 'scooping a canister fires EVENT_PICKUP');
  assert.equal(canister.taken, true);
  assert.equal(s.ship.helium, 6, 'one canister pays 6 Helium-3');
  world.step(STEP, IDLE);
  assert.equal(s.ship.helium, 6, 'the same canister cannot pay twice');
});

test('surveying a planet logs its own discovery line, not just the payout', () => {
  const world = freshWorld();
  world.reset();
  const s = world.state;
  const planet = s.planets[0];
  scanBody(world, planet);
  assert.ok(s.log.some((l) => l.includes(planet.flavor)), `the log carries ${planet.name}'s flavour line`);
});

test('flying close to the escape pod rescues the survivor and pays Data', () => {
  const world = freshWorld();
  world.reset();
  const s = world.state;
  park(world, s.pod.x, s.pod.y);
  const events = world.step(STEP, IDLE);
  assert.ok(events & EVENT_POD, 'flying by the pod fires EVENT_POD');
  assert.equal(s.pod.rescued, true);
  assert.equal(s.ship.data, 20, 'one rescue pays 20 Data');
  assert.ok(s.log.some((l) => l.includes('POD RESCUED')), 'the log records the rescue');
  // A second pass pays nothing more.
  world.step(STEP, IDLE);
  assert.equal(s.ship.data, 20, 'the pod cannot be rescued twice');
});

test('scanning all three anomalies pays the ECHO SWEEP bonus', () => {
  const world = freshWorld();
  world.reset();
  const s = world.state;
  // Park by each anomaly in turn: the bonus is about finishing the set, and the
  // single-anomaly test already covers flying out to one.
  for (const anomaly of s.anomalies) {
    park(world, anomaly.x + 100, anomaly.y, anomaly);
    scanBody(world, anomaly);
  }
  assert.equal(s.mission.bonuses.echo, 3);
  assert.equal(s.mission.bonusScore, 50, 'ECHO SWEEP pays 50 score');
  assert.ok(s.mission.bonusEarned.includes('ECHO SWEEP'));
  assert.ok(s.log.some((l) => l.includes('ECHO SWEEP')), 'the log records the bonus');
});

test('salvaging both wrecks pays the SALVAGE CREW bonus', () => {
  const world = freshWorld();
  world.reset();
  const s = world.state;
  for (const wreck of s.derelicts) {
    park(world, wreck.x + 100, wreck.y, wreck);
    scanBody(world, wreck);
  }
  assert.equal(s.mission.bonuses.wreck, 2);
  assert.equal(s.mission.bonusScore, 40, 'SALVAGE CREW pays 40 score');
  assert.ok(s.mission.bonusEarned.includes('SALVAGE CREW'));
});

test('scooping all six canisters pays the CANISTER RUN bonus', () => {
  const world = freshWorld();
  world.reset();
  const s = world.state;
  for (const canister of s.pickups) {
    park(world, canister.x, canister.y);
    world.step(STEP, IDLE);
  }
  assert.equal(s.mission.bonuses.canister, 6);
  assert.equal(s.mission.bonusScore, 30, 'CANISTER RUN pays 30 score');
  assert.ok(s.mission.bonusEarned.includes('CANISTER RUN'));
  assert.equal(s.ship.helium, 36, 'six canisters pay 36 Helium-3');
});

test('docking at the station refills the tank', () => {
  const world = freshWorld();
  world.reset();
  const s = world.state;
  s.ship.fuel = 20;
  park(world, s.station.x + 40, s.station.y, s.station);
  let events = 0;
  for (let i = 0; i < 120; i += 1) events |= world.step(STEP, IDLE);
  assert.ok(events & EVENT_DOCK, 'stopping by the station fires EVENT_DOCK');
  assert.equal(s.ship.docked, true);
  assert.ok(s.ship.fuel > 50, `docked refuel should refill the tank, got ${s.ship.fuel.toFixed(1)}`);
});

test('the retro-burn brakes the ship: speed falls while Down is held', () => {
  const world = freshWorld();
  world.reset();
  const s = world.state;
  for (let i = 0; i < 90; i += 1) world.step(STEP, THRUST);
  const fast = s.ship.speed;
  assert.ok(fast > 200, `need speed to brake, got ${fast.toFixed(0)}`);
  for (let i = 0; i < 60; i += 1) world.step(STEP, { up: false, down: true, left: false, right: false, scan: false });
  assert.ok(s.ship.speed < fast * 0.5, `retro-burn should cut speed, ${fast.toFixed(0)} -> ${s.ship.speed.toFixed(0)}`);
  assert.equal(s.ship.braking, true);
});

test('an asteroid knock bounces the ship off its line', () => {
  const world = freshWorld();
  world.reset();
  const s = world.state;
  const rock = s.asteroids[0];
  park(world, rock.x - rock.r - SHIP.radius + 2, rock.y, { x: rock.x + 500, y: rock.y });
  s.ship.vx = 200;
  s.ship.vy = 0;
  const beforeVx = s.ship.vx;
  world.step(STEP, THRUST);
  assert.ok(s.ship.vx < beforeVx, `the knock should bounce the ship back, vx ${beforeVx} -> ${s.ship.vx.toFixed(0)}`);
  const dist = Math.hypot(s.ship.x - rock.x, s.ship.y - rock.y);
  assert.ok(dist >= rock.r + SHIP.radius - 1, 'the ship ends up outside the rock');
});

test('the full mission completes: five surveys, then home to dock, with a score', () => {
  const world = freshWorld();
  world.reset();
  const s = world.state;
  let events = 0;
  for (const planet of s.planets) {
    // Refuel on the way when the tank runs low, like a real pilot would.
    if (s.ship.fuel < 55) {
      const steps = Math.floor(90 / STEP);
      for (let i = 0; i < steps; i += 1) {
        events |= world.step(STEP, world.driveInput({ x: s.station.x, y: s.station.y }, { dock: true }));
        if (s.ship.docked && s.ship.fuel > 90) break;
      }
    }
    events |= scanBody(world, planet, 90);
  }
  assert.equal(s.mission.surveyed, 5);
  assert.equal(s.mission.done, true);
  assert.equal(s.phase, PHASE_PLAYING, 'surveying alone does not finish the mission');
  // Fly home and dock.
  const steps = Math.floor(120 / STEP);
  for (let i = 0; i < steps; i += 1) {
    events |= world.step(STEP, world.driveInput({ x: s.station.x, y: s.station.y }, { dock: true }));
    if (events & EVENT_COMPLETE) break;
  }
  assert.ok(events & EVENT_COMPLETE, 'docking home with all five surveys fires EVENT_COMPLETE');
  assert.equal(s.phase, PHASE_COMPLETE);
  assert.ok(s.mission.score > 0, `a score is recorded, got ${s.mission.score}`);
  const expected = s.ship.data * 10 + s.ship.helium * 5 + Math.round(s.ship.fuel) * 2 + s.mission.bonusScore;
  assert.equal(s.mission.score, expected, 'score = data*10 + helium*5 + fuel*2 + bonuses');
  assert.ok(s.log.some((l) => l.includes('MISSION COMPLETE')), 'the log records the finish');
});

test('docking home early does not finish the mission: surveys come first', () => {
  const world = freshWorld();
  world.reset();
  const s = world.state;
  park(world, s.station.x + 40, s.station.y, s.station);
  let events = 0;
  for (let i = 0; i < 120; i += 1) events |= world.step(STEP, IDLE);
  assert.ok(events & EVENT_DOCK);
  assert.equal(s.phase, PHASE_PLAYING, 'no surveys yet, the mission is not complete');
  assert.equal(s.mission.complete, false);
});
