// Drawing only: the world's state and the current screen in, pixels out. A camera follows
// the survey ship across the sector (stars, nebulae, planets, the station, the asteroid
// belt), and the HUD stays at the edges: fuel / Helium-3 / Data / time top-left, the
// mission objective top-centre, the discovery LOG top-right, a minimap bottom-right, and
// the scan beam, progress ring and off-screen objective arrow in the world. Panels cover
// the title, pause and mission-complete screens.

import { DOCK, FIELD, FONT, FUEL, PALETTE, SCAN, SHIP, SURVEY_TARGET, WORLD } from './config.js';
import { PHASE_COMPLETE } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 32, bottom: 80 };

/** Clickable buttons, in logical coordinates, for the mouse. */
export const TITLE_START_BUTTON = { x: 490, y: 536, width: 300, height: 64 };
export const FINISH_RESTART_BUTTON = { x: 490, y: 588, width: 300, height: 64 };

const LOG_BOX = { x: 996, y: 16, width: 268, height: 300 };
const MINIMAP = { x: 1024, y: 556, width: 240, height: 148 };
const RES_BOX = { x: 16, y: 16, width: 316, height: 128 };

function formatTime(seconds) {
  if (!seconds || !Number.isFinite(seconds)) return '00:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds - m * 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function createRenderer(canvas, world) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const camera = { x: 0, y: 0 };
  let animTime = 0;
  const fonts = new Map();

  function text(value, x, y, size, color, align, bold) {
    const key = `${size}${bold ? 'b' : ''}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? 'bold ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  /** Where the camera sits this frame: on the ship, clamped inside the sector. */
  function updateCamera(state) {
    const ship = state.ship;
    const halfW = FIELD.width / 2;
    const halfH = FIELD.height / 2;
    camera.x = Math.max(halfW, Math.min(WORLD.width - halfW, ship.x));
    camera.y = Math.max(halfH, Math.min(WORLD.height - halfH, ship.y));
  }

  function worldToScreen(x, y) {
    return { x: x - camera.x + FIELD.width / 2, y: y - camera.y + FIELD.height / 2 };
  }

  function onScreen(x, y, margin) {
    const p = worldToScreen(x, y);
    return p.x > -margin && p.x < FIELD.width + margin && p.y > -margin && p.y < FIELD.height + margin;
  }

  function drawBackdrop(state) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Nebula clouds: soft coloured glows that make regions of the map feel different.
    for (const n of state.nebulae) {
      const p = worldToScreen(n.x, n.y);
      if (!onScreen(n.x, n.y, n.r)) continue;
      const glow = context.createRadialGradient(p.x, p.y, 10, p.x, p.y, n.r);
      glow.addColorStop(0, `rgba(${n.color}, 0.3)`);
      glow.addColorStop(1, `rgba(${n.color}, 0)`);
      context.fillStyle = glow;
      context.fillRect(p.x - n.r, p.y - n.r, n.r * 2, n.r * 2);
    }
    // Stars, three layers: the bright ones twinkle.
    for (const s of state.stars) {
      const p = worldToScreen(s.x, s.y);
      if (p.x < -4 || p.x > FIELD.width + 4 || p.y < -4 || p.y > FIELD.height + 4) continue;
      const tw = s.layer === 2 ? 0.65 + 0.35 * Math.sin(animTime * 2 + s.twinkle) : 1;
      context.fillStyle = s.warm
        ? `rgba(255, 220, 170, ${(0.75 * tw).toFixed(3)})`
        : `rgba(230, 242, 255, ${(0.85 * tw).toFixed(3)})`;
      context.fillRect(p.x - s.size / 2, p.y - s.size / 2, s.size, s.size);
    }
  }

  /** The sector's sun: a bright star with long rays, the light of the lanes. */
  function drawSun(sun) {
    const pos = worldToScreen(sun.x, sun.y);
    if (!onScreen(sun.x, sun.y, 320)) return;
    const glow = context.createRadialGradient(pos.x, pos.y, 6, pos.x, pos.y, 300);
    glow.addColorStop(0, 'rgba(255, 244, 200, 0.5)');
    glow.addColorStop(0.35, 'rgba(255, 210, 110, 0.16)');
    glow.addColorStop(1, 'rgba(255, 210, 110, 0)');
    context.fillStyle = glow;
    context.fillRect(pos.x - 300, pos.y - 300, 600, 600);
    // Four long rays, slowly turning.
    context.save();
    context.translate(pos.x, pos.y);
    context.rotate(animTime * 0.05);
    context.strokeStyle = 'rgba(255, 236, 170, 0.55)';
    context.lineWidth = 3;
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2;
      context.beginPath();
      context.moveTo(Math.cos(a) * (sun.radius + 6), Math.sin(a) * (sun.radius + 6));
      context.lineTo(Math.cos(a) * (sun.radius + 64), Math.sin(a) * (sun.radius + 64));
      context.stroke();
    }
    context.restore();
    const core = context.createRadialGradient(pos.x - 10, pos.y - 10, 4, pos.x, pos.y, sun.radius);
    core.addColorStop(0, '#fffbe8');
    core.addColorStop(0.6, '#ffe9a8');
    core.addColorStop(1, '#ffb347');
    context.fillStyle = core;
    context.beginPath();
    context.arc(pos.x, pos.y, sun.radius, 0, Math.PI * 2);
    context.fill();
  }

  /** A comet: bright head, long fading tail behind its path. */
  function drawComet(c) {
    const pos = worldToScreen(c.x, c.y);
    if (!onScreen(c.x, c.y, 320)) return;
    const speed = Math.hypot(c.vx, c.vy) || 1;
    const tx = -c.vx / speed;
    const ty = -c.vy / speed;
    const tail = context.createLinearGradient(pos.x, pos.y, pos.x + tx * 190, pos.y + ty * 190);
    tail.addColorStop(0, 'rgba(190, 235, 255, 0.7)');
    tail.addColorStop(1, 'rgba(190, 235, 255, 0)');
    context.strokeStyle = tail;
    context.lineWidth = 7;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(pos.x, pos.y);
    context.lineTo(pos.x + tx * 190, pos.y + ty * 190);
    context.stroke();
    const glow = context.createRadialGradient(pos.x, pos.y, 1, pos.x, pos.y, c.head * 4);
    glow.addColorStop(0, 'rgba(220, 245, 255, 0.9)');
    glow.addColorStop(1, 'rgba(220, 245, 255, 0)');
    context.fillStyle = glow;
    context.fillRect(pos.x - c.head * 4, pos.y - c.head * 4, c.head * 8, c.head * 8);
    context.fillStyle = '#eaf8ff';
    context.beginPath();
    context.arc(pos.x, pos.y, c.head, 0, Math.PI * 2);
    context.fill();
  }

  /** Small drifting grit: faint grey chips that keep the lanes from feeling empty. */
  function drawDebris(d) {
    const pos = worldToScreen(d.x, d.y);
    if (!onScreen(d.x, d.y, 12)) return;
    context.save();
    context.translate(pos.x, pos.y);
    context.rotate(d.rot);
    context.fillStyle = `rgba(${Math.floor(120 * d.shade)}, ${Math.floor(118 * d.shade)}, ${Math.floor(128 * d.shade)}, 0.85)`;
    context.beginPath();
    context.moveTo(d.r, 0);
    context.lineTo(d.r * 0.3, d.r * 0.8);
    context.lineTo(-d.r * 0.7, d.r * 0.5);
    context.lineTo(-d.r * 0.5, -d.r * 0.8);
    context.closePath();
    context.fill();
    context.restore();
  }

  /** A derelict wreck: a broken hull adrift, its emergency light still blinking. */
  function drawDerelict(d) {
    const pos = worldToScreen(d.x, d.y);
    if (!onScreen(d.x, d.y, 90)) return;
    context.save();
    context.translate(pos.x, pos.y);
    context.rotate(d.angle);
    context.fillStyle = '#5a636e';
    context.strokeStyle = '#2c333c';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(26, -6);
    context.lineTo(10, -12);
    context.lineTo(-18, -10);
    context.lineTo(-26, 0);
    context.lineTo(-14, 10);
    context.lineTo(12, 8);
    context.closePath();
    context.fill();
    context.stroke();
    // Torn-off wing, floating a little clear of the hull.
    context.fillStyle = '#49525c';
    context.beginPath();
    context.moveTo(-6, 14);
    context.lineTo(8, 22);
    context.lineTo(16, 16);
    context.closePath();
    context.fill();
    context.restore();
    // Emergency beacon: blinks amber while the wreck is unscanned, green after.
    const blink = d.scanned ? 1 : 0.4 + 0.6 * (Math.sin(animTime * 4 + d.blink) > 0 ? 1 : 0);
    context.fillStyle = d.scanned ? `rgba(125, 220, 138, ${blink})` : `rgba(255, 180, 60, ${blink})`;
    context.beginPath();
    context.arc(pos.x - 14, pos.y - 8, 4, 0, Math.PI * 2);
    context.fill();
    context.textBaseline = 'alphabetic';
    context.font = `bold 15px ${FONT}`;
    context.textAlign = 'center';
    context.lineWidth = 4;
    context.strokeStyle = 'rgba(5, 7, 15, 0.9)';
    context.strokeText(d.name, pos.x, pos.y - 30);
    context.fillStyle = d.scanned ? PALETTE.green : '#ffb43c';
    context.fillText(d.name, pos.x, pos.y - 30);
    context.font = `13px ${FONT}`;
    const tag = d.scanned ? 'SALVAGED ✓' : `DERELICT — +${d.helium} He-3 · +${d.data} Data`;
    context.strokeText(tag, pos.x, pos.y - 12);
    context.fillStyle = d.scanned ? PALETTE.green : PALETTE.gold;
    context.fillText(tag, pos.x, pos.y - 12);
    context.textBaseline = 'top';
  }

  /** A stranded escape pod: a small capsule, its SOS light blinking until rescued. */
  function drawPod(pod) {
    const pos = worldToScreen(pod.x, pod.y);
    if (!onScreen(pod.x, pod.y, 90)) return;
    const blink = pod.rescued ? 1 : 0.35 + 0.65 * (Math.sin(animTime * 5 + pod.phase) > 0 ? 1 : 0);
    context.save();
    context.translate(pos.x, pos.y);
    context.rotate(-0.5);
    context.fillStyle = '#dfe8ee';
    context.strokeStyle = '#7c8a94';
    context.lineWidth = 2;
    roundRect(-16, -9, 32, 18, 9);
    context.fill();
    context.stroke();
    context.fillStyle = '#3fa9c9';
    context.beginPath();
    context.arc(8, 0, 4, 0, Math.PI * 2);
    context.fill();
    context.restore();
    context.fillStyle = pod.rescued ? `rgba(125, 220, 138, ${blink})` : `rgba(255, 90, 78, ${blink})`;
    context.beginPath();
    context.arc(pos.x - 10, pos.y - 12, 4, 0, Math.PI * 2);
    context.fill();
    context.textBaseline = 'alphabetic';
    context.font = `bold 15px ${FONT}`;
    context.textAlign = 'center';
    context.lineWidth = 4;
    context.strokeStyle = 'rgba(5, 7, 15, 0.9)';
    context.strokeText('ESCAPE POD', pos.x, pos.y - 26);
    context.fillStyle = pod.rescued ? PALETTE.green : '#ff8a80';
    context.fillText('ESCAPE POD', pos.x, pos.y - 26);
    context.font = `13px ${FONT}`;
    const tag = pod.rescued ? 'RESCUED ✓' : 'SOS — fly close to rescue';
    context.strokeText(tag, pos.x, pos.y + 26);
    context.fillStyle = pod.rescued ? PALETTE.green : PALETTE.red;
    context.fillText(tag, pos.x, pos.y + 26);
    context.textBaseline = 'top';
  }

  /** A loose Helium-3 canister: gold, glowing, worth a detour to scoop up. */
  function drawPickup(c) {
    if (c.taken) return;
    const pos = worldToScreen(c.x, c.y);
    if (!onScreen(c.x, c.y, 50)) return;
    const pulse = 0.6 + 0.4 * Math.sin(animTime * 3 + c.phase);
    const glow = context.createRadialGradient(pos.x, pos.y, 2, pos.x, pos.y, 30 + pulse * 8);
    glow.addColorStop(0, `rgba(255, 200, 87, ${0.4 * pulse})`);
    glow.addColorStop(1, 'rgba(255, 200, 87, 0)');
    context.fillStyle = glow;
    context.fillRect(pos.x - 40, pos.y - 40, 80, 80);
    context.save();
    context.translate(pos.x, pos.y);
    context.rotate(Math.sin(animTime * 1.5 + c.phase) * 0.25);
    context.fillStyle = PALETTE.gold;
    context.strokeStyle = '#8a6a2c';
    context.lineWidth = 2;
    roundRect(-11, -8, 22, 16, 4);
    context.fill();
    context.stroke();
    context.fillStyle = '#1c1430';
    context.font = `bold 11px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('He-3', 0, 1);
    context.restore();
    context.textBaseline = 'top';
  }

  function drawPlanet(state, p) {
    const pos = worldToScreen(p.x, p.y);
    if (!onScreen(p.x, p.y, p.radius + 80)) return;
    const r = p.radius;    // Atmosphere glow.
    const glow = context.createRadialGradient(pos.x, pos.y, r * 0.8, pos.x, pos.y, r * 1.35);
    glow.addColorStop(0, `${p.color}33`);
    glow.addColorStop(1, `${p.color}00`);
    context.fillStyle = glow;
    context.fillRect(pos.x - r * 1.4, pos.y - r * 1.4, r * 2.8, r * 2.8);
    // Body: a lit disc, darker toward the night side.
    const body = context.createRadialGradient(pos.x - r * 0.35, pos.y - r * 0.35, r * 0.1, pos.x, pos.y, r);
    body.addColorStop(0, p.color);
    body.addColorStop(0.75, p.color);
    body.addColorStop(1, p.dark);
    context.fillStyle = body;
    context.beginPath();
    context.arc(pos.x, pos.y, r, 0, Math.PI * 2);
    context.fill();
    context.save();
    context.beginPath();
    context.arc(pos.x, pos.y, r, 0, Math.PI * 2);
    context.clip();
    if (p.kind === 'gas' || p.kind === 'ocean') {
      // Bands across a giant or an ocean world.
      for (let i = -2; i <= 2; i += 1) {
        context.fillStyle = i % 2 === 0 ? `${p.dark}55` : '#ffffff22';
        context.fillRect(pos.x - r, pos.y + i * r * 0.36 + Math.sin(p.bandPhase + i) * 4, r * 2, r * 0.22);
      }
    }
    if (p.kind === 'rock' || p.kind === 'ice' || p.kind === 'volcano') {
      // Craters and surface marks.
      for (const m of p.marks) {
        const mx = pos.x + Math.cos(m.a) * m.d * r;
        const my = pos.y + Math.sin(m.a) * m.d * r;
        context.fillStyle = `${p.dark}88`;
        context.beginPath();
        context.arc(mx, my, m.r * r, 0, Math.PI * 2);
        context.fill();
      }
    }
    if (p.kind === 'volcano') {
      // Lava glows that pulse.
      const pulse = 0.5 + 0.5 * Math.sin(animTime * 3 + p.bandPhase);
      for (const m of p.marks.slice(0, 3)) {
        const mx = pos.x + Math.cos(m.a) * m.d * r;
        const my = pos.y + Math.sin(m.a) * m.d * r;
        context.fillStyle = `rgba(255, ${Math.floor(120 + pulse * 80)}, 40, ${0.5 + pulse * 0.4})`;
        context.beginPath();
        context.arc(mx, my, m.r * r * 0.7, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.restore();
    // The planet's moon, circling on its orbit — plus the faint orbit ring.
    const moon = p.moon;
    const mx = pos.x + Math.cos(moon.angle) * moon.dist;
    const my = pos.y + Math.sin(moon.angle) * moon.dist;
    context.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    context.lineWidth = 1;
    context.beginPath();
    context.arc(pos.x, pos.y, moon.dist, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = '#c8d4dc';
    context.beginPath();
    context.arc(mx, my, moon.r, 0, Math.PI * 2);
    context.fill();
    if (p.kind === 'gas') {
      // ZEPHYR's rings, tilted.
      context.save();
      context.translate(pos.x, pos.y);
      context.rotate(-0.42);
      context.strokeStyle = 'rgba(232, 214, 170, 0.75)';
      context.lineWidth = 7;
      context.beginPath();
      context.ellipse(0, 0, r * 1.65, r * 0.42, 0, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = 'rgba(232, 214, 170, 0.4)';
      context.lineWidth = 3;
      context.beginPath();
      context.ellipse(0, 0, r * 1.85, r * 0.5, 0, 0, Math.PI * 2);
      context.stroke();
      context.restore();
    }
    // Name tag + state, above the planet — unless the HUD covers that spot (the log
    // panel top-right, the sector map bottom-right), where the tag would be unreadable,
    // or the ship is scanning this planet right now (the scan ring and SCANNING bar
    // already say so, and the tag would pile onto them).
    const labelY = pos.y - r - 12;
    const labelUnderHud = (pos.x > LOG_BOX.x - 70 && labelY < LOG_BOX.y + LOG_BOX.height)
      || (pos.x > MINIMAP.x - 70 && pos.y - r > MINIMAP.y - 40);
    if (labelUnderHud || state.ship.scanTarget === p) return;
    context.textBaseline = 'alphabetic';
    context.lineWidth = 4;
    context.strokeStyle = 'rgba(5, 7, 15, 0.9)';
    context.font = `bold 17px ${FONT}`;
    context.textAlign = 'center';
    context.strokeText(p.name, pos.x, labelY);
    context.fillStyle = p.surveyed ? PALETTE.green : '#ffffff';
    context.fillText(p.name, pos.x, pos.y - r - 12);
    context.font = `13px ${FONT}`;
    const tag = p.surveyed ? 'SURVEYED ✓' : `SCAN ME — +${p.helium} He-3 · +${p.data} Data`;
    context.strokeText(tag, pos.x, pos.y - r + 6);
    context.fillStyle = p.surveyed ? PALETTE.green : PALETTE.gold;
    context.fillText(tag, pos.x, pos.y - r + 6);
    context.textBaseline = 'top';
  }

  function drawStation(station) {
    const pos = worldToScreen(station.x, station.y);
    if (!onScreen(station.x, station.y, 160)) return;
    const r = station.radius;
    context.save();
    context.translate(pos.x, pos.y);
    // Docking ring, slowly turning.
    context.rotate(station.spin);
    context.strokeStyle = PALETTE.station;
    context.lineWidth = 6;
    context.beginPath();
    context.arc(0, 0, r, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.cyan;
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2;
      context.beginPath();
      context.arc(Math.cos(a) * r, Math.sin(a) * r, 6, 0, Math.PI * 2);
      context.fill();
    }
    context.rotate(-station.spin);
    // Core + spokes.
    context.fillStyle = '#e8f0f4';
    context.beginPath();
    context.arc(0, 0, r * 0.45, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.cyan;
    context.beginPath();
    context.arc(0, 0, r * 0.22, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(201, 214, 221, 0.8)';
    context.lineWidth = 4;
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2 + station.spin;
      context.beginPath();
      context.moveTo(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45);
      context.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      context.stroke();
    }
    context.restore();
    // Docking ring range, faint, so the player can see where to stop.
    context.strokeStyle = 'rgba(63, 169, 201, 0.25)';
    context.lineWidth = 2;
    context.setLineDash([8, 8]);
    context.beginPath();
    context.arc(pos.x, pos.y, DOCK.range, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    context.textBaseline = 'alphabetic';
    context.lineWidth = 4;
    context.strokeStyle = 'rgba(5, 7, 15, 0.9)';
    context.font = `bold 17px ${FONT}`;
    context.textAlign = 'center';
    context.strokeText(station.name, pos.x, pos.y - r - 26);
    context.fillStyle = '#ffffff';
    context.fillText(station.name, pos.x, pos.y - r - 26);
    context.font = `13px ${FONT}`;
    context.strokeText('DOCK HERE — refuel', pos.x, pos.y - r - 8);
    context.fillStyle = PALETTE.cyan;
    context.fillText('DOCK HERE — refuel', pos.x, pos.y - r - 8);
    context.textBaseline = 'top';
  }

  function drawAnomaly(a) {
    const pos = worldToScreen(a.x, a.y);
    if (!onScreen(a.x, a.y, 60)) return;
    const pulse = 0.6 + 0.4 * Math.sin(animTime * 2.5 + a.phase);
    const r = 14 + pulse * 5;
    const glow = context.createRadialGradient(pos.x, pos.y, 2, pos.x, pos.y, r * 2.2);
    glow.addColorStop(0, `rgba(125, 227, 255, ${0.35 * pulse})`);
    glow.addColorStop(1, 'rgba(125, 227, 255, 0)');
    context.fillStyle = glow;
    context.fillRect(pos.x - r * 2.2, pos.y - r * 2.2, r * 4.4, r * 4.4);
    context.save();
    context.translate(pos.x, pos.y);
    context.rotate(Math.PI / 4 + animTime * 0.4);
    context.strokeStyle = a.scanned ? PALETTE.green : PALETTE.scanBeam;
    context.lineWidth = 2.5;
    context.strokeRect(-r * 0.6, -r * 0.6, r * 1.2, r * 1.2);
    context.restore();
    context.textBaseline = 'alphabetic';
    context.font = `bold 15px ${FONT}`;
    context.textAlign = 'center';
    context.lineWidth = 4;
    context.strokeStyle = 'rgba(5, 7, 15, 0.9)';
    context.strokeText(a.name, pos.x, pos.y - r - 8);
    context.fillStyle = a.scanned ? PALETTE.green : PALETTE.scanBeam;
    context.fillText(a.name, pos.x, pos.y - r - 8);
    context.font = `13px ${FONT}`;
    const tag = a.scanned ? 'SCANNED ✓' : `SCAN ME — +${a.data} Data`;
    context.strokeText(tag, pos.x, pos.y + r + 4);
    context.fillStyle = a.scanned ? PALETTE.green : PALETTE.scanBeam;
    context.fillText(tag, pos.x, pos.y + r + 4);
    context.textBaseline = 'top';
  }

  function drawAsteroid(a) {
    const pos = worldToScreen(a.x, a.y);
    if (!onScreen(a.x, a.y, a.r + 10)) return;
    context.save();
    context.translate(pos.x, pos.y);
    context.rotate(a.rot);
    context.fillStyle = `rgb(${Math.floor(96 * a.shade)}, ${Math.floor(94 * a.shade)}, ${Math.floor(100 * a.shade)})`;
    context.strokeStyle = 'rgba(0, 0, 0, 0.4)';
    context.lineWidth = 1.5;
    context.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const ang = (i / 8) * Math.PI * 2;
      const rr = a.r * a.verts[i];
      if (i === 0) context.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else context.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  }

  function drawShip(state) {
    const s = state.ship;
    const pos = worldToScreen(s.x, s.y);
    context.save();
    context.translate(pos.x, pos.y);
    // Engine flame while thrusting: flickering, so the burn reads.
    if (s.thrusting) {
      const len = 26 + Math.sin(animTime * 40) * 7 + s.speed * 0.02;
      const grad = context.createLinearGradient(0, 0, -len, 0);
      grad.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
      grad.addColorStop(0.5, 'rgba(255, 154, 61, 0.8)');
      grad.addColorStop(1, 'rgba(255, 90, 40, 0)');
      context.fillStyle = grad;
      context.beginPath();
      context.moveTo(-14, -6);
      context.lineTo(-14 - len, 0);
      context.lineTo(-14, 6);
      context.closePath();
      context.fill();
    }
    context.rotate(s.angle);
    // Soft shadow.
    context.fillStyle = 'rgba(0, 0, 0, 0.35)';
    context.beginPath();
    context.ellipse(2, 3, 18, 10, 0, 0, Math.PI * 2);
    context.fill();
    // The survey skiff: a dart nose, swept wings, a sensor dish on top.
    context.fillStyle = PALETTE.ship;
    context.strokeStyle = PALETTE.shipDark;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(22, 0);
    context.lineTo(-8, -14);
    context.lineTo(-16, -7);
    context.lineTo(-12, 0);
    context.lineTo(-16, 7);
    context.lineTo(-8, 14);
    context.closePath();
    context.fill();
    context.stroke();
    context.fillStyle = '#1d2733';
    context.beginPath();
    context.arc(6, 0, 4.5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.cyan;
    context.beginPath();
    context.arc(-10, 0, 3, 0, Math.PI * 2);
    context.fill();
    // Retro-burn puffs at the nose while braking.
    if (s.braking) {
      context.fillStyle = 'rgba(125, 227, 255, 0.85)';
      context.beginPath();
      context.arc(24, -5, 3.5, 0, Math.PI * 2);
      context.arc(24, 5, 3.5, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
    // Player marker: a gold ring so the ship is obvious in a crowd of rocks.
    context.strokeStyle = 'rgba(255, 200, 87, 0.85)';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(pos.x, pos.y, SHIP.radius + 8, 0, Math.PI * 2);
    context.stroke();
    if (pos.y > 90) {
      context.textBaseline = 'alphabetic';
      context.font = `bold 15px ${FONT}`;
      context.textAlign = 'center';
      context.lineWidth = 4;
      context.strokeStyle = 'rgba(5, 7, 15, 0.9)';
      context.strokeText('YOU', pos.x, pos.y - SHIP.radius - 14);
      context.fillStyle = '#ffffff';
      context.fillText('YOU', pos.x, pos.y - SHIP.radius - 14);
      context.textBaseline = 'top';
    }
  }

  /** The scan beam, its progress ring, and the bar over the ship while it runs. */
  function drawScan(state) {
    const s = state.ship;
    if (!s.scanTarget || s.scanProgress <= 0) return;
    const target = s.scanTarget;
    const from = worldToScreen(s.x, s.y);
    const to = worldToScreen(target.x, target.y);
    context.strokeStyle = 'rgba(125, 227, 255, 0.75)';
    context.lineWidth = 2;
    context.setLineDash([10, 8]);
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
    context.setLineDash([]);
    // Progress ring around the body being scanned.
    const radius = (target.radius || 0) + 18;
    context.strokeStyle = 'rgba(125, 227, 255, 0.25)';
    context.lineWidth = 6;
    context.beginPath();
    context.arc(to.x, to.y, radius, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = PALETTE.scanBeam;
    context.beginPath();
    context.arc(to.x, to.y, radius, -Math.PI / 2, -Math.PI / 2 + s.scanProgress * Math.PI * 2);
    context.stroke();
    // Bar over the ship.
    const bw = 90;
    const bx = from.x - bw / 2;
    const by = from.y - SHIP.radius - 34;
    context.fillStyle = 'rgba(5, 7, 15, 0.8)';
    roundRect(bx - 2, by - 2, bw + 4, 14, 4);
    context.fill();
    context.fillStyle = PALETTE.scanBeam;
    roundRect(bx, by, bw * Math.min(1, s.scanProgress), 10, 3);
    context.fill();
    context.textBaseline = 'alphabetic';
    context.font = `bold 14px ${FONT}`;
    context.textAlign = 'center';
    context.lineWidth = 4;
    context.strokeStyle = 'rgba(5, 7, 15, 0.9)';
    context.strokeText(`SCANNING ${Math.floor(s.scanProgress * 100)}%`, from.x, by - 8);
    context.fillStyle = PALETTE.scanBeam;
    context.fillText(`SCANNING ${Math.floor(s.scanProgress * 100)}%`, from.x, by - 8);
    context.textBaseline = 'top';
  }

  /** An arrow at the screen edge toward the current objective, when it is off-screen. */
  function drawObjectiveArrow(state) {
    const mission = state.mission;
    let target = null;
    if (!mission.done) {
      const next = state.planets.find((p) => !p.surveyed);
      if (next) target = { x: next.x, y: next.y, label: next.name };
    } else if (!mission.complete) {
      target = { x: state.station.x, y: state.station.y, label: state.station.name };
    }
    if (!target) return;
    const p = worldToScreen(target.x, target.y);
    if (p.x > 40 && p.x < FIELD.width - 40 && p.y > 40 && p.y < FIELD.height - 40) return;
    const cx = FIELD.width / 2;
    const cy = FIELD.height / 2;
    const angle = Math.atan2(p.y - cy, p.x - cx);
    const ex = cx + Math.cos(angle) * (FIELD.width / 2 - 46);
    const ey = cy + Math.sin(angle) * (FIELD.height / 2 - 46);
    const distKm = Math.max(1, Math.round(Math.hypot(target.x - state.ship.x, target.y - state.ship.y) / 10));
    context.save();
    context.translate(ex, ey);
    context.rotate(angle);
    context.fillStyle = PALETTE.gold;
    context.beginPath();
    context.moveTo(16, 0);
    context.lineTo(-10, -11);
    context.lineTo(-4, 0);
    context.lineTo(-10, 11);
    context.closePath();
    context.fill();
    context.restore();
    context.textBaseline = 'alphabetic';
    context.font = `bold 14px ${FONT}`;
    context.textAlign = 'center';
    context.lineWidth = 4;
    context.strokeStyle = 'rgba(5, 7, 15, 0.9)';
    const label = `${target.label} ${distKm} km`;
    // Keep the label on screen: an arrow pinned to the left edge centres its text
    // half off the frame otherwise.
    const labelX = Math.max(80, Math.min(FIELD.width - 80, ex));
    const labelY = Math.max(56, Math.min(FIELD.height - 12, ey + 30));
    context.strokeText(label, labelX, labelY);
    context.fillStyle = PALETTE.gold;
    context.fillText(label, labelX, labelY);
    context.textBaseline = 'top';
  }

  function drawResources(state) {
    const s = state.ship;
    context.fillStyle = PALETTE.panel;
    roundRect(RES_BOX.x, RES_BOX.y, RES_BOX.width, RES_BOX.height, 10);
    context.fill();
    context.strokeStyle = 'rgba(63, 169, 201, 0.5)';
    context.lineWidth = 1;
    context.stroke();
    context.textBaseline = 'top';
    // Fuel bar.
    text('FUEL', RES_BOX.x + 16, RES_BOX.y + 12, 15, PALETTE.muted, 'left', true);
    const fuelW = 170;
    context.fillStyle = 'rgba(255, 255, 255, 0.15)';
    roundRect(RES_BOX.x + 70, RES_BOX.y + 12, fuelW, 16, 4);
    context.fill();
    const fuelFrac = Math.max(0, s.fuel / FUEL.max);
    context.fillStyle = fuelFrac < 0.25 ? PALETTE.red : fuelFrac < 0.5 ? PALETTE.orange : PALETTE.green;
    if (fuelW * fuelFrac > 0) {
      roundRect(RES_BOX.x + 70, RES_BOX.y + 12, Math.max(6, fuelW * fuelFrac), 16, 4);
      context.fill();
    }
    text(`${Math.ceil(s.fuel)}`, RES_BOX.x + 250, RES_BOX.y + 11, 17, PALETTE.text, 'left', true);
    text(`HELIUM-3  ${s.helium}`, RES_BOX.x + 16, RES_BOX.y + 44, 19, PALETTE.gold, 'left', true);
    text(`DATA  ${s.data}`, RES_BOX.x + 16, RES_BOX.y + 72, 19, PALETTE.cyan, 'left', true);
    text(`TIME  ${formatTime(state.time)}`, RES_BOX.x + 16, RES_BOX.y + 100, 16, PALETTE.muted, 'left');
    if (s.fuel <= FUEL.lowWarning && state.phase !== PHASE_COMPLETE) {
      const blink = Math.sin(animTime * 6) > 0;
      text('LOW FUEL — DOCK AT HAVEN STATION', FIELD.width / 2, 96, 22, blink ? PALETTE.red : '#ff8a80', 'center', true);
    }
    if (s.docked) {
      text('DOCKED — REFUELING…', FIELD.width / 2, 96, 22, PALETTE.green, 'center', true);
    }
  }

  function drawObjective(state) {
    const m = state.mission;
    let line;
    if (m.complete) line = 'MISSION COMPLETE';
    else if (m.done) line = `ALL ${m.total} SURVEYED — RETURN TO HAVEN STATION`;
    else line = `SURVEY ${m.surveyed}/${m.total} PLANETS — THEN RETURN HOME`;
    context.textBaseline = 'top';
    text(line, FIELD.width / 2, 18, 20, m.done ? PALETTE.green : PALETTE.text, 'center', true);
    // Mission checklist: every planet in one line, checked off as it is surveyed.
    const chips = state.planets.map((p) => `${p.surveyed ? '✓' : '○'} ${p.name}`).join('   ');
    text(chips, FIELD.width / 2, 46, 14, PALETTE.muted, 'center', true);
    // Bonus goals: the second layer of the mission, with live progress.
    const b = state.mission.bonuses;
    const bonusBits = [
      `${b.echo >= 3 ? '✓' : '○'} ECHO ${Math.min(b.echo, 3)}/3`,
      `${b.wreck >= 2 ? '✓' : '○'} WRECK ${Math.min(b.wreck, 2)}/2`,
      `${b.canister >= 6 ? '✓' : '○'} CANS ${Math.min(b.canister, 6)}/6`,
      `${state.pod.rescued ? '✓' : '○'} POD`,
    ];
    text(`BONUS ▸ ${bonusBits.join('   ·   ')}`, FIELD.width / 2, 70, 14, PALETTE.gold, 'center', true);
    text('↑ thrust · ↓ retro-burn · ← → steer · hold E to scan · P pause', 20, 692, 15, PALETTE.muted, 'left');
  }

  function drawLog(state) {
    context.fillStyle = PALETTE.panel;
    roundRect(LOG_BOX.x, LOG_BOX.y, LOG_BOX.width, LOG_BOX.height, 10);
    context.fill();
    context.strokeStyle = 'rgba(63, 169, 201, 0.5)';
    context.lineWidth = 1;
    context.stroke();
    context.textBaseline = 'top';
    text('LOG — WHAT WAS FOUND', LOG_BOX.x + 14, LOG_BOX.y + 10, 15, PALETTE.logTitle, 'left', true);
    context.strokeStyle = 'rgba(63, 169, 201, 0.4)';
    context.beginPath();
    context.moveTo(LOG_BOX.x + 14, LOG_BOX.y + 34);
    context.lineTo(LOG_BOX.x + LOG_BOX.width - 14, LOG_BOX.y + 34);
    context.stroke();
    const lines = state.log.slice(-9);
    for (let i = 0; i < lines.length; i += 1) {
      const wrapped = wrapLogLine(lines[i]);
      for (let j = 0; j < wrapped.length; j += 1) {
        text(wrapped[j], LOG_BOX.x + 14, LOG_BOX.y + 44 + (i * 2 + j) * 13, 12, i === lines.length - 1 && j === 0 ? PALETTE.text : PALETTE.muted, 'left');
      }
    }
  }

  /** Wrap a log line to the panel's width (about 34 characters a line). */
  function wrapLogLine(line) {
    const max = 36;
    if (line.length <= max) return [line];
    const out = [];
    let rest = line;
    while (rest.length > max) {
      let cut = rest.lastIndexOf(' ', max);
      if (cut < 10) cut = max;
      out.push(rest.slice(0, cut));
      rest = `  ${rest.slice(cut + 1)}`;
    }
    out.push(rest);
    return out.slice(0, 2);
  }

  function drawMinimap(state) {
    const scaleX = MINIMAP.width / WORLD.width;
    const scaleY = MINIMAP.height / WORLD.height;
    const mapX = (x) => MINIMAP.x + x * scaleX;
    const mapY = (y) => MINIMAP.y + y * scaleY;
    context.fillStyle = PALETTE.panel;
    roundRect(MINIMAP.x, MINIMAP.y, MINIMAP.width, MINIMAP.height, 8);
    context.fill();
    context.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    context.lineWidth = 1;
    context.stroke();
    // The camera's view, as a rectangle.
    context.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    context.strokeRect(mapX(camera.x - FIELD.width / 2), mapY(camera.y - FIELD.height / 2), FIELD.width * scaleX, FIELD.height * scaleY);
    for (const p of state.planets) {
      context.fillStyle = p.surveyed ? PALETTE.green : p.color;
      context.beginPath();
      context.arc(mapX(p.x), mapY(p.y), p.surveyed ? 4 : 5, 0, Math.PI * 2);
      context.fill();
    }
    for (const a of state.anomalies) {
      context.fillStyle = a.scanned ? PALETTE.green : PALETTE.scanBeam;
      context.fillRect(mapX(a.x) - 3, mapY(a.y) - 3, 6, 6);
    }
    for (const d of state.derelicts) {
      context.fillStyle = d.scanned ? PALETTE.green : '#ffb43c';
      context.save();
      context.translate(mapX(d.x), mapY(d.y));
      context.rotate(Math.PI / 4);
      context.fillRect(-3, -3, 6, 6);
      context.restore();
    }
    for (const c of state.pickups) {
      if (c.taken) continue;
      context.fillStyle = PALETTE.gold;
      context.beginPath();
      context.arc(mapX(c.x), mapY(c.y), 2.5, 0, Math.PI * 2);
      context.fill();
    }
    // The stranded pod: a white diamond until rescued, green after.
    if (state.pod) {
      context.fillStyle = state.pod.rescued ? PALETTE.green : '#ffffff';
      context.save();
      context.translate(mapX(state.pod.x), mapY(state.pod.y));
      context.rotate(Math.PI / 4);
      context.fillRect(-3.5, -3.5, 7, 7);
      context.restore();
    }
    context.fillStyle = '#ffffff';
    context.fillRect(mapX(state.station.x) - 4, mapY(state.station.y) - 4, 8, 8);
    const s = state.ship;
    context.save();
    context.translate(mapX(s.x), mapY(s.y));
    context.rotate(s.angle);
    context.fillStyle = PALETTE.gold;
    context.beginPath();
    context.moveTo(7, 0);
    context.lineTo(-5, -4);
    context.lineTo(-5, 4);
    context.closePath();
    context.fill();
    context.restore();
    context.textBaseline = 'top';
    text('SECTOR MAP', MINIMAP.x + 8, MINIMAP.y - 20, 13, PALETTE.muted, 'left', true);
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    // Solid fill: the world behind a panel (ship tags, station labels, the dock banner)
    // must not ghost through it.
    context.fillStyle = '#0a1120';
    roundRect(x, y, PANEL.width, height, 14);
    context.fill();
    context.strokeStyle = PALETTE.panelBorder;
    context.lineWidth = 2;
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center', true);
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 22, PALETTE.gold, 'center', true);
    context.textBaseline = 'top';
  }

  function drawTitle(state, best) {
    const lines = [
      'Fly the survey skiff across a living sector of space.',
      `Scan all ${SURVEY_TARGET} planets — VESKAR, THALOR, CINDER,`,
      'NIVARA and ringed ZEPHYR — then bring the data home.',
      'Thrust burns fuel. Dock at HAVEN STATION to refuel.',
      'Anomalies hide extra data; derelict wrecks hold salvage,',
      'and loose Helium-3 canisters are worth scooping up.',
      'Bonus goals pay extra: sweep all 3 ECHO anomalies, salvage',
      'both wrecks, scoop every canister — and rescue the pod.',
      best > 0 ? `Best mission score ${best}` : 'No mission flown yet — set the first score.',
    ];
    drawPanel('STARFALL SURVEY', lines, '');
    const b = TITLE_START_BUTTON;
    context.fillStyle = PALETTE.gold;
    roundRect(b.x, b.y, b.width, b.height, 12);
    context.fill();
    context.textBaseline = 'alphabetic';
    text('LAUNCH MISSION', FIELD.width / 2, b.y + 42, 28, '#1c1430', 'center', true);
    context.textBaseline = 'top';
    text('or press Space', FIELD.width / 2, b.y + b.height + 14, 17, PALETTE.text, 'center');
  }

  function drawOver(state, best) {
    const m = state.mission;
    const parts = m.scoreParts || { data: 0, helium: 0, fuel: 0, bonus: 0 };
    const lines = [
      `Surveyed ${m.surveyed}/${m.total} planets in ${formatTime(m.completeTime)}`,
      `Data ${state.ship.data} × 10  =  ${parts.data}`,
      `Helium-3 ${state.ship.helium} × 5  =  ${parts.helium}`,
      `Fuel left ${Math.round(state.ship.fuel)} × 2  =  ${parts.fuel}`,
      `Bonus goals  =  ${parts.bonus || 0}`,
      `SCORE  ${m.score}${best > 0 ? `   ·   Best ${best}` : ''}`,
      '',
    ];
    if (m.bonusEarned.length > 0) {
      lines.push(`★  ${m.bonusEarned.join('  ·  ')}`);
    }
    lines.push(`${state.pod.rescued ? '✓' : '·'}  ESCAPE POD  —  ${state.pod.rescued ? 'survivor rescued' : 'left adrift'}`);
    const planetBits = state.planets.map((p) => `${p.surveyed ? '✓' : '·'} ${p.name}`);
    lines.push(planetBits.slice(0, 3).join('   '));
    lines.push(planetBits.slice(3).join('   '));
    drawPanel('MISSION COMPLETE', lines, '');
    const b = FINISH_RESTART_BUTTON;
    context.fillStyle = PALETTE.gold;
    roundRect(b.x, b.y, b.width, b.height, 12);
    context.fill();
    context.textBaseline = 'alphabetic';
    text('FLY AGAIN', FIELD.width / 2, b.y + 42, 28, '#1c1430', 'center', true);
    context.textBaseline = 'top';
    text('or press R', FIELD.width / 2, b.y + b.height + 14, 17, PALETTE.text, 'center');
  }

  /** Paint one frame: the sector, the ship, then the HUD or a panel for the screen. */
  function draw(state, screen, best) {
    animTime += 1 / 60;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    updateCamera(state);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawBackdrop(state);
    drawSun(state.sun);
    for (const c of state.comets) drawComet(c);
    for (const d of state.debris) drawDebris(d);
    for (const p of state.planets) drawPlanet(state, p);
    drawStation(state.station);
    for (const a of state.anomalies) drawAnomaly(a);
    for (const d of state.derelicts) drawDerelict(d);
    for (const c of state.pickups) drawPickup(c);
    drawPod(state.pod);
    for (const rock of state.asteroids) drawAsteroid(rock);
    drawScan(state);
    drawShip(state);
    drawObjectiveArrow(state);
    if (screen === SCREEN_TITLE) {
      drawResources(state);
      drawLog(state);
      drawMinimap(state);
      drawTitle(state, best);
      return;
    }
    drawResources(state);
    drawObjective(state);
    drawLog(state);
    drawMinimap(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The survey waits for you.'], 'Press P to resume');
    }
    if (screen === SCREEN_OVER || state.phase === PHASE_COMPLETE) drawOver(state, best);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view, camera };
}

void SURVEY_TARGET;
