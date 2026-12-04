// The world of the Kestrel Reach: one survey ship, seven sites, and the rules that make a
// route a decision — thrust costs fuel, gravity bends every path, a scan costs fuel and
// time, and docking is the only way to collect. The world knows nothing about drawing or
// input; it only advances state and reports events.
import { DOCK, MISSION, SCAN, SHIP, SITES, STEP, WORLD } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_SCANNED = 1 << 0;
export const EVENT_DISCOVERED = 1 << 1;
export const EVENT_WIN = 1 << 2;
export const EVENT_STRANDED = 1 << 3;
export const EVENT_WRECKED = 1 << 4;
export const EVENT_REFUEL = 1 << 5;

/** A fresh ship near Helios Gate, nose pointing at Vesk-3. */
function freshShip() {
  return {
    x: 320, y: 560, vx: 0, vy: 0, angle: -0.9,
    fuel: MISSION.startFuel, hull: SHIP.hullMax, thrusting: false,
  };
}

/** A fresh site record: unscanned, undiscovered, its resource still aboard. */
function freshSites() {
  return SITES.map((site) => ({
    ...site,
    scanned: false,
    discovered: false,
    scanProgress: 0,
    scanning: false,
  }));
}

export function createWorld(random) {
  const state = {
    ship: freshShip(),
    sites: freshSites(),
    time: 0,
    credits: MISSION.startCredits,
    helium: 0,
    artefacts: 0,
    data: 0,
    discovered: 0,
    scanned: 0,
    log: [],
    beaconReady: false,
    over: false,
    won: false,
    /** The site the player last scanned, for the scan-result panel. */
    lastScan: null,
    /** The site the player last discovered, for the discovery banner. */
    lastDiscovery: null,
  };

  /** Starfield and drifting dust, fixed by the seed so screenshots repeat. */
  const stars = [];
  for (let i = 0; i < 420; i += 1) {
    stars.push({
      x: random.range(0, WORLD.width), y: random.range(0, WORLD.height),
      r: random.range(0.5, 1.9), twinkle: random.range(0, Math.PI * 2),
      depth: random.range(0.25, 1),
    });
  }
  const dust = [];
  for (let i = 0; i < 90; i += 1) {
    dust.push({
      x: random.range(0, WORLD.width), y: random.range(0, WORLD.height),
      vx: random.range(-6, 6), vy: random.range(-6, 6), r: random.range(1, 2.4),
    });
  }

  function addLog(text) {
    state.log.unshift({ at: state.time, text });
    if (state.log.length > 7) state.log.length = 7;
  }

  function reset() {
    state.ship = freshShip();
    state.sites = freshSites();
    state.time = 0;
    state.credits = MISSION.startCredits;
    state.helium = 0;
    state.artefacts = 0;
    state.data = 0;
    state.discovered = 0;
    state.scanned = 0;
    state.log = [];
    state.beaconReady = false;
    state.over = false;
    state.won = false;
    state.lastScan = null;
    state.lastDiscovery = null;
    addLog('Survey launched from Helios Gate. Chart all 7 sites.');
    addLog('Thrust: W / Up. Steer: A D. Scan: E. Dock slow.');
  }

  /** The nearest site inside scan range of the ship, if any. */
  function scanTarget() {
    const ship = state.ship;
    let best = null;
    let bestDist = Infinity;
    for (const site of state.sites) {
      if (site.discovered) continue;
      const d = Math.hypot(site.x - ship.x, site.y - ship.y) - site.radius;
      if (d < SCAN.range && d < bestDist) { best = site; bestDist = d; }
    }
    return best;
  }

  /** The nearest site the ship can dock with: close and slow. */
  function dockTarget() {
    const ship = state.ship;
    for (const site of state.sites) {
      if (site.discovered) continue;
      const d = Math.hypot(site.x - ship.x, site.y - ship.y);
      const speed = Math.hypot(ship.vx, ship.vy);
      if (d < site.radius + DOCK.range && speed < DOCK.approachSpeed) return site;
    }
    return null;
  }

  function collect(site) {
    if (site.resource === 'helium') {
      state.helium += site.amount;
      state.ship.fuel = Math.min(SHIP.fuelMax, state.ship.fuel + MISSION.heliumFuel);
    } else if (site.resource === 'artefact') {
      state.artefacts += site.amount;
    } else if (site.resource === 'data') {
      state.data += site.amount;
    }
  }

  function discover(site) {
    site.discovered = true;
    state.discovered += 1;
    state.credits += MISSION.dockRewardCredits;
    collect(site);
    state.lastDiscovery = site;
    if (site.kind === 'station') {
      state.ship.fuel = SHIP.fuelMax;
      state.ship.hull = SHIP.hullMax;
      addLog(`Docked at ${site.name}: tanks full, hull patched.`);
      return EVENT_DISCOVERED | EVENT_REFUEL;
    }
    const gain = site.resource === 'helium' ? `+${site.amount} Helium-3, +${MISSION.heliumFuel} fuel`
      : site.resource === 'artefact' ? `+${site.amount} Artefact${site.amount > 1 ? 's' : ''}`
      : `+${site.amount} Survey Data`;
    addLog(`Discovered ${site.name} — ${gain}. +${MISSION.dockRewardCredits} cr.`);
    if (site.kind === 'beacon') {
      if (state.discovered >= SITES.length) {
        state.won = true;
        state.over = true;
        addLog('AURORA BEACON reached. Survey complete — all 7 sites charted.');
        return EVENT_DISCOVERED | EVENT_WIN;
      }
      addLog('Beacon reached too early — chart every site first.');
      site.discovered = false;
      state.discovered -= 1;
      state.credits -= MISSION.dockRewardCredits;
      return EVENT_NONE;
    }
    return EVENT_DISCOVERED;
  }

  function scan(site, dt) {
    if (state.ship.fuel <= 0) return EVENT_NONE;
    site.scanning = true;
    site.scanProgress += dt / SCAN.time;
    state.ship.fuel = Math.max(0, state.ship.fuel - (SHIP.scanCost / SCAN.time) * dt);
    if (site.scanProgress >= 1) {
      site.scanning = false;
      site.scanned = true;
      state.scanned += 1;
      state.credits += MISSION.scanRewardCredits;
      state.lastScan = site;
      addLog(`Scanned ${site.name}: ${site.blurb} (+${MISSION.scanRewardCredits} cr)`);
      if (state.scanned >= SITES.length) state.beaconReady = true;
      return EVENT_SCANNED;
    }
    return EVENT_NONE;
  }

  /**
   * One fixed step. `control` is { thrust, turn, scan } from input; `attract` lets the
   * title screen drift the ship on its own. Returns an event bitmask.
   */
  function step(dt, control, attract) {
    if (state.over) return EVENT_NONE;
    const ship = state.ship;
    let events = EVENT_NONE;
    state.time += dt;

    // Steering: turn, then thrust along the nose. Thrust burns fuel; empty tanks coast.
    ship.angle += control.turn * SHIP.turnRate * dt;
    ship.thrusting = control.thrust && ship.fuel > 0;
    if (ship.thrusting) {
      ship.vx += Math.cos(ship.angle) * SHIP.thrust * dt;
      ship.vy += Math.sin(ship.angle) * SHIP.thrust * dt;
      ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * dt);
    }

    // Every planet pulls: gravity is what makes a straight line a bad plan.
    for (const site of state.sites) {
      if (site.gravity === 0) continue;
      const dx = site.x - ship.x;
      const dy = site.y - ship.y;
      const distSq = dx * dx + dy * dy;
      const dist = Math.sqrt(distSq) || 1;
      const pull = site.gravity / Math.max(distSq, site.radius * site.radius);
      ship.vx += (dx / dist) * pull * dt;
      ship.vy += (dy / dist) * pull * dt;
    }

    // Drag keeps the top speed sane; the ship never leaves the Reach.
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.vx *= 1 - SHIP.drag * dt;
    ship.vy *= 1 - SHIP.drag * dt;
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    ship.x = Math.max(40, Math.min(WORLD.width - 40, ship.x));
    ship.y = Math.max(40, Math.min(WORLD.height - 40, ship.y));

    // Dust drifts; stars only twinkle when drawn.
    for (const mote of dust) {
      mote.x += mote.vx * dt;
      mote.y += mote.vy * dt;
      if (mote.x < 0) mote.x += WORLD.width;
      if (mote.x > WORLD.width) mote.x -= WORLD.width;
      if (mote.y < 0) mote.y += WORLD.height;
      if (mote.y > WORLD.height) mote.y -= WORLD.height;
    }

    // Crashing into a planet at speed wrecks the hull; a gentle touch only nudges.
    for (const site of state.sites) {
      const d = Math.hypot(site.x - ship.x, site.y - ship.y);
      if (d < site.radius + SHIP.radius) {
        const impact = Math.hypot(ship.vx, ship.vy);
        const nx = (ship.x - site.x) / (d || 1);
        const ny = (ship.y - site.y) / (d || 1);
        ship.x = site.x + nx * (site.radius + SHIP.radius);
        ship.y = site.y + ny * (site.radius + SHIP.radius);
        const along = ship.vx * nx + ship.vy * ny;
        if (along < 0) {
          ship.vx -= 1.6 * along * nx;
          ship.vy -= 1.6 * along * ny;
        }
        if (impact > SHIP.crashSpeed) {
          const damage = Math.round((impact - SHIP.crashSpeed) / 6);
          state.ship.hull -= damage;
          addLog(`Hull strike on ${site.name} — ${damage} damage.`);
          if (state.ship.hull <= 0) {
            state.ship.hull = 0;
            state.over = true;
            addLog('Ship wrecked. The Reach keeps its secrets.');
            return EVENT_WRECKED;
          }
        }
      }
    }

    // Docking collects; scanning reveals. Docking wins over scanning.
    const dock = dockTarget();
    if (dock) {
      events |= discover(dock);
      if (events & EVENT_WIN) return events;
    } else if (control.scan) {
      const target = scanTarget();
      if (target) events |= scan(target, dt);
    } else {
      for (const site of state.sites) {
        site.scanning = false;
        site.scanProgress = 0;
      }
    }

    // Out of fuel with no station in reach: the mission ends stranded.
    if (state.ship.fuel <= 0 && Math.hypot(ship.vx, ship.vy) < 4) {
      const home = state.sites[0];
      const dHome = Math.hypot(home.x - ship.x, home.y - ship.y);
      if (dHome > home.radius + DOCK.range) {
        state.over = true;
        addLog('Fuel exhausted, drifting dead. Rescue is three weeks out.');
        return events | EVENT_STRANDED;
      }
    }
    return events;
  }

  reset();
  return { state, stars, dust, reset, step, scanTarget, dockTarget };
}

export { STEP };
