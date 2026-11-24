// Generates the cartoon evening street the taxi drives through (Assets/Models/Street/TaxiStreet.glb).
// The street is laid out along the SAME path TaxiTranslatorStreetWorld.ts drives at runtime:
// the ride's map legs (TaxiTranslatorRouteData.ts) at a constant SPEED, so every turn on the
// street happens exactly when the map dot turns (incl. the wrong turn at W).
// World frame: cm, X = east, Z = south (north = -Z), y = 0 is the road surface.
// usage: node street_world.js <out.glb>
// The GLB is written in centimetres: give the TaxiStreet instance in the scene scale (1, 1, 1).
const { buildGlb } = require("./rounded_glb.js");

// ---- path (keep in sync with TaxiTranslatorStreetWorld.ts) ----
const SPEED = 1000; // cm per second of ride time (rideSeconds 24 -> 240 m)
const RIDE_SECONDS = 24;
const MAP_W = 140, MAP_H = 70;
const P = (u, v) => ({ u, v });
const START = P(0.4, 0.06), W = P(0.4, 0.4), D1 = P(0.22, 0.4), D2 = P(0.22, 0.68), R = P(0.4, 0.68);
const C1 = P(0.62, 0.68), C2 = P(0.62, 0.86), HOTEL = P(0.82, 0.86);
const LEGS = [
  { pts: [START, W], frac: 8 / 24 },
  { pts: [W, D1, D2, R], frac: 9 / 24 },
  { pts: [R, C1, C2, HOTEL], frac: 7 / 24 },
];
function buildPath() {
  const wps = [[0, 0]];
  for (const leg of LEGS) {
    const segs = [];
    let total = 0;
    for (let i = 1; i < leg.pts.length; i++) {
      const du = (leg.pts[i].u - leg.pts[i - 1].u) * MAP_W, dv = (leg.pts[i].v - leg.pts[i - 1].v) * MAP_H;
      const len = Math.hypot(du, dv);
      segs.push({ du, dv, len });
      total += len;
    }
    for (const s of segs) {
      const dist = ((leg.frac * RIDE_SECONDS * s.len) / total) * SPEED;
      const [x, z] = wps[wps.length - 1];
      wps.push([x + (s.du / s.len) * dist, z - (s.dv / s.len) * dist]);
    }
  }
  // drop collinear middle points
  const out = [wps[0]];
  for (let i = 1; i < wps.length - 1; i++) {
    const a = out[out.length - 1], b = wps[i], c = wps[i + 1];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) > 1e-3) out.push(b);
  }
  out.push(wps[wps.length - 1]);
  return out.map(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10]);
}
const PATH = buildPath();

// ---- layout ----
const ROAD_W = 900, SIDEWALK_W = 320, CURB_H = 16, EXT = 4500;
let seed = 1234567;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

const parts = [];
const box = (mat, c, s, r = 2, seg = 1, extra = {}) => parts.push({ name: mat, mat, c, s, r, seg, ...extra });

// roads: one per path segment, extended past both ends (cross streets / straight-ahead continuations)
const roads = [];
for (let i = 1; i < PATH.length; i++) {
  const [x0, z0] = PATH[i - 1], [x1, z1] = PATH[i];
  const horiz = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  const extA = i === 1 ? 3500 : EXT;
  const extB = i === PATH.length - 1 ? 1300 : EXT;
  if (horiz) {
    const sx = Math.sign(x1 - x0);
    roads.push({ horiz, c: z0, a: Math.min(x0 - sx * extA, x1 + sx * extB), b: Math.max(x0 - sx * extA, x1 + sx * extB) });
  } else {
    const sz = Math.sign(z1 - z0);
    roads.push({ horiz, c: x0, a: Math.min(z0 - sz * extA, z1 + sz * extB), b: Math.max(z0 - sz * extA, z1 + sz * extB) });
  }
}
// rect = [xmin, xmax, zmin, zmax]
const roadRect = (r, pad = 0) => (r.horiz ? [r.a, r.b, r.c - ROAD_W / 2 - pad, r.c + ROAD_W / 2 + pad] : [r.c - ROAD_W / 2 - pad, r.c + ROAD_W / 2 + pad, r.a, r.b]);
const overlap = (A, B) => A[0] < B[1] && A[1] > B[0] && A[2] < B[3] && A[3] > B[2];
const CH = 4000; // max piece length (cm) for long roads/sidewalks and ground tiles
const rectBox = (mat, R, y0, h, r = 2, seg = 1) => {
  // split long rectangles so each piece lands in one chunk
  const n = Math.max(1, Math.ceil(Math.max(R[1] - R[0], R[3] - R[2]) / CH));
  const alongX = R[1] - R[0] >= R[3] - R[2];
  for (let i = 0; i < n; i++) {
    const a = alongX ? R[0] + ((R[1] - R[0]) * i) / n : R[2] + ((R[3] - R[2]) * i) / n;
    const b = alongX ? R[0] + ((R[1] - R[0]) * (i + 1)) / n : R[2] + ((R[3] - R[2]) * (i + 1)) / n;
    const Q = alongX ? [a, b, R[2], R[3]] : [R[0], R[1], a, b];
    box(mat, [(Q[0] + Q[1]) / 2, y0 + h / 2, (Q[2] + Q[3]) / 2], [Q[1] - Q[0], h, Q[3] - Q[2]], r, seg);
  }
};

// ground
{
  const xs = PATH.map((p) => p[0]), zs = PATH.map((p) => p[1]);
  const gx0 = Math.floor((Math.min(...xs) - 12000) / CH) * CH, gx1 = Math.max(...xs) + 12000;
  const gz0 = Math.floor((Math.min(...zs) - 12000) / CH) * CH, gz1 = Math.max(...zs) + 12000;
  for (let x = gx0; x < gx1; x += CH) for (let z = gz0; z < gz1; z += CH) box("Ground", [x + CH / 2, -14, z + CH / 2], [CH, 20, CH], 2, 1);
}

for (const r of roads) rectBox("Asphalt", roadRect(r), -4, 4, 1, 1);

// lane dashes + sidewalks (cut where they would cover another road)
const blockedByRoad = (R, self) => roads.some((o) => o !== self && overlap(R, roadRect(o)));
for (const r of roads) {
  for (let t = r.a + 200; t < r.b - 200; t += 900) {
    const R = r.horiz ? [t, t + 320, r.c - 8, r.c + 8] : [r.c - 8, r.c + 8, t, t + 320];
    if (!blockedByRoad(R, r)) rectBox("LaneMark", R, 0, 1.2, 0.5, 1);
  }
  for (const side of [-1, 1]) {
    const off = side * (ROAD_W / 2 + SIDEWALK_W / 2);
    let runStart = null;
    const STEP = 100;
    for (let t = r.a; t <= r.b; t += STEP) {
      const lo = t, hi = Math.min(t + STEP, r.b);
      const R = r.horiz ? [lo, hi, r.c + off - SIDEWALK_W / 2, r.c + off + SIDEWALK_W / 2] : [r.c + off - SIDEWALK_W / 2, r.c + off + SIDEWALK_W / 2, lo, hi];
      const free = hi > lo && !blockedByRoad(R, r);
      if (free && runStart === null) runStart = lo;
      if ((!free || hi >= r.b) && runStart !== null) {
        const end = free ? hi : lo;
        if (end - runStart > 150) {
          const S = r.horiz ? [runStart, end, R[2], R[3]] : [R[0], R[1], runStart, end];
          rectBox("Sidewalk", S, -4, CURB_H + 4, 3, 1);
          // trees and lamps along this sidewalk run
          for (let u = runStart + 350; u < end - 350; u += 1100) {
            const p = r.horiz ? [u, r.c + off] : [r.c + off, u];
            const k = Math.round(u / 1100) % 3;
            if (k === 1) lamp(p, r.horiz ? [0, -side] : [-side, 0]);
            else if (rnd() < 0.8) tree(p);
          }
        }
        runStart = null;
      }
    }
  }
}

function tree([x, z]) {
  const h = 260 + rnd() * 120;
  box("Trunk", [x, CURB_H + h / 2, z], [28, h, 28], 10, 1);
  const s = 230 + rnd() * 90;
  box("Leaves", [x, CURB_H + h + s * 0.35, z], [s, s * 0.95, s], s * 0.45, 2);
  box("Leaves", [x + s * 0.15, CURB_H + h + s * 0.8, z - s * 0.1], [s * 0.7, s * 0.65, s * 0.7], s * 0.32, 1);
}
function lamp([x, z], [dx, dz]) {
  box("Pole", [x, CURB_H + 280, z], [16, 560, 16], 6, 2);
  box("Pole", [x + dx * 70, CURB_H + 552, z + dz * 70], [dx ? 150 : 14, 12, dz ? 150 : 14], 5, 2);
  box("LampGlow", [x + dx * 130, CURB_H + 538, z + dz * 130], [60, 18, 60], 8, 2);
}

// view gaps (no buildings): west of leg A, so the Bosphorus and its ferry show between the blocks
function inViewGap(B) {
  return B[1] < -400 && B[2] < -2800 && B[3] > -5200;
}
// buildings: walk both sides of every road, keep clear of all roads (+ sidewalks) and each other
const buildings = [];
const PALETTE = ["Bldg_Terracotta", "Bldg_Sand", "Bldg_Teal", "Bldg_Lilac"];
const roadClear = roads.map((r) => roadRect(r, SIDEWALK_W + 60));
for (const r of roads) {
  for (const side of [-1, 1]) {
    let t = r.a + 100;
    while (t < r.b - 600) {
      const wdt = 800 + rnd() * 800, hgt = 800 + rnd() * 1700;
      let placed = false;
      for (const dep of [900 + rnd() * 600, 700, 520]) {
        const near = ROAD_W / 2 + SIDEWALK_W + 60;
        const n0 = r.c + side * near, n1 = r.c + side * (near + dep);
        const B = r.horiz ? [t, t + wdt, Math.min(n0, n1), Math.max(n0, n1)] : [Math.min(n0, n1), Math.max(n0, n1), t, t + wdt];
        if (!roadClear.some((Rc) => overlap(B, Rc)) && !buildings.some((o) => overlap(B, o))) {
          if (inViewGap(B)) { buildings.push(B); continue; }
          buildings.push(B);
          building(B, hgt, r.horiz ? [0, -side] : [-side, 0]);
          placed = true;
          break;
        }
      }
      t += placed ? wdt + 80 + rnd() * 160 : 250;
    }
  }
}

function facadeWindows(cx, cz, wx, wz, h, f) {
  const along = f[0] === 0 ? [1, 0] : [0, 1];
  const width = f[0] === 0 ? wx : wz;
  const fc = f[0] === 0 ? [cx, cz + f[1] * (wz / 2 + 2)] : [cx + f[0] * (wx / 2 + 2), cz];
  const cols = Math.max(2, Math.floor((width - 120) / 340));
  const span = (width - 120) / cols;
  for (let fl = 0; fl * 360 + 330 < h - 120; fl++) {
    const y = 330 + fl * 360;
    for (let c = 0; c < cols; c++) {
      const u = -width / 2 + 60 + span * (c + 0.5);
      const lit = rnd() < 0.5;
      const sx = along[0] ? 120 : 8, sz = along[1] ? 120 : 8;
      box(lit ? "WindowLit" : "WindowDark", [fc[0] + along[0] * u, y, fc[1] + along[1] * u], [sx, 150, sz], 2, 1);
    }
  }
}

function building(B, h, face /* [fx,fz] unit normal of the street-facing facade */) {
  const mat = pick(PALETTE);
  rectBox(mat, B, -4, h + 4, 25, 2);
  const cx = (B[0] + B[1]) / 2, cz = (B[2] + B[3]) / 2;
  const wx = B[1] - B[0], wz = B[3] - B[2];
  box("Trim", [cx, h + 20, cz], [wx + 40, 40, wz + 40], 12, 1);
  // windows on all four sides (street-facing facade gets the door below)
  for (const f of [face, [face[1], face[0]], [-face[1], -face[0]]]) facadeWindows(cx, cz, wx, wz, h, f);
  const along = face[0] === 0 ? [1, 0] : [0, 1];
  const fc = face[0] === 0 ? [cx, cz + face[1] * (wz / 2 + 2)] : [cx + face[0] * (wx / 2 + 2), cz];
  // door
  const sx = along[0] ? 140 : 10, sz = along[1] ? 140 : 10;
  box("Trunk", [fc[0], 115, fc[1]], [sx, 230, sz], 4, 1);
  box("BarrierRed", [fc[0] + face[0] * 40, 250, fc[1] + face[1] * 40], [along[0] ? 220 : 90, 20, along[1] ? 220 : 90], 8, 2);
}

// background blocks: fill empty ground near the route with simple buildings (lit window bands)
function distToPath(x, z) {
  let best = Infinity;
  for (let i = 1; i < PATH.length; i++) {
    const [ax, az] = PATH[i - 1], [bx, bz] = PATH[i];
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    best = Math.min(best, Math.hypot(x - (ax + t * dx), z - (az + t * dz)));
  }
  return best;
}
{
  let xs = PATH.map((p) => p[0]), zs = PATH.map((p) => p[1]);
  const x0 = Math.min(...xs) - 7000, x1 = Math.max(...xs) + 7000, z0 = Math.min(...zs) - 7000, z1 = Math.max(...zs) + 7000;
  const CELL = 1500;
  let n = 0;
  for (let x = x0; x < x1; x += CELL) {
    for (let z = z0; z < z1; z += CELL) {
      const w = 900 + rnd() * 400, d = 900 + rnd() * 400;
      const cx = x + rnd() * (CELL - w), cz = z + rnd() * (CELL - d);
      if (distToPath(cx + w / 2, cz + d / 2) > 7000) continue;
      const B = [cx, cx + w, cz, cz + d];
      if (roadClear.some((Rc) => overlap(B, Rc)) || buildings.some((o) => overlap(B, o))) continue;
      if (inViewGap(B)) continue;
      buildings.push(B);
      const h = 900 + rnd() * 2200;
      rectBox(pick(PALETTE), B, -4, h + 4, 25, 2);
      box("Trim", [cx + w / 2, h + 20, cz + d / 2], [w + 40, 40, d + 40], 12, 1);
      for (let y = 380; y < h - 200; y += 600) {
        box(rnd() < 0.6 ? "WindowLit" : "WindowDark", [cx + w / 2, y, cz + d / 2], [w + 10, 110, d + 10], 2, 1);
      }
      n++;
    }
  }
  console.log("background blocks:", n);
}

// Istanbul skyline (self-made low-poly silhouettes, 90-150 m from the route, so they pass the
// side windows with real parallax): mosques with domes and pencil minarets, a Bosphorus-style
// suspension bridge over a water strip, and distant towers. Generic shapes, no real landmark copy.
const skyParts = [];
{
  const sbox = (mat, c, sz, r = 2, seg = 1, extra = {}) => skyParts.push({ name: mat, mat, c, s: sz, r, seg, ...extra });
  const xs = PATH.map((p) => p[0]), zs = PATH.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  // far ground under the skyline (slightly below the street ground so they never z-fight)
  sbox("Ground", [cx, -6, cz], [90000, 4, 90000], 2, 1);
  function mosque(x, z, k) {
    sbox("Mosque", [x, 600 * k, z], [3000 * k, 1200 * k, 3000 * k], 60, 1);
    sbox("Dome", [x, 1300 * k, z], [2300 * k, 1900 * k, 2300 * k], 1100 * k, 5);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      sbox("Dome", [x + dx * 1350 * k, 1150 * k, z + dz * 1350 * k], [1200 * k, 1000 * k, 1200 * k], 580 * k, 4);
    }
    sbox("Gold", [x, 2350 * k, z], [70 * k, 420 * k, 70 * k], 30 * k, 1);
    for (const [dx, dz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const mx = x + dx * 1950 * k, mz = z + dz * 1950 * k;
      sbox("Mosque", [mx, 2700 * k, mz], [240 * k, 5400 * k, 240 * k], 60 * k, 1);
      sbox("Mosque", [mx, 4300 * k, mz], [420 * k, 140 * k, 420 * k], 40 * k, 1);
      sbox("Dome", [mx, 5750 * k, mz], [250 * k, 800 * k, 250 * k], 120 * k, 2);
    }
  }
  // Mosques around the route (both sides of every leg)
  const spots = [
    [maxX + 11000, cz - 4000, 1.0], [maxX + 13500, cz + 9000, 0.8], [cx + 3000, minZ - 12000, 1.1],
    [cx - 9000, maxZ + 11500, 0.9], [maxX + 9500, maxZ + 9000, 0.7], [cx + 12000, minZ - 9500, 0.75],
  ];
  for (const [x, z, k] of spots) if (distToPath(x, z) > 8000) mosque(x, z, k);
  // Bosphorus-style suspension bridge west of the route, running north-south over a water strip
  {
    const bx = minX - 12500, z0 = cz - 22000, z1 = cz + 22000, deckY = 2300;
    sbox("Water", [bx, 3, cz], [9000, 4, 70000], 2, 1);
    sbox("Bridge", [bx, deckY, cz], [2000, 220, z1 - z0], 20, 1);
    const towers = [cz - 11000, cz + 11000];
    for (const tz of towers) {
      for (const dx of [-850, 850]) sbox("Bridge", [bx + dx, 3300, tz], [300, 6600, 300], 40, 1);
      sbox("Bridge", [bx, 6300, tz], [2000, 260, 300], 30, 1);
      sbox("Bridge", [bx, 3900, tz], [2000, 220, 260], 30, 1);
    }
    // main cables (parabola between tower tops, side spans down to the deck ends) + hangers
    const topY = 6500;
    const cable = (za, ya, zb, yb, dx) => {
      const len = Math.hypot(zb - za, yb - ya), ang = (Math.atan2(yb - ya, zb - za) * 180) / Math.PI;
      sbox("Bridge", [bx + dx, (ya + yb) / 2, (za + zb) / 2], [60, 60, len + 40], 25, 1, { rot: [-ang, 0, 0] });
    };
    const N = 16, mid = (towers[0] + towers[1]) / 2, half = (towers[1] - towers[0]) / 2, sagY = deckY + 500;
    const yAt = (z) => sagY + (topY - sagY) * Math.pow((z - mid) / half, 2);
    for (const dx of [-850, 850]) {
      for (let i = 0; i < N; i++) {
        const za = towers[0] + ((towers[1] - towers[0]) * i) / N, zb = towers[0] + ((towers[1] - towers[0]) * (i + 1)) / N;
        cable(za, yAt(za), zb, yAt(zb), dx);
        if (i > 0) sbox("Bridge", [bx + dx, (deckY + yAt(za)) / 2, za], [30, yAt(za) - deckY, 30], 10, 1);
      }
      cable(z0, deckY + 150, towers[0], topY, dx);
      cable(towers[1], topY, z1, deckY + 150, dx);
    }
  }
  // Distant towers (modern skyline) north-east, behind the mosques
  for (let i = 0; i < 9; i++) {
    const x = maxX + 15000 + i * 1600, z = minZ - 6000 - (i % 3) * 2600;
    const h = 4500 + ((i * 2731) % 5) * 900;
    sbox("Skyline", [x, h / 2, z], [1100, h, 1100], 40, 1);
    sbox("WindowLit", [x, h * 0.75, z], [1120, 90, 1120], 2, 1);
  }
  // A round stone tower on a hill to the south-west (generic old-city tower silhouette)
  { const x = cx - 13500, z = maxZ + 4000; sbox("Mosque", [x, 2600, z], [1300, 5200, 1300], 640, 4); sbox("Dome", [x, 5600, z], [1400, 1400, 1400], 700, 4); }
}

// closed street (driver's wrong turn avoids it): barrier + cones just past W on the straight-ahead road
{
  const [wx, wz] = PATH[1];
  const [px, pz] = PATH[0];
  const dir = [Math.sign(wx - px), Math.sign(wz - pz)]; // leg A direction
  const bx = wx + dir[0] * 1600, bz = wz + dir[1] * 1600;
  const across = dir[0] === 0 ? [1, 0] : [0, 1];
  for (let k = -3; k <= 3; k++) {
    const x = bx + across[0] * k * 130, z = bz + across[1] * k * 130;
    box(k % 2 ? "BarrierRed" : "BarrierWhite", [x, 95, z], [across[0] ? 130 : 25, 30, across[1] ? 130 : 25], 6, 2);
  }
  for (const k of [-3, 3]) box("Pole", [bx + across[0] * k * 140, 55, bz + across[1] * k * 140], [14, 110, 14], 5, 1);
  for (const k of [-2.5, -0.8, 0.9, 2.6]) box("BarrierRed", [bx + across[0] * k * 140 - dir[0] * 250, 35, bz + across[1] * k * 140 - dir[1] * 250], [45, 70, 45], 18, 3);
  // festive bunting posts further down the closed street ("small event")
  for (const k of [-1, 1]) for (let s = 1; s <= 3; s++)
    box(s % 2 ? "BarrierRed" : "LampGlow", [bx + across[0] * k * 380 + dir[0] * 600 * s, 300, bz + across[1] * k * 380 + dir[1] * 600 * s], [60, 60, 60], 28, 3);
}

// hotel (palace) straight ahead at the end of the ride
{
  const n = PATH.length;
  const [hx, hz] = PATH[n - 1];
  const [qx, qz] = PATH[n - 2];
  const dir = [Math.sign(hx - qx), Math.sign(hz - qz)];
  const across = dir[0] === 0 ? [1, 0] : [0, 1];
  const front = 1300 + ROAD_W / 2; // facade distance ahead of the arrival point
  const C = [hx + dir[0] * (front + 800), hz + dir[1] * (front + 800)];
  const S = (a, d, h) => [across[0] ? a : d, h, across[1] ? a : d];
  const at = (u, v) => [C[0] + across[0] * u + dir[0] * v, C[1] + across[1] * u + dir[1] * v];
  // forecourt
  { const [x, z] = at(0, -650); box("Sidewalk", [x, 4, z], S(5200, 900, 16), 6, 1); }
  { const [x, z] = at(0, 0); box("Palace", [x, 700, z], S(4400, 1600, 1400), 30, 2); }
  for (const u of [-2600, 2600]) { const [x, z] = at(u, 150); box("Palace", [x, 520, z], S(1100, 1300, 1040), 30, 2); }
  { const [x, z] = at(0, 0); box("Trim", [x, 1420, z], S(4500, 1700, 50), 12, 1); }
  { const [x, z] = at(0, 0); box("Gold", [x, 1700, z], S(900, 900, 900).map((q, i) => (i === 1 ? 560 : q)), 280, 6); }
  { const [x, z] = at(0, 0); box("Gold", [x, 2030, z], [40, 240, 40], 15, 2); }
  for (let u = -1800; u <= 1800; u += 400) {
    for (const y of [380, 800, 1180]) {
      const [x, z] = at(u, -808);
      box(y === 380 && Math.abs(u) <= 400 ? "Trunk" : "WindowLit", [x, y, z], S(150, 10, 230), 40, 3);
    }
  }
  for (let u = -700; u <= 700; u += 350) { const [x, z] = at(u, -900); box("Palace", [x, 330, z], [60, 660, 60].map((q, i) => (i === 1 ? q : 60)), 25, 3); }
  { const [x, z] = at(0, -900); box("Trim", [x, 680, z], S(1700, 220, 40), 10, 1); }
  for (const u of [-2600, 2600]) { const [x, z] = at(u, -500); box("Pole", [x, 400, z], [14, 800, 14], 5, 1); box("BarrierRed", [x + across[0] * 70, 730, z + across[1] * 70], S(130, 6, 80), 3, 1); }
}

const spec = {
  merge: true,
  unitCm: true, // centimetres; Lens Studio instance scale 1
  recenter: true, // each mesh origin at its own centre
  materials: {
    Ground: { color: [0.36, 0.5, 0.36], rough: 0.95 },
    Asphalt: { color: [0.44, 0.44, 0.5], rough: 0.85 },
    LaneMark: { color: [0.96, 0.95, 0.88], rough: 0.6, emissive: [0.25, 0.25, 0.22] },
    Sidewalk: { color: [0.62, 0.6, 0.6], rough: 0.85 },
    Bldg_Terracotta: { color: [0.86, 0.5, 0.36], rough: 0.8 },
    Bldg_Sand: { color: [0.92, 0.78, 0.52], rough: 0.8 },
    Bldg_Pink: { color: [0.9, 0.58, 0.62], rough: 0.8 },
    Bldg_Teal: { color: [0.42, 0.72, 0.72], rough: 0.8 },
    Bldg_Lilac: { color: [0.68, 0.6, 0.88], rough: 0.8 },
    Bldg_Cream: { color: [0.94, 0.88, 0.76], rough: 0.8 },
    Trim: { color: [0.97, 0.95, 0.9], rough: 0.6 },
    WindowLit: { color: [1.0, 0.84, 0.5], rough: 0.3, emissive: [0.95, 0.7, 0.32] },
    WindowDark: { color: [0.3, 0.38, 0.52], rough: 0.2, metal: 0.2 },
    Door: { color: [0.36, 0.24, 0.18], rough: 0.7 },
    Awning: { color: [0.85, 0.25, 0.22], rough: 0.7 },
    Trunk: { color: [0.48, 0.32, 0.2], rough: 0.9 },
    Leaves: { color: [0.28, 0.6, 0.3], rough: 0.85 },
    LeavesLight: { color: [0.42, 0.72, 0.34], rough: 0.85 },
    Pole: { color: [0.32, 0.33, 0.36], rough: 0.5, metal: 0.4 },
    LampGlow: { color: [1.0, 0.92, 0.65], rough: 0.4, emissive: [1.0, 0.85, 0.5] },
    BarrierRed: { color: [0.92, 0.2, 0.18], rough: 0.6, emissive: [0.25, 0.04, 0.03] },
    BarrierWhite: { color: [0.97, 0.97, 0.95], rough: 0.6 },
    Cone: { color: [1.0, 0.5, 0.1], rough: 0.6, emissive: [0.3, 0.12, 0.0] },
    Palace: { color: [0.97, 0.93, 0.84], rough: 0.7 },
    Gold: { color: [0.95, 0.75, 0.3], rough: 0.35, metal: 0.6, emissive: [0.2, 0.14, 0.04] },
    Mosque: { color: [0.82, 0.8, 0.78], rough: 0.85 },
    Dome: { color: [0.56, 0.62, 0.72], rough: 0.6 },
    Bridge: { color: [0.86, 0.87, 0.9], rough: 0.6 },
    Water: { color: [0.16, 0.36, 0.55], rough: 0.25, metal: 0.1 },
    Skyline: { color: [0.62, 0.66, 0.78], rough: 0.7 },
  },
  parts,
};
console.log("path (cm):", JSON.stringify(PATH), "buildings:", buildings.length, "roads:", roads.length);
if (process.env.DUMP) require("fs").writeFileSync(process.env.DUMP, JSON.stringify(parts));
buildGlb(spec, process.argv[2] || "TaxiStreet.glb");
// The skyline is its own GLB (same street frame, cm): instance it as a child of the street
// instance at identity, so it scrolls with the street.
if (process.argv[3]) buildGlb({ ...spec, parts: skyParts }, process.argv[3]);
