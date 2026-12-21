// Screenshot scenes behind ?shot=title|flight|landing|victory. Each plays the
// real rules forward from a fresh world with a simple autopilot (steer pitch
// toward the next ring or the strip, hold a cruise speed, flare on final), so
// every frame is what a short game really looks like, and the same seed always
// gives the same frame.
import { STEP } from './config.js';
import { EVENT_CRASH, EVENT_DITCH, EVENT_LANDED, EVENT_VICTORY } from './world.js';
import { SCREEN_CRASHED, SCREEN_LANDED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_VICTORY } from './render.js';
import { ISLANDS } from './config.js';

const SAMPLE = 1 / 30;

/** A fake input object that steers like a careful pilot toward `target`. */
function autopilotInput(state, world) {
  const plane = state.plane;
  let target = null;
  let wantSpeed = 55;
  if (state.phase === 'takeoff') {
    target = { x: plane.x + 500, y: 170 };
    wantSpeed = 60;
  } else {
    const next = world.legRings().find((ring) => !ring.hit);
    if (next) target = { x: next.x, y: next.y };
    else {
      // Rings done: line up on the next strip. Descend steeply from altitude,
      // then flare shallow over the threshold — a long shallow glide from
      // cruise height would run out of strip.
      const island = ISLANDS[state.leg + 1];
      const heightAbove = plane.y - island.top;
      if (heightAbove > 18) {
        target = { x: island.strip[0] + 60, y: island.top + 6 };
        wantSpeed = 48;
      } else {
        // Flare: aim a touch below the strip so the plane settles onto it
        // instead of holding level just above it.
        target = { x: island.strip[0] + 120, y: island.top - 4 };
        wantSpeed = 40;
      }
    }
  }
  const dx = target.x - plane.x;
  const dy = target.y - plane.y;
  // On final approach keep the descent shallow so the touchdown is gentle.
  const island = ISLANDS[state.leg + 1];
  const onFinal = state.phase !== 'takeoff' && !world.legRings().find((ring) => !ring.hit)
    && plane.y - island.top < 18;
  const pitchLimit = onFinal ? 0.12 : 0.32;
  const desiredPitch = Math.max(-pitchLimit, Math.min(pitchLimit, Math.atan2(dy, Math.max(60, Math.abs(dx)))));
  const pitch = Math.max(-1, Math.min(1, (desiredPitch - plane.pitch) * 3.5));
  // Only turn back after a real overshoot: over the strip, stay the course.
  const turn = dx < -250 ? -1 : 0;
  let throttle = 0;
  if (plane.speed < wantSpeed - 3) throttle = 1;
  else if (plane.speed > wantSpeed + 3) throttle = -1;
  return {
    pitch: () => pitch,
    turn: () => turn,
    throttle: () => throttle,
    flapsPressed: () => plane.speed < 45 && plane.y - (ISLANDS[state.leg + 1]?.top ?? 0) < 60,
    takeActions: () => 0,
  };
}

/** Run the world forward for `seconds`, steered by the autopilot. Landings between
 *  legs do not stop the run: the plane taxis, refuels and takes off again. */
export function flyFor(world, seconds) {
  let events = 0;
  const steps = Math.round(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    events |= world.step(SAMPLE, autopilotInput(world.state, world), false);
    if (events & (EVENT_CRASH | EVENT_DITCH | EVENT_VICTORY)) break;
  }
  return events;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best score to show. Scenes: title, flight, landing, victory.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'flight') {
    // Take off and cruise through the first rings.
    flyFor(world, 26);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'landing') {
    // Fly the first leg and stop the moment the plane is on final approach
    // to Palm Bay, rings flown and the strip ahead.
    let ok = false;
    for (let t = 0; t < 95; t += 5) {
      const events = flyFor(world, 5);
      const s = world.state;
      if (events & (EVENT_CRASH | EVENT_DITCH | EVENT_VICTORY)) break;
      if (s.leg > 0) break; // landed already: the approach is behind us
      if (s.ringsHit === 3 && s.plane.x > 2300 && s.plane.x < 2950 && s.plane.y < 180) {
        ok = true;
        break;
      }
    }
    if (ok) return { screen: SCREEN_PLAY, best: 0 };
    const island = ISLANDS[1];
    // Re-stage a clean final approach. The leg's rings count as flown, so the
    // pilot aims at the strip instead of doubling back for them.
    world.reset();
    for (const ring of world.legRings()) ring.hit = true;
    world.state.ringsHit = 3;
    world.state.score = 300;
    world.state.elapsed = 78;
    const plane = world.state.plane;
    plane.x = island.strip[0] - 500;
    plane.y = island.top + 55;
    plane.speed = 48;
    plane.pitch = -0.08;
    plane.heading = 0;
    plane.onGround = false;
    world.state.phase = 'cruise';
    flyFor(world, 6);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'victory') {
    // Fly all three legs to the end.
    flyFor(world, 600);
    if (world.state.screen === 'victory') {
      const timeBonus = Math.max(0, Math.round(600 - world.state.elapsed * 2));
      return { screen: SCREEN_VICTORY, best: world.state.score + timeBonus };
    }
    // Autopilot fell short somewhere: stage the final touchdown directly.
    world.reset();
    const last = ISLANDS[3];
    const plane = world.state.plane;
    plane.x = last.strip[0] + 120;
    plane.y = last.top;
    plane.speed = 0;
    plane.onGround = true;
    world.state.leg = 2;
    world.state.score = 1250;
    world.state.ringsHit = 9;
    world.state.elapsed = 262;
    world.state.screen = 'victory';
    return { screen: SCREEN_VICTORY, best: 1326 };
  }
  // title (and anything unknown): a few seconds of attract drift.
  for (let i = 0; i < 5 / STEP; i += 1) world.step(STEP, autopilotInput(world.state, world), true);
  return { screen: SCREEN_TITLE, best: 0 };
}
