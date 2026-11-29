// Procedural car models. Cars face +Z, right-hand side of the driver is -X.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI;

// ---------------------------------------------------------------- helpers
function spline(keys) {
  const k = [...keys].sort((a, b) => a[0] - b[0]);
  const n = k.length;
  return (z) => {
    if (z <= k[0][0]) return k[0][1];
    if (z >= k[n - 1][0]) return k[n - 1][1];
    let i = 0;
    while (i < n - 2 && z > k[i + 1][0]) i++;
    const z0 = k[i][0], z1 = k[i + 1][0], t = (z - z0) / (z1 - z0);
    const p0 = k[Math.max(0, i - 1)], p1 = k[i], p2 = k[i + 1], p3 = k[Math.min(n - 1, i + 2)];
    const m1 = ((p2[1] - p0[1]) / Math.max(1e-6, p2[0] - p0[0])) * (z1 - z0);
    const m2 = ((p3[1] - p1[1]) / Math.max(1e-6, p3[0] - p1[0])) * (z1 - z0);
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
  };
}
const fn = (v) => (typeof v === 'function' ? v : Array.isArray(v) ? spline(v) : () => v);

// A cross-section family: returns surf(z, a) -> [x, y] where a = angle (0 = right/+x side, PI/2 = top)
function section(o) {
  const hw = fn(o.hw), yt = fn(o.yt), yb = fn(o.yb), tw = fn(o.tw ?? 0.85), bw = fn(o.bw ?? 0.92);
  const n = o.n ?? 3, nt = o.nt ?? n, nb = o.nb ?? n, ymf = fn(o.ymf ?? 0.45);
  const ym = (z) => yb(z) + (yt(z) - yb(z)) * ymf(z);
  const surf = (z, a) => {
    const c = Math.cos(a), s = Math.sin(a);
    const H = hw(z), T = yt(z), B = yb(z), M = B + (T - B) * ymf(z);
    let x = Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * H;
    x *= s > 0 ? 1 + (tw(z) - 1) * Math.pow(s, 1.5) : 1 + (bw(z) - 1) * Math.pow(-s, 1.5);
    const y = s >= 0 ? M + Math.pow(s, 2 / nt) * (T - M) : M - Math.pow(-s, 2 / nb) * (M - B);
    return [x, y];
  };
  return { surf, hw, yt, yb, ym, z0: o.z0, z1: o.z1 };
}

// Loft a section family into a mesh geometry with material groups
function loft(sec, o) {
  const N = o.stations || 90, seg = o.seg || 32;
  const pos = [], uv = [], zs = [];
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1);
    const uu = (0.5 - 0.5 * Math.cos(PI * u)) * 0.4 + u * 0.6;
    const z = sec.z0 + (sec.z1 - sec.z0) * uu;
    zs.push(z);
    for (let j = 0; j <= seg; j++) {
      const a = -PI / 2 + (j / seg) * PI * 2;
      const [x, y] = sec.surf(z, a);
      pos.push(x, y, z);
      uv.push(j / seg, u);
    }
  }
  const groups = {};
  const tri = (m, a, b, c) => (groups[m] ||= []).push(a, b, c);
  const R = seg + 1;
  for (let i = 0; i < N - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * R + j, b = a + R;
      const aMid = -PI / 2 + ((j + 0.5) / seg) * PI * 2;
      const zc = (zs[i] + zs[i + 1]) / 2;
      const xc = (pos[a * 3] + pos[(a + 1) * 3] + pos[b * 3] + pos[(b + 1) * 3]) / 4;
      const yc = (pos[a * 3 + 1] + pos[(a + 1) * 3 + 1] + pos[b * 3 + 1] + pos[(b + 1) * 3 + 1]) / 4;
      const m = o.mat ? o.mat(xc, yc, zc, aMid, i / (N - 2)) : 0;
      tri(m, a, b, a + 1);
      tri(m, b, b + 1, a + 1);
    }
  }
  // caps (separate vertices so normals stay crisp)
  const cap = (ri, front) => {
    const base = pos.length / 3;
    const z = zs[ri];
    let cy = 0;
    for (let j = 0; j <= seg; j++) {
      const k = (ri * R + j) * 3;
      pos.push(pos[k], pos[k + 1], pos[k + 2]);
      uv.push(0.5 + pos[k] * 0.3, 0.5 + pos[k + 1] * 0.3);
      cy += pos[k + 1];
    }
    cy /= seg + 1;
    const c = pos.length / 3;
    pos.push(0, cy, z);
    uv.push(0.5, 0.5);
    const m = o.capMat ? o.capMat(front) : 0;
    for (let j = 0; j < seg; j++) {
      if (front) tri(m, c, base + j, base + j + 1);
      else tri(m, c, base + j + 1, base + j);
    }
  };
  if (o.caps !== false) { cap(0, true); cap(N - 1, false); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const idx = [];
  const keys = Object.keys(groups).map(Number).sort((a, b) => a - b);
  for (const k of keys) {
    g.addGroup(idx.length, groups[k].length, k);
    idx.push(...groups[k]);
  }
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// surface lookups on a section family
function surfTools(sec) {
  const P = (z, a) => { const [x, y] = sec.surf(z, a); return new THREE.Vector3(x, y, z); };
  const normal = (z, a) => {
    const e = 0.01;
    const da = P(z, a + e).sub(P(z, a - e));
    const dz = P(z + e, a).sub(P(z - e, a));
    return da.cross(dz).normalize();
  };
  // point on top surface above lateral x (x>=0)
  const top = (z, x) => {
    let lo = 0, hi = PI / 2;
    for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (sec.surf(z, m)[0] > Math.abs(x)) lo = m; else hi = m; }
    const a = (lo + hi) / 2, p = P(z, a), n = normal(z, a);
    if (x < 0) { p.x = -p.x; n.x = -n.x; }
    return { p, n };
  };
  // point on right(+x) side at height y
  const side = (z, y, sgn = 1) => {
    let lo = -PI / 2, hi = PI / 2;
    for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (sec.surf(z, m)[1] < y) lo = m; else hi = m; }
    const a = (lo + hi) / 2, p = P(z, a), n = normal(z, a);
    if (sgn < 0) { p.x = -p.x; n.x = -n.x; }
    return { p, n };
  };
  return { P, normal, top, side };
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const KEEP = ['position', 'normal', 'uv'];

class Parts {
  constructor() { this.g = {}; }
  push(key, g) {
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (!KEEP.includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    g.clearGroups();
    (this.g[key] ||= []).push(g);
  }
  add(key, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = geo.clone();
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
    g.applyMatrix4(_m);
    this.push(key, g);
  }
  sym(key, geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    this.add(key, geo, x, y, z, rx, ry, rz, sx, sy, sz);
    this.add(key, geo, -x, y, z, rx, -ry, -rz, sx, sy, sz);
  }
  // flat/extruded geometry built in XY plane (facing +Z) placed on a surface point
  decal(key, geo, at, upHint, off = 0.004) {
    const Z = at.n.clone().normalize();
    const Y = upHint.clone().sub(Z.clone().multiplyScalar(upHint.dot(Z))).normalize();
    const X = new THREE.Vector3().crossVectors(Y, Z);
    _m.makeBasis(X, Y, Z);
    _m.setPosition(at.p.clone().addScaledVector(Z, off));
    const g = geo.clone();
    g.applyMatrix4(_m);
    this.push(key, g);
  }
  build(mats, parent) {
    for (const key of Object.keys(this.g)) {
      const merged = mergeGeometries(this.g[key], false);
      const mesh = new THREE.Mesh(merged, mats[key]);
      mesh.name = key;
      parent.add(mesh);
    }
  }
}

// 2D shape helpers (meters) -> ShapeGeometry or thin extrude
const shapeOf = (pts, mirror = false) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(mirror ? -x : x, y)));
const flat = (pts, mirror) => new THREE.ShapeGeometry(shapeOf(pts, mirror));
const slab = (pts, depth = 0.015, mirror) => new THREE.ExtrudeGeometry(shapeOf(pts, mirror), { depth, bevelEnabled: false });
const rect = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
const hexa = (w, h, k = 0.25) => [[-w / 2, 0], [-w / 2 + w * k, -h / 2], [w / 2 - w * k, -h / 2], [w / 2, 0], [w / 2 - w * k, h / 2], [-w / 2 + w * k, h / 2]];
const ellipse = (w, h, n = 20) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * PI * 2) * w / 2, Math.sin((i / n) * PI * 2) * h / 2]);
const bar = (x1, y1, x2, y2, w) => {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), nx = (-dy / L) * w / 2, ny = (dx / L) * w / 2;
  return [[x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x2 - nx, y2 - ny], [x2 + nx, y2 + ny]];
};
const UP = new THREE.Vector3(0, 1, 0), BACK = new THREE.Vector3(0, 0, -1), FWD = new THREE.Vector3(0, 0, 1);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (r1, r2, h, s = 20, open = false) => new THREE.CylinderGeometry(r1, r2, h, s, 1, open);

// beam between two points (box)
function beam(parts, key, a, b, w, d) {
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const dir = b.clone().sub(a);
  const L = dir.length();
  const g = box(w, L, d);
  _q.setFromUnitVectors(UP, dir.normalize());
  _m.compose(mid, _q, _s.set(1, 1, 1));
  g.applyMatrix4(_m);
  parts.push(key, g);
}

// ---------------------------------------------------------------- materials
let ENV = null;
export function setCarEnv(tex) { ENV = tex; }

function makeMats(color, color2, d) {
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.25 });
  const paint2 = new THREE.MeshPhysicalMaterial({ color: color2 || '#0b0c0f', metalness: 0.5, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.2 });
  const m = {
    paint, paint2,
    trim: new THREE.MeshPhysicalMaterial({ color: 0x07080a, metalness: 0.3, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 }),
    matte: new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.85, metalness: 0.1, side: THREE.DoubleSide }),
    carbon: new THREE.MeshPhysicalMaterial({ color: 0x15161a, metalness: 0.4, roughness: 0.35, clearcoat: 0.8 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xe8ecf2, metalness: 1, roughness: 0.12, envMapIntensity: 1.5 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0a1018, metalness: 0.15, roughness: 0.04, transparent: true, opacity: 0.8, clearcoat: 1, envMapIntensity: 1.8 }),
    head: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdff2ff, emissiveIntensity: 3.2, roughness: 0.2 }),
    tail: new THREE.MeshStandardMaterial({ color: 0x400008, emissive: 0xff1030, emissiveIntensity: 1.5, roughness: 0.3 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x111113, roughness: 0.92, metalness: 0 }),
    rim: new THREE.MeshStandardMaterial({ color: d.rim || 0xc8cdd4, metalness: 0.95, roughness: 0.22, envMapIntensity: 1.4 }),
    disc: new THREE.MeshStandardMaterial({ color: 0x55585e, metalness: 0.9, roughness: 0.4 }),
    caliper: new THREE.MeshStandardMaterial({ color: d.caliper || 0xd01020, metalness: 0.3, roughness: 0.35 }),
    interior: new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.8, side: THREE.DoubleSide }),
    accent: new THREE.MeshStandardMaterial({ color: d.accent || 0x19f0ff, emissive: d.accent || 0x19f0ff, emissiveIntensity: 1.2 }),
  };
  for (const k in m) if (ENV && 'envMap' in m[k]) m[k].envMap = ENV;
  return m;
}

// ---------------------------------------------------------------- wheels
const wheelCache = new Map();
function wheelGeos(R, w, style) {
  const key = `${R}|${w}|${style.spokes}|${style.twin}`;
  if (wheelCache.has(key)) return wheelCache.get(key);
  const P = new Parts();
  // tire profile, lathe around Y then rotate so axis = X
  const prof = [[R * 0.7, -w / 2], [R - 0.03, -w / 2], [R - 0.008, -w / 2 + 0.018], [R, -w / 2 + 0.05], [R, w / 2 - 0.05], [R - 0.008, w / 2 - 0.018], [R - 0.03, w / 2], [R * 0.7, w / 2]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  P.add('rubber', new THREE.LatheGeometry(prof, 40), 0, 0, 0, 0, 0, -PI / 2);
  const rr = R * 0.7;
  P.add('disc', cyl(rr * 0.98, rr * 0.98, w * 0.85, 28, true), 0, 0, 0, 0, 0, PI / 2); // barrel
  P.add('disc', cyl(rr * 0.78, rr * 0.78, 0.03, 28), -0.02, 0, 0, 0, 0, PI / 2); // brake disc
  const fx = w / 2 - 0.035;
  P.add('rim', new THREE.TorusGeometry(rr * 0.97, 0.016, 8, 40), fx, 0, 0, 0, PI / 2, 0);
  P.add('rim', cyl(rr * 0.2, rr * 0.24, 0.06, 16), fx - 0.01, 0, 0, 0, 0, PI / 2);
  const ns = style.spokes;
  for (let i = 0; i < ns; i++) {
    const ang = (i / ns) * PI * 2;
    const L = rr * 0.8;
    const offs = style.twin ? [-0.09, 0.09] : [0];
    for (const o of offs) {
      const a = ang + o;
      const cy = Math.cos(a) * (rr * 0.2 + L / 2), cz = Math.sin(a) * (rr * 0.2 + L / 2);
      P.add('rim', box(0.035, L, style.twin ? 0.03 : 0.055), fx - 0.012, cy, cz, a, 0, 0);
    }
  }
  const mats = {};
  for (const k of Object.keys(P.g)) mats[k] = mergeGeometries(P.g[k], false);
  wheelCache.set(key, mats);
  return mats;
}

function addWheels(car, M, d) {
  const { R, w, x, zf, zr } = d.wheels;
  const geos = wheelGeos(R, w, d.rimStyle);
  const wheels = [];
  for (const [zz, front] of [[zf, true], [zr, false]]) {
    for (const sx of [1, -1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * x, R, zz);
      const spin = new THREE.Group();
      spin.scale.x = sx;
      for (const k of Object.keys(geos)) spin.add(new THREE.Mesh(geos[k], M[k]));
      pivot.add(spin);
      const cal = new THREE.Mesh(box(0.07, 0.2, 0.13), M.caliper);
      cal.position.set(sx * (w / 2 - 0.1), R * 0.32, -R * 0.33);
      cal.rotation.x = 0.8;
      pivot.add(cal);
      car.add(pivot);
      wheels.push({ pivot, spin, front, side: sx });
    }
  }
  return wheels;
}

// ---------------------------------------------------------------- car specs
// Each spec: dimensions + body/cabin profiles + a detail function
const SPECS = {
  kaze: {
    z0: 2.25, z1: -2.25, wheels: { R: 0.34, w: 0.26, x: 0.76, zf: 1.36, zr: -1.28 }, rimStyle: { spokes: 5, twin: true }, rim: 0x9aa0a8, caliper: 0xd51a1a,
    body: {
      hw: [[2.25, 0.7], [2.1, 0.84], [1.6, 0.89], [0, 0.9], [-1.6, 0.9], [-2.1, 0.86], [-2.25, 0.8]],
      yt: [[2.25, 0.7], [2.12, 0.84], [1.8, 0.92], [1.0, 0.97], [0.0, 1.0], [-1.3, 1.02], [-1.9, 1.05], [-2.18, 1.03], [-2.25, 0.92]],
      yb: [[2.25, 0.36], [2.05, 0.3], [-2.0, 0.3], [-2.25, 0.42]], n: 4.4, nt: 3.2, nb: 6, tw: 0.9, ymf: 0.6,
    },
    cabin: {
      z0: 0.86, z1: -1.46, hw: [[0.86, 0.84], [0, 0.82], [-1.46, 0.8]], yt: [[0.86, 0.96], [0.2, 1.4], [-0.5, 1.45], [-1.0, 1.39], [-1.46, 1.04]],
      yb: 0.82, tw: 0.76, n: 3.6, nt: 2.6, ws: 0.27, rw: 0.79, bp: 0.56, rb: 0.95,
    },
    hoodZ: 0.86,
    details(P, B, S, d) {
      const { top, side } = S;
      // hood vents
      for (const sx of [1, -1]) {
        const at = top(1.45, 0.3 * sx);
        P.decal('matte', flat(rect(0.3, 0.2)), at, BACK, 0.004);
        for (let k = -1; k <= 1; k++) {
          const a2 = { p: at.p.clone().add(new THREE.Vector3(0, 0, k * 0.06)), n: at.n };
          P.decal('paint', slab(rect(0.29, 0.018), 0.012), a2, BACK, 0.004);
        }
      }
      // grille (inverted trapezoid) + lower lip
      const F = (x, y) => ({ p: new THREE.Vector3(x, y, 2.25), n: FWD.clone() });
      P.decal('matte', slab([[-0.56, 0.16], [0.56, 0.16], [0.4, -0.15], [-0.4, -0.15]], 0.01), F(0, 0.52), UP, 0.002);
      P.decal('chrome', slab([[-0.58, 0.175], [0.58, 0.175], [0.56, 0.155], [-0.56, 0.155]], 0.012), F(0, 0.52), UP, 0.002);
      for (const sx of [1, -1]) P.decal('matte', slab(rect(0.2, 0.08), 0.01), F(0.58 * sx, 0.42), UP, 0.002);
      P.add('carbon', box(1.5, 0.03, 0.25), 0, 0.31, 2.15);
      // headlights
      for (const sx of [1, -1]) {
        const at = top(2.08, 0.56 * sx);
        const pts = [[-0.17, -0.05], [0.2, -0.08], [0.22, 0.05], [-0.13, 0.08]];
        P.decal('trim', flat(pts.map(([x, y]) => [x * 1.12, y * 1.25]), sx < 0), at, BACK, 0.003);
        P.decal('head', flat(pts, sx < 0), at, BACK, 0.006);
      }
      // taillights
      const Rr = (x, y) => ({ p: new THREE.Vector3(x, y, -2.25), n: BACK.clone() });
      for (const sx of [1, -1]) {
        P.decal('trim', slab(rect(0.42, 0.16), 0.01), Rr(0.56 * sx, 0.8), UP, 0.002);
        P.decal('tail', slab(rect(0.38, 0.12), 0.012), Rr(0.56 * sx, 0.8), UP, 0.004);
      }
      P.decal('matte', slab(rect(1.3, 0.14), 0.01), Rr(0, 0.5), UP, 0.002);
      // big rear wing
      const yT = top(-2.0, 0.55).p.y;
      P.sym('paint', box(0.05, 0.25, 0.12), 0.55, yT + 0.12, -2.02, -0.2);
      P.add('paint', box(1.76, 0.035, 0.32), 0, yT + 0.255, -2.05, 0.1);
      P.sym('paint', box(0.02, 0.13, 0.36), 0.88, yT + 0.26, -2.05);
      // mirrors
      for (const sx of [1, -1]) {
        const at = side(0.72, 1.0, sx);
        P.add('paint', box(0.2, 0.11, 0.09), at.p.x + 0.1 * sx, 1.02, 0.72);
        P.add('trim', box(0.06, 0.03, 0.05), at.p.x + 0.02 * sx, 0.99, 0.74);
      }
      // mud flaps + exhausts + diffuser
      for (const sx of [1, -1]) for (const wz of [d.wheels.zf, d.wheels.zr]) P.add('matte', box(0.24, 0.17, 0.012), 0.72 * sx, 0.2, wz - 0.42);
      P.add('carbon', box(1.3, 0.06, 0.3), 0, 0.3, -2.1);
      for (const sx of [1, -1]) P.add('chrome', cyl(0.05, 0.05, 0.16, 16), 0.42 * sx, 0.36, -2.24, PI / 2);
      d.exhausts = [[0.42, 0.36, -2.32], [-0.42, 0.36, -2.32]];
      d.tails = [[0.56, 0.8, -2.27], [-0.56, 0.8, -2.27]];
    },
  },

  toro: {
    // Sharp wedge: one straight line from nose through windshield, flat-topped angular body, no fender blobs
    z0: 2.35, z1: -2.35, wheels: { R: 0.35, w: 0.32, x: 0.8, zf: 1.42, zr: -1.32 }, rimStyle: { spokes: 5, twin: true }, rim: 0x202226, caliper: 0xffc21a,
    noPods: true,
    body: {
      hw: [[2.35, 0.84], [2.15, 0.97], [1.42, 1.0], [0.5, 0.97], [-0.4, 1.02], [-1.32, 1.06], [-2.1, 1.03], [-2.35, 0.98]],
      yt: [[2.35, 0.5], [2.2, 0.6], [1.42, 0.79], [1.0, 0.84], [0.0, 0.89], [-1.0, 0.96], [-2.0, 0.94], [-2.35, 0.88]],
      yb: [[2.35, 0.2], [2.15, 0.14], [-2.15, 0.14], [-2.35, 0.26]], n: 7, nt: 4, nb: 7, tw: 0.86, ymf: 0.45,
    },
    cabin: {
      z0: 1.08, z1: -1.1, hw: [[1.08, 0.84], [0, 0.8], [-1.1, 0.66]], yt: [[1.08, 0.83], [0.55, 1.0], [0.0, 1.15], [-0.5, 1.15], [-1.1, 0.95]],
      yb: 0.7, tw: 0.7, n: 3.6, nt: 3.2, ws: 0.47, rw: 0.84, bp: null, rb: 0.75, buttress: true,
    },
    hoodZ: 1.05,
    details(P, B, S, d) {
      const { top, side } = S;
      const hw = fn(d.body.hw);
      // Y headlights in angular black housings
      for (const sx of [1, -1]) {
        const at = top(2.12, 0.66 * sx);
        P.decal('trim', flat([[-0.24, -0.05], [0.16, -0.09], [0.24, 0.02], [0.1, 0.08], [-0.2, 0.05]], sx < 0), at, BACK, 0.003);
        for (const s of [bar(-0.17, 0, 0.0, 0, 0.026), bar(0.0, 0, 0.16, 0.055, 0.026), bar(0.0, 0, 0.16, -0.06, 0.026)]) P.decal('head', flat(s, sx < 0), at, BACK, 0.006);
      }
      // nose: two big angular intakes + carbon splitter
      const F = (x, y) => ({ p: new THREE.Vector3(x, y, 2.35), n: FWD.clone() });
      for (const sx of [1, -1]) P.decal('matte', slab([[-0.24, -0.08], [0.3, -0.08], [0.22, 0.09], [-0.18, 0.06]], 0.01, sx < 0), F(0.5 * sx, 0.31), UP, 0.002);
      P.decal('matte', slab(rect(0.5, 0.05), 0.01), F(0, 0.27), UP, 0.002);
      P.add('carbon', box(1.8, 0.03, 0.4), 0, 0.15, 2.22);
      // hood crease lines
      for (const sx of [1, -1]) for (let k = 0; k < 6; k++) P.decal('trim', flat(rect(0.012, 0.16)), top(1.95 - k * 0.15, 0.34 * sx - k * 0.012 * sx), BACK, 0.003);
      for (const sx of [1, -1]) {
        // big angular side intake behind the door, with slats
        const at = side(-0.62, 0.6, sx);
        P.decal('matte', slab([[-0.36, -0.2], [0.32, -0.16], [0.4, 0.14], [-0.1, 0.2]], 0.012, sx < 0), at, UP, 0.002);
        for (let k = 0; k < 3; k++) P.decal('carbon', slab(rect(0.5, 0.018), 0.016, sx < 0), { p: at.p.clone().setY(0.5 + k * 0.1), n: at.n }, UP, 0.004);
        // shoulder air scoop
        P.decal('matte', slab([[-0.08, -0.22], [0.08, -0.22], [0.06, 0.22], [-0.06, 0.22]], 0.01), top(-0.95, 0.86 * sx), BACK, 0.003);
        // carbon side skirt
        P.add('carbon', box(0.05, 0.09, 2.0), sx * (hw(0) - 0.01), 0.2, 0.05);
        // mirrors on stalks
        const m = side(0.72, 0.78, sx);
        P.add('paint', box(0.16, 0.07, 0.11), m.p.x + 0.07 * sx, m.p.y + 0.07, 0.7, 0, 0, -0.1 * sx);
        P.add('carbon', box(0.06, 0.02, 0.04), m.p.x + 0.0 * sx, m.p.y + 0.04, 0.72);
      }
      // engine cover louvers (hexagon pattern feel)
      for (let k = 0; k < 6; k++) P.decal('matte', slab(hexa(0.9 - k * 0.05, 0.06, 0.1), 0.012), top(-1.15 - k * 0.15, 0), BACK, 0.003);
      // Y taillights
      const Rr = (x, y) => ({ p: new THREE.Vector3(x, y, -2.35), n: BACK.clone() });
      for (const sx of [1, -1]) {
        const at = Rr(0.62 * sx, 0.76);
        P.decal('trim', slab([[-0.28, -0.08], [0.22, -0.11], [0.28, 0.06], [-0.22, 0.09]], 0.01, sx > 0), at, UP, 0.002);
        for (const s of [bar(-0.2, 0, 0, 0, 0.032), bar(0, 0, 0.17, 0.065, 0.032), bar(0, 0, 0.17, -0.065, 0.032)]) P.decal('tail', slab(s, 0.012, sx > 0), at, UP, 0.004);
      }
      P.decal('matte', slab(rect(1.6, 0.22), 0.01), Rr(0, 0.42), UP, 0.002);
      // hexagonal centre exhaust
      P.decal('carbon', slab(hexa(0.46, 0.22), 0.015), Rr(0, 0.52), UP, 0.003);
      for (const sx of [1, -1]) P.add('chrome', cyl(0.065, 0.065, 0.12, 6), 0.1 * sx, 0.52, -2.36, PI / 2);
      for (let k = -3; k <= 3; k++) P.add('carbon', box(0.02, 0.16, 0.42), k * 0.21, 0.22, -2.18);
      // active rear wing on short posts
      const yW = top(-2.05, 0).p.y;
      for (const sx of [1, -1]) P.add('carbon', box(0.04, 0.12, 0.1), 0.45 * sx, yW + 0.05, -2.05);
      P.add('carbon', box(1.7, 0.03, 0.3), 0, yW + 0.12, -2.08, 0.12);
      d.exhausts = [[0.1, 0.52, -2.42], [-0.1, 0.52, -2.42]];
      d.tails = [[0.62, 0.76, -2.37], [-0.62, 0.76, -2.37]];
    },
  },

  rossa: {
    z0: 2.3, z1: -2.3, wheels: { R: 0.35, w: 0.3, x: 0.82, zf: 1.38, zr: -1.28 }, rimStyle: { spokes: 5, twin: true }, rim: 0xd2d6dc, caliper: 0xffd000,
    body: {
      hw: [[2.3, 0.7], [2.05, 0.9], [1.38, 1.0], [0.6, 0.93], [0, 0.91], [-0.7, 0.97], [-1.28, 1.02], [-2.0, 0.96], [-2.3, 0.86]],
      yt: [[2.3, 0.46], [2.1, 0.62], [1.5, 0.76], [0.9, 0.83], [0.0, 0.9], [-1.0, 0.97], [-1.9, 0.99], [-2.3, 0.92]],
      yb: [[2.3, 0.24], [2.1, 0.17], [-2.1, 0.17], [-2.3, 0.3]], n: 2.8, nt: 2.2, nb: 4, tw: 0.74, ymf: 0.42,
    },
    cabin: {
      z0: 1.08, z1: -1.08, hw: [[1.08, 0.78], [0, 0.72], [-1.08, 0.6]], yt: [[1.08, 0.8], [0.35, 1.14], [-0.3, 1.17], [-1.08, 0.95]],
      yb: 0.72, tw: 0.55, n: 2.4, nt: 2.2, ws: 0.4, rw: 0.8, bp: null, rb: 0.8, buttress: true,
    },
    hoodZ: 1.08,
    details(P, B, S, d) {
      const { top, side } = S;
      for (const sx of [1, -1]) {
        const at = top(1.98, 0.64 * sx);
        const pts = [[-0.2, -0.02], [0.18, -0.06], [0.24, 0.0], [0.05, 0.05], [-0.2, 0.03]];
        P.decal('trim', flat(pts.map(([x, y]) => [x * 1.1, y * 1.5]), sx < 0), at, BACK, 0.003);
        P.decal('head', flat(pts, sx < 0), at, BACK, 0.006);
        P.decal('matte', flat(ellipse(0.12, 0.2)), top(1.72, 0.36 * sx), BACK, 0.004);
      }
      const F = (x, y) => ({ p: new THREE.Vector3(x, y, 2.3), n: FWD.clone() });
      P.decal('matte', slab([[-0.6, 0.06], [0.6, 0.06], [0.55, -0.07], [-0.55, -0.07]], 0.01), F(0, 0.32), UP, 0.002);
      P.add('carbon', box(1.5, 0.025, 0.25), 0, 0.18, 2.2);
      for (const sx of [1, -1]) {
        const at = side(-0.62, 0.52, sx);
        P.decal('matte', slab([[-0.3, -0.02], [0.0, -0.11], [0.3, -0.08], [0.32, 0.1], [-0.1, 0.1]], 0.012, sx < 0), at, UP, 0.002);
        const m = side(0.8, 0.84, sx);
        P.add('paint', box(0.18, 0.08, 0.13), m.p.x + 0.09 * sx, 0.88, 0.8);
      }
      const Rr = (x, y) => ({ p: new THREE.Vector3(x, y, -2.3), n: BACK.clone() });
      for (const sx of [1, -1]) {
        for (const xx of [0.4, 0.68]) {
          P.add('chrome', cyl(0.092, 0.092, 0.02, 28), xx * sx, 0.8, -2.3, PI / 2);
          P.add('tail', cyl(0.075, 0.075, 0.03, 28), xx * sx, 0.8, -2.305, PI / 2);
        }
        P.add('chrome', cyl(0.055, 0.055, 0.14, 16), 0.24 * sx, 0.4, -2.28, PI / 2);
      }
      P.decal('matte', slab(rect(1.3, 0.16), 0.01), Rr(0, 0.42), UP, 0.002);
      for (let k = -2; k <= 2; k++) P.add('carbon', box(0.02, 0.12, 0.3), k * 0.22, 0.22, -2.18);
      P.add('paint', box(1.5, 0.03, 0.12), 0, top(-2.22, 0).p.y + 0.02, -2.24, 0.25);
      d.exhausts = [[0.24, 0.4, -2.38], [-0.24, 0.4, -2.38]];
      d.tails = [[0.54, 0.8, -2.32], [-0.54, 0.8, -2.32]];
    },
  },

  spectre: {
    // Low track hypercar: pinched waist, teardrop glass canopy, deep side scoops, big swan-neck wing
    z0: 2.4, z1: -2.4, wheels: { R: 0.35, w: 0.31, x: 0.8, zf: 1.42, zr: -1.34 }, rimStyle: { spokes: 10, twin: false }, rim: 0x16171a, caliper: 0xff6a00,
    noPods: true,
    body: {
      hw: [[2.4, 0.82], [2.18, 0.98], [1.42, 1.02], [0.7, 0.94], [-0.3, 0.9], [-1.34, 1.06], [-2.1, 1.01], [-2.4, 0.92]],
      yt: [[2.4, 0.42], [2.22, 0.54], [1.75, 0.72], [1.42, 0.78], [1.1, 0.77], [0.4, 0.8], [-0.6, 0.9], [-1.6, 0.95], [-2.2, 0.92], [-2.4, 0.86]],
      yb: [[2.4, 0.17], [2.18, 0.12], [-2.15, 0.12], [-2.4, 0.24]], n: 6, nt: 3.6, nb: 7, tw: 0.82, ymf: 0.42,
    },
    cabin: {
      z0: 1.22, z1: -1.45, hw: [[1.22, 0.64], [0.3, 0.7], [-0.6, 0.6], [-1.45, 0.3]], yt: [[1.22, 0.78], [0.6, 1.02], [0.0, 1.13], [-0.6, 1.08], [-1.45, 0.9]],
      yb: 0.66, tw: 0.55, n: 2.4, nt: 2.2, ws: 0.36, rw: 1.1, bp: null, rb: 0.45, canopy: true,
    },
    hoodZ: 1.22,
    details(P, B, S, d) {
      const { top, side } = S;
      const hw = fn(d.body.hw);
      for (const sx of [1, -1]) {
        // slim angular headlights
        const at = top(2.14, 0.64 * sx);
        P.decal('trim', flat([[-0.22, -0.04], [0.2, -0.07], [0.24, 0.0], [-0.16, 0.06]], sx < 0), at, BACK, 0.003);
        P.decal('head', flat([[-0.17, -0.02], [0.17, -0.045], [0.2, -0.01], [-0.13, 0.03]], sx < 0), at, BACK, 0.006);
        // dive-plane canards
        P.add('carbon', box(0.26, 0.015, 0.22), 0.84 * sx, 0.3, 2.08, 0, 0.35 * sx, -0.22 * sx);
        P.add('carbon', box(0.2, 0.015, 0.16), 0.86 * sx, 0.41, 1.98, 0, 0.35 * sx, -0.28 * sx);
        // hood vent (air exits over the nose)
        P.decal('matte', slab([[-0.08, -0.13], [0.08, -0.13], [0.11, 0.12], [-0.11, 0.12]], 0.01), top(1.8, 0.28 * sx), BACK, 0.003);
        // deep side scoop ahead of the rear wheel + carbon blade under it
        const sc = side(-0.7, 0.55, sx);
        P.decal('matte', slab([[-0.4, -0.18], [0.34, -0.15], [0.4, 0.1], [0.02, 0.17], [-0.34, 0.03]], 0.014, sx < 0), sc, UP, 0.002);
        P.decal('carbon', slab([[-0.55, -0.025], [0.45, -0.025], [0.45, 0.015], [-0.55, 0.0]], 0.02, sx < 0), { p: sc.p.clone().setY(0.34), n: sc.n }, UP, 0.004);
        // dihedral door shut line
        P.decal('matte', flat(bar(-0.5, 0.14, 0.45, -0.02, 0.012)), side(0.35, 0.62, sx), UP, 0.004);
        // side skirt
        P.add('carbon', box(0.05, 0.08, 2.0), sx * (hw(-0.2) - 0.0), 0.19, -0.1);
        // mirrors on stalks
        const m = side(0.95, 0.76, sx);
        P.add('carbon', box(0.17, 0.07, 0.1), m.p.x + 0.15 * sx, 0.9, 0.9);
        P.add('carbon', box(0.14, 0.02, 0.03), m.p.x + 0.05 * sx, 0.86, 0.92, 0, 0, -0.4 * sx);
      }
      // roof snorkel
      P.add('matte', box(0.24, 0.06, 0.5), 0, d.cabinYt(-0.3) + 0.01, -0.35, -0.08);
      // nose: big lower intake + long splitter
      const F = (x, y) => ({ p: new THREE.Vector3(x, y, 2.4), n: FWD.clone() });
      P.decal('matte', slab([[-0.66, 0.09], [0.66, 0.09], [0.52, -0.1], [-0.52, -0.1]], 0.01), F(0, 0.27), UP, 0.002);
      P.add('carbon', box(1.9, 0.03, 0.5), 0, 0.13, 2.25);
      // swan-neck wing: posts rise from the deck and hang the wing from above
      const yD = top(-1.8, 0.5).p.y;
      const wy = yD + 0.42, wz = -2.2;
      for (const sx of [1, -1]) {
        const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0.5 * sx, yD - 0.02, -1.72), new THREE.Vector3(0.5 * sx, wy + 0.32, -1.85), new THREE.Vector3(0.5 * sx, wy + 0.05, wz + 0.02));
        P.push('carbon', new THREE.TubeGeometry(c, 18, 0.03, 8, false));
        P.add('carbon', box(0.02, 0.16, 0.5), 0.99 * sx, wy - 0.01, wz - 0.02, 0.15);
      }
      P.add('carbon', box(1.98, 0.03, 0.46), 0, wy, wz, 0.15);
      P.add('paint', box(1.98, 0.02, 0.08), 0, wy + 0.045, wz - 0.25, 0.5);
      // rear: LED strip, diffuser fins, top-exit exhausts
      const Rr = (x, y) => ({ p: new THREE.Vector3(x, y, -2.4), n: BACK.clone() });
      P.decal('tail', slab(rect(1.6, 0.03), 0.012), Rr(0, 0.79), UP, 0.004);
      for (const sx of [1, -1]) P.decal('tail', slab([[-0.02, -0.12], [0.02, -0.12], [0.06, 0.08], [0.02, 0.08]], 0.012, sx > 0), Rr(0.8 * sx, 0.72), UP, 0.004);
      P.decal('matte', slab(rect(1.5, 0.26), 0.01), Rr(0, 0.44), UP, 0.002);
      for (let k = -3; k <= 3; k++) P.add('carbon', box(0.02, 0.26, 0.6), k * 0.22, 0.24, -2.2);
      const yE = top(-2.05, 0).p.y;
      for (const sx of [1, -1]) P.add('chrome', cyl(0.06, 0.06, 0.24, 16), 0.12 * sx, yE + 0.05, -2.08, PI / 2 - 0.35);
      d.exhausts = [[0.12, yE + 0.09, -2.2], [-0.12, yE + 0.09, -2.2]];
      d.tails = [[0.6, 0.79, -2.42], [-0.6, 0.79, -2.42]];
    },
  },

  lumiere: {
    z0: 2.27, z1: -2.27, wheels: { R: 0.36, w: 0.32, x: 0.84, zf: 1.38, zr: -1.36 }, rimStyle: { spokes: 6, twin: true }, rim: 0xdfe3ea, caliper: 0x1f5cff,
    body: {
      hw: [[2.27, 0.72], [2.05, 0.92], [1.38, 1.02], [0, 1.0], [-1.36, 1.04], [-2.05, 1.0], [-2.27, 0.92]],
      yt: [[2.27, 0.52], [2.1, 0.66], [1.5, 0.79], [0.9, 0.85], [0, 0.93], [-1.0, 0.99], [-1.9, 0.97], [-2.27, 0.88]],
      yb: [[2.27, 0.25], [2.1, 0.17], [-2.1, 0.17], [-2.27, 0.3]], n: 2.6, nt: 2.2, nb: 4, tw: 0.78, ymf: 0.45,
    },
    cabin: {
      z0: 0.98, z1: -0.98, hw: [[0.98, 0.8], [0, 0.72], [-0.98, 0.62]], yt: [[0.98, 0.84], [0.3, 1.18], [-0.3, 1.2], [-0.98, 0.99]],
      yb: 0.74, tw: 0.55, n: 2.5, nt: 2.2, ws: 0.4, rw: 0.82, bp: null, rb: 0.8, buttress: true,
    },
    hoodZ: 0.98,
    // C-line: z of the C at height y
    cz: spline([[0.22, 0.48], [0.4, 0.12], [0.62, 0.02], [0.82, 0.25], [0.96, 0.62]]),
    details(P, B, S, d) {
      const { top, side } = S;
      const F = (x, y) => ({ p: new THREE.Vector3(x, y, 2.27), n: FWD.clone() });
      // horseshoe grille
      const ring = new THREE.RingGeometry(0.17, 0.215, 40, 1, -PI / 2 + 0.55, PI * 2 - 1.1);
      ring.scale(1, 1.25, 1);
      P.decal('matte', new THREE.CircleGeometry(0.19, 32).scale(1, 1.25, 1), F(0, 0.43), UP, 0.003);
      P.decal('chrome', ring, F(0, 0.43), UP, 0.006);
      for (const sx of [1, -1]) {
        P.decal('matte', slab(ellipse(0.34, 0.16), 0.01), F(0.52 * sx, 0.36), UP, 0.002);
        for (let k = 0; k < 4; k++) {
          const at = top(2.03 - k * 0.02, (0.44 + k * 0.085) * sx);
          P.decal('trim', flat(ellipse(0.075, 0.075, 14)), at, BACK, 0.003);
          P.decal('head', flat(ellipse(0.05, 0.05, 14)), at, BACK, 0.006);
        }
        // C-line
        const pts = [];
        for (let k = 0; k <= 24; k++) {
          const y = 0.24 + (k / 24) * 0.72;
          const at = side(d.cz(y), y, sx);
          pts.push(at.p.clone().addScaledVector(at.n, 0.012));
        }
        P.push('chrome', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.022, 8, false));
        P.decal('matte', slab([[-0.05, 0.22], [0.2, 0.18], [0.24, -0.16], [-0.05, -0.2], [-0.12, 0]], 0.012, sx < 0), side(-0.1, 0.56, sx), UP, 0.002);
        const m = side(0.75, 0.88, sx);
        P.add('paint2', box(0.18, 0.08, 0.12), m.p.x + 0.09 * sx, 0.92, 0.75);
      }
      P.add('carbon', box(1.5, 0.025, 0.3), 0, 0.18, 2.15);
      // spine fin
      for (let z = 0.55; z > -2.0; z -= 0.1) {
        const y = z > -0.95 ? d.cabinYt(z) : top(z, 0).p.y;
        P.add('chrome', box(0.02, 0.025, 0.11), 0, y + 0.008, z);
      }
      const Rr = (x, y) => ({ p: new THREE.Vector3(x, y, -2.27), n: BACK.clone() });
      P.decal('tail', slab(rect(1.72, 0.035), 0.012), Rr(0, 0.8), UP, 0.004);
      P.decal('matte', slab(rect(1.3, 0.24), 0.01), Rr(0, 0.52), UP, 0.002);
      for (const xx of [-0.18, -0.06, 0.06, 0.18]) P.add('chrome', cyl(0.05, 0.05, 0.12, 16), xx, 0.38, -2.25, PI / 2);
      P.add('paint2', box(1.6, 0.025, 0.36), 0, top(-1.9, 0).p.y + 0.015, -1.9, 0.05);
      for (let k = -2; k <= 2; k++) P.add('carbon', box(0.02, 0.12, 0.3), k * 0.25, 0.22, -2.15);
      d.exhausts = [[0.12, 0.38, -2.33], [-0.12, 0.38, -2.33]];
      d.tails = [[0.6, 0.8, -2.29], [-0.6, 0.8, -2.29]];
    },
  },
};

// ---------------------------------------------------------------- builder
const silMat = new THREE.MeshBasicMaterial({ color: 0x0c1022 });

/**
 * build a car
 * @param def car data (from data.js)
 * @param paint {color, livery}
 */
export function buildCar(def, paint = {}) {
  const spec = SPECS[def.id];
  const d = { ...spec, exhausts: [], tails: [] };
  const livery = def.liveries[paint.livery || 0] || def.liveries[0];
  const livType = livType_(def.id, paint.livery || 0);
  const M = makeMats(paint.color || def.paints[0], livery[1], { rim: spec.rim, caliper: spec.caliper });
  const car = new THREE.Group();
  const body = new THREE.Group();
  car.add(body);

  const { R } = spec.wheels;
  // body profile with wheel arches carved into the lower edge
  const ybBase = fn(spec.body.yb), ytF = fn(spec.body.yt);
  const arch = (z) => {
    let y = ybBase(z);
    for (const wz of [spec.wheels.zf, spec.wheels.zr]) {
      const r = R + 0.075, dz = Math.abs(z - wz);
      if (dz < r) y = Math.max(y, Math.min(R + Math.sqrt(r * r - dz * dz), ytF(z) - 0.1));
    }
    return y;
  };
  const sec = section({ ...spec.body, yb: arch, z0: spec.z0, z1: spec.z1 });
  const ST = surfTools(sec);
  const ymFn = sec.ym;

  const Cs = spec.cabin, cabHw = fn(Cs.hw);
  const bodyMat = (x, y, z, a) => {
    const isTop = Math.sin(a) > 0.55;
    // the part of the body top that sits inside the greenhouse is cabin interior
    if (isTop && z < Cs.z0 - 0.12 && z > Cs.z1 + 0.08 && Math.abs(x) < cabHw(z) * Cs.tw * 0.95) return 2;
    switch (livType) {
      case 'stripe': return isTop && Math.abs(x) < 0.17 && Math.abs(x) > 0.04 ? 1 : 0;
      case 'hood': return isTop && z > spec.hoodZ - 0.05 ? 1 : 0;
      case 'lower': return y < ymFn(z) - 0.04 ? 1 : 0;
      case 'side': return !isTop && Math.abs(y - (ymFn(z) + 0.06)) < 0.035 ? 1 : 0;
      case 'twotone': return z > (spec.cz ? spec.cz(Math.min(0.96, Math.max(0.24, y))) : 0) ? 1 : 0;
      default: return 0;
    }
  };
  const bodyGeo = loft(sec, { stations: 120, seg: 36, mat: bodyMat, capMat: (front) => (livType === 'twotone' && front ? 1 : livType === 'lower' ? 1 : 0) });
  body.add(new THREE.Mesh(bodyGeo, [M.paint, M.paint2, M.interior]));

  // cabin / greenhouse
  const C = spec.cabin;
  const csec = section({ hw: C.hw, yt: C.yt, yb: C.yb, tw: C.tw, n: C.n, nt: C.nt, nb: 3, ymf: 0.3, z0: C.z0, z1: C.z1 });
  d.cabinYt = fn(C.yt);
  const cabMat = (x, y, z, a, u) => {
    const off = Math.abs(a - PI / 2);
    if (Math.sin(a) < 0.05) return 0;
    const isRoof = off < C.rb;
    const stripe = livType === 'stripe' && Math.abs(x) < 0.17 && Math.abs(x) > 0.04 ? 1 : 0;
    if (C.canopy) {
      if (u < C.ws) return 3;
      if (isRoof) return stripe || 0;
      return 3;
    }
    if (u < C.ws) return off < C.rb + 0.18 && off > C.rb - 0.02 ? 2 : off < C.rb ? 3 : 3;
    if (u > C.rw) return isRoof ? 3 : C.buttress ? (livType === 'twotone' ? 0 : 0) : 2;
    if (isRoof) return stripe || 0;
    if (C.bp && Math.abs(u - C.bp) < 0.035) return 2;
    if (off < C.rb + 0.12) return 2; // roof rails
    return 3;
  };
  const cabGeo = loft(csec, { stations: 50, seg: 32, mat: cabMat, caps: false });
  const cabMats = [livType === 'twotone' ? M.paint2 : M.paint, M.paint2, M.trim, M.glass];
  body.add(new THREE.Mesh(cabGeo, cabMats));

  // fender pods where the wheel would poke through the bodywork
  const P = new Parts();
  const { x: wx, w: ww } = spec.wheels;
  const bodyHw = fn(spec.body.hw);
  for (const wz of spec.noPods ? [] : [spec.wheels.zf, spec.wheels.zr]) {
    const surfaceY = ST.top(wz, wx + ww / 2 - 0.04).p.y;
    if (surfaceY > 2 * R + 0.06) continue;
    const r = R + 0.075, len = 2 * r + 0.55, peak = 2 * R + 0.1;
    const pw = 0.27;
    const podSec = section({
      hw: [[wz + len / 2, 0.06], [wz + len / 2 - 0.25, pw * 0.85], [wz, pw], [wz - len / 2 + 0.25, pw * 0.85], [wz - len / 2, 0.06]],
      yt: [[wz + len / 2, ytF(wz + len / 2) - 0.05], [wz + r * 0.7, peak - 0.02], [wz, peak], [wz - r * 0.7, peak - 0.02], [wz - len / 2, ytF(wz - len / 2) - 0.05]],
      yb: (z) => { const dz = Math.abs(z - wz); return dz < r ? R + Math.sqrt(r * r - dz * dz) : Math.max(0.32, ybBase(z) + 0.1); },
      n: 2.6, nt: 2.2, nb: 4, tw: 0.75, ymf: 0.35, z0: wz + len / 2, z1: wz - len / 2,
    });
    const podGeo = loft(podSec, { stations: 40, seg: 24, mat: (x, y, z, a) => bodyMat(x + wx, y, z, a) });
    for (const sx of [1, -1]) {
      const m = new THREE.Mesh(podGeo, [M.paint, M.paint2, M.paint]);
      m.position.x = sx * (bodyHw(wz) - pw * 0.8);
      body.add(m);
    }
  }
  // interior block + wheel arch liners
  const cl = C.z0 - C.z1;
  const floorY = fn(spec.body.yb)(0) + 0.12;
  P.add('interior', box(fn(C.hw)((C.z0 + C.z1) / 2) * 1.5, 0.12, cl * 0.75), 0, floorY, (C.z0 + C.z1) / 2);
  for (const wz of [spec.wheels.zf, spec.wheels.zr]) {
    const r = R + 0.07;
    P.add('matte', new THREE.CylinderGeometry(r, r, bodyHw(wz) * 1.9, 24, 1, true, 0, PI), 0, R, wz, 0, 0, PI / 2);
  }
  // underbody
  P.add('matte', box(1.6, 0.05, (spec.z0 - spec.z1) * 0.8), 0, 0.2, 0);
  spec.details(P, body, ST, d);

  // cockpit (dash, wheel, seats, A-pillars) – visible through glass and in first person
  const cockpit = new THREE.Group();
  const cz = C.z0 - cl * 0.55;
  const headY = fn(C.yt)(cz) - 0.2;
  const dashZ = C.z0 - cl * 0.2;
  const dashY = fn(spec.body.yt)(dashZ) - 0.06;
  const cw = fn(C.hw), cyt = fn(C.yt);
  P.add('interior', box(cw(dashZ) * 1.6, 0.14, 0.4), 0, dashY - 0.07, dashZ);
  P.add('interior', box(0.26, 0.22, 0.9), 0, dashY - 0.25, dashZ - 0.55);
  const seatTop = Math.min(cyt(cz - 0.25) - 0.12, floorY + 0.75);
  for (const sx of [1, -1]) {
    P.add('interior', box(0.46, 0.12, 0.5), 0.37 * sx, floorY + 0.14, cz + 0.05);
    const bh = seatTop - (floorY + 0.14);
    P.add('interior', box(0.46, bh, 0.12), 0.37 * sx, floorY + 0.14 + bh / 2, cz - 0.25, -0.18);
  }
  // A-pillars (inside view), following the cabin surface
  const CT = surfTools(csec);
  const zA0 = C.z0 - 0.04, zA1 = C.z0 - cl * C.ws;
  for (const sx of [1, -1]) {
    const aa = PI / 2 - (C.rb + 0.08);
    const a = CT.P(zA0, aa); a.x *= 0.94 * sx; a.y -= 0.02;
    const b = CT.P(zA1, aa); b.x *= 0.94 * sx; b.y -= 0.03;
    beam(P, 'trimIn', a, b, 0.06, 0.05);
  }
  const wheel = new THREE.Group();
  const swTorus = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 10, 32), M.interior);
  wheel.add(swTorus);
  const spoke = new THREE.Mesh(box(0.34, 0.03, 0.02), M.interior);
  wheel.add(spoke);
  const spoke2 = new THREE.Mesh(box(0.03, 0.17, 0.02), M.interior);
  spoke2.position.y = -0.08;
  wheel.add(spoke2);
  const accent = new THREE.Mesh(box(0.05, 0.015, 0.025), M.accent);
  accent.position.y = 0.18;
  wheel.add(accent);
  wheel.position.set(0.37, headY - 0.36, dashZ - 0.32);
  wheel.rotation.x = -0.45;
  wheel.scale.setScalar(0.85);
  cockpit.add(wheel);
  body.add(cockpit);

  M.trimIn = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.7, side: THREE.DoubleSide });
  P.build(M, body);

  const wheels = addWheels(car, M, { wheels: spec.wheels, rimStyle: spec.rimStyle });

  // contact shadow
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, (spec.z0 - spec.z1) + 0.8), shadowMat());
  sh.rotation.x = -PI / 2;
  sh.position.y = 0.02;
  sh.renderOrder = -1;
  car.add(sh);

  car.userData = {
    def, M, body, wheels, steerWheel: wheel, cockpit,
    exhausts: d.exhausts.map((e) => new THREE.Vector3(...e)),
    tails: d.tails.map((e) => new THREE.Vector3(...e)),
    head: new THREE.Vector3(0.37, headY + 0.02, cz + 0.05),
    dash: new THREE.Vector3(0.37, dashY + 0.06, dashZ - 0.12),
    length: spec.z0 - spec.z1, shadow: sh,
  };
  return car;
}

function livType_(id, idx) {
  const map = {
    kaze: [null, 'stripe', 'hood'], toro: [null, 'lower', 'side'], rossa: [null, 'stripe', 'stripe'],
    spectre: [null, 'lower', 'stripe'], lumiere: ['twotone', null, 'side'],
  };
  return (map[id] || [])[idx] || null;
}

let _shadowMat = null;
function shadowMat() {
  if (_shadowMat) return _shadowMat;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 64, 4, 32, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,0.85)');
  grd.addColorStop(0.55, 'rgba(0,0,0,0.55)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 128);
  _shadowMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
  return _shadowMat;
}

export function setPaintColor(car, color) {
  car.userData.M.paint.color.set(color);
}

export function setSilhouette(car, on) {
  car.traverse((o) => {
    if (!o.isMesh || o === car.userData.shadow) return;
    if (on) {
      if (!o.userData.orig) o.userData.orig = o.material;
      o.material = Array.isArray(o.userData.orig) ? o.userData.orig.map(() => silMat) : silMat;
    } else if (o.userData.orig) {
      o.material = o.userData.orig;
      delete o.userData.orig;
    }
  });
}

export function disposeCar(car) {
  car.traverse((o) => {
    if (o.isMesh && o.geometry && !o.geometry.userData.shared) {
      let shared = false;
      for (const v of wheelCache.values()) if (Object.values(v).includes(o.geometry)) shared = true;
      if (!shared) o.geometry.dispose();
    }
  });
}

// ---------------------------------------------------------------- traffic
const TRAFFIC_TYPES = ['sedan', 'hatch', 'suv', 'van', 'truck'];
const trafficGeoCache = {};
function trafficGeos(type) {
  if (trafficGeoCache[type]) return trafficGeoCache[type];
  const T = {
    sedan: { L: 4.5, hw: 0.88, yt: 0.95, roof: 1.42, cab: [0.7, -1.3] },
    hatch: { L: 3.9, hw: 0.84, yt: 0.95, roof: 1.48, cab: [0.6, -1.85] },
    suv: { L: 4.7, hw: 0.95, yt: 1.15, roof: 1.78, cab: [0.85, -2.2] },
    van: { L: 5.0, hw: 0.98, yt: 1.2, roof: 2.15, cab: [1.6, -2.45] },
    truck: { L: 7.5, hw: 1.15, yt: 1.4, roof: 2.6, cab: [3.0, 1.6] },
  }[type];
  const z0 = T.L / 2, z1 = -T.L / 2;
  const sec = section({ hw: T.hw, yt: [[z0, T.yt - 0.3], [z0 - 0.3, T.yt], [z1, T.yt]], yb: 0.32, n: 5, nt: 3, tw: 0.92, ymf: 0.5, z0, z1 });
  const body = loft(sec, { stations: 18, seg: 16 });
  const [c0, c1] = T.cab;
  const csec = section({ hw: T.hw * 0.92, yt: [[c0, T.yt - 0.05], [c0 - 0.5, T.roof], [c1 + 0.3, T.roof], [c1, T.roof - 0.1]], yb: T.yt - 0.2, n: 4, tw: 0.85, ymf: 0.2, z0: c0, z1: c1 });
  const cabin = loft(csec, { stations: 12, seg: 16, mat: (x, y, z, a) => (Math.abs(a - PI / 2) < 0.9 ? 0 : 1) });
  const P = new Parts();
  for (const sx of [1, -1]) {
    P.add('head', box(0.3, 0.1, 0.03), 0.6 * sx, T.yt - 0.2, z0 + 0.005);
    P.add('tail', box(0.3, 0.12, 0.03), 0.65 * sx, T.yt - 0.15, z1 - 0.005);
  }
  if (type === 'truck') P.add('box', box(2.4, 2.6, 5.2), 0, 1.75, -1.0);
  const extra = {};
  for (const k of Object.keys(P.g)) extra[k] = mergeGeometries(P.g[k], false);
  const wheel = cyl(0.33, 0.33, 0.24, 14).rotateZ(PI / 2);
  trafficGeoCache[type] = { body, cabin, extra, wheel, T };
  return trafficGeoCache[type];
}

const trafficShared = {};
function tMats() {
  if (trafficShared.glass) return trafficShared;
  trafficShared.glass = new THREE.MeshStandardMaterial({ color: 0x0a0e14, metalness: 0.6, roughness: 0.1, envMap: ENV });
  trafficShared.head = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d0, emissiveIntensity: 2.5 });
  trafficShared.tail = new THREE.MeshStandardMaterial({ color: 0x300, emissive: 0xff2020, emissiveIntensity: 1.6 });
  trafficShared.rubber = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
  trafficShared.box = new THREE.MeshStandardMaterial({ color: 0xd8dde4, roughness: 0.6, metalness: 0.2, envMap: ENV });
  return trafficShared;
}

export function buildTraffic(type, color) {
  type = type || TRAFFIC_TYPES[Math.floor(Math.random() * TRAFFIC_TYPES.length)];
  const G = trafficGeos(type);
  const S = tMats();
  const paint = new THREE.MeshStandardMaterial({ color, metalness: 0.5, roughness: 0.35, envMap: ENV, envMapIntensity: 1 });
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  body.add(new THREE.Mesh(G.body, paint));
  body.add(new THREE.Mesh(G.cabin, [paint, S.glass]));
  for (const k of Object.keys(G.extra)) body.add(new THREE.Mesh(G.extra[k], S[k]));
  const L = G.T.L;
  const wz = type === 'truck' ? [L / 2 - 1.1, -L / 2 + 1.2, -L / 2 + 2.4] : [L / 2 - 0.9, -L / 2 + 0.9];
  for (const z of wz) for (const sx of [1, -1]) {
    const w = new THREE.Mesh(G.wheel, S.rubber);
    w.position.set(sx * (G.T.hw - 0.1), 0.33, z);
    g.add(w);
  }
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, L + 0.6), shadowMat());
  sh.rotation.x = -PI / 2;
  sh.position.y = 0.02;
  g.add(sh);
  g.userData = { type, length: L, halfWidth: G.T.hw, body };
  return g;
}
export { TRAFFIC_TYPES };
