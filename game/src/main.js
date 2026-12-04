// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, play, paused, win and game over.
//
// ?seed=N fixes the starfield and the drift. ?shot=title|cruise|scan|discovery (with
// &seed=N) stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, MISSION, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_DISCOVERED,
  EVENT_SCANNED,
  EVENT_STRANDED,
  EVENT_WIN,
  EVENT_WRECKED,
  createWorld,
} from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const state = world.state;
  const view = {
    screen: scene.screen,
    best: Math.max(scene.best, readBest()),
    nav: null,
    scanSite: world.scanTarget(),
    dockSite: world.dockTarget(),
    bannerText: state.lastDiscovery ? `DISCOVERED ${state.lastDiscovery.name}` : null,
    bannerUntil: state.time + 60,
    reason: '',
  };
  let painted = 0;
  function paint() {
    renderer.draw(world, view);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (sx, sy) => {
    audio.unlock();
    // Clicking empty space sets a nav marker in world coordinates.
    const cam = renderer.cameraFor(world.state.ship);
    world.nav = { x: sx + cam.x, y: sy + cam.y };
  });
  let screen = SCREEN_TITLE;
  let best = readBest();
  let muted = false;
  let accumulator = 0;
  let last = performance.now();
  let bannerText = null;
  let bannerUntil = 0;
  let reason = '';
  let lastScanShown = 0;

  // Screen readers (and anyone watching the page's text) hear screen changes and events.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    world.nav = null;
    bannerText = null;
    reason = '';
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Chart all seven sites, then dock at the Aurora Beacon.');
  }

  function endGame(won, why) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    reason = why;
    if (world.state.credits > best) {
      best = world.state.credits;
      saveBest(best);
    }
    announce(won ? `Survey complete. ${world.state.credits} credits.` : `Mission lost. ${why}`);
    if (won) audio.win();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startGame();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    } else if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        audio.thrust(false);
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { turn: 0, thrust: false, scan: false }, true);
      return;
    }
    const control = input.control();
    const events = world.step(STEP, control, false);
    audio.thrust(world.state.ship.thrusting && screen === SCREEN_PLAY);
    if (events & EVENT_SCANNED) {
      audio.scanDone();
      announce(`Scanned ${world.state.lastScan.name}.`);
    }
    if (events & EVENT_DISCOVERED) {
      audio.discovery();
      const site = world.state.lastDiscovery;
      bannerText = `DISCOVERED ${site.name}  +${MISSION.dockRewardCredits} cr`;
      bannerUntil = world.state.time + 5;
      announce(`Discovered ${site.name}.`);
    }
    if (events & EVENT_WIN) endGame(true, '');
    else if (events & EVENT_WRECKED) {
      audio.crash();
      endGame(false, 'Hull failure — the ship broke apart on a planet.');
    } else if (events & EVENT_STRANDED) {
      endGame(false, 'Fuel exhausted — drifting dead in the dark.');
    }
    // A scan in progress pings as it fills.
    const scanning = world.state.sites.find((s) => s.scanning);
    if (scanning && Math.floor(scanning.scanProgress * 10) !== lastScanShown) {
      lastScanShown = Math.floor(scanning.scanProgress * 10);
      audio.scanPing(scanning.scanProgress);
    }
    // Low fuel: one alarm a second while the tank is nearly dry.
    if (world.state.ship.fuel < 25 && world.state.ship.fuel > 0
      && Math.floor(world.state.time) > Math.floor(world.state.time - STEP)) {
      audio.alarm();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const view = {
      screen,
      best,
      nav: world.nav ?? null,
      scanSite: world.scanTarget(),
      dockSite: world.dockTarget(),
      bannerText,
      bannerUntil,
      reason,
    };
    renderer.draw(world, view);
  }

  // Leaving the tab pauses a running game rather than letting fuel burn unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.thrust(false);
      announce('Paused.');
    }
  });

  announce('Starfall Cartographer. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
