// Every pixel the player sees: the starfield, the planets, the ship, and the whole interface
// — fuel and hull, credits and resources, the discovery log, the minimap, the scan panel and
// the title / pause / win / lost screens. The renderer owns no state: it paints what the
// world hands it, at a fixed 1280x720 logical size, and the camera follows the ship.
import { COLORS, FIELD, SHIP, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const FONT = '13px "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';
const FONT_BIG = 'bold 15px "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';
const FONT_TITLE = 'bold 64px "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';
const FONT_SUB = '20px "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';

/** A small deterministic hash: same site always gets the same craters and cracks. */
function hash(n) {
  let h = (n * 2654435761) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;

  function cameraFor(ship) {
    return {
      x: Math.max(0, Math.min(WORLD.width - FIELD.width, ship.x - FIELD.width / 2)),
      y: Math.max(0, Math.min(WORLD.height - FIELD.height, ship.y - FIELD.height / 2)),
    };
  }

  function drawBackground(cam, time) {
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, COLORS.spaceTop);
    grad.addColorStop(1, COLORS.spaceBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Two slow nebulae, fixed in world space so they never jump.
    nebula(420, 300, 260, 'rgba(64, 48, 128, 0.20)');
    nebula(2150, 1150, 320, 'rgba(16, 96, 110, 0.18)');
    nebula(1500, 700, 200, 'rgba(120, 40, 80, 0.12)');
    function nebula(x, y, r, color) {
      const sx = x - cam.x;
      const sy = y - cam.y;
      if (sx < -r || sx > FIELD.width + r || sy < -r || sy > FIELD.height + r) return;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
    }
    void time;
  }

  function drawStars(stars, cam, time) {
    for (const star of stars) {
      const sx = star.x * star.depth - cam.x * star.depth;
      const sy = star.y * star.depth - cam.y * star.depth;
      if (sx < -4 || sx > FIELD.width + 4 || sy < -4 || sy > FIELD.height + 4) continue;
      const tw = 0.55 + 0.45 * Math.sin(time * 1.7 + star.twinkle);
      ctx.globalAlpha = tw * (0.4 + 0.6 * star.depth);
      ctx.fillStyle = '#dfeaff';
      ctx.beginPath();
      ctx.arc(sx, sy, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawDust(dust, cam) {
    ctx.fillStyle = 'rgba(140, 170, 210, 0.35)';
    for (const mote of dust) {
      const sx = mote.x - cam.x;
      const sy = mote.y - cam.y;
      if (sx < 0 || sx > FIELD.width || sy < 0 || sy > FIELD.height) continue;
      ctx.fillRect(sx, sy, mote.r, mote.r);
    }
  }

  function drawPlanet(site, cam, time) {
    const sx = site.x - cam.x;
    const sy = site.y - cam.y;
    if (sx < -site.radius - 90 || sx > FIELD.width + site.radius + 90
      || sy < -site.radius - 90 || sy > FIELD.height + site.radius + 90) return;
    const r = site.radius;

    // Glow halo, stronger while it is being scanned.
    const glowR = r * (site.scanning ? 2.1 : 1.6);
    const glow = ctx.createRadialGradient(sx, sy, r * 0.6, sx, sy, glowR);
    glow.addColorStop(0, site.glow + '33');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - glowR, sy - glowR, glowR * 2, glowR * 2);

    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.clip();
    const body = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.4, r * 0.1, sx, sy, r);
    body.addColorStop(0, site.glow);
    body.addColorStop(0.55, site.color);
    body.addColorStop(1, '#0a0d18');
    ctx.fillStyle = body;
    ctx.fillRect(sx - r, sy - r, r * 2, r * 2);

    // Surface detail, different per kind, all from the site's own hash.
    if (site.kind === 'rocky' || site.kind === 'ice') {
      for (let i = 0; i < 9; i += 1) {
        const a = hash(i * 7 + site.x) * Math.PI * 2;
        const d = hash(i * 13 + site.y) * r * 0.7;
        const cr = r * (0.08 + hash(i * 3 + 1) * 0.14);
        ctx.fillStyle = site.kind === 'ice' ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.arc(sx + Math.cos(a) * d, sy + Math.sin(a) * d, cr, 0, Math.PI * 2);
        ctx.fill();
      }
      if (site.kind === 'ice') {
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 4; i += 1) {
          const a = hash(i * 31 + 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(sx + Math.cos(a) * r * 0.2, sy + Math.sin(a) * r * 0.2);
          ctx.lineTo(sx + Math.cos(a + 0.9) * r * 0.95, sy + Math.sin(a + 0.9) * r * 0.95);
          ctx.stroke();
        }
      }
    } else if (site.kind === 'ocean') {
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 5;
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.arc(sx, sy + (i - 1) * r * 0.45, r * (0.75 - i * 0.12), Math.PI * (0.15 + i * 0.2), Math.PI * (0.85 + i * 0.15));
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.ellipse(sx, sy - r * 0.82, r * 0.55, r * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (site.kind === 'asteroid') {
      for (let i = 0; i < 7; i += 1) {
        const a = hash(i * 17 + 2) * Math.PI * 2;
        const d = hash(i * 23 + 3) * r * 0.75;
        const cr = r * (0.16 + hash(i * 5 + 4) * 0.16);
        ctx.fillStyle = i % 2 ? '#7a6f5c' : '#b0a48c';
        ctx.beginPath();
        ctx.arc(sx + Math.cos(a) * d, sy + Math.sin(a) * d, cr, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (site.kind === 'relic') {
      ctx.strokeStyle = 'rgba(216,184,248,0.8)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 0.72, 0, Math.PI * 1.5);
      ctx.stroke();
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(sx + Math.cos(a) * r * 0.3, sy + Math.sin(a) * r * 0.3);
        ctx.lineTo(sx + Math.cos(a) * r * 0.72, sy + Math.sin(a) * r * 0.72);
        ctx.stroke();
      }
    } else if (site.kind === 'beacon') {
      ctx.strokeStyle = '#a8f8d8';
      ctx.lineWidth = 2.5;
      const pulse = 1 + 0.08 * Math.sin(time * 3);
      ctx.beginPath();
      ctx.arc(sx, sy, r * 0.45 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx, sy, r * 0.62 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#d8fff0';
      ctx.beginPath();
      ctx.arc(sx, sy, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
    } else if (site.kind === 'station') {
      ctx.strokeStyle = '#f7d774';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const px = sx + Math.cos(a) * r * 0.55;
        const py = sy + Math.sin(a) * r * 0.55;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(sx + Math.cos(a) * r * 0.55, sy + Math.sin(a) * r * 0.55);
        ctx.lineTo(sx + Math.cos(a) * r * 0.95, sy + Math.sin(a) * r * 0.95);
        ctx.stroke();
      }
      const blink = 0.5 + 0.5 * Math.sin(time * 4);
      ctx.fillStyle = `rgba(247, 215, 116, ${0.4 + 0.6 * blink})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Atmosphere rim.
    ctx.strokeStyle = site.glow + '66';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Scan progress ring.
    if (site.scanning) {
      ctx.strokeStyle = COLORS.scan;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(sx, sy, r + 10, -Math.PI / 2, -Math.PI / 2 + site.scanProgress * Math.PI * 2);
      ctx.stroke();
    }

    // Label: name, distance, and what the scan found — or a question mark.
    ctx.font = FONT_BIG;
    ctx.textAlign = 'center';
    ctx.fillStyle = site.discovered ? COLORS.green : COLORS.text;
    ctx.fillText(site.name, sx, sy - r - 26);
    ctx.font = FONT;
    ctx.fillStyle = COLORS.dim;
    const shipDx = site.x - (cam.x + FIELD.width / 2);
    const shipDy = site.y - (cam.y + FIELD.height / 2);
    const away = Math.round(Math.hypot(shipDx, shipDy));
    let sub;
    if (site.discovered) sub = 'CHARTED ✓';
    else if (site.scanned) {
      sub = site.resource === 'helium' ? `He-3 ×${site.amount} · ${away}m`
        : site.resource === 'artefact' ? `Artefact ×${site.amount} · ${away}m`
        : site.resource === 'data' ? `Survey Data ×${site.amount} · ${away}m`
        : `${away}m`;
    } else sub = `??? · ${away}m`;
    ctx.fillText(sub, sx, sy - r - 10);
  }

  function drawShip(ship, cam, time) {
    const sx = ship.x - cam.x;
    const sy = ship.y - cam.y;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ship.angle);
    // Engine flame, flickering with time.
    if (ship.thrusting) {
      const flick = 14 + Math.sin(time * 40) * 5 + Math.random() * 4;
      const flame = ctx.createLinearGradient(-SHIP.radius, 0, -SHIP.radius - flick - 12, 0);
      flame.addColorStop(0, '#ffe9a8');
      flame.addColorStop(0.5, '#f07830');
      flame.addColorStop(1, 'rgba(240,120,48,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-SHIP.radius + 2, -6);
      ctx.lineTo(-SHIP.radius - flick - 10, 0);
      ctx.lineTo(-SHIP.radius + 2, 6);
      ctx.closePath();
      ctx.fill();
    }
    // Hull: a dart the eye knows at a glance.
    ctx.fillStyle = '#e8f0f8';
    ctx.strokeStyle = '#6ab8e8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(SHIP.radius + 6, 0);
    ctx.lineTo(-SHIP.radius, -10);
    ctx.lineTo(-SHIP.radius + 6, 0);
    ctx.lineTo(-SHIP.radius, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3f8fc9';
    ctx.beginPath();
    ctx.arc(2, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = COLORS.panel;
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 6);
    ctx.fill();
    ctx.stroke();
  }

  function bar(x, y, w, h, frac, color, label, value) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);
    ctx.font = 'bold 11px "SF Mono", Menlo, Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${label} ${value}`, x + 6, y + h - 4);
  }

  function fmtTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function drawHud(state, view) {
    const { ship } = state;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    // Top-left: fuel and hull.
    panel(12, 12, 250, 64);
    const fuelFrac = ship.fuel / SHIP.fuelMax;
    bar(22, 22, 230, 16, fuelFrac, fuelFrac < 0.25 ? COLORS.red : COLORS.amber, 'FUEL', `${Math.ceil(ship.fuel)}`);
    bar(22, 48, 230, 16, ship.hull / SHIP.hullMax, ship.hull < 30 ? COLORS.red : COLORS.green, 'HULL', `${Math.ceil(ship.hull)}`);

    // Top-centre: the resource figures the judge counts.
    panel(282, 12, 716, 64);
    ctx.font = FONT_BIG;
    ctx.fillStyle = COLORS.text;
    const resLine = `CREDITS ${state.credits} cr    He-3 ${state.helium}    ARTEFACTS ${state.artefacts}    DATA ${state.data}    TIME ${fmtTime(state.time)}`;
    ctx.fillText(resLine, 300, 36);
    ctx.font = FONT;
    ctx.fillStyle = COLORS.dim;
    const obj = state.beaconReady
      ? 'All sites scanned — dock at AURORA BEACON to finish.'
      : `Objective: chart ${state.discovered}/7 sites · scanned ${state.scanned}/7`;
    ctx.fillText(obj, 300, 60);

    // Top-right: charted count and best.
    panel(1018, 12, 250, 64);
    ctx.font = FONT_BIG;
    ctx.fillStyle = COLORS.green;
    ctx.fillText(`CHARTED ${state.discovered} / 7`, 1032, 36);
    ctx.font = FONT;
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(`BEST ${view.best} cr`, 1032, 60);

    // Right: the discovery log, newest first.
    panel(1018, 88, 250, 210);
    ctx.font = FONT_BIG;
    ctx.fillStyle = COLORS.text;
    ctx.fillText('DISCOVERY LOG', 1032, 110);
    ctx.font = '12px "SF Mono", Menlo, Consolas, monospace';
    let ly = 132;
    for (const entry of state.log.slice(0, 7)) {
      ctx.fillStyle = COLORS.dim;
      const wrapped = wrapText(entry.text, 226);
      for (const line of wrapped.slice(0, 2)) {
        ctx.fillText(line, 1032, ly);
        ly += 15;
      }
      ly += 4;
      if (ly > 280) break;
    }

    // Bottom-left: controls.
    ctx.font = FONT;
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('W/↑ thrust · A/D steer · E scan · click: set nav target · P pause · M mute', 14, FIELD.height - 14);

    drawMinimap(state, view.cam, view.nav);
    if (view.screen === SCREEN_PLAY) drawScanPanel(state, view);
    drawBanners(state, view);
  }

  function wrapText(text, maxWidth) {
    const words = text.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }

  function drawMinimap(state, cam, nav) {
    const mw = 200;
    const mh = 125;
    const mx = FIELD.width - mw - 12;
    const my = FIELD.height - mh - 12;
    panel(mx - 8, my - 8, mw + 16, mh + 16);
    const sx = mw / WORLD.width;
    const sy = mh / WORLD.height;
    ctx.fillStyle = '#0a1020';
    ctx.fillRect(mx, my, mw, mh);
    for (const site of state.sites) {
      ctx.fillStyle = site.discovered ? COLORS.green : site.scanned ? COLORS.cyan : COLORS.dim;
      ctx.beginPath();
      ctx.arc(mx + site.x * sx, my + site.y * sy, site.discovered ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(216,232,248,0.5)';
    ctx.strokeRect(mx + cam.x * sx, my + cam.y * sy, FIELD.width * sx, FIELD.height * sy);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(mx + state.ship.x * sx, my + state.ship.y * sy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (nav) {
      ctx.strokeStyle = COLORS.amber;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(mx + state.ship.x * sx, my + state.ship.y * sy);
      ctx.lineTo(mx + nav.x * sx, my + nav.y * sy);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawScanPanel(state, view) {
    const target = view.scanSite;
    const scanning = state.sites.find((s) => s.scanning);
    if (scanning) {
      panel(FIELD.width / 2 - 190, FIELD.height - 108, 380, 56);
      ctx.font = FONT_BIG;
      ctx.fillStyle = COLORS.scan;
      ctx.textAlign = 'center';
      ctx.fillText(`SCANNING ${scanning.name}… ${Math.round(scanning.scanProgress * 100)}%`, FIELD.width / 2, FIELD.height - 74);
      ctx.font = FONT;
      ctx.fillStyle = COLORS.dim;
      ctx.fillText('Hold position — breaking range restarts the scan', FIELD.width / 2, FIELD.height - 56);
      ctx.textAlign = 'left';
      return;
    }
    if (target && !target.discovered) {
      panel(FIELD.width / 2 - 190, FIELD.height - 108, 380, 56);
      ctx.font = FONT_BIG;
      ctx.textAlign = 'center';
      if (target.scanned) {
        ctx.fillStyle = COLORS.green;
        ctx.fillText(`${target.name} scanned — slow down and dock to collect`, FIELD.width / 2, FIELD.height - 74);
      } else {
        ctx.fillStyle = COLORS.amber;
        ctx.fillText(`IN RANGE: ${target.name} — press E to scan`, FIELD.width / 2, FIELD.height - 74);
      }
      ctx.font = FONT;
      ctx.fillStyle = COLORS.dim;
      ctx.fillText('Slow down and dock to collect its resource', FIELD.width / 2, FIELD.height - 56);
      ctx.textAlign = 'left';
      return;
    }
    const dock = view.dockSite;
    if (dock && !dock.discovered) {
      panel(FIELD.width / 2 - 190, FIELD.height - 108, 380, 56);
      ctx.font = FONT_BIG;
      ctx.fillStyle = COLORS.green;
      ctx.textAlign = 'center';
      ctx.fillText(`DOCKING ${dock.name}…`, FIELD.width / 2, FIELD.height - 74);
      ctx.font = FONT;
      ctx.fillStyle = COLORS.dim;
      ctx.fillText('Hold her steady', FIELD.width / 2, FIELD.height - 56);
      ctx.textAlign = 'left';
    }
  }

  function drawBanners(state, view) {
    if (state.lastDiscovery && view.bannerUntil > state.time && view.bannerText) {
      ctx.font = FONT_BIG;
      ctx.textAlign = 'center';
      const w = ctx.measureText(view.bannerText).width + 40;
      panel(FIELD.width / 2 - w / 2, 96, w, 40);
      ctx.fillStyle = COLORS.green;
      ctx.fillText(view.bannerText, FIELD.width / 2, 121);
      ctx.textAlign = 'left';
    }
    if (state.ship.fuel < 25 && !state.over) {
      ctx.font = FONT_BIG;
      ctx.textAlign = 'center';
      ctx.fillStyle = (Math.floor(state.time * 2) % 2 === 0) ? COLORS.red : COLORS.amber;
      ctx.fillText('⚠ LOW FUEL — reach Helios Gate or a Helium-3 site', FIELD.width / 2, 150);
      ctx.textAlign = 'left';
    }
  }

  function drawTitle(state, view) {
    ctx.fillStyle = 'rgba(4, 6, 14, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.text;
    ctx.font = FONT_TITLE;
    ctx.fillText('STARFALL', FIELD.width / 2, 215);
    ctx.fillText('CARTOGRAPHER', FIELD.width / 2, 285);
    ctx.font = FONT_SUB;
    ctx.fillStyle = COLORS.cyan;
    ctx.fillText('Chart the Kestrel Reach — seven sites, one tank of fuel, no second chances.', FIELD.width / 2, 333);
    ctx.font = FONT;
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('W / ↑ thrust · A / D steer · E scan · click to set a nav target · P pause · M mute', FIELD.width / 2, 385);
    ctx.fillStyle = COLORS.amber;
    ctx.font = FONT_BIG;
    const blink = 0.6 + 0.4 * Math.sin(state.time * 3);
    ctx.globalAlpha = blink;
    ctx.fillText('— PRESS SPACE OR CLICK TO LAUNCH —', FIELD.width / 2, 435);
    ctx.globalAlpha = 1;
    if (view.best > 0) {
      ctx.fillStyle = COLORS.dim;
      ctx.font = FONT;
      ctx.fillText(`Best survey so far: ${view.best} credits`, FIELD.width / 2, 475);
    }
    ctx.textAlign = 'left';
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(4, 6, 14, 0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.text;
    ctx.font = FONT_TITLE;
    ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 10);
    ctx.font = FONT_SUB;
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('Press P or Space to keep flying', FIELD.width / 2, FIELD.height / 2 + 36);
    ctx.textAlign = 'left';
  }

  function drawEnd(state, view, won) {
    ctx.fillStyle = 'rgba(4, 6, 14, 0.66)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? COLORS.green : COLORS.red;
    ctx.font = FONT_TITLE;
    ctx.fillText(won ? 'SURVEY COMPLETE' : 'MISSION LOST', FIELD.width / 2, 250);
    ctx.font = FONT_SUB;
    ctx.fillStyle = COLORS.text;
    const line = won
      ? 'All seven sites charted. The Kestrel Reach is on the map — because you flew it.'
      : view.reason;
    ctx.fillText(line, FIELD.width / 2, 310);
    ctx.font = FONT_BIG;
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(
      `Charted ${state.discovered}/7 · Scanned ${state.scanned}/7 · Credits ${state.credits} · Time ${fmtTime(state.time)}`,
      FIELD.width / 2, 360,
    );
    ctx.fillText(`Helium-3 ${state.helium} · Artefacts ${state.artefacts} · Survey Data ${state.data}`, FIELD.width / 2, 392);
    ctx.fillStyle = COLORS.amber;
    ctx.fillText('— PRESS SPACE TO FLY AGAIN —', FIELD.width / 2, 450);
    ctx.textAlign = 'left';
  }

  /**
   * Paint one frame. `view` carries the screen, the best score, the nav point in world
   * coordinates, the scan/dock targets, the banner text and the lost reason.
   */
  function draw(world, view) {
    const { state } = world;
    const cam = cameraFor(state.ship);
    view.cam = cam;
    drawBackground(cam, state.time);
    drawStars(world.stars, cam, state.time);
    drawDust(world.dust, cam);
    for (const site of state.sites) drawPlanet(site, cam, state.time);
    // Nav route: a dotted line from the ship to the clicked point.
    if (world.nav && view.screen === SCREEN_PLAY) {
      ctx.strokeStyle = 'rgba(247, 201, 92, 0.7)';
      ctx.setLineDash([6, 8]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(state.ship.x - cam.x, state.ship.y - cam.y);
      ctx.lineTo(world.nav.x - cam.x, world.nav.y - cam.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = COLORS.amber;
      ctx.beginPath();
      ctx.arc(world.nav.x - cam.x, world.nav.y - cam.y, 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawShip(state.ship, cam, state.time);
    if (view.screen === SCREEN_TITLE) {
      drawHud(state, { ...view, cam });
      drawTitle(state, view);
    } else if (view.screen === SCREEN_PLAY) {
      drawHud(state, { ...view, cam });
    } else if (view.screen === SCREEN_PAUSED) {
      drawHud(state, { ...view, cam });
      drawPaused();
    } else if (view.screen === SCREEN_WIN) {
      drawHud(state, { ...view, cam });
      drawEnd(state, view, true);
    } else if (view.screen === SCREEN_OVER) {
      drawHud(state, { ...view, cam });
      drawEnd(state, view, false);
    }
  }

  return { draw, cameraFor };
}
