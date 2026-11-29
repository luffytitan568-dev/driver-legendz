// Particles, skid marks, light trails, nitro flames, speed lines.
import * as THREE from 'three';

// ---------------------------------------------------------------- particles
export class Particles {
  constructor(max, additive) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.grow = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.a0 = new Float32Array(max);
    this.next = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { scale: { value: 600 } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float scale;
        void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard;
        float a = smoothstep(0.5, 0.0, r) * vA; gl_FragColor = vec4(vC, a); }`,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.geo = g;
  }
  emit(x, y, z, vx, vy, vz, life, size, r, g, b, alpha = 1, grow = 0, drag = 0) {
    const i = this.next;
    this.next = (this.next + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 3] = r; this.col[i * 3 + 1] = g; this.col[i * 3 + 2] = b;
    this.life[i] = life; this.maxLife[i] = life; this.size[i] = size; this.grow[i] = grow; this.drag[i] = drag;
    this.a0[i] = alpha; this.alpha[i] = alpha;
  }
  update(dt, gravity = 0) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.maxLife[i]);
      const dr = Math.exp(-this.drag[i] * dt);
      this.vel[i * 3] *= dr; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * dr - gravity * dt; this.vel[i * 3 + 2] *= dr;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] += this.grow[i] * dt;
      this.alpha[i] = this.a0[i] * k;
    }
    for (const n of ['position', 'color', 'size', 'alpha']) this.geo.attributes[n].needsUpdate = true;
  }
  clear() { this.life.fill(0); this.alpha.fill(0); }
}

// ---------------------------------------------------------------- skid marks
export class SkidMarks {
  constructor(max = 1500) {
    this.max = max;
    this.pos = new Float32Array(max * 6 * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    this.mesh.frustumCulled = false;
    this.geo = g;
    this.i = 0;
    this.count = 0;
  }
  // segment from a to b (Vector3) of width w, lateral direction r
  add(a, b, r, w = 0.26) {
    const p = this.pos, o = this.i * 18, hw = w / 2;
    const y = 0.035;
    const ax1 = a.x - r.x * hw, az1 = a.z - r.z * hw, ax2 = a.x + r.x * hw, az2 = a.z + r.z * hw;
    const bx1 = b.x - r.x * hw, bz1 = b.z - r.z * hw, bx2 = b.x + r.x * hw, bz2 = b.z + r.z * hw;
    const v = [ax1, a.y + y, az1, ax2, a.y + y, az2, bx1, b.y + y, bz1, ax2, a.y + y, az2, bx2, b.y + y, bz2, bx1, b.y + y, bz1];
    for (let k = 0; k < 18; k++) p[o + k] = v[k];
    this.i = (this.i + 1) % this.max;
    this.count = Math.min(this.max, this.count + 1);
    this.geo.setDrawRange(0, this.count * 6);
    this.geo.attributes.position.needsUpdate = true;
  }
  clear() { this.count = 0; this.i = 0; this.geo.setDrawRange(0, 0); }
}

// ---------------------------------------------------------------- light trail ribbon
export class Trail {
  constructor(color, n = 26, width = 0.09) {
    this.n = n;
    this.width = width;
    this.pts = Array.from({ length: n }, () => new THREE.Vector3());
    this.pos = new Float32Array(n * 2 * 3);
    this.alpha = new Float32Array(n * 2);
    const idx = [];
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    g.setIndex(idx);
    for (let i = 0; i < n; i++) this.alpha[i * 2] = this.alpha[i * 2 + 1] = 1 - i / (n - 1);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { color: { value: new THREE.Color(color) }, op: { value: 0 } },
      vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 color; uniform float op; varying float vA; void main(){ gl_FragColor = vec4(color * 2.0, vA * vA * op); }',
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.geo = g;
    this.inited = false;
  }
  push(p) {
    // restart the ribbon after teleports (respawn, path switch) so it never streaks across the map
    if (this.inited && this.pts[0].distanceToSquared(p) > 15 * 15) this.inited = false;
    if (!this.inited) { for (const q of this.pts) q.copy(p); this.inited = true; }
    for (let i = this.n - 1; i > 0; i--) this.pts[i].copy(this.pts[i - 1]);
    this.pts[0].copy(p);
    const w = this.width;
    for (let i = 0; i < this.n; i++) {
      const q = this.pts[i];
      this.pos.set([q.x, q.y + w, q.z, q.x, q.y - w, q.z], i * 6);
    }
    this.geo.attributes.position.needsUpdate = true;
  }
  reset() { this.inited = false; }
}

// ---------------------------------------------------------------- nitro flame (cone pair) attached to car
// base at the exhaust (origin), tip trailing backwards along -Z
const flameGeo = new THREE.ConeGeometry(0.11, 1, 12, 1, true).translate(0, 0.5, 0).rotateX(-Math.PI / 2);
const coreGeo = new THREE.ConeGeometry(0.05, 0.5, 8, 1, true).translate(0, 0.25, 0).rotateX(-Math.PI / 2);
export const FLAME_COLORS = { normal: 0xff8a1a, perfect: 0xb45cff, shock: 0xff2bd6, idle: 0x3a7bff };
export function makeFlames(car) {
  const out = [];
  for (const e of car.userData.exhausts) {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: FLAME_COLORS.normal, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const core = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const f = new THREE.Mesh(flameGeo, mat);
    const c = new THREE.Mesh(coreGeo, core);
    g.add(f, c);
    g.position.copy(e);
    g.visible = false;
    car.userData.body.add(g);
    out.push({ g, mat, core, f, c });
  }
  return out;
}
export function updateFlames(flames, mode, t) {
  for (const fl of flames) {
    if (!mode) { fl.g.visible = false; continue; }
    fl.g.visible = true;
    const k = mode === 'shock' ? 2.1 : mode === 'perfect' ? 1.7 : 1.25;
    const flick = 0.75 + Math.random() * 0.5;
    fl.f.scale.set(1 + (k - 1) * 0.6, 1 + (k - 1) * 0.6, k * flick * 1.2);
    fl.c.scale.set(1, 1, k * flick);
    fl.mat.color.setHex(FLAME_COLORS[mode] || FLAME_COLORS.normal);
    fl.mat.opacity = 0.85;
  }
}

// ---------------------------------------------------------------- 2D speed lines overlay
export class SpeedLines {
  constructor(canvas) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.lines = Array.from({ length: 70 }, () => this._new());
    this.on = false;
  }
  _new() { return { a: Math.random() * Math.PI * 2, r: 0.35 + Math.random() * 0.5, l: 0.05 + Math.random() * 0.25, w: 1 + Math.random() * 2.5, v: 0.8 + Math.random() * 1.2 }; }
  resize() { this.c.width = innerWidth; this.c.height = innerHeight; }
  draw(intensity, dt, color = '255,255,255') {
    const g = this.g, W = this.c.width, H = this.c.height;
    if (intensity <= 0.01) { if (this.on) { g.clearRect(0, 0, W, H); this.on = false; } return; }
    this.on = true;
    g.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H * 0.45, R = Math.hypot(W, H) / 2;
    for (const ln of this.lines) {
      ln.r += ln.v * dt * 2.2;
      if (ln.r > 1.1) Object.assign(ln, this._new(), { r: 0.3 + Math.random() * 0.2 });
      const r0 = ln.r * R, r1 = (ln.r + ln.l * intensity) * R;
      const ca = Math.cos(ln.a), sa = Math.sin(ln.a);
      g.strokeStyle = `rgba(${color},${Math.min(1, intensity) * 0.55 * Math.min(1, (ln.r - 0.3) * 3)})`;
      g.lineWidth = ln.w;
      g.beginPath();
      g.moveTo(cx + ca * r0, cy + sa * r0);
      g.lineTo(cx + ca * r1, cy + sa * r1);
      g.stroke();
    }
  }
}
