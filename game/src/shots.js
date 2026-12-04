// The screenshot scenes behind ?shot=title|cruise|scan|discovery. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a simple
// autopilot — point the nose at the target, burn when aligned, cut thrust and brake near
// it, scan in range, dock slow — so every frame is what a real game looks like and the
// same seed always gives the same frame.
import { SCAN, STEP } from './config.js';
import { EVENT_DISCOVERED, EVENT_SCANNED } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const TITLE_SECONDS = 6;
const CRUISE_SECONDS = 2;
const LIMIT_SECONDS = 300;

/**
 * Steer at `target` like a pilot, not a missile: point the nose at it, burn only while
 * aligned and below cruise speed, and brake — nose against the velocity — once close
 * enough that the speed would carry the ship past it or into it.
 */
function steerTo(state, target) {
  const ship = state.ship;
  const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
  const speed = Math.hypot(ship.vx, ship.vy);
  const wantSpeed = Math.max(45, Math.min(320, dist * 0.55));
  if (dist < 420 && speed > wantSpeed) {
    // Brake: face the velocity's opposite and burn against it.
    const want = Math.atan2(-ship.vy, -ship.vx);
    let diff = want - ship.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return {
      turn: diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0,
      thrust: Math.abs(diff) < 0.5,
      scan: false,
    };
  }
  const want = Math.atan2(target.y - ship.y, target.x - ship.x);
  let diff = want - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const turn = diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0;
  const thrust = dist > 120 && Math.abs(diff) < 0.5 && speed < 320;
  return { turn, thrust, scan: false };
}

function firstUnscanned(state) {
  return state.sites.find((s) => !s.scanned && !s.discovered && s.kind !== 'station');
}

function firstUndiscovered(state) {
  return state.sites.find((s) => !s.discovered && s.kind !== 'station');
}

/** Face the velocity's opposite and burn against it: a full stop, not a turn. */
function brakeControl(state) {
  const ship = state.ship;
  const want = Math.atan2(-ship.vy, -ship.vx);
  let diff = want - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return {
    turn: diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0,
    thrust: Math.abs(diff) < 0.5,
    scan: false,
  };
}

/**
 * Set `world` to the named scene (title, cruise, scan or discovery; any other name is
 * title) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  const { state } = world;
  world.reset();
  if (name !== 'cruise' && name !== 'scan' && name !== 'discovery') {
    for (let i = 0; i < TITLE_SECONDS / STEP; i += 1) {
      world.step(STEP, { turn: 0, thrust: false, scan: false }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }

  // Cruise: fly at Vesk-3 for a while, mid-burn, planets and HUD in frame.
  if (name === 'cruise') {
    const target = state.sites[1];
    for (let i = 0; i < CRUISE_SECONDS / STEP; i += 1) {
      world.step(STEP, steerTo(state, target), false);
      if (state.over) break;
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }

  // Scan: fly to the nearest site, brake to a near stop in scan range, then hold still
  // while the scan fills — close enough to read it, far enough not to dock with it.
  if (name === 'scan') {
    let target = firstUnscanned(state);
    for (let i = 0; i < LIMIT_SECONDS / STEP; i += 1) {
      if (!target) break;
      if (target.discovered) {
        target = firstUnscanned(state);
        continue;
      }
      const dist = Math.hypot(target.x - state.ship.x, target.y - state.ship.y);
      const speed = Math.hypot(state.ship.vx, state.ship.vy);
      let control;
      if (dist < 300 && speed > 30) {
        // Too close and too fast to scan: stop first, outside docking range.
        control = brakeControl(state);
      } else if (dist < SCAN.range + target.radius && speed < 60) {
        control = { turn: 0, thrust: false, scan: true };
      } else {
        control = steerTo(state, target);
      }
      const events = world.step(STEP, control, false);
      if (events & EVENT_SCANNED) break;
      if (state.over) break;
    }
    return { screen: SCREEN_PLAY, best: state.credits };
  }

  // Discovery: fly to the nearest site and dock slow until it is charted.
  const target = firstUndiscovered(state);
  for (let i = 0; i < LIMIT_SECONDS / STEP; i += 1) {
    const control = steerTo(state, target);
    const d = Math.hypot(target.x - state.ship.x, target.y - state.ship.y);
    const speed = Math.hypot(state.ship.vx, state.ship.vy);
    if (d < target.radius + 90 && speed > 60) {
      // Too fast to dock: turn around and burn against the velocity.
      const want = Math.atan2(-state.ship.vy, -state.ship.vx);
      let diff = want - state.ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      control.turn = diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0;
      control.thrust = Math.abs(diff) < 0.5;
    }
    const events = world.step(STEP, control, false);
    if (events & EVENT_DISCOVERED) break;
    if (state.over) break;
  }
  const over = state.over;
  return { screen: over ? (state.won ? SCREEN_WIN : SCREEN_OVER) : SCREEN_PLAY, best: state.credits };
}
