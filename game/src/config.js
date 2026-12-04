// Starfall Cartographer — every tuning number, colour and site definition in one place.
// The playfield is a fixed 1280x720 logical screen; the renderer scales it to the window.
// The world itself is 2560x1600 and the camera follows the ship, so no rule below depends
// on the size of the browser window.
export const FIELD = { width: 1280, height: 720 };
export const WORLD = { width: 2560, height: 1600 };

/** Fixed simulation step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** Ship handling: thrust power, turn rate, drag, and what each action costs. */
export const SHIP = {
  radius: 14,
  thrust: 260,
  turnRate: 3.4,
  drag: 0.12,
  maxSpeed: 420,
  fuelMax: 100,
  fuelBurn: 3.2,
  scanCost: 2,
  hullMax: 100,
  crashSpeed: 170,
};

/** Scan and docking ranges, in world units. */
export const SCAN = { range: 260, time: 1.6, arc: 0.9 };
export const DOCK = { range: 64, approachSpeed: 90 };

/** Mission clock: fuel is the budget, time is the score pressure. */
export const MISSION = {
  startFuel: 100,
  startCredits: 0,
  scanRewardCredits: 40,
  dockRewardCredits: 120,
  heliumFuel: 30,
};

/**
 * The seven sites of the Kestrel Reach. Each one is a place worth reaching: a name, a
 * position, a radius, a kind, the resource it hides, and the gravity it pulls with.
 * The first is the home station (refuel); the last is the Beacon that ends the mission.
 */
export const SITES = [
  { id: 'helios-gate', name: 'HELIOS GATE', kind: 'station', x: 320, y: 800, radius: 46,
    color: '#e8b64c', glow: '#f7d774', resource: 'none', amount: 0, gravity: 0,
    blurb: 'Home station. Dock here to refuel and repair.' },
  { id: 'vesk-3', name: 'VESK-3', kind: 'rocky', x: 820, y: 420, radius: 58,
    color: '#c96f3f', glow: '#e89a6a', resource: 'helium', amount: 3, gravity: 9000,
    blurb: 'A rust-red rock world. Helium-3 vents crack its night side.' },
  { id: 'thalea', name: 'THALEA', kind: 'ocean', x: 1280, y: 240, radius: 72,
    color: '#3f8fc9', glow: '#6ab8e8', resource: 'data', amount: 2, gravity: 14000,
    blurb: 'A blue ocean world. Ancient survey beacons ping from its depths.' },
  { id: 'korvus-belt', name: 'KORVUS BELT', kind: 'asteroid', x: 1980, y: 480, radius: 84,
    color: '#9a8f7a', glow: '#c9bda6', resource: 'artefact', amount: 1, gravity: 5000,
    blurb: 'A shattered planetoid field. Something built hides in the rocks.' },
  { id: 'ilyra', name: 'ILYRA', kind: 'ice', x: 2240, y: 1080, radius: 62,
    color: '#a8d8e8', glow: '#d8f0f8', resource: 'helium', amount: 3, gravity: 11000,
    blurb: 'An ice giant moon. Helium-3 frosts its ridges white.' },
  { id: 'shattered-relic', name: 'THE SHATTERED RELIC', kind: 'relic', x: 1420, y: 1240, radius: 70,
    color: '#b48ce8', glow: '#d8b8f8', resource: 'artefact', amount: 2, gravity: 8000,
    blurb: 'A derelict ring station, split open. Its vaults still answer a scan.' },
  { id: 'aurora-beacon', name: 'AURORA BEACON', kind: 'beacon', x: 620, y: 1380, radius: 54,
    color: '#7ae8b8', glow: '#a8f8d8', resource: 'data', amount: 2, gravity: 6000,
    blurb: 'The far beacon. Chart every site, then dock here to finish the survey.' },
];

/** Colours for the interface: deep space, panel glass, amber warnings, green ok. */
export const COLORS = {
  spaceTop: '#05070f',
  spaceBottom: '#0b1024',
  panel: 'rgba(8, 14, 32, 0.78)',
  panelEdge: 'rgba(122, 184, 232, 0.35)',
  text: '#d8e8f8',
  dim: '#8aa8c8',
  amber: '#f7c95c',
  green: '#7ae8b8',
  red: '#f07878',
  cyan: '#6ab8e8',
  scan: '#7ae8ff',
};

export const BEST_KEY = 'starfall-cartographer-best';
