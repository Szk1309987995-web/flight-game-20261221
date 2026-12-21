// Canvas painting for Sunset Island Hop: a sunset sky, a glittering sea, dark
// island silhouettes with lit strips, the seaplane, glowing rings, and a lit
// instrument panel (altitude, speed, heading, fuel, damage, artificial horizon).
import { ISLANDS, SCALE, VIEW, WORLD_END } from './config.js';
import { islandAt, onStrip, terrainHeight } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_CRASHED = 'crashed';
export const SCREEN_DITCHED = 'ditched';
export const SCREEN_LANDED = 'landed';
export const SCREEN_VICTORY = 'victory';

const AMBER = '#ffb347';
const PANEL = 'rgba(12, 10, 28, 0.72)';
const GOLD = '#ffd166';

function fmtTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');

  function panel(x, y, w, h) {
    ctx.fillStyle = PANEL;
    ctx.strokeStyle = 'rgba(255, 179, 71, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();
  }

  function label(text, x, y, size = 13, color = '#8fa3c8') {
    ctx.fillStyle = color;
    ctx.font = `600 ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, x, y);
  }

  function value(text, x, y, size = 26, color = AMBER) {
    ctx.fillStyle = color;
    ctx.font = `700 ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, x, y);
  }

  function drawSky(camY, horizonY) {
    const sky = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 1));
    sky.addColorStop(0, '#241640');
    sky.addColorStop(0.45, '#6b2d5e');
    sky.addColorStop(0.8, '#c65a3c');
    sky.addColorStop(1, '#ff8a3d');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW.width, Math.max(horizonY, 0));
    // Low sun, half sunk on the horizon.
    const sunX = VIEW.width * 0.76;
    const sunY = horizonY - 58;
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
    glow.addColorStop(0, 'rgba(255, 214, 130, 0.85)');
    glow.addColorStop(0.4, 'rgba(255, 140, 66, 0.35)');
    glow.addColorStop(1, 'rgba(255, 140, 66, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 240, 200, 0.9)';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSea(camX, camY, horizonY, time) {
    if (horizonY >= VIEW.height) return;
    const sea = ctx.createLinearGradient(0, horizonY, 0, VIEW.height);
    sea.addColorStop(0, '#e8703a');
    sea.addColorStop(0.25, '#7a3a5e');
    sea.addColorStop(1, '#16233f');
    ctx.fillStyle = sea;
    ctx.fillRect(0, horizonY, VIEW.width, VIEW.height - horizonY);
    // The sun's glitter path on the water.
    const sunX = VIEW.width * 0.76;
    ctx.save();
    ctx.globalAlpha = 0.5;
    for (let row = 0; row < 9; row += 1) {
      const y = horizonY + 14 + row * 20;
      const w = 60 + row * 26;
      const shimmer = Math.sin(time * 2 + row * 1.7) * 14;
      ctx.fillStyle = row % 2 ? '#ffb347' : '#ffd98a';
      ctx.fillRect(sunX - w / 2 + shimmer, y, w, 3);
    }
    ctx.restore();
    // Wave strokes drifting with the world.
    ctx.strokeStyle = 'rgba(255, 220, 180, 0.28)';
    ctx.lineWidth = 2;
    const startX = Math.floor(camX / 90) * 90;
    for (let wx = startX; wx < camX + VIEW.width / SCALE + 90; wx += 90) {
      const sx = (wx - camX) * SCALE + VIEW.width / 2;
      const bob = Math.sin(time * 1.4 + wx * 0.05) * 4;
      const wy = horizonY + 40 + (((wx * 37) % 180) + 180) % 180;
      if (wy > VIEW.height - 8) continue;
      ctx.beginPath();
      ctx.moveTo(sx - 26, wy + bob);
      ctx.lineTo(sx + 26, wy + bob);
      ctx.stroke();
    }
  }

  function drawClouds(state, camX, camY) {
    for (const cloud of state.clouds) {
      const sx = (cloud.x - camX) * SCALE + VIEW.width / 2;
      const sy = VIEW.height * 0.55 - (cloud.y - camY) * SCALE;
      if (sx < -320 || sx > VIEW.width + 320 || sy < -80 || sy > VIEW.height) continue;
      ctx.fillStyle = 'rgba(255, 190, 160, 0.20)';
      ctx.beginPath();
      ctx.ellipse(sx, sy, cloud.size, cloud.size * 0.28, 0, 0, Math.PI * 2);
      ctx.ellipse(sx + cloud.size * 0.5, sy + 8, cloud.size * 0.6, cloud.size * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 140, 110, 0.14)';
      ctx.beginPath();
      ctx.ellipse(sx, sy + 12, cloud.size * 0.9, cloud.size * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPalm(sx, sy, scale, time) {
    const sway = Math.sin(time * 0.8 + sx * 0.02) * 0.06;
    ctx.strokeStyle = '#2a1a2e';
    ctx.lineWidth = 4 * scale;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + 6 * scale, sy - 26 * scale, sx + 12 * scale, sy - 40 * scale);
    ctx.stroke();
    ctx.strokeStyle = '#1d2b1a';
    ctx.lineWidth = 3 * scale;
    for (let i = 0; i < 5; i += 1) {
      const a = -Math.PI * 0.15 - (i * Math.PI) / 5 + sway;
      const tipX = sx + 12 * scale + Math.cos(a) * 22 * scale;
      const tipY = sy - 40 * scale + Math.sin(a) * 12 * scale;
      ctx.beginPath();
      ctx.moveTo(sx + 12 * scale, sy - 40 * scale);
      ctx.quadraticCurveTo(sx + 12 * scale + Math.cos(a) * 12 * scale, sy - 44 * scale, tipX, tipY);
      ctx.stroke();
    }
  }

  function drawIslands(state, camX, camY, time) {
    const toScreenX = (wx) => (wx - camX) * SCALE + VIEW.width / 2;
    const toScreenY = (wy) => VIEW.height * 0.55 - (wy - camY) * SCALE;
    const left = camX - VIEW.width / 2 / SCALE - 60;
    const right = camX + VIEW.width / 2 / SCALE + 60;
    // Land silhouette: one filled run per island actually in view, so the open
    // sea between islands stays sea.
    const land = ctx.createLinearGradient(0, toScreenY(60), 0, VIEW.height);
    land.addColorStop(0, '#4a2b45');
    land.addColorStop(1, '#241428');
    ctx.fillStyle = land;
    let runStart = null;
    const closeRun = (endX) => {
      if (runStart === null) return;
      ctx.beginPath();
      ctx.moveTo(toScreenX(runStart), VIEW.height + 40);
      for (let wx = runStart; wx <= endX; wx += 10) {
        ctx.lineTo(toScreenX(wx), toScreenY(terrainHeight(wx)));
      }
      ctx.lineTo(toScreenX(endX), VIEW.height + 40);
      ctx.closePath();
      ctx.fill();
      runStart = null;
    };
    for (let wx = left; wx <= right; wx += 10) {
      if (terrainHeight(wx) > 0.5) {
        if (runStart === null) runStart = wx;
      } else closeRun(wx);
    }
    closeRun(right);
    // Details per island in view.
    for (const island of ISLANDS) {
      if (island.centre + island.halfWidth < left || island.centre - island.halfWidth > right) continue;
      const baseY = toScreenY(island.top);
      const stripX0 = toScreenX(island.strip[0]);
      const stripX1 = toScreenX(island.strip[1]);
      // Airstrip: pale coral slab with glowing edge lights.
      ctx.fillStyle = '#c9a184';
      ctx.fillRect(stripX0, baseY - 4, stripX1 - stripX0, 5);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      for (let wx = island.strip[0] + 20; wx < island.strip[1]; wx += 40) {
        ctx.fillRect(toScreenX(wx), baseY - 3, 16, 2);
      }
      const blink = 0.55 + 0.45 * Math.sin(time * 3);
      for (let wx = island.strip[0]; wx <= island.strip[1]; wx += 30) {
        ctx.fillStyle = `rgba(255, 209, 102, ${blink})`;
        ctx.beginPath();
        ctx.arc(toScreenX(wx), baseY - 7, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const px of island.palms) drawPalm(toScreenX(px), baseY, 1, time);
      for (let i = 0; i < island.houses; i += 1) {
        const hx = island.centre - island.halfWidth * 0.55 + i * 90;
        const hy = baseY;
        ctx.fillStyle = '#2e1f33';
        ctx.fillRect(toScreenX(hx), hy - 22, 34, 22);
        ctx.fillStyle = '#ffd98a';
        ctx.fillRect(toScreenX(hx) + 6, hy - 15, 7, 8);
        ctx.fillRect(toScreenX(hx) + 20, hy - 15, 7, 8);
      }
      if (island.lighthouse) {
        const lx = toScreenX(island.centre + 120);
        ctx.fillStyle = '#e8dcc8';
        ctx.beginPath();
        ctx.moveTo(lx - 9, baseY);
        ctx.lineTo(lx - 6, baseY - 64);
        ctx.lineTo(lx + 6, baseY - 64);
        ctx.lineTo(lx + 9, baseY);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#c65a3c';
        ctx.fillRect(lx - 7, baseY - 46, 14, 10);
        const beam = time * 0.9;
        const bx = Math.cos(beam) * 260;
        const by = Math.sin(beam) * 60;
        const beamGrad = ctx.createLinearGradient(lx, baseY - 66, lx + bx, baseY - 66 + by);
        beamGrad.addColorStop(0, 'rgba(255, 240, 180, 0.5)');
        beamGrad.addColorStop(1, 'rgba(255, 240, 180, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(lx, baseY - 66);
        ctx.lineTo(lx + bx, baseY - 66 + by - 14);
        ctx.lineTo(lx + bx, baseY - 66 + by + 14);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff3c4';
        ctx.beginPath();
        ctx.arc(lx, baseY - 66, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      // Island name, painted on the waterline sign.
      ctx.fillStyle = 'rgba(255, 220, 180, 0.85)';
      ctx.font = '600 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(island.name, toScreenX(island.centre), baseY + 26);
      ctx.textAlign = 'left';
    }
  }

  function drawRings(world, camX, camY, time) {
    const toScreenX = (wx) => (wx - camX) * SCALE + VIEW.width / 2;
    const toScreenY = (wy) => VIEW.height * 0.55 - (wy - camY) * SCALE;
    for (const ring of world.legRings()) {
      const sx = toScreenX(ring.x);
      const sy = toScreenY(ring.y);
      if (sx < -80 || sx > VIEW.width + 80 || sy < -80 || sy > VIEW.height + 80) continue;
      const r = ring.r * SCALE;
      const pulse = 1 + 0.06 * Math.sin(time * 4);
      ctx.save();
      ctx.globalAlpha = ring.hit ? 0.3 : 1;
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 5;
      ctx.shadowColor = GOLD;
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(sx, sy, r * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(sx, sy, r * 0.72, time * 0.5, time * 0.5 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (ring.hit) {
        ctx.strokeStyle = '#7ee2a0';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(sx - 10, sy);
        ctx.lineTo(sx - 2, sy + 9);
        ctx.lineTo(sx + 12, sy - 9);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawBirds(state, camX, camY) {
    ctx.strokeStyle = 'rgba(30, 16, 36, 0.8)';
    ctx.lineWidth = 2;
    for (const bird of state.birds) {
      const sx = (bird.x - camX) * SCALE + VIEW.width / 2;
      const sy = VIEW.height * 0.55 - (bird.y - camY) * SCALE;
      if (sx < -20 || sx > VIEW.width + 20) continue;
      const flap = Math.sin(bird.phase) * 5;
      ctx.beginPath();
      ctx.moveTo(sx - 9, sy - flap);
      ctx.quadraticCurveTo(sx, sy + 3, sx + 9, sy - flap);
      ctx.stroke();
    }
  }

  function drawPlane(state, time) {
    const plane = state.plane;
    const px = VIEW.width * 0.35;
    const py = VIEW.height * 0.55;
    const west = plane.heading > Math.PI / 2;
    ctx.save();
    ctx.translate(px, py);
    if (west) ctx.scale(-1, 1);
    ctx.rotate(plane.pitch * 0.9);
    // Floats.
    ctx.fillStyle = '#8a5a3b';
    ctx.beginPath();
    ctx.roundRect(-26, 16, 44, 7, 3);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-8, 16, 34, 7, 3);
    ctx.fill();
    ctx.strokeStyle = '#5a3a26';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-14, 14);
    ctx.lineTo(-10, 16);
    ctx.moveTo(8, 14);
    ctx.lineTo(10, 16);
    ctx.stroke();
    // Tail.
    ctx.fillStyle = '#c65a3c';
    ctx.beginPath();
    ctx.moveTo(-30, -2);
    ctx.lineTo(-44, -20);
    ctx.lineTo(-36, -20);
    ctx.lineTo(-22, -6);
    ctx.closePath();
    ctx.fill();
    // Wing (seen from the side, a long low wing).
    ctx.fillStyle = '#e8b04b';
    ctx.beginPath();
    ctx.moveTo(-6, 2);
    ctx.lineTo(26, -2);
    ctx.lineTo(30, 4);
    ctx.lineTo(2, 8);
    ctx.closePath();
    ctx.fill();
    // Fuselage.
    const body = ctx.createLinearGradient(0, -18, 0, 12);
    body.addColorStop(0, '#fff3d6');
    body.addColorStop(0.6, '#ffd98a');
    body.addColorStop(1, '#e8a04b');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-38, 0);
    ctx.quadraticCurveTo(-34, -14, -8, -15);
    ctx.quadraticCurveTo(18, -15, 34, -6);
    ctx.quadraticCurveTo(40, -2, 34, 3);
    ctx.quadraticCurveTo(10, 12, -16, 10);
    ctx.quadraticCurveTo(-34, 8, -38, 0);
    ctx.closePath();
    ctx.fill();
    // Red cheatline and cockpit glass.
    ctx.fillStyle = '#c65a3c';
    ctx.fillRect(-30, -3, 58, 4);
    ctx.fillStyle = '#2b4a6b';
    ctx.beginPath();
    ctx.moveTo(8, -13);
    ctx.quadraticCurveTo(20, -13, 28, -6);
    ctx.lineTo(12, -4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillRect(12, -12, 8, 3);
    // Propeller, spinning.
    const prop = time * 28;
    ctx.strokeStyle = 'rgba(40, 24, 16, 0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(38 + Math.cos(prop) * 16, -4 + Math.sin(prop) * 16);
    ctx.lineTo(38 - Math.cos(prop) * 16, -4 - Math.sin(prop) * 16);
    ctx.stroke();
    ctx.fillStyle = '#3a2a1e';
    ctx.beginPath();
    ctx.arc(38, -4, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Navigation lights, blinking.
    const blink = Math.sin(time * 6) > 0;
    if (blink) {
      ctx.fillStyle = '#ff5a5a';
      ctx.beginPath();
      ctx.arc(-38, -2, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#7ee2a0';
    ctx.beginPath();
    ctx.arc(30, 8, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawCompass(heading) {
    const deg = Math.round(90 + (heading * 180) / Math.PI);
    panel(VIEW.width / 2 - 130, 14, 260, 54);
    label('HDG', VIEW.width / 2 - 118, 34);
    value(`${String(deg).padStart(3, '0')}°`, VIEW.width / 2 - 78, 38, 24);
    // Tick strip: N E S W around the heading.
    ctx.save();
    ctx.beginPath();
    ctx.rect(VIEW.width / 2 - 118, 44, 236, 16);
    ctx.clip();
    const marks = [[0, 'N'], [90, 'E'], [180, 'S'], [270, 'W']];
    ctx.fillStyle = '#c8d4ea';
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (let d = deg - 60; d <= deg + 60; d += 15) {
      const norm = ((d % 360) + 360) % 360;
      const x = VIEW.width / 2 + (d - deg) * 2.1;
      const mark = marks.find(([m]) => m === norm);
      ctx.fillRect(x - 0.5, 46, 1, mark ? 12 : 6);
      if (mark) ctx.fillText(mark[1], x, 58);
    }
    ctx.restore();
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.moveTo(VIEW.width / 2 - 5, 42);
    ctx.lineTo(VIEW.width / 2 + 5, 42);
    ctx.lineTo(VIEW.width / 2, 50);
    ctx.closePath();
    ctx.fill();
    ctx.textAlign = 'left';
  }

  function drawGauges(state) {
    const plane = state.plane;
    // Altitude / speed / heading.
    panel(16, 14, 200, 84);
    label('ALT', 30, 36);
    value(`${Math.round(plane.y * 3.28)} ft`, 30, 64, 24);
    label('SPD', 128, 36);
    value(`${Math.round(plane.speed * 1.94)} kt`, 128, 64, 24);
    panel(16, 106, 200, 84);
    label('FUEL', 30, 128);
    const fuelW = 172 * (state.fuel / 100);
    ctx.fillStyle = '#1c2438';
    ctx.fillRect(30, 136, 172, 14);
    ctx.fillStyle = state.fuel < 22 ? '#ff5a5a' : state.fuel < 45 ? AMBER : '#7ee2a0';
    ctx.fillRect(30, 136, fuelW, 14);
    label('DMG', 30, 172);
    ctx.fillStyle = '#1c2438';
    ctx.fillRect(30, 176, 172, 10);
    ctx.fillStyle = state.damage > 60 ? '#ff5a5a' : AMBER;
    ctx.fillRect(30, 176, 172 * (state.damage / 100), 10);
    // Score, time, leg.
    panel(VIEW.width - 216, 14, 200, 84);
    label('SCORE', VIEW.width - 202, 36);
    value(String(state.score), VIEW.width - 202, 64, 24);
    label('TIME', VIEW.width - 102, 36);
    value(fmtTime(state.elapsed), VIEW.width - 102, 64, 24);
    const leg = state.leg + 1;
    panel(VIEW.width - 216, 106, 200, 54);
    label(`LEG ${leg}/3`, VIEW.width - 202, 128);
    ctx.fillStyle = '#e8dcc8';
    ctx.font = '600 14px system-ui, sans-serif';
    const rings = state.ringsHit;
    ctx.fillText(`Rings ${rings}/${state.ringsTotal}`, VIEW.width - 202, 148);
    // Artificial horizon + throttle, bottom right.
    const cx = VIEW.width - 92;
    const cy = VIEW.height - 92;
    const r = 58;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-plane.pitch * 0.9);
    ctx.fillStyle = '#3a6ea8';
    ctx.fillRect(-r, -r, r * 2, r);
    ctx.fillStyle = '#8a5a3b';
    ctx.fillRect(-r, 0, r * 2, r);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1.5;
    for (const off of [-30, -15, 15, 30]) {
      ctx.beginPath();
      ctx.moveTo(-22, off);
      ctx.lineTo(22, off);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy);
    ctx.lineTo(cx - 4, cy);
    ctx.lineTo(cx, cy - 4);
    ctx.lineTo(cx + 4, cy);
    ctx.lineTo(cx + 16, cy);
    ctx.lineTo(cx + 4, cy + 2);
    ctx.lineTo(cx, cy + 6);
    ctx.lineTo(cx - 4, cy + 2);
    ctx.closePath();
    ctx.fill();
    label('HORIZON', cx - 30, cy + r + 18, 11);
    // Throttle bar, bottom left.
    panel(16, VIEW.height - 66, 200, 50);
    label('THR', 30, VIEW.height - 44);
    ctx.fillStyle = '#1c2438';
    ctx.fillRect(74, VIEW.height - 54, 128, 12);
    ctx.fillStyle = AMBER;
    ctx.fillRect(74, VIEW.height - 54, 128 * plane.throttle, 12);
    ctx.fillStyle = '#e8dcc8';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillText(`${Math.round(plane.throttle * 100)}%${plane.flaps ? ' · FLAPS' : ''}`, 74, VIEW.height - 26);
  }

  function drawTargetArrow(world, camX, camY) {
    const state = world.state;
    let target = null;
    if (state.phase === 'takeoff') {
      target = { x: state.plane.x + 400, y: 160, label: 'Climb out →' };
    } else {
      const next = world.legRings().find((ring) => !ring.hit);
      if (next) target = { ...next, label: 'Next ring →' };
      else {
        const island = ISLANDS[state.leg + 1];
        if (island) target = { x: (island.strip[0] + island.strip[1]) / 2, y: island.top + 30, label: `Land at ${island.name} →` };
      }
    }
    if (!target) return;
    const sx = (target.x - camX) * SCALE + VIEW.width / 2;
    const sy = VIEW.height * 0.55 - (target.y - camY) * SCALE;
    if (sx > 60 && sx < VIEW.width - 60 && sy > 100 && sy < VIEW.height - 120) return;
    const cx = Math.max(80, Math.min(VIEW.width - 80, sx));
    const cy = Math.max(110, Math.min(VIEW.height - 130, sy));
    const angle = Math.atan2(sy - cy, sx - cx);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(255, 209, 102, 0.9)';
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-10, -10);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255, 220, 180, 0.95)';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(target.label, cx, cy + 34);
    ctx.textAlign = 'left';
  }

  function drawMessage(state) {
    if (!state.message || state.time > state.messageUntil) return;
    ctx.fillStyle = 'rgba(12, 10, 28, 0.72)';
    ctx.font = '700 22px system-ui, sans-serif';
    const w = ctx.measureText(state.message).width + 36;
    ctx.beginPath();
    ctx.roundRect(VIEW.width / 2 - w / 2, 84, w, 40, 8);
    ctx.fill();
    ctx.fillStyle = '#ffe9c4';
    ctx.textAlign = 'center';
    ctx.fillText(state.message, VIEW.width / 2, 111);
    ctx.textAlign = 'left';
  }

  function overlay(title, lines, accent = AMBER) {
    ctx.fillStyle = 'rgba(10, 8, 24, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = accent;
    ctx.font = '800 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, VIEW.width / 2, 250);
    ctx.fillStyle = '#ffe9c4';
    ctx.font = '500 22px system-ui, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 300 + i * 34));
    ctx.textAlign = 'left';
  }

  function draw(world, screen, best) {
    const state = world.state;
    const plane = state.plane;
    const camX = plane.x - (VIEW.width * 0.35 - VIEW.width / 2) / SCALE;
    const camY = Math.max(0, plane.y);
    const horizonY = VIEW.height * 0.55 + camY * SCALE;
    drawSky(camY, horizonY);
    drawClouds(state, camX, camY);
    drawSea(camX, camY, horizonY, state.time);
    drawIslands(state, camX, camY, state.time);
    drawRings(world, camX, camY, state.time);
    drawBirds(state, camX, camY);
    drawPlane(state, state.time);
    drawGauges(state);
    drawCompass(plane.heading);
    drawTargetArrow(world, camX, camY);
    drawMessage(state);

    if (screen === SCREEN_TITLE) {
      overlay('SUNSET ISLAND HOP', [
        'A seaplane mail run across the archipelago at dusk.',
        'Fly all three legs, thread the gold rings, and set her down',
        'gently on each island strip. Watch your fuel — the sea is patient,',
        'but your tank is not.',
        '',
        '↑ ↓ pitch · ← → turn · Shift / Ctrl throttle · F flaps · wheel throttle',
        'Mouse: hold and steer · P pause · R restart · M mute',
        '',
        `Best score: ${best}`,
        'Press Enter or click to fly',
      ]);
    } else if (screen === SCREEN_PAUSED) {
      overlay('PAUSED', ['Press P or Enter to keep flying.']);
    } else if (screen === SCREEN_CRASHED) {
      overlay('CRASHED', [state.crashReason, '', `Score ${state.score} · Best ${best}`, 'Press R to fly again'], '#ff7a6b');
    } else if (screen === SCREEN_DITCHED) {
      overlay('DITCHED IN THE LAGOON', [state.crashReason, '', `Score ${state.score} · Best ${best}`, 'Press R to try the leg again'], '#7ec8e2');
    } else if (screen === SCREEN_LANDED) {
      overlay('LEG COMPLETE', [
        `Touched down at ${ISLANDS[state.leg]?.name ?? ''} — ${state.landingQuality} landing.`,
        `Score ${state.score} · Fuel topped up`,
        'Press Enter for the next leg',
      ], '#7ee2a0');
    } else if (screen === SCREEN_VICTORY) {
      const timeBonus = Math.max(0, Math.round(600 - state.elapsed * 2));
      overlay('ALL MAIL DELIVERED!', [
        `Three islands, ${state.ringsHit}/${state.ringsTotal} rings, in ${fmtTime(state.elapsed)}.`,
        `Flight score ${state.score} · Time bonus +${timeBonus}`,
        `Total ${state.score + timeBonus} · Best ${best}`,
        'Press R to fly again',
      ], '#7ee2a0');
    }
  }

  return { draw };
}
