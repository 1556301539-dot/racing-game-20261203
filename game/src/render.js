// Everything the eye sees: the night city, the neon-edged circuit, the cars, the HUD and
// the title / countdown / paused / finish screens. The playfield is a fixed 1280x720 logical
// area scaled to the window. All motion on the title screen comes from the world's elapsed
// clock, so a staged screenshot is the same frame every time.
import { CAR, FIELD, FONT, LAPS, NITRO_PADS, PALETTE } from './config.js';
import { TRACK, cityBlocks, sampleAt, startLine, traceRoadPath } from './track.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '0:00.00';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
}

function ordinal(rank) {
  return rank === 1 ? '1st' : rank === 2 ? '2nd' : rank === 3 ? '3rd' : `${rank}th`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const bg = document.createElement('canvas');
  bg.width = FIELD.width;
  bg.height = FIELD.height;
  buildBackground(bg.getContext('2d'));

  function buildBackground(b) {
    b.fillStyle = PALETTE.backdrop;
    b.fillRect(0, 0, FIELD.width, FIELD.height);
    // Faint street grid under everything.
    b.strokeStyle = 'rgba(34, 48, 80, 0.5)';
    b.lineWidth = 1;
    for (let x = 40; x < FIELD.width; x += 80) {
      b.beginPath();
      b.moveTo(x, 0);
      b.lineTo(x, FIELD.height);
      b.stroke();
    }
    for (let y = 40; y < FIELD.height; y += 80) {
      b.beginPath();
      b.moveTo(0, y);
      b.lineTo(FIELD.width, y);
      b.stroke();
    }
    // City blocks, kept clear of the road by the track module.
    const blocks = cityBlocks(createRandom(20261203));
    for (const block of blocks) {
      b.fillStyle = PALETTE.cityBlock;
      b.fillRect(block.x, block.y, block.w, block.h);
      b.strokeStyle = 'rgba(61, 90, 140, 0.35)';
      b.strokeRect(block.x + 0.5, block.y + 0.5, block.w, block.h);
      b.fillStyle = PALETTE.cityWindow;
      const cols = Math.max(1, Math.floor(block.w / 14));
      const rows = Math.max(1, Math.floor(block.h / 14));
      for (let i = 0; i < cols; i += 1) {
        for (let j = 0; j < rows; j += 1) {
          if ((i * 7 + j * 13 + Math.floor(block.lit * 100)) % 5 === 0) {
            b.fillRect(block.x + 5 + i * 14, block.y + 5 + j * 14, 5, 4);
          }
        }
      }
    }
    // Grandstand along the start straight, on the infield side.
    b.fillStyle = '#101828';
    b.fillRect(430, 470, 320, 46);
    b.fillStyle = '#182238';
    b.fillRect(430, 470, 320, 10);
    for (let i = 0; i < 40; i += 1) {
      b.fillStyle = ['#22d3ee', '#ff2d78', '#ffd166', '#f2f5fa'][(i * 7) % 4];
      b.fillRect(438 + i * 8, 486 + (i % 3) * 7, 4, 4);
    }
    // Floodlights at four corners: a pole and a pool of light.
    for (const f of [0.08, 0.33, 0.58, 0.83]) {
      const s = sampleAt(f * TRACK.length);
      const px = s.x + s.nx * (TRACK.halfWidth + 52);
      const py = s.y + s.ny * (TRACK.halfWidth + 52);
      const glow = b.createRadialGradient(px, py, 4, px, py, 120);
      glow.addColorStop(0, 'rgba(255, 209, 102, 0.20)');
      glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
      b.fillStyle = glow;
      b.beginPath();
      b.arc(px, py, 120, 0, Math.PI * 2);
      b.fill();
      b.fillStyle = '#39415a';
      b.fillRect(px - 2, py - 2, 4, 4);
    }
  }

  function drawOffsetEdge(offset, color, width) {
    ctx.beginPath();
    const s = TRACK.samples;
    for (let i = 0; i < s.length; i += 1) {
      const x = s[i].x + s[i].nx * offset;
      const y = s[i].y + s[i].ny * offset;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function drawTrack(elapsed) {
    // Asphalt.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    traceRoadPath(ctx);
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK.halfWidth * 2;
    ctx.stroke();
    // Subtle darker inner band for depth.
    traceRoadPath(ctx);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.lineWidth = TRACK.halfWidth * 2 - 26;
    ctx.stroke();
    // Neon edges: cyan outside, magenta inside.
    drawOffsetEdge(TRACK.halfWidth - 2, PALETTE.neonCyan, 3);
    drawOffsetEdge(-TRACK.halfWidth + 2, PALETTE.neonMagenta, 3);
    // Centre dashes.
    traceRoadPath(ctx);
    ctx.setLineDash([26, 34]);
    ctx.strokeStyle = PALETTE.centreDash;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    // Red/white curbs around the start straight.
    const n = TRACK.count;
    for (let k = -70; k <= 70; k += 8) {
      const i = (k + n) % n;
      const s = TRACK.samples[i];
      const red = Math.floor(k / 8) % 2 === 0;
      ctx.fillStyle = red ? PALETTE.curbRed : PALETTE.curbWhite;
      for (const side of [-1, 1]) {
        const x = s.x + s.nx * side * (TRACK.halfWidth - 8);
        const y = s.y + s.ny * side * (TRACK.halfWidth - 8);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(s.angle);
        ctx.fillRect(-7, -5, 14, 10);
        ctx.restore();
      }
    }
    // The checkered start/finish line.
    const line = startLine();
    const cell = 9;
    const rows = 2;
    const cols = Math.floor((TRACK.halfWidth * 2) / cell);
    ctx.save();
    ctx.translate(line.x, line.y);
    ctx.rotate(line.angle);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f2f5fa' : '#11141b';
        ctx.fillRect(-TRACK.halfWidth + c * cell, -cell + r * cell, cell, cell);
      }
    }
    ctx.restore();
    // Nitro pads: glowing chevrons on the road, pulsing with the clock.
    const pulse = 0.65 + 0.35 * Math.sin(elapsed * 5);
    for (const f of NITRO_PADS) {
      const s = sampleAt(f * TRACK.length);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.globalAlpha = pulse;
      ctx.fillStyle = PALETTE.neonGreen;
      ctx.beginPath();
      ctx.moveTo(-16, -22);
      ctx.lineTo(0, -6);
      ctx.lineTo(-16, 10);
      ctx.lineTo(-16, -22);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(2, -22);
      ctx.lineTo(18, -6);
      ctx.lineTo(2, 10);
      ctx.lineTo(2, -22);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawCar(car, isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(3, 5, CAR.length / 2 + 2, CAR.width / 2 + 2, car.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);
    // Nitro flame behind the car.
    if (car.boosting) {
      ctx.fillStyle = '#ff9d00';
      ctx.beginPath();
      ctx.moveTo(-CAR.length / 2, -7);
      ctx.lineTo(-CAR.length / 2 - 22, -3);
      ctx.lineTo(-CAR.length / 2, 0);
      ctx.lineTo(-CAR.length / 2 - 22, 3);
      ctx.lineTo(-CAR.length / 2, 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe66d';
      ctx.beginPath();
      ctx.moveTo(-CAR.length / 2, -4);
      ctx.lineTo(-CAR.length / 2 - 14, 0);
      ctx.lineTo(-CAR.length / 2, 4);
      ctx.closePath();
      ctx.fill();
    }
    // Body.
    ctx.fillStyle = car.color;
    roundRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 6);
    ctx.fill();
    if (isPlayer) {
      ctx.strokeStyle = PALETTE.neonCyan;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    // Nose stripe, windshield, roof and spoiler.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(CAR.length / 2 - 8, -CAR.width / 2 + 2, 5, CAR.width - 4);
    ctx.fillStyle = '#0d1526';
    roundRect(ctx, 2, -CAR.width / 2 + 3, 12, CAR.width - 6, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(13, 21, 38, 0.85)';
    roundRect(ctx, -6, -CAR.width / 2 + 4, 10, CAR.width - 8, 3);
    ctx.fill();
    ctx.fillStyle = car.color;
    ctx.fillRect(-CAR.length / 2 - 2, -CAR.width / 2, 4, CAR.width);
    // Number on the roof.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.number), -1, 0);
    // Headlights.
    ctx.fillStyle = '#fff6c9';
    ctx.beginPath();
    ctx.arc(CAR.length / 2 - 1, -6, 2.4, 0, Math.PI * 2);
    ctx.arc(CAR.length / 2 - 1, 6, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Player marker: a tag above the car so the eye finds it at once.
    if (isPlayer) {
      ctx.save();
      ctx.translate(car.x, car.y - 30);
      ctx.fillStyle = PALETTE.neonCyan;
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(-6, -2);
      ctx.lineTo(6, -2);
      ctx.closePath();
      ctx.fill();
      ctx.font = 'bold 11px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('YOU', 0, -4);
      ctx.restore();
    }
  }

  function drawMinimap(cars) {
    const x0 = 16;
    const y0 = FIELD.height - 128;
    const w = 208;
    const h = 112;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x0, y0, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Fit the whole circuit into the box.
    const minX = 120;
    const maxX = 1200;
    const minY = 70;
    const maxY = 650;
    const sx = (w - 24) / (maxX - minX);
    const sy = (h - 24) / (maxY - minY);
    const scale = Math.min(sx, sy);
    const ox = x0 + 12 + ((w - 24) - (maxX - minX) * scale) / 2;
    const oy = y0 + 12 + ((h - 24) - (maxY - minY) * scale) / 2;
    const px = (x) => ox + (x - minX) * scale;
    const py = (y) => oy + (y - minY) * scale;
    ctx.beginPath();
    const s = TRACK.samples;
    for (let i = 0; i < s.length; i += 6) {
      if (i === 0) ctx.moveTo(px(s[i].x), py(s[i].y));
      else ctx.lineTo(px(s[i].x), py(s[i].y));
    }
    ctx.closePath();
    ctx.strokeStyle = '#5b6b8c';
    ctx.lineWidth = 5;
    ctx.stroke();
    for (const car of cars) {
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(px(car.x), py(car.y), car.isPlayer ? 5 : 3.4, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawHud(state) {
    const player = state.cars[state.cars.length - 1];
    const speedKmh = Math.round(Math.abs(player.speed) * 0.55);
    ctx.textBaseline = 'alphabetic';
    // Top left: position, lap, score.
    panel(16, 14, 250, 96);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.neonYellow;
    ctx.font = 'bold 40px ' + FONT;
    ctx.fillText(ordinal(player.rank), 32, 54);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 17px ' + FONT;
    ctx.fillText(`/ ${state.cars.length}`, 108, 52);
    ctx.fillStyle = PALETTE.neonCyan;
    ctx.font = 'bold 19px ' + FONT;
    ctx.fillText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 32, 82);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = 'bold 15px ' + FONT;
    ctx.fillText(`SCORE ${state.score}`, 148, 82);
    // Top centre: race time and best lap.
    panel(500, 14, 280, 64);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 30px ' + FONT;
    ctx.fillText(formatTime(state.raceTime), 640, 44);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = 'bold 14px ' + FONT;
    ctx.fillText(`BEST LAP  ${state.bestLap ? formatTime(state.bestLap) : '—'}`, 640, 66);
    // Top right: speed and nitro.
    panel(1014, 14, 250, 96);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 44px ' + FONT;
    ctx.fillText(String(speedKmh), 1188, 58);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = 'bold 15px ' + FONT;
    ctx.fillText('km/h', 1246, 56);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = 'bold 12px ' + FONT;
    ctx.fillText('NITRO  [SPACE]', 1030, 82);
    ctx.fillStyle = '#182238';
    roundRect(ctx, 1030, 88, 120, 10, 5);
    ctx.fill();
    ctx.fillStyle = player.nitro > 25 ? PALETTE.neonGreen : PALETTE.neonYellow;
    if (player.nitro > 0) {
      roundRect(ctx, 1030, 88, Math.max(10, 120 * (player.nitro / 100)), 10, 5);
      ctx.fill();
    }
    if (player.boosting) {
      ctx.fillStyle = PALETTE.neonGreen;
      ctx.font = 'bold 13px ' + FONT;
      ctx.fillText('BOOST!', 1160, 98);
    }
    drawMinimap(state.cars);
    // Bottom right: hints.
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(147, 161, 189, 0.9)';
    ctx.font = '13px ' + FONT;
    ctx.fillText('ARROWS / WASD drive · hold mouse to steer · SPACE nitro · P pause · M mute', 1264, 706);
  }

  function drawCountdown(state) {
    if (state.phase !== 'countdown') return;
    const t = state.countdown;
    const label = t > 2.6 ? '3' : t > 1.6 ? '2' : t > 0.6 ? '1' : 'GO!';
    ctx.textAlign = 'center';
    ctx.fillStyle = label === 'GO!' ? PALETTE.neonGreen : PALETTE.neonYellow;
    ctx.font = 'bold 120px ' + FONT;
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 40;
    ctx.fillText(label, 640, 400);
    ctx.shadowBlur = 0;
    // Three lights above the number.
    for (let i = 0; i < 3; i += 1) {
      const lit = t <= 3.6 - i * 1.0 && t > 0.6;
      ctx.fillStyle = lit ? '#ff3b4e' : '#2a3040';
      ctx.beginPath();
      ctx.arc(580 + i * 60, 250, 20, 0, Math.PI * 2);
      ctx.fill();
      if (lit) {
        ctx.strokeStyle = '#ff3b4e';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(7, 11, 22, 0.62)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.neonCyan;
    ctx.font = 'bold 22px ' + FONT;
    ctx.fillText('N E O N   G R A N D   P R I X', 640, 168);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 84px ' + FONT;
    ctx.shadowColor = PALETTE.neonMagenta;
    ctx.shadowBlur = 34;
    ctx.fillText('NEON VELOCITY', 640, 258);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.neonYellow;
    ctx.font = 'bold 26px ' + FONT;
    ctx.fillText('霓虹极速 · 3 LAPS · 8 RACERS · NITRO PADS', 640, 300);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '20px ' + FONT;
    ctx.fillText('Outrun seven rivals on the night circuit. First across the line after 3 laps wins.', 640, 344);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '18px ' + FONT;
    ctx.fillText('ARROWS / WASD — drive      SPACE — nitro      Hold mouse — steer to pointer', 640, 384);
    ctx.fillText('Green pads refill nitro · Off the road you bog down · P pause · M mute', 640, 412);
    if (best > 0) {
      ctx.fillStyle = PALETTE.neonYellow;
      ctx.font = 'bold 20px ' + FONT;
      ctx.fillText(`BEST SCORE  ${best}`, 640, 452);
    }
    // Start prompt, pulsing with the clock.
    const pulse = 0.65 + 0.35 * Math.sin(state.elapsed * 4);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = PALETTE.neonGreen;
    ctx.font = 'bold 30px ' + FONT;
    ctx.fillText('PRESS SPACE OR CLICK TO START', 640, 516);
    ctx.globalAlpha = 1;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '15px ' + FONT;
    ctx.fillText('A complete race: grid, laps, positions, nitro and a finish line that counts.', 640, 560);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(7, 11, 22, 0.66)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 64px ' + FONT;
    ctx.fillText('PAUSED', 640, 360);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '20px ' + FONT;
    ctx.fillText('Press P or Space to keep racing', 640, 404);
  }

  function drawFinish(state, best) {
    const player = state.cars[state.cars.length - 1];
    ctx.fillStyle = 'rgba(7, 11, 22, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = player.rank === 1 ? PALETTE.neonYellow : PALETTE.text;
    ctx.font = 'bold 58px ' + FONT;
    ctx.shadowColor = PALETTE.neonMagenta;
    ctx.shadowBlur = 26;
    ctx.fillText(player.rank === 1 ? 'YOU WIN!' : 'RACE COMPLETE', 640, 116);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.neonCyan;
    ctx.font = 'bold 26px ' + FONT;
    ctx.fillText(`YOU FINISHED ${ordinal(player.rank)} OF ${state.cars.length}  ·  SCORE ${state.score}`, 640, 156);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '19px ' + FONT;
    ctx.fillText(`TOTAL TIME  ${formatTime(player.finishTime)}    BEST LAP  ${formatTime(player.bestLap)}    BEST SCORE  ${best}`, 640, 188);
    // Standings.
    const ordered = [...state.cars].sort((a, b) => a.rank - b.rank);
    const x0 = 400;
    const y0 = 218;
    const rowH = 36;
    panel(x0 - 16, y0 - 30, 512, ordered.length * rowH + 52);
    ctx.textAlign = 'left';
    ctx.font = 'bold 19px ' + FONT;
    for (let i = 0; i < ordered.length; i += 1) {
      const car = ordered[i];
      const y = y0 + i * rowH;
      if (car.isPlayer) {
        ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
        roundRect(ctx, x0 - 8, y - 24, 496, 32, 6);
        ctx.fill();
      }
      ctx.fillStyle = car.color;
      ctx.fillRect(x0, y - 16, 14, 14);
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(`${ordinal(car.rank)}`, x0 + 26, y);
      ctx.fillText(car.isPlayer ? 'YOU (ACE)' : car.name, x0 + 92, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = car.finished ? PALETTE.text : PALETTE.muted;
      ctx.fillText(car.finished ? formatTime(car.finishTime) : 'DNF', x0 + 480, y);
      ctx.textAlign = 'left';
    }
    const pulse = 0.65 + 0.35 * Math.sin(state.elapsed * 4);
    ctx.globalAlpha = pulse;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.neonGreen;
    ctx.font = 'bold 26px ' + FONT;
    ctx.fillText('PRESS R OR CLICK TO RACE AGAIN', 640, y0 + ordered.length * rowH + 46);
    ctx.globalAlpha = 1;
  }

  let lastWidth = 0;
  let lastHeight = 0;

  function resize() {
    if (window.innerWidth === lastWidth && window.innerHeight === lastHeight && canvas.width > 0) return;
    lastWidth = window.innerWidth;
    lastHeight = window.innerHeight;
    const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    canvas.width = Math.round(FIELD.width * scale * window.devicePixelRatio);
    canvas.height = Math.round(FIELD.height * scale * window.devicePixelRatio);
    canvas.style.width = `${Math.round(FIELD.width * scale)}px`;
    canvas.style.height = `${Math.round(FIELD.height * scale)}px`;
    ctx.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0);
  }

  function draw(state, screen, best) {
    resize();
    ctx.clearRect(0, 0, FIELD.width, FIELD.height);
    ctx.drawImage(bg, 0, 0);
    drawTrack(state.elapsed);
    // Skid marks, fading with age.
    for (const mark of state.skidMarks) {
      ctx.fillStyle = `rgba(8, 10, 16, ${0.55 * mark.life})`;
      ctx.fillRect(mark.x - 3, mark.y - 2, 6, 4);
    }
    // Particles: dust puffs and collision sparks.
    for (const p of state.particles) {
      const a = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.dust ? `rgba(160, 150, 130, ${0.5 * a})` : `rgba(255, 209, 102, ${a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (p.dust ? (1.6 - a * 0.6) : 1), 0, Math.PI * 2);
      ctx.fill();
    }
    const ordered = [...state.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const car of ordered) drawCar(car, car.isPlayer);
    if (screen === SCREEN_TITLE) {
      drawHud(state);
      drawTitle(state, best);
    } else if (screen === SCREEN_OVER) {
      drawHud(state);
      drawFinish(state, best);
    } else if (screen === SCREEN_PAUSED) {
      drawHud(state);
      drawPaused();
    } else {
      drawHud(state);
      drawCountdown(state);
      if (state.goFlash > 0) {
        ctx.textAlign = 'center';
        ctx.globalAlpha = Math.min(1, state.goFlash);
        ctx.fillStyle = PALETTE.neonGreen;
        ctx.font = 'bold 120px ' + FONT;
        ctx.fillText('GO!', 640, 400);
        ctx.globalAlpha = 1;
      }
    }
  }

  return { draw, resize };
}
