// The game's rules and state, with no drawing and no browser in it: the survey sector
// (five planets, three anomalies, an asteroid belt, one home station), the ship's
// thrust-and-drift physics, scanning, fuel, docking and refuel, and the mission — survey
// all five planets, then come home. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react without the world knowing about screens
// or sound.

import { ANOMALIES, BELT, BONUSES, COMETS, DEBRIS, DERELICTS, DOCK, FUEL, PICKUPS, PLANETS, POD, SCAN, SHIP, STATION, SUN, SURVEY_TARGET, WORLD } from './config.js';

export const EVENT_SURVEY = 1;
export const EVENT_ANOMALY = 2;
export const EVENT_DOCK = 4;
export const EVENT_COMPLETE = 8;
export const EVENT_COLLISION = 16;
export const EVENT_FUEL_LOW = 32;
export const EVENT_DERELICT = 64;
export const EVENT_PICKUP = 128;
export const EVENT_POD = 256;

export const PHASE_PLAYING = 'playing';
export const PHASE_COMPLETE = 'complete';

/** Wrap an angle to (-PI, PI]. */
export function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle <= -Math.PI) angle += Math.PI * 2;
  return angle;
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? value : value;
}

function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds - m * 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function createWorld(random) {
  // Planets: fixed by design, jittered by the seed so the same seed always builds the
  // same sector.
  const planets = PLANETS.map((p) => ({
    name: p.name,
    kind: p.kind,
    color: p.color,
    dark: p.dark,
    radius: p.radius,
    helium: p.helium,
    data: p.data,
    flavor: p.flavor,
    x: p.x + (random() - 0.5) * 2 * p.jitter,
    y: p.y + (random() - 0.5) * 2 * p.jitter,
    surveyed: false,
    // A few craters / surface marks, placed once per planet.
    marks: Array.from({ length: 7 }, () => ({
      a: random() * Math.PI * 2,
      d: random() * 0.62,
      r: 0.08 + random() * 0.14,
    })),
    bandPhase: random() * Math.PI * 2,
    // One small moon, circling slowly — the sector keeps moving even at rest.
    moon: {
      angle: random() * Math.PI * 2,
      dist: p.radius + 34 + random() * 22,
      r: 5 + random() * 4,
      speed: 0.12 + random() * 0.1,
    },
  }));
  const anomalies = ANOMALIES.map((a) => ({
    name: a.name,
    x: a.x + (random() - 0.5) * 80,
    y: a.y + (random() - 0.5) * 80,
    data: a.data,
    scanned: false,
    phase: random() * Math.PI * 2,
  }));
  const derelicts = DERELICTS.map((d) => ({
    name: d.name,
    x: d.x + (random() - 0.5) * 60,
    y: d.y + (random() - 0.5) * 60,
    data: d.data,
    helium: d.helium,
    scanned: false,
    angle: random() * Math.PI * 2,
    blink: random() * Math.PI * 2,
  }));
  const pickups = PICKUPS.map((c) => ({
    x: c.x + (random() - 0.5) * 50,
    y: c.y + (random() - 0.5) * 50,
    taken: false,
    phase: random() * Math.PI * 2,
  }));
  // Comets: bright heads with tails, crossing the sector on long diagonals.
  const comets = Array.from({ length: COMETS.count }, (_, i) => ({
    x: random() * WORLD.width,
    y: random() * WORLD.height,
    vx: (i % 2 === 0 ? 1 : -1) * (26 + random() * 18),
    vy: 14 + random() * 16,
    head: 5 + random() * 3,
    phase: random() * Math.PI * 2,
  }));
  // Drifting grit across the whole sector: small rocks that never collide, only
  // make the lanes feel travelled.
  const debris = Array.from({ length: DEBRIS.count }, () => ({
    x: random() * WORLD.width,
    y: random() * WORLD.height,
    r: 2 + random() * 5,
    rot: random() * Math.PI * 2,
    spin: (random() - 0.5) * 0.5,
    vx: (random() - 0.5) * 8,
    vy: (random() - 0.5) * 8,
    shade: 0.6 + random() * 0.5,
  }));
  const asteroids = [];
  for (let i = 0; i < BELT.count; i += 1) {
    const a = random() * Math.PI * 2;
    const rr = 0.55 + random() * 0.45;
    asteroids.push({
      x: BELT.cx + Math.cos(a) * BELT.rx * rr,
      y: BELT.cy + Math.sin(a) * BELT.ry * rr,
      r: 10 + random() * 22,
      rot: random() * Math.PI * 2,
      spin: (random() - 0.5) * 0.4,
      vx: (random() - 0.5) * 6,
      vy: (random() - 0.5) * 6,
      verts: Array.from({ length: 8 }, (_, k) => 0.72 + random() * 0.5),
      shade: 0.75 + random() * 0.4,
    });
  }
  // Starfield in three parallax layers, spread across the whole sector — denser
  // and brighter than before, so no stretch of space reads as empty black.
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = [420, 240, 120][layer];
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: random() * WORLD.width,
        y: random() * WORLD.height,
        layer,
        size: 0.8 + random() * (layer === 2 ? 2.4 : 1.5),
        twinkle: random() * Math.PI * 2,
        warm: random() < 0.22,
      });
    }
  }
  // Nebula clouds: big soft glows that make regions of the map feel different.
  const nebulae = [
    { x: 900, y: 1900, r: 520, color: '64, 80, 190' },
    { x: 2800, y: 500, r: 460, color: '150, 60, 140' },
    { x: 2100, y: 2200, r: 420, color: '40, 130, 110' },
    { x: 1500, y: 900, r: 480, color: '190, 110, 40' },
    { x: 3200, y: 2000, r: 430, color: '70, 60, 180' },
    { x: 2400, y: 1400, r: 380, color: '200, 60, 90' },
  ];

  const station = { name: STATION.name, x: STATION.x, y: STATION.y, radius: STATION.radius, spin: 0 };

  // The stranded escape pod, adrift on the survey lane, its SOS light blinking.
  const pod = {
    x: POD.x + (random() - 0.5) * 40,
    y: POD.y + (random() - 0.5) * 40,
    rescued: false,
    phase: random() * Math.PI * 2,
  };

  const ship = {
    x: STATION.x + 120,
    y: STATION.y + 60,
    angle: -Math.PI / 4,
    vx: 0,
    vy: 0,
    speed: 0,
    fuel: FUEL.max,
    helium: 0,
    data: 0,
    scanProgress: 0,
    scanTarget: null,
    docked: false,
    thrusting: false,
    braking: false,
    drifting: false,
    exhaust: [],
  };

  const state = {
    planets,
    anomalies,
    asteroids,
    derelicts,
    pickups,
    comets,
    debris,
    stars,
    nebulae,
    sun: { x: SUN.x, y: SUN.y, radius: SUN.radius },
    station,
    pod,
    ship,
    log: [],
    mission: {
      surveyed: 0,
      total: SURVEY_TARGET,
      done: false,
      complete: false,
      completeTime: 0,
      score: 0,
      scoreParts: null,
      // Bonus goals: counts toward each set, points banked, labels already earned.
      bonuses: { echo: 0, wreck: 0, canister: 0 },
      bonusScore: 0,
      bonusEarned: [],
    },
    time: 0,
    phase: PHASE_PLAYING,
    collisionTimer: 0,
    fuelLowWarned: false,
  };

  /** A log line, stamped with the mission clock; the panel shows the latest ones. */
  function addLog(text) {
    state.log.push(`T+${formatClock(state.time)}  ${text}`);
    if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
  }

  function reset() {
    for (const p of planets) p.surveyed = false;
    for (const a of anomalies) a.scanned = false;
    for (const d of derelicts) d.scanned = false;
    for (const c of pickups) c.taken = false;
    pod.rescued = false;
    ship.x = STATION.x + 120;
    ship.y = STATION.y + 60;
    ship.angle = -Math.PI / 4;
    ship.vx = 0;
    ship.vy = 0;
    ship.speed = 0;
    ship.fuel = FUEL.max;
    ship.helium = 0;
    ship.data = 0;
    ship.scanProgress = 0;
    ship.scanTarget = null;
    ship.docked = false;
    ship.thrusting = false;
    ship.braking = false;
    ship.drifting = false;
    ship.exhaust = [];
    state.log.length = 0;
    state.mission.surveyed = 0;
    state.mission.done = false;
    state.mission.complete = false;
    state.mission.completeTime = 0;
    state.mission.score = 0;
    state.mission.scoreParts = null;
    state.mission.bonuses = { echo: 0, wreck: 0, canister: 0 };
    state.mission.bonusScore = 0;
    state.mission.bonusEarned = [];
    state.time = 0;
    state.phase = PHASE_PLAYING;
    state.collisionTimer = 0;
    state.fuelLowWarned = false;
    addLog('STARFALL SURVEY — mission started.');
    addLog(`Survey ${SURVEY_TARGET} planets, then return to ${STATION.name}.`);
    addLog('Watch your fuel: thrust burns it, the station refills it.');
  }

  function surveyedCount() {
    return planets.filter((p) => p.surveyed).length;
  }

  /** Count one step toward a bonus set; completing the set banks its points at once. */
  function awardBonus(key) {
    const def = BONUSES[key];
    const m = state.mission;
    m.bonuses[key] += 1;
    if (m.bonuses[key] === def.need && !m.bonusEarned.includes(def.label)) {
      m.bonusScore += def.points;
      m.bonusEarned.push(def.label);
      addLog(`BONUS — ${def.label} complete, +${def.points} score.`);
    }
  }

  /** The nearest thing worth scanning from (x, y): an unsurveyed planet, then an
   *  anomaly or a derelict wreck. */
  function nearestScannable(x, y) {
    let best = null;
    let bestDist = Infinity;
    for (const p of planets) {
      if (p.surveyed) continue;
      const d = Math.hypot(p.x - x, p.y - y) - p.radius;
      if (d < bestDist) {
        bestDist = d;
        best = { kind: 'planet', target: p, edgeDist: d };
      }
    }
    for (const a of anomalies) {
      if (a.scanned) continue;
      const d = Math.hypot(a.x - x, a.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = { kind: 'anomaly', target: a, edgeDist: d };
      }
    }
    for (const d of derelicts) {
      if (d.scanned) continue;
      const dist = Math.hypot(d.x - x, d.y - y);
      if (dist < bestDist) {
        bestDist = dist;
        best = { kind: 'derelict', target: d, edgeDist: dist };
      }
    }
    return best;
  }

  /** The ship's physics for one step. `input` is { up, down, left, right, scan }. */
  function integrate(input, dt) {
    const s = ship;
    if (input.left) s.angle -= SHIP.turnRate * dt;
    if (input.right) s.angle += SHIP.turnRate * dt;
    s.angle = wrapAngle(s.angle);

    const forward = s.vx * Math.cos(s.angle) + s.vy * Math.sin(s.angle);
    s.thrusting = false;
    s.braking = false;
    if (input.up && s.fuel > 0) {
      s.vx += Math.cos(s.angle) * SHIP.accel * dt;
      s.vy += Math.sin(s.angle) * SHIP.accel * dt;
      s.fuel = Math.max(0, s.fuel - FUEL.thrustCost * dt);
      s.thrusting = true;
    }
    if (input.down) {
      // Retro burn: thrust against the velocity, so the ship can actually stop.
      const speed = Math.hypot(s.vx, s.vy);
      if (speed > 1) {
        const nx = s.vx / speed;
        const ny = s.vy / speed;
        const cut = Math.min(speed, SHIP.brake * dt);
        s.vx -= nx * cut;
        s.vy -= ny * cut;
      }
      s.braking = true;
    }
    // The faintest drag, so a coast eventually ends — but a turn still slides.
    s.vx -= s.vx * SHIP.drag * dt;
    s.vy -= s.vy * SHIP.drag * dt;
    const speed = Math.hypot(s.vx, s.vy);
    if (speed > SHIP.maxSpeed) {
      s.vx = (s.vx / speed) * SHIP.maxSpeed;
      s.vy = (s.vy / speed) * SHIP.maxSpeed;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    // The sector's edge is a soft wall: bounce back in, never lost to the void.
    if (s.x < 20) { s.x = 20; s.vx = Math.abs(s.vx) * 0.5; }
    if (s.x > WORLD.width - 20) { s.x = WORLD.width - 20; s.vx = -Math.abs(s.vx) * 0.5; }
    if (s.y < 20) { s.y = 20; s.vy = Math.abs(s.vy) * 0.5; }
    if (s.y > WORLD.height - 20) { s.y = WORLD.height - 20; s.vy = -Math.abs(s.vy) * 0.5; }
    s.speed = Math.hypot(s.vx, s.vy);
    const lateral = Math.abs(-s.vx * Math.sin(s.angle) + s.vy * Math.cos(s.angle));
    s.drifting = lateral > 60 && s.speed > 120;
    void forward;
  }

  /** Planets are solid: the ship slides around them, never through them. */
  function collidePlanets() {
    const s = ship;
    for (const p of planets) {
      const dx = s.x - p.x;
      const dy = s.y - p.y;
      const dist = Math.hypot(dx, dy);
      const min = p.radius + SHIP.radius;
      if (dist >= min || dist === 0) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      s.x = p.x + nx * min;
      s.y = p.y + ny * min;
      const radial = s.vx * nx + s.vy * ny;
      if (radial < 0) {
        s.vx -= nx * radial * 1.4;
        s.vy -= ny * radial * 1.4;
      }
      return true;
    }
    return false;
  }

  /** Asteroids bump the ship: a glancing knock that spins it off course. Every rock
   *  overlapping the ship is resolved in one step, and the ship always leaves with an
   *  outward shove, so it can never wedge itself between two rocks and stall. */
  function collideAsteroids() {
    const s = ship;
    let bumped = false;
    for (const a of asteroids) {
      const dx = s.x - a.x;
      const dy = s.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = a.r + SHIP.radius;
      if (dist >= min || dist === 0) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      s.x = a.x + nx * min;
      s.y = a.y + ny * min;
      const radial = s.vx * nx + s.vy * ny;
      if (radial < 90) {
        s.vx += nx * (90 - radial);
        s.vy += ny * (90 - radial);
      }
      s.vx += (random() - 0.5) * 30;
      s.vy += (random() - 0.5) * 30;
      bumped = true;
    }
    return bumped;
  }

  function finishScan(found, events) {
    const s = ship;
    if (found.kind === 'planet') {
      const p = found.target;
      p.surveyed = true;
      s.helium += p.helium;
      s.data += p.data;
      state.mission.surveyed = surveyedCount();
      addLog(`SURVEYED ${p.name} — +${p.helium} Helium-3, +${p.data} Data.`);
      if (p.flavor) addLog(`${p.name}: ${p.flavor}`);
      events |= EVENT_SURVEY;
      if (state.mission.surveyed >= SURVEY_TARGET) {
        state.mission.done = true;
        addLog(`All ${SURVEY_TARGET} planets surveyed. Return to ${STATION.name}!`);
      }
    } else if (found.kind === 'derelict') {
      const d = found.target;
      d.scanned = true;
      s.data += d.data;
      s.helium += d.helium;
      addLog(`SALVAGED ${d.name} — wreck holds +${d.helium} He-3, +${d.data} Data.`);
      awardBonus('wreck');
      events |= EVENT_DERELICT;
    } else {
      const a = found.target;
      a.scanned = true;
      s.data += a.data;
      addLog(`ANOMALY ${a.name} scanned — strange signal, +${a.data} Data.`);
      awardBonus('echo');
      events |= EVENT_ANOMALY;
    }
    s.scanProgress = 0;
    s.scanTarget = null;
    return events;
  }

  /**
   * One fixed step. `input` is { up, down, left, right, scan }; it is ignored once the
   * mission is complete. Returns EVENT_* flags for what happened this step.
   */
  function step(dt, input) {
    let events = 0;
    if (state.collisionTimer > 0) state.collisionTimer -= dt;
    station.spin += dt * 0.25;
    for (const a of asteroids) {
      a.rot += a.spin * dt;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      if (a.x < BELT.cx - BELT.rx - 60) a.x = BELT.cx + BELT.rx + 60;
      if (a.x > BELT.cx + BELT.rx + 60) a.x = BELT.cx - BELT.rx - 60;
      if (a.y < BELT.cy - BELT.ry - 60) a.y = BELT.cy + BELT.ry + 60;
      if (a.y > BELT.cy + BELT.ry + 60) a.y = BELT.cy - BELT.ry - 60;
    }

    if (state.phase === PHASE_COMPLETE) return events;
    state.time += dt;

    // The sector keeps moving: comets cross, moons circle, debris drifts.
    for (const c of comets) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.x < -200) c.x = WORLD.width + 200;
      if (c.x > WORLD.width + 200) c.x = -200;
      if (c.y > WORLD.height + 200) { c.y = -200; c.x = random() * WORLD.width; }
    }
    for (const p of planets) p.moon.angle += p.moon.speed * dt;
    for (const d of debris) {
      d.rot += d.spin * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.x < 0) d.x = WORLD.width;
      if (d.x > WORLD.width) d.x = 0;
      if (d.y < 0) d.y = WORLD.height;
      if (d.y > WORLD.height) d.y = 0;
    }

    integrate(input, dt);

    // Helium canisters: fly through one to scoop it up.
    for (const c of pickups) {
      if (c.taken) continue;
      if (Math.hypot(ship.x - c.x, ship.y - c.y) < 44) {
        c.taken = true;
        ship.helium += 6;
        addLog('Canister scooped — +6 Helium-3.');
        awardBonus('canister');
        events |= EVENT_PICKUP;
      }
    }

    // Stranded escape pod: fly close to bring the survivor aboard.
    if (!pod.rescued && Math.hypot(ship.x - pod.x, ship.y - pod.y) < POD.radius) {
      pod.rescued = true;
      ship.data += POD.data;
      addLog(`POD RESCUED — survivor aboard, +${POD.data} Data.`);
      events |= EVENT_POD;
    }

    // Scanning: hold the beam on a nearby unsurveyed body, steady and slow.
    const s = ship;
    if (input.scan && s.fuel > 0) {
      const found = nearestScannable(s.x, s.y);
      if (found && found.edgeDist <= SCAN.range && s.speed <= SCAN.maxSpeed) {
        const need = found.kind === 'planet' ? SCAN.time : found.kind === 'derelict' ? SCAN.derelictTime : SCAN.anomalyTime;
        if (s.scanTarget !== found.target) {
          s.scanTarget = found.target;
          s.scanProgress = 0;
        }
        s.scanProgress += dt / need;
        s.fuel = Math.max(0, s.fuel - FUEL.scanCost * dt);
        if (s.scanProgress >= 1) events = finishScan(found, events);
      } else {
        s.scanProgress = Math.max(0, s.scanProgress - dt * 0.5);
        if (!found || found.edgeDist > SCAN.range + 60) s.scanTarget = null;
      }
    } else {
      s.scanProgress = Math.max(0, s.scanProgress - dt * 0.5);
      if (!input.scan) s.scanTarget = null;
    }

    // Docking: slow and close to the station latches on; the tank refills while docked.
    // A docked ship is held still: the clamps kill its drift so it stays in the ring.
    const stationDist = Math.hypot(s.x - station.x, s.y - station.y);
    const wasDocked = s.docked;
    s.docked = stationDist <= DOCK.range && s.speed <= DOCK.maxSpeed;
    if (s.docked) {
      s.vx *= Math.exp(-4 * dt);
      s.vy *= Math.exp(-4 * dt);
      s.speed = Math.hypot(s.vx, s.vy);
      if (!wasDocked) {
        addLog(`Docked at ${STATION.name}.`);
        events |= EVENT_DOCK;
      }
      s.fuel = Math.min(FUEL.max, s.fuel + FUEL.refuelRate * dt);
      if (state.mission.done && !state.mission.complete) {
        state.mission.complete = true;
        state.mission.completeTime = state.time;
        const dataScore = s.data * 10;
        const heliumScore = s.helium * 5;
        const fuelScore = Math.round(s.fuel) * 2;
        const bonusScore = state.mission.bonusScore;
        state.mission.score = dataScore + heliumScore + fuelScore + bonusScore;
        state.mission.scoreParts = { data: dataScore, helium: heliumScore, fuel: fuelScore, bonus: bonusScore };
        state.phase = PHASE_COMPLETE;
        addLog(`MISSION COMPLETE — score ${state.mission.score}.`);
        events |= EVENT_COMPLETE;
      }
    }

    if (!state.fuelLowWarned && s.fuel <= FUEL.lowWarning) {
      state.fuelLowWarned = true;
      addLog('WARNING: fuel low — find the station!');
      events |= EVENT_FUEL_LOW;
    }
    if (s.fuel >= FUEL.lowWarning + 10) state.fuelLowWarned = false;

    let bumped = false;
    if (collidePlanets()) bumped = true;
    if (collideAsteroids()) bumped = true;
    if (bumped && state.collisionTimer <= 0) {
      state.collisionTimer = 0.6;
      addLog('Hull knock — watch the rocks.');
      events |= EVENT_COLLISION;
    }

    return events;
  }

  /** Does the straight leg from (x0, y0) to (x1, y1) come near the belt's ring? Sampled,
   *  with a wide margin: the ship drifts and turns in a curve, so a leg that only
   *  grazes the ring on paper still clips rocks in practice. */
  function segmentHitsBelt(x0, y0, x1, y1) {
    for (let i = 0; i <= 24; i += 1) {
      const t = i / 24;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      const dx = (x - BELT.cx) / (BELT.rx + 150);
      const dy = (y - BELT.cy) / (BELT.ry + 150);
      if (dx * dx + dy * dy < 1) return true;
    }
    return false;
  }

  /** Inside the belt's empty middle, where no rock ever drifts (rocks sit at 0.55..1.0). */
  function inBeltInner(x, y) {
    const dx = (x - BELT.cx) / (BELT.rx * 0.5);
    const dy = (y - BELT.cy) / (BELT.ry * 0.5);
    return dx * dx + dy * dy < 1;
  }

  /**
   * The steering/throttle a pilot uses to reach a point in open space: aim at it, burn
   * while lined up, retro-burn when coming in too hot. The screenshot autopilot and any
   * helper drive through this one function. `opts` may carry `dock` (come in slow enough
   * to latch) or `scanTarget` (hold the beam on that body once in range). A leg that
   * would come near the asteroid belt's ring detours around its north side first: the
   * waypoint sits clear of the rocks, so the ship rounds the belt instead of threading
   * it and getting knocked around inside.
   */
  function driveInput(target, opts = {}) {
    const s = ship;
    // Docked: stay put and let the tank fill — thrusting now would only push the ship
    // back out of the docking ring.
    if (s.docked) return { up: false, down: false, left: false, right: false, scan: false };
    let goal = target;
    const distToGoal = Math.hypot(target.x - s.x, target.y - s.y);
    if (distToGoal > 500 && !inBeltInner(s.x, s.y) && segmentHitsBelt(s.x, s.y, target.x, target.y)) {
      goal = { x: BELT.cx - 200, y: BELT.cy - BELT.ry - 400 };
    }
    const dx = goal.x - s.x;
    const dy = goal.y - s.y;
    const dist = Math.hypot(dx, dy);
    const desired = Math.atan2(dy, dx);
    const diff = wrapAngle(desired - s.angle);
    const steer = clamp(diff * 2.4, -1, 1);
    const want = opts.dock
      ? Math.min(90, 30 + dist * 0.3)
      : Math.min(SHIP.maxSpeed * 0.95, 90 + dist * 0.3);
    const forward = s.vx * Math.cos(s.angle) + s.vy * Math.sin(s.angle);
    const speed = Math.hypot(s.vx, s.vy);
    let up = false;
    let down = false;
    if (opts.dock) {
      // Come in slow: brake on total speed, not just the forward part — a ship
      // turning hard can be fast sideways and still fly straight past the ring.
      if (speed > want + 20) down = true;
      else if (Math.abs(diff) < 0.75 && speed < want) up = true;
    } else {
      if (Math.abs(diff) < 0.75 && forward < want) up = true;
      if (speed > want + 40) down = true;
    }
    let scan = false;
    if (opts.scanTarget) {
      const body = opts.scanTarget;
      const edge = Math.hypot(body.x - s.x, body.y - s.y) - (body.radius || 0);
      if (edge <= SCAN.range && s.speed <= SCAN.maxSpeed) {
        scan = true;
        up = false;
        // Keep the nose on the body while the beam runs.
        const aim = Math.atan2(body.y - s.y, body.x - s.x);
        const aimDiff = wrapAngle(aim - s.angle);
        return { up: false, down: s.speed > 70, left: aimDiff < -0.05, right: aimDiff > 0.05, scan: true };
      }
    }
    return {
      up,
      down,
      left: steer < -0.08,
      right: steer > 0.08,
      scan,
    };
  }

  /** A point to hold at scan distance from a body, on the ship's side of it. */
  function holdPoint(body) {
    const dx = ship.x - body.x;
    const dy = ship.y - body.y;
    const dist = Math.hypot(dx, dy) || 1;
    const standOff = (body.radius || 0) + SCAN.range - 50;
    return { x: body.x + (dx / dist) * standOff, y: body.y + (dy / dist) * standOff };
  }

  reset();
  return { state, reset, step, driveInput, holdPoint, nearestScannable, surveyedCount, addLog };
}
