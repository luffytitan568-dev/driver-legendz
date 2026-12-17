// Track definitions + procedural neon city builder.
import * as THREE from 'three';

const UPV = new THREE.Vector3(0, 1, 0);
// Road widths. Everything lateral is written for the original 22 m road and multiplied by ROAD_SCALE.
export const ROAD_SCALE = 2.5;
export const HALF_W = 11 * ROAD_SCALE; // road half width: 55 m road, 8 lanes
export const LANE_COUNT = 8;
export const LANES = Array.from({ length: LANE_COUNT }, (_, i) => -HALF_W + (i + 0.5) * ((2 * HALF_W) / LANE_COUNT));
export const SC_HALF = 5 * ROAD_SCALE; // shortcut half width
export const SC_OFF = HALF_W + 2 * ROAD_SCALE; // shortcut centre offset from main centre at the junctions
export const SC_SPLIT = SC_OFF - SC_HALF; // a car past this lateral line at the junction takes the shortcut
const SC_GAP = 55 * 1.5; // length the shortcut runs beside the main road
const TAPER = 40 * 1.5;
const LAYOUT_STRETCH = 1.6; // layouts grow with the road so tight corners keep a sane radius

export const TRACKS = {
  // Shorter, technical night circuit (~5.3 km)
  metro: {
    id: 'metro', name: 'NEON METRO', sub: 'Night circuit · tunnel · chicane · crest jump · hairpin · 5.3 km', scale: 1.17, pace: 0.8,
    pts: [[0, 0, -300], [0, 0, -80], [0, 0, 120], [30, 0, 215], [95, 0, 255],
      [150, 0, 232], [200, 0, 272], [250, 0, 236], [300, 0, 270], // chicane
      [370, 6, 300], [440, 14, 316], [480, 20, 308], [505, 22, 298], [535, 15, 278], // climb + crest
      [600, 7, 222], [648, 2, 135], [660, 0, 62], [628, 0, 14], [570, 0, 16], [515, 0, 48], // drop into hairpin
      [455, 0, 38], [405, 0, -12], [352, 0, -80], [396, 0, -150], [346, 0, -216], [392, 0, -282], // S-bends
      [342, 0, -362], [300, 0, -440], [220, 0, -545], [90, 0, -585], [-10, 0, -525], [-45, 0, -430]],
    tunnels: [[[0, -200], [0, 40]]],
    narrow: [[[150, 232], [300, 270], 7], [[352, -80], [392, -282], 7.5]],
    shortcuts: [
      { from: [648, 135], to: [455, 38], via: [[565, 0, 85]], gap: 32 },
      { from: [300, -440], to: [-10, -525], via: [[140, 0, -482]], reach: 0.25 },
    ],
    ramps: [
      { at: [0, -215], x0: -11, x1: -1, h: 1.3, len: 14, type: 'roll' },
      { at: [455, 38], x0: -11, x1: 11, h: 1.4, len: 14, type: 'jump' },
      { at: [220, -545], x0: -11, x1: 11, h: 1.5, len: 16, type: 'jump' },
      { at: [-45, -430], x0: 1, x1: 11, h: 1.3, len: 14, type: 'roll' },
    ],
    obstacles: [[200, 272, 3.8], [250, 236, -3.8], [396, -150, -4.2], [346, -216, 4.2], [570, 16, 5], [90, -585, -5]],
    pickups: [[0, -250, 6], [0, 60, -4], [95, 255, 0], [440, 316, 0], [600, 222, -5], [405, -12, 0], [342, -362, 0], [140, -482, 0], [-10, -525, 5], [520, 85, 0]],
    palette: { skyTop: 0x05030f, skyMid: 0x1a0838, horizon: 0x5a1a6a, fog: 0x1b0d33, fogDensity: 0.0016, neonL: 0x19f0ff, neonR: 0xff2bd6, lamp: 0xffb060, ground: 0x0a0a12, warm: 0.55 },
  },
  // Longer, flowing dusk circuit with a big bridge (~7.1 km)
  harbor: {
    id: 'harbor', name: 'SUNSET HARBOR', sub: 'Dusk docks · bay bridge · crest drop · hairpin · 7.1 km', scale: 1.45, pace: 0.9,
    pts: [[0, 0, 0], [0, 0, 260], [-25, 0, 380], [-90, 0, 450],
      [-160, 0, 430], [-215, 0, 475], [-275, 0, 435], [-335, 0, 478], // chicane
      [-420, 3, 480], [-520, 9, 430], [-590, 14, 340], [-620, 17, 220], [-625, 18, 100], // bay bridge
      [-618, 20, 40], [-605, 23, -12], [-588, 15, -60], [-565, 5, -112], // crest + drop
      [-578, 0, -200], [-548, 0, -266], [-482, 0, -272], [-445, 0, -205], // hairpin
      [-400, 0, -150], [-330, 0, -172], [-280, 0, -122], [-215, 0, -152], // wiggle
      [-180, 0, -240], [-160, 0, -360], [-80, 0, -440], [30, 0, -430], [90, 0, -340], [95, 0, -220], [45, 0, -120], [10, 0, -60]],
    tunnels: [],
    narrow: [[[-160, 430], [-335, 478], 7], [[-330, -172], [-215, -152], 7.5]],
    shortcuts: [
      { from: [-565, -112], to: [-445, -205], via: [[-512, 0, -175]], gap: 28 },
      { from: [-180, -240], to: [90, -340], via: [[-40, 0, -330]] },
    ],
    ramps: [
      { at: [0, 120], x0: 1, x1: 11, h: 1.3, len: 14, type: 'roll' },
      { at: [-625, 140], x0: -11, x1: 11, h: 1.6, len: 16, type: 'jump' },
      { at: [-400, -150], x0: -11, x1: 11, h: 1.4, len: 14, type: 'jump' },
      { at: [30, -430], x0: -11, x1: -1, h: 1.3, len: 14, type: 'roll' },
      { at: [95, -220], x0: -11, x1: 11, h: 1.5, len: 16, type: 'jump' },
    ],
    obstacles: [[-215, 475, 3.8], [-275, 435, -3.8], [-280, -122, 4.2], [-215, -152, -4.2], [-80, -440, -5], [-482, -272, 5]],
    pickups: [[0, 60, -6], [-90, 450, 4], [-420, 480, 0], [-620, 220, 5], [-590, -60, 0], [-445, -205, 0], [-215, -152, 3], [-160, -360, 6], [-40, -330, 0], [90, -340, 0], [45, -120, -5]],
    palette: { skyTop: 0x1a1450, skyMid: 0x7a2a6a, horizon: 0xff7a3a, fog: 0x6a3060, fogDensity: 0.0013, neonL: 0xffb02e, neonR: 0x19f0ff, lamp: 0xffd090, ground: 0x15101c, warm: 0.75 },
  },
};

// Layouts are sketched in a compact grid, then each track is scaled horizontally to its target lap length.
// Lateral values (narrow half widths, ramp spans, obstacle/pickup offsets) are scaled with the road.
for (const t of Object.values(TRACKS)) {
  const k = (t.scale || 1) * LAYOUT_STRETCH, R = ROAD_SCALE;
  const xz = (p) => [p[0] * k, p[1] * k];
  t.pts = t.pts.map(([x, y, z]) => [x * k, y, z * k]);
  t.tunnels = t.tunnels.map(([a, b]) => [xz(a), xz(b)]);
  t.narrow = (t.narrow || []).map(([a, b, h]) => [xz(a), xz(b), h * R]);
  t.shortcuts = t.shortcuts.map((s) => ({ ...s, gap: s.gap ? s.gap * 1.5 : undefined, from: xz(s.from), to: xz(s.to), via: s.via.map(([x, y, z]) => [x * k, y, z * k]) }));
  t.ramps = t.ramps.map((r) => ({ ...r, at: xz(r.at), x0: r.x0 * R, x1: r.x1 * R, len: r.len * 1.3 }));
  t.obstacles = (t.obstacles || []).map(([x, z, l]) => [x * k, z * k, l * R]);
  t.pickups = t.pickups.map(([x, z, l]) => [x * k, z * k, l * R]);
}

// ---------------------------------------------------------------- Path
export class Path {
  constructor(points, closed, step = 2) {
    this.closed = closed;
    this.curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal');
    this.length = this.curve.getLength();
    const n = Math.max(8, Math.ceil(this.length / step));
    this.n = n;
    this.ds = this.length / n;
    const pts = this.curve.getSpacedPoints(n);
    for (const p of pts) if (p.y < 0) p.y = 0; // spline overshoot must not dip below ground
    this.pos = pts;
    this.tan = [];
    this.right = [];
    this.psi = [];
    for (let i = 0; i <= n; i++) {
      const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
      const b = pts[closed ? (i + 1) % n : Math.min(n, i + 1)];
      const t = b.clone().sub(a).normalize();
      this.tan.push(t);
      const h = new THREE.Vector3(t.x, 0, t.z).normalize();
      this.right.push(new THREE.Vector3().crossVectors(h, UPV).normalize());
      this.psi.push(Math.atan2(t.x, t.z));
    }
    this.kappa = [];
    for (let i = 0; i <= n; i++) {
      const i0 = closed ? (i - 2 + n) % n : Math.max(0, i - 2), i1 = closed ? (i + 2) % n : Math.min(n, i + 2);
      let d = this.psi[i1] - this.psi[i0];
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.kappa.push(d / (this.ds * ((i1 - i0 + n) % n || 4)));
    }
  }
  wrap(s) {
    if (this.closed) { s %= this.length; if (s < 0) s += this.length; return s; }
    return Math.max(0, Math.min(this.length - 0.001, s));
  }
  // fills out {pos, tan, right, psi, kappa}
  sample(s, out) {
    s = this.wrap(s);
    const f = s / this.ds;
    const i = Math.min(this.n - 1, Math.floor(f));
    const t = f - i;
    out.pos.lerpVectors(this.pos[i], this.pos[i + 1], t);
    out.tan.lerpVectors(this.tan[i], this.tan[i + 1], t).normalize();
    out.right.lerpVectors(this.right[i], this.right[i + 1], t).normalize();
    let dp = this.psi[i + 1] - this.psi[i];
    while (dp > Math.PI) dp -= Math.PI * 2;
    while (dp < -Math.PI) dp += Math.PI * 2;
    out.psi = this.psi[i] + dp * t;
    out.kappa = this.kappa[i] * (1 - t) + this.kappa[i + 1] * t;
    return out;
  }
  nearest(x, z) {
    let best = 0, bd = Infinity;
    for (let i = 0; i < this.n; i++) {
      const p = this.pos[i], d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best * this.ds;
  }
}
export const newFrame = () => ({ pos: new THREE.Vector3(), tan: new THREE.Vector3(), right: new THREE.Vector3(), psi: 0, kappa: 0 });

// ---------------------------------------------------------------- textures
function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}

function asphaltTex(sc) {
  // main road: 8 lanes across the texture width (shortcut: 2 lanes), lines kept thin for the wide road
  const lanes = sc ? 2 : LANE_COUNT;
  const t = canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = sc ? '#26211e' : '#17181d';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 18000; i++) {
      const v = 18 + Math.random() * 30;
      g.fillStyle = `rgba(${v},${v},${v + 4},${Math.random() * 0.5})`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    // tyre streaks: two per lane
    g.globalAlpha = 0.16;
    for (let l = 0; l < lanes; l++) for (const o of [0.3, 0.7]) { g.fillStyle = '#050507'; g.fillRect(((l + o) / lanes) * w - 8, 0, 16, h); }
    g.globalAlpha = 1;
    g.fillStyle = sc ? '#e0a020' : '#d8dde6';
    g.fillRect(0.012 * w, 0, 5, h);
    g.fillRect(0.988 * w - 5, 0, 5, h);
    for (let l = 1; l < lanes; l++) {
      const u = l / lanes;
      if (!sc && l === lanes / 2) { g.fillStyle = '#f2c21a'; g.fillRect(u * w - 8, 0, 5, h); g.fillRect(u * w + 3, 0, 5, h); g.fillStyle = '#d8dde6'; continue; }
      g.fillRect(u * w - 2, 0, 4, h * 0.45);
    }
  });
  t.wrapT = THREE.RepeatWrapping;
  t.wrapS = THREE.ClampToEdgeWrapping;
  return t;
}
function roughTex() {
  const t = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = 'rgb(150,150,150)';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = 10 + Math.random() * 40;
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, 'rgb(15,15,15)');
      grd.addColorStop(1, 'rgba(150,150,150,0)');
      g.fillStyle = grd;
      g.beginPath(); g.ellipse(x, y, r, r * 2.2, 0, 0, Math.PI * 2); g.fill();
    }
  }, { linear: true });
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}
function windowsTex(warm) {
  return canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#07080d';
    g.fillRect(0, 0, w, h);
    const cols = 8, rows = 24, cw = w / cols, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const litRow = Math.random() < 0.85;
      for (let c = 0; c < cols; c++) {
        if (r === rows - 1 || c === 0) continue;
        const lit = litRow && Math.random() < 0.38;
        const tint = Math.random() < warm ? ['#ffcf8a', '#ffd9a0', '#ffb870'] : ['#9fd8ff', '#c6e6ff', '#7ff0ff'];
        g.fillStyle = lit ? tint[(Math.random() * 3) | 0] : '#11131c';
        g.globalAlpha = lit ? 0.6 + Math.random() * 0.4 : 1;
        g.fillRect(c * cw + 3, r * rh + 4, cw - 6, rh - 8);
      }
    }
    g.globalAlpha = 1;
  }, { repeat: true });
}
function glowTex(color = '#ffffff') {
  return canvasTex(128, 128, (g, w, h) => {
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, color);
    grd.addColorStop(0.35, color + '88');
    grd.addColorStop(1, color + '00');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });
}
function gradTex() {
  return canvasTex(128, 4, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, 0);
    grd.addColorStop(0, 'rgba(255,255,255,0)');
    grd.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });
}
const SIGN_WORDS = ['KAIJU RAMEN', 'NOVA', 'VOLTAGE', 'ZENITH', 'HOTEL 88', 'NEON PALACE', 'SKYLINE', 'ARCADE', 'OVERDRIVE', 'CYBER CAFE', 'PULSE', 'MIDNIGHT', 'TURBO', 'SUSHI 24', 'LUCKY', 'APEX'];
const SIGN_COLORS = ['#ff2bd6', '#19f0ff', '#ffe23a', '#7cff4f', '#ff5a3a', '#a052ff'];
function signTex(text, color) {
  return canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = 'rgba(5,4,12,0.85)';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = color;
    g.lineWidth = 5;
    g.shadowColor = color;
    g.shadowBlur = 18;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.font = 'italic 900 70px Saira, Arial Black, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#fff';
    g.fillText(text, w / 2, h / 2 + 4);
    g.shadowBlur = 0;
    g.fillStyle = color;
    g.globalAlpha = 0.5;
    g.fillText(text, w / 2, h / 2 + 4);
  });
}
function chevronTex() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#111';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd21a';
    for (let k = 0; k < 4; k++) {
      const y = k * 64;
      g.beginPath(); g.moveTo(0, y + 64); g.lineTo(w / 2, y + 16); g.lineTo(w, y + 64); g.lineTo(w, y + 40); g.lineTo(w / 2, y - 8); g.lineTo(0, y + 40); g.fill();
    }
  });
}
function checkerTex() {
  return canvasTex(512, 128, (g, w, h) => {
    const s = 32;
    for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) { g.fillStyle = ((x + y) / s) % 2 ? '#fff' : '#111'; g.fillRect(x, y, s, s); }
    g.fillStyle = 'rgba(10,10,20,0.85)';
    g.fillRect(w * 0.12, 20, w * 0.76, h - 40);
    g.font = 'italic 900 46px Saira, Arial Black, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#c29aff'; g.shadowColor = '#8b45ff'; g.shadowBlur = 16;
    g.fillText('DRIVER LEGENDZ', w / 2, h / 2 + 3);
  });
}

// ---------------------------------------------------------------- geometry helpers
// Extrude a cross-section profile [[x, y], ...] (x = lateral, right positive) along path from s0..s1.
// profile may be a function of s returning the array.
function extrude(path, profile, s0, s1, step = 4, vScale = 16, uFn = null) {
  const prof = typeof profile === 'function' ? profile : () => profile;
  const fr = newFrame();
  const n = Math.max(1, Math.ceil((s1 - s0) / step));
  const pos = [], uv = [], idx = [];
  let m = 0;
  for (let i = 0; i <= n; i++) {
    const s = s0 + ((s1 - s0) * i) / n;
    path.sample(s, fr);
    const p = prof(s);
    m = p.length;
    for (let k = 0; k < m; k++) {
      const [x, y] = p[k];
      pos.push(fr.pos.x + fr.right.x * x, fr.pos.y + y, fr.pos.z + fr.right.z * x);
      uv.push(uFn ? uFn(x, k) : k / (m - 1), s / vScale);
    }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < m - 1; k++) {
    const a = i * m + k, b = a + 1, c = a + m, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function rangesMinus(L, cuts) {
  // returns [[a,b]...] covering 0..L excluding cuts (cuts may wrap)
  const norm = [];
  for (let [a, b] of cuts) {
    if (a < 0) { norm.push([a + L, L]); a = 0; }
    if (b > L) { norm.push([0, b - L]); b = L; }
    norm.push([a, b]);
  }
  norm.sort((p, q) => p[0] - q[0]);
  const out = [];
  let cur = 0;
  for (const [a, b] of norm) { if (a > cur) out.push([cur, a]); cur = Math.max(cur, b); }
  if (cur < L) out.push([cur, L]);
  return out;
}

// ---------------------------------------------------------------- Track
export class Track {
  constructor(def, quality = 'high') {
    this.def = def;
    this.quality = quality;
    this.main = new Path(def.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)), true, 2);
    this.L = this.main.length;
    this.group = new THREE.Group();
    this.pal = def.palette;
    this.fr = newFrame();
    const near = (p) => this.main.nearest(p[0], p[1]);
    this._setupShortcuts();
    this.tunnels = def.tunnels.map(([a, b]) => [near(a), near(b)]);
    this.narrow = (def.narrow || []).map(([a, b, half]) => ({ s0: near(a), s1: near(b), half }));
    this.ramps = def.ramps.map((r) => ({ ...r, s0: near(r.at) }));
    this.pickups = def.pickups.map(([x, z, lat]) => ({ s: this.main.nearest(x, z), x: lat, taken: 0, path: 0 }));
    this.obstacles = (def.obstacles || []).map(([x, z, lat]) => ({ s: this.main.nearest(x, z), x: lat, hw: 1.15, len: 2.6 }));
    this.build();
  }

  // signed distance a-b along the closed main loop
  dS(a, b) { let d = a - b; const L = this.L; if (d > L / 2) d -= L; if (d < -L / 2) d += L; return d; }

  _setupShortcuts() {
    const m = this.main;
    this.shortcuts = this.def.shortcuts.map((d, i) => {
      const gap = d.gap || SC_GAP;
      const sA = m.nearest(d.from[0], d.from[1]);
      const sB = m.nearest(d.to[0], d.to[1]);
      const fa = m.sample(sA, newFrame()), fb = m.sample(sB, newFrame());
      const chord = new THREE.Vector3().subVectors(fb.pos, fa.pos);
      const side = d.side || Math.sign(chord.dot(fa.right)) || 1;
      // one smooth cubic from the peel-off to the merge, leaving and joining tangent to the main road
      const p0 = fa.pos.clone().addScaledVector(fa.right, side * SC_OFF);
      const p1 = fb.pos.clone().addScaledVector(fb.right, side * SC_OFF);
      const reach = p0.distanceTo(p1) * (d.reach || 0.5);
      const t0 = new THREE.Vector3(fa.tan.x, 0, fa.tan.z).normalize(), t1 = new THREE.Vector3(fb.tan.x, 0, fb.tan.z).normalize();
      const bez = new THREE.CubicBezierCurve3(p0, p0.clone().addScaledVector(t0, reach), p1.clone().addScaledVector(t1, -reach), p1);
      const n = Math.max(12, Math.round(bez.getLength() / 6));
      const pts = bez.getSpacedPoints(n);
      pts.forEach((p, i) => { p.y = Math.max(0, p0.y + (p1.y - p0.y) * (i / n)); });
      const path = new Path(pts, false, 2);
      return { id: i + 1, path, sA, sB, side, gap, len: path.length, span: (sB - sA + this.L) % this.L };
    });
  }

  // main-loop road half width before shortcut junctions (narrow sections taper in/out)
  baseHalf(s) {
    let w = HALF_W;
    const T = 30;
    for (const n of this.narrow) {
      const a = this.dS(s, n.s0), b = this.dS(n.s1, s);
      const span = (n.s1 - n.s0 + this.L) % this.L;
      if (a < -T || b < -T || a > span + T) continue;
      const k = Math.min(1, Math.min(a + T, b + T) / T);
      w = Math.min(w, HALF_W + (n.half - HALF_W) * k);
    }
    return w;
  }

  // walls for path (0 = main, n = shortcut n): returns [left, right] as positive distances
  walls(path, s) {
    if (path > 0) return [SC_HALF, SC_HALF];
    const base = this.baseHalf(s);
    let L = base, R = base;
    for (const sc of this.shortcuts) {
      const dA = this.dS(s, sc.sA), dB = this.dS(s, sc.sB);
      let w = null;
      if (dA > -TAPER && dA <= 0) w = base + (SC_OFF + SC_HALF - base) * (1 + dA / TAPER);
      else if (dA > 0 && dA < sc.gap) w = SC_OFF - SC_HALF;
      if (dB > -sc.gap && dB <= 0) w = SC_OFF - SC_HALF;
      else if (dB > 0 && dB < TAPER) w = base + (SC_OFF + SC_HALF - base) * (1 - dB / TAPER);
      if (w !== null) { if (sc.side > 0) R = w; else L = w; }
    }
    return [L, R];
  }

  // main-loop position equivalent of a racer on any path
  mainS(path, s) {
    if (path === 0) return s;
    const sc = this.shortcuts[path - 1];
    return (sc.sA + (s / sc.len) * sc.span) % this.L;
  }

  inTunnel(path, s) {
    if (path > 0) return false;
    for (const [a, b] of this.tunnels) if (s >= a && s <= b) return true;
    return false;
  }

  // ramp surface height (main path only)
  rampAt(path, s, x) {
    if (path !== 0) return null;
    for (const r of this.ramps) {
      const d = s - r.s0;
      if (d >= 0 && d <= r.len && x >= r.x0 - 0.3 && x <= r.x1 + 0.3) return { r, h: (r.h * d) / r.len, d };
    }
    return null;
  }

  pathObj(id) { return id === 0 ? this.main : this.shortcuts[id - 1].path; }

  // ------------------------------------------------------------ build visuals
  build() {
    const G = this.group, pal = this.pal, m = this.main, L = this.L;
    const hi = this.quality !== 'low';

    // road
    const roadMat = new THREE.MeshStandardMaterial({ map: asphaltTex(false), roughnessMap: roughTex(), roughness: 1, metalness: 0.05, envMapIntensity: 0.9 });
    roadMat.map.repeat.set(1, 1);
    const uRoad = (x) => (x + HALF_W) / (HALF_W * 2);
    const roadProf = (s) => { const [wl, wr] = this.walls(0, s); return [[-wl - 0.4, 0], [0, 0], [wr + 0.4, 0]]; };
    G.add(new THREE.Mesh(extrude(m, roadProf, 0, L, 2, 16, uRoad), roadMat));

    // shortcut roads
    const scMat = new THREE.MeshStandardMaterial({ map: asphaltTex(true), roughnessMap: roughTex(), roughness: 1, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2 });
    for (const { path: sc } of this.shortcuts) {
      G.add(new THREE.Mesh(extrude(sc, [[-SC_HALF - 0.4, 0.02], [SC_HALF + 0.4, 0.02]], 0, sc.length, 2, 12, (x) => (x + SC_HALF) / (SC_HALF * 2)), scMat));
    }

    // barriers
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x23252d, roughness: 0.7, metalness: 0.3, side: THREE.DoubleSide });
    const neonL = new THREE.MeshBasicMaterial({ color: new THREE.Color(pal.neonL).multiplyScalar(1.6) });
    const neonR = new THREE.MeshBasicMaterial({ color: new THREE.Color(pal.neonR).multiplyScalar(1.6) });
    const cuts = { '-1': [], '1': [] };
    for (const sc of this.shortcuts) cuts[sc.side].push([sc.sA, sc.sA + sc.gap], [sc.sB - sc.gap, sc.sB]);
    for (const sd of [-1, 1]) {
      const ranges = rangesMinus(L, cuts[sd]);
      for (const [a, b] of ranges) {
        const off = (s) => this.walls(0, s)[sd < 0 ? 0 : 1] + 0.35;
        G.add(new THREE.Mesh(extrude(m, (s) => [[sd * off(s), -1.6], [sd * off(s), 0.95]], a, b, 4), wallMat));
        G.add(new THREE.Mesh(extrude(m, (s) => [[sd * (off(s) - 0.05), 0.97], [sd * (off(s) + 0.18), 0.97]], a, b, 4), sd < 0 ? neonL : neonR));
        G.add(new THREE.Mesh(extrude(m, (s) => [[sd * (off(s) - 0.01), 0.35], [sd * (off(s) - 0.01), 0.42]], a, b, 4), sd < 0 ? neonL : neonR));
      }
    }
    // shortcut barriers (orange)
    const scNeon = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff8a1a).multiplyScalar(1.6) });
    for (const { path: sc, side } of this.shortcuts) {
      for (const sd of [-1, 1]) {
        const a = sd === -side ? 0 : 6, b = sc.length - (sd === -side ? 0 : 6);
        G.add(new THREE.Mesh(extrude(sc, [[sd * (SC_HALF + 0.35), -1.2], [sd * (SC_HALF + 0.35), 0.95]], a, b, 3), wallMat));
        G.add(new THREE.Mesh(extrude(sc, [[sd * (SC_HALF + 0.3), 0.97], [sd * (SC_HALF + 0.5), 0.97]], a, b, 3), scNeon));
      }
    }

    // wet neon reflections near barriers
    const grad = gradTex();
    for (const sd of [-1, 1]) {
      const mat = new THREE.MeshBasicMaterial({ map: grad, color: new THREE.Color(sd < 0 ? pal.neonL : pal.neonR).multiplyScalar(0.45), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      const prof = (s) => { const w = this.walls(0, s)[sd < 0 ? 0 : 1]; return sd < 0 ? [[-w, 0.03], [-w + 3, 0.03]] : [[w - 3, 0.03], [w, 0.03]]; };
      const g = extrude(m, prof, 0, L, 4, 16, (x, k) => (sd < 0 ? 1 - k : k));
      G.add(new THREE.Mesh(g, mat));
    }

    // deck sides for elevated sections are covered by barrier walls going down to -1.6
    this._ground();
    this._tunnels();
    this._lamps();
    this._buildings();
    this._pillars();
    this._ramps();
    this._gantry();
    this._pickups();
    this._sky();
    this._shortcutSign();
    this._obstacles();
  }

  _obstacles() {
    // striped concrete barrier blocks with blinking warning lights
    const tex = canvasTex(128, 64, (g, w, h) => {
      g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ff5a1a';
      for (let x = -64; x < w; x += 32) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 16, h); g.lineTo(x + 48, 0); g.lineTo(x + 32, 0); g.fill(); }
    });
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
    const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa020).multiplyScalar(2.5) });
    this.obstacleLamps = lamp;
    const geo = new THREE.BoxGeometry(2.3, 1.1, 2.6);
    const lampG = new THREE.SphereGeometry(0.14, 8, 6);
    const fr = newFrame();
    for (const o of this.obstacles) {
      this.main.sample(o.s, fr);
      const b = new THREE.Mesh(geo, mat);
      b.position.copy(fr.pos).addScaledVector(fr.right, o.x);
      b.position.y += 0.55;
      b.rotation.y = fr.psi;
      this.group.add(b);
      for (const dx of [-0.9, 0.9]) {
        const l = new THREE.Mesh(lampG, lamp);
        l.position.set(dx, 0.65, -1.2);
        b.add(l);
      }
    }
  }

  _ground() {
    const bb = new THREE.Box3().setFromPoints(this.main.pos);
    const c = bb.getCenter(new THREE.Vector3());
    const tex = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#0b0b12';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(70,60,120,0.35)';
      g.lineWidth = 3;
      for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); }
    }, { repeat: true });
    tex.repeat.set(60, 60);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ map: tex, color: this.pal.ground, roughness: 0.9, metalness: 0.1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(c.x, -0.35, c.z);
    this.group.add(ground);
    this.center = c;
  }

  _tunnels() {
    const m = this.main;
    const concrete = new THREE.MeshStandardMaterial({ color: 0x1c1d24, roughness: 0.85, side: THREE.DoubleSide });
    const strip = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.pal.neonL).multiplyScalar(1.4) });
    const lightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc070).multiplyScalar(2.2) });
    for (const [a, b] of this.tunnels) {
      const W = HALF_W + 0.6, H = 12;
      this.group.add(new THREE.Mesh(extrude(m, [[-W, 0], [-W, H - 1], [-W + 1.5, H], [W - 1.5, H], [W, H - 1], [W, 0]], a, b, 4), concrete));
      for (const sd of [-1, 1]) this.group.add(new THREE.Mesh(extrude(m, [[sd * (W - 0.05), 2.2], [sd * (W - 0.05), 2.35]], a, b, 4), strip));
      const n = Math.floor((b - a) / 8);
      const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.6, 0.12, 3.2), lightMat, n * 4);
      const fr = newFrame(), o = new THREE.Object3D();
      let k = 0;
      for (let i = 0; i < n; i++) {
        m.sample(a + i * 8 + 4, fr);
        for (const x of [-4 * ROAD_SCALE, -1.5 * ROAD_SCALE, 1.5 * ROAD_SCALE, 4 * ROAD_SCALE]) {
          o.position.copy(fr.pos).addScaledVector(fr.right, x);
          o.position.y += H - 0.1;
          o.rotation.set(0, fr.psi, 0);
          o.updateMatrix();
          inst.setMatrixAt(k++, o.matrix);
        }
      }
      this.group.add(inst);
      // portal frames
      for (const s of [a, b]) {
        m.sample(s, fr);
        const portal = new THREE.Mesh(new THREE.BoxGeometry(W * 2 + 4, 3, 2), concrete);
        portal.position.copy(fr.pos);
        portal.position.y += H + 1.4;
        portal.rotation.y = fr.psi;
        this.group.add(portal);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.2), new THREE.MeshBasicMaterial({ map: signTex('TUNNEL 7', '#19f0ff'), toneMapped: false }));
        sign.position.copy(portal.position).addScaledVector(fr.tan, s === a ? -1.05 : 1.05);
        sign.rotation.y = fr.psi + (s === a ? Math.PI : 0);
        this.group.add(sign);
      }
    }
  }

  _lamps() {
    const m = this.main;
    const spacing = 36;
    const n = Math.floor(this.L / spacing);
    const poleG = new THREE.CylinderGeometry(0.12, 0.16, 9, 8);
    poleG.translate(0, 4.5, 0);
    const armG = new THREE.BoxGeometry(3.2, 0.14, 0.2);
    armG.translate(-1.6, 9, 0);
    const headG = new THREE.BoxGeometry(1.1, 0.12, 0.45);
    headG.translate(-3.0, 8.9, 0);
    const poleM = new THREE.MeshStandardMaterial({ color: 0x2a2c34, metalness: 0.7, roughness: 0.4 });
    const headM = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.pal.lamp).multiplyScalar(2.6) });
    const poolM = new THREE.MeshBasicMaterial({ map: glowTex('#ffffff'), color: new THREE.Color(this.pal.lamp).multiplyScalar(0.55), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const items = [];
    const fr = newFrame();
    for (let i = 0; i < n; i++) {
      const s = i * spacing + 10;
      if (this.inTunnel(0, s)) continue;
      const sd = i % 2 ? 1 : -1;
      const w = this.walls(0, s)[sd < 0 ? 0 : 1];
      if (w > HALF_W + 0.5 || w < this.baseHalf(s) - 0.5) continue;
      m.sample(s, fr);
      items.push({ pos: fr.pos.clone().addScaledVector(fr.right, sd * (w + 0.9)), psi: fr.psi, sd, road: fr.pos.clone().addScaledVector(fr.right, sd * (w - 2.8)) });
    }
    const pole = new THREE.InstancedMesh(poleG, poleM, items.length);
    const arm = new THREE.InstancedMesh(armG, poleM, items.length);
    const head = new THREE.InstancedMesh(headG, headM, items.length);
    const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), poolM, items.length);
    const o = new THREE.Object3D();
    items.forEach((it, k) => {
      o.position.copy(it.pos);
      o.rotation.set(0, it.psi + (it.sd < 0 ? Math.PI / 2 : -Math.PI / 2), 0);
      o.scale.set(1, 1, 1);
      o.updateMatrix();
      pole.setMatrixAt(k, o.matrix); arm.setMatrixAt(k, o.matrix); head.setMatrixAt(k, o.matrix);
      o.position.copy(it.road); o.position.y += 0.05;
      o.rotation.set(0, it.psi, 0);
      o.scale.set(9, 1, 14);
      o.updateMatrix();
      pool.setMatrixAt(k, o.matrix);
    });
    this.group.add(pole, arm, head, pool);
  }

  _clear(x, z, r) {
    // true if (x,z) is at least r away from both paths
    const check = (p, step) => {
      for (let i = 0; i < p.n; i += step) { const q = p.pos[i]; if ((q.x - x) ** 2 + (q.z - z) ** 2 < r * r) return false; }
      return true;
    };
    return check(this.main, 3) && this.shortcuts.every((sc) => check(sc.path, 3));
  }

  _buildings() {
    const types = [[20, 20, 46], [16, 24, 78], [28, 18, 28], [14, 14, 110], [30, 30, 58], [22, 12, 36]];
    const mats = [windowsTex(this.pal.warm), windowsTex(1 - this.pal.warm)].map((t) => new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 1.4, color: 0x8890a0, roughness: 0.6, metalness: 0.3 }));
    const geos = types.map(([w, d, h]) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(0, h / 2, 0);
      const uv = g.attributes.uv;
      for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
        const i = f * 4 + k;
        if (f === 2 || f === 3) { uv.setXY(i, 0.01, 0.01); continue; }
        const span = f < 2 ? d : w;
        uv.setXY(i, uv.getX(i) * span / 16, uv.getY(i) * h / 48);
      }
      return g;
    });
    const lists = types.map(() => [[], []]);
    const m = this.main;
    const fr = newFrame();
    const count = this.quality === 'low' ? 0.5 : this.quality === 'medium' ? 0.8 : 1;
    const signs = [];
    for (let s = 0; s < this.L; s += 22) {
      m.sample(s, fr);
      for (const sd of [-1, 1]) {
        for (let row = 0; row < 3; row++) {
          if (Math.random() > (row === 0 ? 0.92 : 0.6) * count) continue;
          const ti = Math.floor(Math.random() * types.length);
          const [w, d] = types[ti];
          const sc = 0.8 + Math.random() * 0.5;
          const dist = HALF_W + 10 + row * 42 + Math.random() * 18 + Math.max(w, d) * sc * 0.5;
          const x = fr.pos.x + fr.right.x * sd * dist, z = fr.pos.z + fr.right.z * sd * dist;
          const rad = Math.max(w, d) * sc * 0.72 + HALF_W + 6;
          if (!this._clear(x, z, rad)) continue;
          const hs = sc * (0.7 + Math.random() * 0.9);
          lists[ti][Math.random() < 0.6 ? 0 : 1].push({ x, z, psi: fr.psi, sc, hs });
          if (row === 0 && Math.random() < 0.35) {
            const h = types[ti][2] * hs;
            signs.push({ x: fr.pos.x + fr.right.x * sd * (dist - Math.max(w, d) * sc * 0.5 - 0.6), z: fr.pos.z + fr.right.z * sd * (dist - Math.max(w, d) * sc * 0.5 - 0.6), y: Math.min(h - 6, 10 + Math.random() * 25), psi: fr.psi + (sd < 0 ? Math.PI / 2 : -Math.PI / 2) });
          }
        }
      }
    }
    const o = new THREE.Object3D();
    types.forEach((t, ti) => {
      for (const mi of [0, 1]) {
        const L = lists[ti][mi];
        if (!L.length) continue;
        const inst = new THREE.InstancedMesh(geos[ti], mats[mi], L.length);
        L.forEach((b, k) => {
          o.position.set(b.x, -0.3, b.z);
          o.rotation.set(0, b.psi, 0);
          o.scale.set(b.sc, b.hs, b.sc);
          o.updateMatrix();
          inst.setMatrixAt(k, o.matrix);
        });
        this.group.add(inst);
      }
    });
    // neon signs
    const texCache = {};
    for (const sg of signs.slice(0, this.quality === 'low' ? 16 : 40)) {
      const word = SIGN_WORDS[(Math.random() * SIGN_WORDS.length) | 0];
      const col = SIGN_COLORS[(Math.random() * SIGN_COLORS.length) | 0];
      const key = word + col;
      texCache[key] ||= new THREE.MeshBasicMaterial({ map: signTex(word, col), side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.5), texCache[key]);
      mesh.position.set(sg.x, sg.y, sg.z);
      mesh.rotation.y = sg.psi;
      this.group.add(mesh);
    }
  }

  _pillars() {
    const m = this.main;
    const items = [];
    const fr = newFrame();
    for (let s = 0; s < this.L; s += 28) {
      m.sample(s, fr);
      if (fr.pos.y < 2.5) continue;
      for (const x of [-6 * ROAD_SCALE, -2 * ROAD_SCALE, 2 * ROAD_SCALE, 6 * ROAD_SCALE]) items.push({ p: fr.pos.clone().addScaledVector(fr.right, x), psi: fr.psi });
    }
    if (!items.length) return;
    const g = new THREE.BoxGeometry(2.2, 1, 2.2);
    g.translate(0, 0.5, 0);
    const inst = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x2a2b33, roughness: 0.8 }), items.length);
    const o = new THREE.Object3D();
    items.forEach((it, k) => {
      o.position.set(it.p.x, -0.35, it.p.z);
      o.rotation.set(0, it.psi, 0);
      o.scale.set(1, it.p.y - 1.2, 1);
      o.updateMatrix();
      inst.setMatrixAt(k, o.matrix);
    });
    this.group.add(inst);
    // under-deck slab
    const deck = new THREE.MeshStandardMaterial({ color: 0x18191f, roughness: 0.9, side: THREE.DoubleSide });
    this.group.add(new THREE.Mesh(extrude(m, (s) => { const [l, r] = this.walls(0, s); return [[-l - 0.4, -1.6], [r + 0.4, -1.6]]; }, 0, this.L, 4), deck));
  }

  _ramps() {
    const tex = chevronTex();
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.5 });
    const side = new THREE.MeshStandardMaterial({ color: 0x15151a, roughness: 0.6 });
    const m = this.main, fr = newFrame();
    for (const r of this.ramps) {
      const n = 10, pos = [], uv = [], idx = [], spos = [], sidx = [];
      for (let i = 0; i <= n; i++) {
        const d = (r.len * i) / n;
        m.sample(r.s0 + d, fr);
        const h = (r.h * i) / n + 0.02;
        for (const x of [r.x0, r.x1]) {
          pos.push(fr.pos.x + fr.right.x * x, fr.pos.y + h, fr.pos.z + fr.right.z * x);
          uv.push((x - r.x0) / 4, d / 4);
          spos.push(fr.pos.x + fr.right.x * x, fr.pos.y + h, fr.pos.z + fr.right.z * x, fr.pos.x + fr.right.x * x, fr.pos.y, fr.pos.z + fr.right.z * x);
        }
      }
      for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      this.group.add(new THREE.Mesh(g, mat));
      // sides + back
      for (let i = 0; i < n; i++) for (const k of [0, 1]) { const a = i * 4 + k * 2, b = a + 4; sidx.push(a, a + 1, b, a + 1, b + 1, b); }
      const e = n * 4;
      sidx.push(e, e + 1, e + 2, e + 1, e + 3, e + 2);
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.Float32BufferAttribute(spos, 3));
      sg.setIndex(sidx);
      sg.computeVertexNormals();
      const sm = new THREE.Mesh(sg, side);
      sm.material.side = THREE.DoubleSide;
      this.group.add(sm);
    }
  }

  _gantry() {
    const fr = this.main.sample(0, newFrame());
    const g = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: 0x22242c, metalness: 0.8, roughness: 0.35 });
    for (const x of [-HALF_W - 1.5, HALF_W + 1.5]) { const p = new THREE.Mesh(new THREE.BoxGeometry(1, 10, 1), metal); p.position.set(x, 5, 0); g.add(p); }
    const banner = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2 + 4, 3, 0.6), [metal, metal, metal, metal, new THREE.MeshBasicMaterial({ map: checkerTex() }), new THREE.MeshBasicMaterial({ map: checkerTex() })]);
    banner.position.y = 10;
    g.add(banner);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(HALF_W * 2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: canvasTex(256, 32, (c, w, h) => { for (let x = 0; x < w; x += 16) for (let y = 0; y < h; y += 16) { c.fillStyle = ((x + y) / 16) % 2 ? '#ddd' : '#111'; c.fillRect(x, y, 16, 16); } }), transparent: true, opacity: 0.85 }));
    line.position.y = 0.04;
    g.add(line);
    g.position.copy(fr.pos);
    g.rotation.y = fr.psi;
    this.group.add(g);
    // overhead billboards along the track
    const fr2 = newFrame();
    const words = ['NITRO ZONE', 'MAX BOOST', 'NO LIMITS', 'SPEED KILLS BOREDOM'];
    for (let k = 1; k <= 4; k++) {
      const s = (this.L * k) / 5 + 30;
      if (this.inTunnel(0, s)) continue;
      this.main.sample(s, fr2);
      const b = new THREE.Group();
      for (const x of [-HALF_W - 1.2, HALF_W + 1.2]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 8.5, 0.6), metal); p.position.set(x, 4.25, 0); b.add(p); }
      const board = new THREE.Mesh(new THREE.PlaneGeometry(16, 3.6), new THREE.MeshBasicMaterial({ map: signTex(words[k - 1], SIGN_COLORS[k % SIGN_COLORS.length]), side: THREE.DoubleSide }));
      board.position.y = 9.5;
      board.rotation.y = Math.PI; // face oncoming cars
      b.add(board);
      const beamM = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2 + 3, 0.4, 0.4), metal);
      beamM.position.y = 8.2;
      b.add(beamM);
      b.position.copy(fr2.pos);
      b.rotation.y = fr2.psi;
      this.group.add(b);
    }
  }

  _pickups() {
    const geo = new THREE.CylinderGeometry(0.35, 0.35, 1.1, 16);
    const mat = new THREE.MeshStandardMaterial({ color: 0x1060ff, emissive: 0x19c0ff, emissiveIntensity: 2.2, metalness: 0.4, roughness: 0.3 });
    const ringG = new THREE.TorusGeometry(0.8, 0.06, 8, 32);
    const ringM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x19f0ff).multiplyScalar(2) });
    const halo = new THREE.MeshBasicMaterial({ map: glowTex('#19f0ff'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const fr = newFrame();
    for (const p of this.pickups) {
      const g = new THREE.Group();
      const c = new THREE.Mesh(geo, mat);
      c.rotation.z = 0.4;
      g.add(c);
      const r = new THREE.Mesh(ringG, ringM);
      g.add(r);
      const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo.map, color: 0x19f0ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      h.scale.set(4, 4, 1);
      g.add(h);
      this.main.sample(p.s, fr);
      g.position.copy(fr.pos).addScaledVector(fr.right, p.x);
      g.position.y += 1.2;
      p.mesh = g;
      p.ring = r;
      this.group.add(g);
    }
  }

  _shortcutSign() {
    for (const sc of this.shortcuts) this._shortcutSignFor(sc);
  }

  _shortcutSignFor({ sA, side }) {
    const fr = this.main.sample(sA - 70, newFrame());
    const b = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.6), new THREE.MeshBasicMaterial({ map: signTex(side > 0 ? 'SHORTCUT ›' : '‹ SHORTCUT', '#ff8a1a'), side: THREE.DoubleSide }));
    b.position.copy(fr.pos).addScaledVector(fr.right, side * (HALF_W + 2.5));
    b.position.y += 6.5;
    b.rotation.y = fr.psi + Math.PI;
    this.group.add(b);
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6, 0.4), new THREE.MeshStandardMaterial({ color: 0x333 }));
    pole.position.copy(b.position);
    pole.position.y -= 4;
    this.group.add(pole);
    // nose barrier at the split
    const f2 = this.main.sample(sA, newFrame());
    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, 3), new THREE.MeshStandardMaterial({ map: chevronTex(), emissiveMap: chevronTex(), emissive: 0xffffff, emissiveIntensity: 0.8 }));
    nose.position.copy(f2.pos).addScaledVector(f2.right, side * (SC_OFF - SC_HALF));
    nose.position.y += 0.7;
    nose.rotation.y = f2.psi;
    this.group.add(nose);
  }

  _sky() {
    const pal = this.pal;
    const geo = new THREE.SphereGeometry(3000, 32, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(pal.skyTop) }, mid: { value: new THREE.Color(pal.skyMid) }, hor: { value: new THREE.Color(pal.horizon) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 hor; varying vec3 vP;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
        void main(){ float y = vP.y; vec3 c = mix(hor, mid, smoothstep(-0.02, 0.18, y)); c = mix(c, top, smoothstep(0.15, 0.6, y));
          vec3 g = floor(vP * 400.0); float st = step(0.9985, h(g)) * smoothstep(0.1, 0.5, y); c += vec3(st);
          gl_FragColor = vec4(c, 1.0); }`,
    });
    const sky = new THREE.Mesh(geo, mat);
    sky.position.copy(this.center);
    this.group.add(sky);
    this.sky = sky;
    // distant skyline ring
    const tex = canvasTex(2048, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      let x = 0;
      while (x < w) {
        const bw = 20 + Math.random() * 60, bh = 40 + Math.random() * 200;
        g.fillStyle = '#06050c';
        g.fillRect(x, h - bh, bw, bh);
        for (let k = 0; k < bw * bh / 60; k++) {
          g.fillStyle = Math.random() < 0.5 ? 'rgba(255,200,140,0.8)' : 'rgba(120,220,255,0.8)';
          g.fillRect(x + Math.random() * bw, h - Math.random() * bh, 2, 2);
        }
        x += bw + Math.random() * 10;
      }
    });
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(2400, 2400, 420, 64, 1, true), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    ring.position.copy(this.center);
    ring.position.y = 150;
    this.group.add(ring);
  }

  // minimap polyline (xz) for both paths
  mapPoints() {
    const a = [];
    for (let i = 0; i < this.main.n; i += 4) a.push([this.main.pos[i].x, this.main.pos[i].z]);
    const sc = this.shortcuts.map(({ path }) => {
      const b = [];
      for (let i = 0; i <= path.n; i += 4) b.push([path.pos[i].x, path.pos[i].z]);
      return b;
    });
    return { main: a, sc };
  }
}

// static helper for menus: draw a track outline into a canvas
export function drawTrackMap(canvas, def, opts = {}) {
  const path = new Path(def.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)), true, 8);
  const g = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  g.clearRect(0, 0, W, H);
  let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
  for (const p of path.pos) { minx = Math.min(minx, p.x); maxx = Math.max(maxx, p.x); minz = Math.min(minz, p.z); maxz = Math.max(maxz, p.z); }
  const sc = Math.min((W - 40) / (maxx - minx), (H - 40) / (maxz - minz));
  const tx = (x) => W / 2 + (x - (minx + maxx) / 2) * sc * -1;
  const tz = (z) => H / 2 + (z - (minz + maxz) / 2) * sc * -1;
  g.lineJoin = 'round';
  for (const [w, c] of [[14, 'rgba(139,69,255,0.25)'], [5, opts.color || '#c29aff']]) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    path.pos.forEach((p, i) => (i ? g.lineTo(tx(p.x), tz(p.z)) : g.moveTo(tx(p.x), tz(p.z))));
    g.closePath();
    g.stroke();
  }
  const p0 = path.pos[0];
  g.fillStyle = '#ffe23a';
  g.beginPath(); g.arc(tx(p0.x), tz(p0.z), 7, 0, Math.PI * 2); g.fill();
  return { length: path.length };
}
