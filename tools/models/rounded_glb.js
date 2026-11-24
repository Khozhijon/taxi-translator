// Build a GLB from a list of rounded boxes / discs (cm in, metres out: Lens Studio imports GLB x100).
// usage: node rounded_glb.js spec.json out.glb
// spec: { materials: {name: {color:[r,g,b] (sRGB 0..1), rough, metal, emissive:[r,g,b]}},
//         parts: [{name, mat, type:"box"|"disc", c:[x,y,z], s:[w,h,d], r, rot:[rx,ry,rz] deg, pivot:[x,y,z], seg}] }
// spec.merge = true: one mesh per material (fewer draw calls), all parts baked together.
const fs = require("fs");

const toLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

function rotMat(rx, ry, rz) {
  const d = Math.PI / 180;
  const [a, b, c] = [rx * d, ry * d, rz * d];
  const X = [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
  const Y = [[Math.cos(b), 0, Math.sin(b)], [0, 1, 0], [-Math.sin(b), 0, Math.cos(b)]];
  const Z = [[Math.cos(c), -Math.sin(c), 0], [Math.sin(c), Math.cos(c), 0], [0, 0, 1]];
  const mul = (A, B) => A.map((r, i) => B[0].map((_, j) => r.reduce((s, _, k) => s + A[i][k] * B[k][j], 0)));
  return mul(Y, mul(X, Z)); // Lens-style yaw * pitch * roll
}
const apply = (M, v) => [0, 1, 2].map((i) => M[i][0] * v[0] + M[i][1] * v[1] + M[i][2] * v[2]);

// Rounded box: subdivided cube, each vertex pushed onto inner box + radius along the offset dir.
function roundedBox(s, r, seg) {
  const h = s.map((x) => x / 2);
  r = Math.min(r, ...h.map((x) => x - 0.001));
  const inner = h.map((x) => x - r);
  const pos = [], nor = [], idx = [];
  const faces = [
    [0, 1, 2, 1], [0, 1, 2, -1], [1, 2, 0, 1], [1, 2, 0, -1], [2, 0, 1, 1], [2, 0, 1, -1],
  ]; // [axisU, axisV, axisN, sign]
  for (const [u, v, n, sg] of faces) {
    const base = pos.length / 3;
    for (let i = 0; i <= seg; i++) {
      for (let j = 0; j <= seg; j++) {
        const p = [0, 0, 0];
        p[u] = -h[u] + (2 * h[u] * i) / seg;
        p[v] = -h[v] + (2 * h[v] * j) / seg;
        p[n] = sg * h[n];
        // distribute samples so the rounded edge gets more of them
        const q = p.map((x, k) => Math.max(-inner[k], Math.min(inner[k], x)));
        let d = p.map((x, k) => x - q[k]);
        let L = Math.hypot(...d);
        if (L < 1e-9) { d = [0, 0, 0]; d[n] = sg; L = 1; }
        const nn = d.map((x) => x / L);
        pos.push(...q.map((x, k) => x + nn[k] * r));
        nor.push(...nn);
      }
    }
    for (let i = 0; i < seg; i++) {
      for (let j = 0; j < seg; j++) {
        const a = base + i * (seg + 1) + j, b = a + seg + 1;
        // winding: outward normal = sign * (U x V) for (u,v,n) cyclic
        if (sg > 0) idx.push(a, b, a + 1, a + 1, b, b + 1);
        else idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  return { pos, nor, idx };
}

// Disc (short cylinder) facing +Z with rounded rim, radius s[0]/2, depth s[2].
function disc(s, segs) {
  const R = s[0] / 2, D = s[2] / 2, pos = [], nor = [], idx = [];
  const ring = (z, nz, rr) => {
    const b = pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const t = (i / segs) * Math.PI * 2;
      pos.push(Math.cos(t) * rr, Math.sin(t) * rr, z);
      nor.push(nz ? 0 : Math.cos(t), nz ? 0 : Math.sin(t), nz);
    }
    return b;
  };
  const cF = pos.length / 3; pos.push(0, 0, D); nor.push(0, 0, 1);
  const f = ring(D, 1, R);
  for (let i = 0; i < segs; i++) idx.push(cF, f + i, f + i + 1);
  const s1 = ring(D, 0, R), s2 = ring(-D, 0, R);
  for (let i = 0; i < segs; i++) idx.push(s1 + i, s2 + i, s1 + i + 1, s1 + i + 1, s2 + i, s2 + i + 1);
  const cB = pos.length / 3; pos.push(0, 0, -D); nor.push(0, 0, -1);
  const bk = ring(-D, -1, R);
  for (let i = 0; i < segs; i++) idx.push(cB, bk + i + 1, bk + i);
  return { pos, nor, idx };
}

function buildGlb(spec, outPath) {
const UNIT = spec.unitCm ? 1 : 100; // unitCm: write centimetres (instance scale 1 in Lens Studio)
const matNames = Object.keys(spec.materials);
const gltf = { asset: { version: "2.0", generator: "TaxiTranslator rounded_glb.js" }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] };
for (const n of matNames) {
  const m = spec.materials[n];
  const mat = { name: n, pbrMetallicRoughness: { baseColorFactor: [...m.color.map(toLin), 1], metallicFactor: m.metal ?? 0, roughnessFactor: m.rough ?? 0.6 } };
  if (m.emissive) mat.emissiveFactor = m.emissive.map(toLin);
  if (m.doubleSided) mat.doubleSided = true;
  gltf.materials.push(mat);
}
const chunks = [];
let off = 0;
function addView(buf, target) {
  const pad = (4 - (buf.length % 4)) % 4;
  gltf.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: buf.length, target });
  chunks.push(buf, Buffer.alloc(pad));
  off += buf.length + pad;
  return gltf.bufferViews.length - 1;
}
let tris = 0;
const groups = new Map(); // key -> {name, mat, P:[], N:[], I:[]}
for (const p of spec.parts) {
  const geo = p.type === "disc" ? disc(p.s, p.seg ?? 24) : roundedBox(p.s, p.r ?? 1, p.seg ?? 8);
  const M = rotMat(...(p.rot ?? [0, 0, 0]));
  const pivot = p.pivot ?? p.c;
  const chunk = spec.chunk ? "@" + Math.floor(p.c[0] / spec.chunk) + "_" + Math.floor(p.c[2] / spec.chunk) : "";
  const key = spec.merge ? p.mat + chunk : p.name + "#" + groups.size;
  if (!groups.has(key)) groups.set(key, { name: spec.merge ? p.mat + chunk : p.name, mat: p.mat, P: [], N: [], I: [] });
  const g = groups.get(key);
  const base = g.P.length / 3;
  for (let i = 0; i < geo.pos.length; i += 3) {
    const v = [geo.pos[i] + p.c[0] - pivot[0], geo.pos[i + 1] + p.c[1] - pivot[1], geo.pos[i + 2] + p.c[2] - pivot[2]];
    const w = apply(M, v).map((x, k) => (x + pivot[k]) / UNIT);
    g.P.push(...w);
    g.N.push(...apply(M, geo.nor.slice(i, i + 3)));
  }
  if (p.invert) {
    // inside-out (sky box): flip normals and triangle winding
    for (let i = g.N.length - (geo.nor.length); i < g.N.length; i++) g.N[i] = -g.N[i];
    for (let i = 0; i < geo.idx.length; i += 3) g.I.push(geo.idx[i] + base, geo.idx[i + 2] + base, geo.idx[i + 1] + base);
  } else for (const ix of geo.idx) g.I.push(ix + base);
  tris += geo.idx.length / 3;
}
for (const g of groups.values()) {
  const P = g.P.slice(), N = g.N;
  // recentre: mesh origin at its bounds centre (node translation carries the offset)
  let ctr = [0, 0, 0];
  if (spec.recenter) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < lo[k]) lo[k] = P[i]; if (P[i] > hi[k]) hi[k] = P[i]; }
    ctr = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2);
    for (let i = 0; i < P.length; i++) P[i] -= ctr[i % 3];
  }
  const pf = Float32Array.from(P), nf = Float32Array.from(N);
  const big = P.length / 3 > 65535;
  const ii = big ? Uint32Array.from(g.I) : Uint16Array.from(g.I);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < min[k]) min[k] = P[i]; if (P[i] > max[k]) max[k] = P[i]; }
  const vp = addView(Buffer.from(pf.buffer), 34962), vn = addView(Buffer.from(nf.buffer), 34962), vi = addView(Buffer.from(ii.buffer), 34963);
  gltf.accessors.push({ bufferView: vp, componentType: 5126, count: P.length / 3, type: "VEC3", min, max });
  gltf.accessors.push({ bufferView: vn, componentType: 5126, count: N.length / 3, type: "VEC3" });
  gltf.accessors.push({ bufferView: vi, componentType: big ? 5125 : 5123, count: g.I.length, type: "SCALAR" });
  const a = gltf.accessors.length;
  gltf.meshes.push({ name: g.name, primitives: [{ attributes: { POSITION: a - 3, NORMAL: a - 2 }, indices: a - 1, material: matNames.indexOf(g.mat) }] });
  gltf.nodes.push(spec.recenter ? { name: g.name, mesh: gltf.meshes.length - 1, translation: ctr } : { name: g.name, mesh: gltf.meshes.length - 1 });
  gltf.scenes[0].nodes.push(gltf.nodes.length - 1);
}
const bin = Buffer.concat(chunks);
gltf.buffers.push({ byteLength: bin.length });
let js = Buffer.from(JSON.stringify(gltf));
js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
const head = Buffer.alloc(12);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
fs.writeFileSync(outPath, Buffer.concat([head, jh, js, bh, bin]));
console.log(`wrote ${outPath}: ${spec.parts.length} parts, ${groups.size} meshes, ${tris} tris, ${(12 + 16 + js.length + bin.length) / 1024 | 0} KB`);

}

module.exports = { buildGlb };
if (require.main === module) {
  const [specPath, outPath] = process.argv.slice(2);
  buildGlb(JSON.parse(fs.readFileSync(specPath, "utf8")), outPath);
}
