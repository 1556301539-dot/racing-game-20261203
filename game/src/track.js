// The circuit: a closed Catmull-Rom spline through fourteen control points, sampled densely
// so the road, the cars' progress and the minimap all share one spine. The start/finish line
// sits on the bottom straight, sample 0, and the cars run clockwise from it.
//
// Control points are in travel order: bottom straight, right sweeper, top kink, left S-curves
// and a bottom-left hairpin back to the line.
import { FIELD, ROAD_HALF } from './config.js';

export const CONTROL_POINTS = [
  [300, 600], [620, 612], [940, 592], [1130, 510],
  [1180, 350], [1090, 190], [930, 130], [730, 155],
  [610, 92], [470, 160], [300, 130], [190, 220],
  [140, 370], [180, 510], [240, 580],
];

/** Samples per spline segment: dense enough that the road looks smooth and progress is fine. */
const PER_SEGMENT = 48;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const points = CONTROL_POINTS;
  const count = points.length;
  const raw = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    for (let k = 0; k < PER_SEGMENT; k += 1) raw.push(catmullRom(p0, p1, p2, p3, k / PER_SEGMENT));
  }
  // Cumulative length, heading and normal per sample, so progress is measured in pixels.
  const samples = [];
  let total = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const prev = raw[(i - 1 + raw.length) % raw.length];
    const next = raw[(i + 1) % raw.length];
    if (i > 0) total += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]);
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    samples.push({ x: raw[i][0], y: raw[i][1], angle: Math.atan2(dy, dx), nx: -dy / len, ny: dx / len, dist: total });
  }
  total += Math.hypot(raw[0][0] - raw[raw.length - 1][0], raw[0][1] - raw[raw.length - 1][1]);
  return { samples, total };
}

const built = buildSamples();

// Corner speeds, precomputed per sample: how fast the road's own bend lets a car go. The
// turn over the next 8 samples (~30 px) gives the bend's local radius; the fastest a car can
// hold that radius at a safe turn rate is the corner speed, clamped to a hairpin floor and
// the straight-line top speed. The AI reads the slowest of these over the road ahead.
const SPACING = built.total / built.samples.length;
for (let i = 0; i < built.samples.length; i += 1) {
  const n = built.samples.length;
  let turn = built.samples[(i + 8) % n].angle - built.samples[i].angle;
  while (turn > Math.PI) turn -= Math.PI * 2;
  while (turn < -Math.PI) turn += Math.PI * 2;
  const radius = (8 * SPACING) / Math.max(Math.abs(turn), 0.06);
  built.samples[i].cornerSpeed = Math.min(470, Math.max(210, 2.8 * radius));
}

export const TRACK = {
  samples: built.samples,
  length: built.total,
  count: built.samples.length,
  halfWidth: ROAD_HALF,
  /** Checkpoints at quarter, half and three-quarter lap: a lap only counts past all three. */
  checkpoints: [0.25, 0.5, 0.75].map((f) => Math.floor(f * built.samples.length)),
  /** Nitro pad positions, as fractions of one lap. */
  pads: [],
};

/** The sample `distance` pixels along the lap from the start line (wraps around). */
export function sampleAt(distance) {
  const n = TRACK.count;
  const d = ((distance % TRACK.length) + TRACK.length) % TRACK.length;
  const step = TRACK.length / n;
  const index = Math.floor(d / step) % n;
  return TRACK.samples[index];
}

/**
 * The nearest sample to (x, y). `hint` is the car's last index: the search starts there and
 * widens, which keeps it cheap and stops the lookup jumping across the track on hairpins.
 */
export function nearestSample(x, y, hint) {
  const n = TRACK.count;
  const samples = TRACK.samples;
  let bestIndex = hint >= 0 ? hint : 0;
  let bestDist = Infinity;
  const span = 90;
  const start = hint >= 0 ? -span : 0;
  const end = hint >= 0 ? span : n - 1;
  for (let off = start; off <= end; off += 1) {
    const i = hint >= 0 ? (hint + off + n * 2) % n : off;
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      bestIndex = i;
    }
  }
  // The car moved further than the window: keep tracking from the hint instead of jumping
  // across the track — a full scan can snap to the wrong straight where the road passes near
  // itself, which corrupts laps and sends the AI the wrong way. A hint of -1 (first placement)
  // scans the whole lap, above.
  return { index: bestIndex, dist: Math.sqrt(bestDist) };
}

/** Signed progress change between two sample indices, in samples (handles the wrap). */
export function indexDelta(from, to) {
  const n = TRACK.count;
  let d = to - from;
  if (d > n / 2) d -= n;
  if (d < -n / 2) d += n;
  return d;
}

/** The road as a canvas path, through every sample, for stroking and filling. */
export function traceRoadPath(ctx) {
  const s = TRACK.samples;
  ctx.beginPath();
  ctx.moveTo(s[0].x, s[0].y);
  for (let i = 1; i < s.length; i += 1) ctx.lineTo(s[i].x, s[i].y);
  ctx.closePath();
}

/** The start/finish line: the checkered band across the road at sample 0. */
export function startLine() {
  const s = TRACK.samples[0];
  return { x: s.x, y: s.y, angle: s.angle, nx: s.nx, ny: s.ny };
}

/** Where the field's decorative city blocks sit: kept clear of the road. */
export function cityBlocks(random) {
  const blocks = [];
  const tries = 260;
  for (let t = 0; t < tries && blocks.length < 46; t += 1) {
    const w = random.range(34, 86);
    const h = random.range(26, 64);
    const x = random.range(24, FIELD.width - w - 24);
    const y = random.range(24, FIELD.height - h - 24);
    const cx = x + w / 2;
    const cy = y + h / 2;
    const near = nearestSample(cx, cy, 0);
    if (near.dist < ROAD_HALF + 42) continue;
    let overlaps = false;
    for (const b of blocks) {
      if (cx < b.x + b.w + 14 && cx + w > b.x - 14 && cy < b.y + b.h + 14 && cy + h > b.y - 14) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;
    blocks.push({ x, y, w, h, lit: random.next() });
  }
  return blocks;
}
