// The world: a sunset archipelago, a seaplane, and three island hops.
// Side view in metres: x runs east along the route, y is height above the sea.
// The plane flies east (heading 0) or west (heading PI); pitch is nose up/down.
import { FLIGHT, FUEL, ISLANDS, LEGS, SCORE, STEP, WORLD_END } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_RING = 1;
export const EVENT_LANDED = 2;
export const EVENT_CRASH = 4;
export const EVENT_DITCH = 8;
export const EVENT_VICTORY = 16;
export const EVENT_FUEL_LOW = 32;

const TWO_PI = Math.PI * 2;

function smoothstep(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/** Height of the land at x: 0 over the open sea, a flat-topped island otherwise. */
export function terrainHeight(x) {
  let height = 0;
  for (const island of ISLANDS) {
    const dx = Math.abs(x - island.centre);
    if (dx >= island.halfWidth) continue;
    const edge = smoothstep((island.halfWidth - dx) / 130);
    height = Math.max(height, island.top * edge);
  }
  return height;
}

/** The island under x, or null over open sea. */
export function islandAt(x) {
  for (const island of ISLANDS) {
    if (Math.abs(x - island.centre) < island.halfWidth) return island;
  }
  return null;
}

/** True when x is on the island's lit airstrip. */
export function onStrip(x) {
  const island = islandAt(x);
  return island !== null && x >= island.strip[0] && x <= island.strip[1];
}

export function createWorld(random) {
  const clouds = [];
  for (let i = 0; i < 26; i += 1) {
    clouds.push({
      x: random.range(-200, WORLD_END + 400),
      y: random.range(260, 520),
      size: random.range(90, 260),
      speed: random.range(2, 6),
    });
  }
  const birds = [];
  for (let i = 0; i < 9; i += 1) {
    birds.push({
      x: random.range(0, WORLD_END),
      y: random.range(120, 260),
      speed: random.range(8, 16),
      phase: random.range(0, TWO_PI),
    });
  }

  const state = {
    screen: 'title',
    plane: { x: 0, y: 0, speed: 0, pitch: 0, heading: 0, throttle: 0, flaps: false, onGround: true },
    fuel: FUEL.max,
    damage: 0,
    score: 0,
    elapsed: 0,
    leg: 0,
    ringsHit: 0,
    ringsTotal: 0,
    phase: 'takeoff',
    message: '',
    messageUntil: 0,
    crashReason: '',
    landingQuality: '',
    fuelWarned: false,
    clouds,
    birds,
    time: 0,
  };

  function freshRings() {
    return LEGS.map((leg) => leg.rings.map((ring) => ({ ...ring, hit: false })));
  }
  let rings = freshRings();

  function legRings() {
    return rings[state.leg] ?? [];
  }

  function reset() {
    const home = ISLANDS[0];
    state.screen = 'title';
    state.plane = {
      x: home.strip[0] + 60,
      y: home.top,
      speed: 0,
      pitch: 0,
      heading: 0,
      throttle: 0,
      flaps: false,
      onGround: true,
    };
    state.fuel = FUEL.max;
    state.damage = 0;
    state.score = 0;
    state.elapsed = 0;
    state.leg = 0;
    state.ringsHit = 0;
    state.ringsTotal = LEGS.reduce((sum, leg) => sum + leg.rings.length, 0);
    state.phase = 'takeoff';
    state.message = '';
    state.messageUntil = 0;
    state.crashReason = '';
    state.landingQuality = '';
    state.fuelWarned = false;
    state.time = 0;
    rings = freshRings();
  }

  function say(text, seconds = 2.5) {
    state.message = text;
    state.messageUntil = state.time + seconds;
  }

  function crash(reason) {
    state.screen = 'crashed';
    state.crashReason = reason;
    return EVENT_CRASH;
  }

  function land(soft) {
    const island = ISLANDS[state.leg + 1];
    state.landingQuality = soft ? 'soft' : 'firm';
    const bonus = soft ? SCORE.landingSoft : SCORE.landingOk;
    state.score += bonus + SCORE.legBonus;
    state.fuel = FUEL.max;
    state.fuelWarned = false;
    state.plane.speed = 0;
    state.plane.throttle = 0;
    state.plane.pitch = 0;
    state.plane.onGround = true;
    state.plane.x = island.strip[0] + 60;
    state.plane.y = island.top;
    say(`Landed at ${island.name}! +${bonus + SCORE.legBonus} pts — fuel topped up`, 3);
    if (state.leg >= LEGS.length - 1) {
      state.screen = 'victory';
      return EVENT_VICTORY | EVENT_LANDED;
    }
    state.leg += 1;
    state.phase = 'takeoff';
    state.screen = 'landed';
    return EVENT_LANDED;
  }

  /**
   * One fixed step. `input` answers pitch(), turn(), throttle() and
   * flapsPressed(); `attract` runs the title-screen drift with no pilot.
   */
  function step(dt, input, attract) {
    state.time += dt;
    for (const cloud of state.clouds) {
      cloud.x += cloud.speed * dt;
      if (cloud.x > WORLD_END + 600) cloud.x = -400;
    }
    for (const bird of state.birds) {
      bird.x += bird.speed * dt;
      bird.phase += dt * 6;
      if (bird.x > WORLD_END + 200) bird.x = -100;
    }
    if (attract) return EVENT_NONE;

    const plane = state.plane;
    let events = EVENT_NONE;
    state.elapsed += dt;

    const pitchIn = Math.max(-1, Math.min(1, input.pitch(720)));
    const turnIn = Math.max(-1, Math.min(1, input.turn()));
    const throttleIn = input.throttle();
    plane.flaps = input.flapsPressed();

    const stall = FLIGHT.stallSpeed - (plane.flaps ? FLIGHT.flapLift : 0);
    const flying = !plane.onGround;

    plane.throttle = Math.max(0, Math.min(1, plane.throttle + throttleIn * FLIGHT.throttleRate * dt));
    if (state.fuel <= 0) plane.throttle = 0;

    const control = flying && plane.speed > stall * 0.5 ? 1 : 0.45;
    plane.pitch = Math.max(-0.6, Math.min(0.6, plane.pitch + pitchIn * FLIGHT.pitchRate * control * dt));
    plane.heading = Math.max(0, Math.min(Math.PI, plane.heading - turnIn * FLIGHT.turnRate * control * dt));

    const drag = FLIGHT.drag + (plane.flaps ? FLIGHT.flapDrag : 0);
    plane.speed += (plane.throttle * FLIGHT.accel - drag * plane.speed - FLIGHT.climbBleed * Math.sin(plane.pitch)) * dt;
    plane.speed = Math.max(0, Math.min(FLIGHT.maxSpeed, plane.speed));

    let vx = plane.speed * Math.cos(plane.heading) * Math.cos(plane.pitch);
    let vy = plane.speed * Math.sin(plane.pitch);
    if (flying && plane.speed < stall) {
      // Below flying speed the wing gives up: the plane sinks and wallows.
      vy -= FLIGHT.sinkRate * ((stall - plane.speed) / stall);
    }
    if (plane.onGround && plane.speed > stall + 4 && plane.pitch > 0.08) {
      plane.onGround = false;
      state.phase = 'cruise';
      say('Airborne! Follow the gold rings to the next island');
    }

    plane.x += vx * dt;
    plane.y += vy * dt;
    if (plane.onGround) plane.y = terrainHeight(plane.x) + 1.5;
    if (plane.x < -80) {
      plane.x = -80;
      plane.heading = 0;
    }
    if (plane.x > WORLD_END) {
      plane.x = WORLD_END;
      plane.heading = Math.PI;
    }

    const burn = FUEL.idleBurn + (FUEL.fullBurn - FUEL.idleBurn) * plane.throttle;
    state.fuel = Math.max(0, state.fuel - burn * dt);
    if (state.fuel <= FUEL.lowWarn && !state.fuelWarned) {
      state.fuelWarned = true;
      say('LOW FUEL — land on the next strip soon!', 3);
      events |= EVENT_FUEL_LOW;
    }
    if (state.fuel <= 0 && flying) say('Engine out — glide her down gently!');

    // Rings on this leg.
    if (flying) {
      for (const ring of legRings()) {
        if (ring.hit) continue;
        const dx = plane.x - ring.x;
        const dy = plane.y - ring.y;
        if (dx * dx + dy * dy < ring.r * ring.r) {
          ring.hit = true;
          state.ringsHit += 1;
          state.score += SCORE.ring;
          say(`Ring! +${SCORE.ring} pts (${state.ringsHit}/${state.ringsTotal} rings)`);
          events |= EVENT_RING;
        }
      }
    }

    // Ground and sea contact.
    const ground = terrainHeight(plane.x);
    if (plane.y <= ground + 1.5) {
      plane.y = ground + 1.5;
      if (plane.onGround) {
        // Rolling: brake only when the throttle is closed, else the engine wins.
        if (plane.throttle < 0.1) plane.speed = Math.max(0, plane.speed - 22 * dt);
        if (plane.speed <= 0.5 && state.phase === 'takeoff' && plane.throttle < 0.1) plane.speed = 0;
        return events;
      }
      const overSea = ground <= 0.5;
      const vertical = Math.abs(vy);
      if (overSea) {
        if (vertical < 4 && plane.speed < 42) {
          state.screen = 'ditched';
          state.crashReason = 'Ditched in the lagoon — the rescue boat tows you back.';
          return events | EVENT_DITCH;
        }
        return events | crash('Hit the sea too hard — the seaplane broke up on impact.');
      }
      const gentle = vertical < 9 && Math.abs(plane.pitch) < 0.35 && plane.speed < 62;
      if (onStrip(plane.x) && gentle) return events | land(vertical < 4.5);
      if (onStrip(plane.x)) {
        state.damage += 10 + vertical * 2;
        if (state.damage >= 100 || vertical > 14) {
          return events | crash('Slammed onto the strip — the landing gear gave way.');
        }
        plane.speed *= 0.6;
        plane.onGround = true;
        state.phase = 'takeoff';
        say(`Rough landing! Damage ${Math.round(state.damage)}% — taxi back and try again`);
        return events;
      }
      return events | crash(ground > 20 ? 'Clipped the island — the hillside ended the flight.' : 'Ran off the strip into the palms.');
    }
    return events;
  }

  reset();
  return {
    state,
    reset,
    step,
    rings: () => rings,
    legRings,
    currentLeg: () => LEGS[state.leg] ?? null,
    terrainHeight,
    islandAt,
    onStrip,
    say,
  };
}
