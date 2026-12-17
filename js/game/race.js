// Race simulation: player + AI physics in track space, nitro, traffic, takedowns, cameras.
import * as THREE from 'three';
import { buildCar, buildTraffic, disposeCar } from '../cars/models.js';
import { newFrame, HALF_W, LANES, ROAD_SCALE, SC_OFF, SC_SPLIT } from './track.js';
import { Particles, SkidMarks, Trail, makeFlames, updateFlames, FLAME_COLORS } from './effects.js';
import { input } from './input.js';
import { audio } from '../audio/audio.js';
import { CARS, upgradedStats } from '../data.js';

const TAU = Math.PI * 2;
const GRAV = 26;
const AI_NAMES = ['VIPER', 'NOVA', 'KAIROS', 'BLAZE', 'ONYX', 'ZEPHYR', 'RIOT', 'MAKO', 'JINX', 'SOLARIS'];
// Cars really move at SPEED_SCALE of their stat speed (so the world stays readable at speed);
// the HUD shows arcade km/h (real speed / SPEED_SCALE), like Asphalt does.
export const SPEED_SCALE = 0.72;
const KMH = 3.6 / SPEED_SCALE;
const TRAFFIC_COLORS = ['#d8dde4', '#1c1f26', '#7a0b18', '#1d3f8a', '#c9a227', '#3a3d44', '#2f6b3a', '#e6e6e6', '#5a2a7a', '#a05020'];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// ---------------------------------------------------------------- Racer
class Racer {
  constructor(race, def, up, paint, isPlayer, name) {
    this.race = race;
    this.def = def;
    this.name = name;
    this.isPlayer = isPlayer;
    const st = upgradedStats(def, up);
    this.stats = st;
    this.vmax = (st.top / 3.6) * SPEED_SCALE;
    this.acc = (7 + st.accel * 0.13) * 0.8;
    this.turn = 1.25 + st.handling * 0.011;
    this.grip = 0.24 - st.handling * 0.0012;
    this.nBoost = 1.1 + st.nitro * 0.0008;
    this.nBurn = 0.24 - st.nitro * 0.0009;
    this.mesh = buildCar(def, paint);
    this.mesh.rotation.order = 'YXZ';
    this.ud = this.mesh.userData;
    this.flames = makeFlames(this.mesh);
    this.trails = this.ud.tails.map(() => new Trail(0xff1030, 22, 0.05));
    this.path = 0; this.s = 0; this.x = 0; this.h = 0; this.v = 0; this.y = 0; this.vy = 0; this.air = false;
    this.roll = 0; this.rollV = 0; this.airT = 0; this.pitch = 0;
    this.st = 0; this.drift = 0; this.driftAng = 0; this.driftEnd = 0; this.driftT = 0;
    this.nitro = isPlayer ? 0.35 : 0.3; this.nitroMode = null; this.nitroT = 0; this.shockT = 0; this.lastPress = -9;
    this.laps = -1; this.sMainLast = 0; this.prog = 0;
    this.finished = false; this.finishTime = 0;
    this.wreck = 0; this.wv = new THREE.Vector3(); this.wa = new THREE.Vector3();
    this.onRamp = null; this.brakeLight = 0; this.acc_ = 0;
    this.gear = 1; this.rpm = 1000;
    this.takedowns = 0; this.nearMisses = 0; this.wrecks = 0;
    // AI
    this.skill = 1; this.lane = 0; this.phase = Math.random() * TAU; this.aiNitroCD = 2 + Math.random() * 4; this.useShortcut = false;
    this.wheelSpin = 0;
    this.fr = newFrame();
  }
  get sMain() {
    return this.race.track.mainS(this.path, this.s);
  }
}

// ---------------------------------------------------------------- Traffic
class TrafficCar {
  constructor(race) {
    this.race = race;
    this.mesh = buildTraffic(null, TRAFFIC_COLORS[(Math.random() * TRAFFIC_COLORS.length) | 0]);
    this.mesh.rotation.order = 'YXZ';
    this.len = this.mesh.userData.length;
    this.hw = this.mesh.userData.halfWidth;
    this.s = 0; this.x = 0; this.lane = 0; this.v = 20; this.wreck = 0; this.wv = new THREE.Vector3(); this.wa = new THREE.Vector3();
    this.rel = {};
    this.fr = newFrame();
  }
}

// ---------------------------------------------------------------- Race
export class Race {
  constructor(app, opts) {
    this.app = app;
    this.opts = opts;
    this.track = opts.track;
    this.mode = opts.mode; // 'race' | 'tt'
    this.lapsTotal = opts.laps;
    this.scene = new THREE.Scene();
    this.scene.add(this.track.group);
    const pal = this.track.pal;
    this.scene.fog = new THREE.FogExp2(pal.fog, pal.fogDensity);
    this.scene.environment = app.envFor(this.track);
    this.scene.add(new THREE.HemisphereLight(0x8a7ad8, 0x1a1020, 0.55));
    const moon = new THREE.DirectionalLight(0xb8c8ff, 0.9);
    moon.position.set(200, 400, 100);
    this.scene.add(moon);
    this.camera = new THREE.PerspectiveCamera(64, innerWidth / innerHeight, 0.1, 4000);
    this.camMode = app.save.settings.camera || 0;
    this.cam = { yaw: 0, dist: 6, height: 2, fov: 64, shake: 0, kick: 0, orbit: 0 };

    // effects
    this.smoke = new Particles(700, false);
    this.glow = new Particles(900, true);
    this.skids = new SkidMarks(1600);
    this.scene.add(this.smoke.points, this.glow.points, this.skids.mesh);
    this.rings = [];

    // racers
    this.racers = [];
    const pdef = opts.playerCar;
    this.player = new Racer(this, pdef, opts.upgrades, opts.paint, true, 'YOU');
    this.racers.push(this.player);
    if (this.mode === 'race') {
      const ai = opts.ai || makeGrid(opts.aiCars || CARS);
      for (let i = 0; i < 5; i++) {
        const def = ai[i].def;
        const lvl = Math.min(5, Math.max(0, Math.round((opts.skill - 0.8) * 15)));
        const up = { speed: lvl, accel: lvl, handling: lvl, nitro: lvl };
        const r = new Racer(this, def, up, { color: def.paints[(i + 1) % def.paints.length], livery: i % def.liveries.length }, false, ai[i].name);
        r.skill = opts.skill * (0.91 + i * 0.025); // spread the field: slowest ~0.91, fastest ~1.01
        const capTop = CLASS_TOP[opts.eventCls || pdef.cls] * 1.06;
        if (def.top > capTop) r.skill *= capTop / def.top;
        r.lane = LANES[(i * 2 + 1) % LANES.length] * 0.85;
        this.racers.push(r);
      }
    }
    for (const r of this.racers) {
      this.scene.add(r.mesh);
      for (const t of r.trails) this.scene.add(t.mesh);
    }
    // grid
    const L = this.track.L;
    const order = this.mode === 'race' ? [1, 2, 3, 4, 0, 5] : [0];
    order.forEach((ri, k) => {
      const r = this.racers[ri];
      if (!r) return;
      const row = Math.floor(k / 2);
      r.s = L - 14 - row * 11;
      r.x = k % 2 === 0 ? -8 : 8;
      if (this.mode !== 'race') r.x = 0;
      r.sMainLast = r.s;
      r.laps = -1;
    });

    // player headlights
    const spot = new THREE.SpotLight(0xe8f2ff, 120, 90, 0.55, 0.6, 1.2);
    spot.position.set(0, 0.8, 1.8);
    spot.target.position.set(0, 0, 30);
    this.player.mesh.add(spot, spot.target);
    const pl = new THREE.PointLight(0xff2bd6, 0, 14, 2);
    pl.position.set(0, 1.2, -2.6);
    this.player.mesh.add(pl);
    this.nitroLight = pl;
    // digital dash display (visible in cockpit view)
    const dc = document.createElement('canvas');
    dc.width = 256; dc.height = 128;
    this.dashCtx = dc.getContext('2d');
    this.dashTex = new THREE.CanvasTexture(dc);
    this.dashTex.colorSpace = THREE.SRGBColorSpace;
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.15), new THREE.MeshBasicMaterial({ map: this.dashTex, color: 0x9aa4b8 }));
    dash.rotation.order = 'YXZ';
    dash.rotation.set(-0.3, Math.PI, 0);
    dash.position.copy(this.player.ud.dash);
    this.player.ud.body.add(dash);
    this.dashFrame = 0;

    // traffic
    this.traffic = [];
    const nT = opts.mode === 'tt' ? 18 : 30;
    for (let i = 0; i < nT; i++) {
      const t = new TrafficCar(this);
      this.traffic.push(t);
      this.scene.add(t.mesh);
      this.spawnTraffic(t, true);
    }

    // shockwave ring
    this.ringGeo = new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2);

    // state
    this.time = 0; this.raceTime = 0; this.phase = 'countdown'; this.cd = 3.6; this.lastCd = 4;
    this.timeScale = 1; this.slowT = 0; this.crashCam = null; this.finishT = 0;
    this.score = 0; this.mult = 1; this.comboT = 0;
    this.perfectStartWindow = 0;
    this.results = null;
    this.paused = false;
    this.playerPos = 1;
    this.flash = 0;
    this.targetTime = opts.targetTime || 0;
    audio.startEngine(pdef.engine);
    audio.playMusic('race');
    this.updateVisuals(0.016);
    this.updateCamera(0.016, true);
  }

  dispose() {
    audio.stopEngine();
    this.scene.remove(this.track.group);
    for (const r of this.racers) disposeCar(r.mesh);
  }

  // ------------------------------------------------------------ helpers
  frameOf(path, s, out) { return this.track.pathObj(path).sample(s, out); }
  worldPos(path, s, x, y, out) {
    const f = this.frameOf(path, s, this._f || (this._f = newFrame()));
    return out.copy(f.pos).addScaledVector(f.right, x).setY(f.pos.y + y);
  }
  dS(a, b, path) {
    // signed difference a-b on given path (wrap on closed main)
    let d = a - b;
    if (path === 0) { const L = this.track.L; if (d > L / 2) d -= L; if (d < -L / 2) d += L; }
    return d;
  }

  addScore(pts, text, color, sub) {
    this.comboT = 3;
    this.mult = Math.min(5, this.mult + 0.25);
    const p = Math.round(pts * Math.floor(this.mult * 2) / 2);
    this.score += p;
    if (text) this.app.hud.callout(text, color, sub ?? `+${p}`);
  }

  // ------------------------------------------------------------ traffic
  spawnTraffic(t, initial) {
    const p = this.player;
    const L = this.track.L;
    for (let tries = 0; tries < 12; tries++) {
      const ahead = initial ? 120 + Math.random() * 900 : 380 + Math.random() * 420;
      const s = (p.sMain + ahead) % L;
      const lane = LANES[(Math.random() * LANES.length) | 0];
      let ok = true;
      for (const o of this.traffic) if (o !== t && !o.wreck && Math.abs(this.dS(o.s, s, 0)) < 30 && Math.abs(o.x - lane) < 3) ok = false;
      for (const r of this.racers) if (Math.abs(this.dS(r.sMain, s, 0)) < 40) ok = false;
      for (const ob of this.track.obstacles) if (Math.abs(this.dS(ob.s, s, 0)) < 25) ok = false;
      if (!ok) continue;
      t.s = s; t.lane = lane; t.x = lane; t.v = (16 + Math.random() * 14) * 0.85; t.wreck = 0; t.rel = {};
      t.mesh.visible = true;
      t.mesh.rotation.set(0, 0, 0);
      return;
    }
    t.mesh.visible = false;
    t.s = (p.sMain + L / 2) % L;
  }

  updateTraffic(dt) {
    const L = this.track.L;
    const p = this.player;
    for (const t of this.traffic) {
      if (t.wreck > 0) {
        t.wreck -= dt;
        this.simWreck(t.mesh, t.wv, t.wa, dt, t);
        if (t.wreck <= 0) this.spawnTraffic(t, false);
        continue;
      }
      // change lanes around barrier blocks ahead
      for (const ob of this.track.obstacles) {
        const d = this.dS(ob.s, t.s, 0);
        if (d > 0 && d < 70 && Math.abs(t.lane - ob.x) < ob.hw + t.hw + 0.8) {
          const free = LANES.filter((l) => Math.abs(l - ob.x) >= ob.hw + t.hw + 0.8).sort((a, b) => Math.abs(a - t.x) - Math.abs(b - t.x));
          if (free.length) t.lane = free[0];
        }
      }
      // keep inside walls near the shortcut split and in narrow sections
      const [wl, wr] = this.track.walls(0, t.s);
      const tx = clamp(t.lane, -wl + 1.6, wr - 1.6);
      t.x = damp(t.x, tx, 1.5, dt);
      t.s = (t.s + t.v * dt) % L;
      const rel = this.dS(t.s, p.sMain, 0);
      if (rel < -140 || rel > 1100) this.spawnTraffic(t, false);
      const f = this.frameOf(0, t.s, t.fr);
      t.mesh.position.copy(f.pos).addScaledVector(f.right, t.x);
      t.mesh.rotation.set(-Math.asin(clamp(f.tan.y, -1, 1)), f.psi, 0);
    }
  }

  // ------------------------------------------------------------ wreck physics (free body)
  startWreck(obj, mesh, impulse, spin, dur) {
    obj.wreck = dur;
    obj.wv.copy(impulse);
    obj.wa.copy(spin);
  }
  simWreck(mesh, wv, wa, dt, obj) {
    wv.y -= GRAV * dt;
    wv.multiplyScalar(Math.exp(-0.6 * dt));
    mesh.position.addScaledVector(wv, dt);
    mesh.rotation.x += wa.x * dt; mesh.rotation.y += wa.y * dt; mesh.rotation.z += wa.z * dt;
    // ground: use road height at nearest frame of object
    const gy = obj && obj.fr ? obj.fr.pos.y + 0.4 : 0.4;
    if (mesh.position.y < gy) {
      mesh.position.y = gy;
      if (wv.y < -3) { wv.y *= -0.35; wa.multiplyScalar(0.7); if (Math.random() < 0.6) this.sparks(mesh.position, 12); }
      else wv.y = 0;
      wv.x *= 0.9; wv.z *= 0.9;
    }
  }

  // ------------------------------------------------------------ fx helpers
  sparks(p, n = 10, vel) {
    for (let i = 0; i < n; i++) {
      this.glow.emit(p.x, p.y + 0.3, p.z, (Math.random() - 0.5) * 10 + (vel ? vel.x * 0.5 : 0), Math.random() * 6, (Math.random() - 0.5) * 10 + (vel ? vel.z * 0.5 : 0), 0.3 + Math.random() * 0.4, 0.12, 1, 0.6 + Math.random() * 0.3, 0.2, 1, -0.1, 1.5);
    }
  }
  ring(p, color) {
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.copy(p);
    m.position.y += 0.3;
    this.scene.add(m);
    this.rings.push({ m, t: 0 });
  }

  // ------------------------------------------------------------ nitro
  pressNitro(r) {
    const now = this.time;
    if (r.nitroMode === 'shock') return;
    if (!r.nitroMode) {
      if (r.nitro < 0.08) return;
      r.nitroMode = 'normal';
      r.nitroT = 0;
      r.lastPress = now;
      if (r.isPlayer) { audio.nitro('normal'); this.cam.kick = Math.max(this.cam.kick, 0.6); }
      return;
    }
    // second press
    if (r.nitroT < 0.28 && r.nitroMode === 'normal') {
      // double tap -> shockwave
      r.shockT = 1.2 + r.nitro * 2.6;
      r.nitro = 0;
      r.nitroMode = 'shock';
      if (r.isPlayer) {
        audio.nitro('shock');
        this.cam.kick = 1.6; this.cam.shake = 0.6; this.flash = 0.6;
        this.ring(r.mesh.position, 0xff2bd6);
        this.addScore(200, 'SHOCKWAVE', '#ff2bd6');
      }
      return;
    }
    if (r.nitroMode === 'normal' && r.nitroT >= 0.45 && r.nitroT <= 0.75) {
      r.nitroMode = 'perfect';
      if (r.isPlayer) {
        audio.nitro('perfect');
        this.cam.kick = 1.1; this.cam.shake = 0.25; this.flash = 0.25;
        this.ring(r.mesh.position, 0xb45cff);
        this.addScore(150, 'PERFECT NITRO', '#c58bff');
      }
    }
  }
  updateNitro(r, dt) {
    if (r.nitroMode) r.nitroT += dt;
    // player nitro is hold-to-boost: letting go of Space ends it after a short grace
    // (the grace lets a quick re-tap land Perfect Nitro / Shockwave)
    if (r.isPlayer && r.nitroMode && r.nitroMode !== 'shock' && this.phase === 'racing') {
      // (never cut it before the Perfect window closes, so tap → re-tap still works)
      if (this.nitroHeld || (r.nitroMode === 'normal' && r.nitroT < 0.78)) r.relT = 0;
      else if ((r.relT = (r.relT || 0) + dt) > 0.35) { r.nitroMode = null; r.relT = 0; }
    }
    if (r.nitroMode === 'shock') {
      r.shockT -= dt;
      if (r.shockT <= 0) r.nitroMode = null;
    } else if (r.nitroMode) {
      r.nitro -= r.nBurn * (r.nitroMode === 'perfect' ? 1.08 : 1) * dt;
      if (r.nitro <= 0) { r.nitro = 0; r.nitroMode = null; }
    }
    r.nitro = Math.min(1, r.nitro);
  }
  boostFactor(r) {
    return r.nitroMode === 'shock' ? r.nBoost + 0.12 : r.nitroMode === 'perfect' ? r.nBoost + 0.06 : r.nitroMode ? r.nBoost : 1;
  }

  // ------------------------------------------------------------ physics step for a racer
  stepRacer(r, dt, ctrl) {
    const T = this.track;
    if (r.wreck > 0) {
      r.wreck -= dt;
      this.frameOf(r.path, r.s, r.fr);
      this.simWreck(r.mesh, r.wv, r.wa, dt, r);
      if (r.wreck <= 0) this.respawn(r);
      return;
    }
    const pathObj = T.pathObj(r.path);
    const f = pathObj.sample(r.s, r.fr);

    // ---- steering / lateral
    if (r.isPlayer) {
      const hiF = clamp((r.v - 20) / 80, 0, 1);
      // keyboard steering ramps in gently at speed, but flicking the other way is instant-feeling
      const flick = ctrl.steer !== 0 && Math.sign(ctrl.steer) !== Math.sign(r.st);
      r.st = damp(r.st, ctrl.steer, flick ? 16 : 12 - 5 * hiF, dt);
      // drift: tap OR hold brake while steering at speed
      if (!r.drift && (ctrl.brakePressed || ctrl.brake > 0.5) && Math.abs(ctrl.steer) > 0.3 && Math.abs(r.st) > 0.2 && r.v > 22 && !r.air) {
        r.drift = Math.sign(ctrl.steer); r.driftT = 0; r.driftEnd = 0;
      }
      if (r.drift) {
        r.driftT += dt;
        if (Math.sign(ctrl.steer) !== r.drift || Math.abs(ctrl.steer) < 0.2) r.driftEnd += dt; else r.driftEnd = 0;
        if (r.driftEnd > 0.25 || r.v < 18 || r.air) { r.drift = 0; r.driftEnd = 0; }
      }
      const spdF = clamp(r.v / 25, 0.25, 1);
      const sens = this.app.save.settings.steer || 1;
      r.h += r.st * r.turn * sens * (1 - 0.35 * hiF) * spdF * dt;
      if (Math.abs(ctrl.steer) < 0.1) r.h = damp(r.h, 0, 5, dt);
      // steering lock narrows with speed; drifting holds a tighter line (body angle is visual)
      const hmax = (0.5 - 0.26 * hiF) * (r.drift ? 0.85 : 1);
      r.h = clamp(r.h, -hmax, hmax);
      // corners push the car wide; drifting reduces (not removes) it, so hairpins still need a lift
      let push = f.kappa * r.v * r.v * (r.drift ? r.grip * 0.6 : r.grip);
      // light corner assist: hands-off, the car follows the road a little instead of beelining for the wall
      if (Math.abs(ctrl.steer) < 0.1) push *= 0.7;
      r.x += (r.v * Math.sin(r.h) + push) * dt;
    } else {
      this.aiSteer(r, dt, f);
    }

    // walls
    const [wl, wr] = T.walls(r.path, r.s);
    const hw = 0.98;
    if (r.x > wr - hw || r.x < -wl + hw) {
      const sideR = r.x > 0;
      r.x = sideR ? wr - hw : -wl + hw;
      const into = sideR ? Math.max(0, r.h) : Math.max(0, -r.h);
      const latV = r.v * Math.sin(into);
      if (into > 0) r.h *= -0.2;
      r.v *= 1 - Math.min(0.12, latV * 0.005) - 0.2 * dt;
      if (r.isPlayer) {
        const wp = r.mesh.position.clone().addScaledVector(f.right, sideR ? 1 : -1);
        this.sparks(wp, 2 + (into > 0.05 ? 10 : 0));
        if (into > 0.08) { audio.crash(0.35); this.cam.shake = Math.max(this.cam.shake, 0.25); }
        else if (Math.random() < 0.3) audio.scrape();
      }
    }

    // ---- longitudinal
    const bf = this.boostFactor(r);
    const vmaxE = r.vmax * bf * (r.isPlayer ? 1 : r.aiSpeed || 1);
    let a;
    // with auto-accelerate on, holding brake to drift keeps the throttle pinned (drift, don't stop)
    const thr = r.isPlayer ? (r.drift && this.app.save.settings.autoAccel ? 1 : ctrl.throttle) : 1;
    if (thr > 0.05) {
      a = r.v < vmaxE ? r.acc * thr * (1 - (r.v / vmaxE) ** 2) + 1.2 : -(r.v - vmaxE) * 0.9;
      if (r.nitroMode) a += r.acc * (r.nitroMode === 'shock' ? 1.4 : 0.8);
    } else a = -4 - r.v * 0.01;
    let braking = false;
    if (r.isPlayer && ctrl.brake > 0.1 && !r.drift) {
      a -= 18 * ctrl.brake;
      braking = true;
      if (r.nitroMode && r.nitroMode !== 'shock') r.nitroMode = null;
    }
    if (r.drift) a -= 3.5 + (r.isPlayer && ctrl.brake > 0.1 ? 6 : 0); // holding brake in a drift scrubs a little speed
    r.brakeLight = braking || (r.isPlayer && ctrl.brake > 0.1) ? 1 : 0;
    r.v = Math.max(0, r.v + a * dt);
    r.acc_ = damp(r.acc_, a, 4, dt);

    // ---- advance
    const ds = r.v * Math.cos(r.h) * dt;
    const sOld = r.s;
    r.s += ds;

    // path transitions
    if (r.path === 0) {
      for (const sc of T.shortcuts) {
        const d0 = this.dS(sOld, sc.sA, 0), d1 = this.dS(r.s, sc.sA, 0);
        if (d0 < 0 && d1 >= 0 && sc.side * r.x > SC_SPLIT) {
          r.path = sc.id;
          r.s = d1;
          r.x = r.x - sc.side * SC_OFF;
          r.skidLast = null;
          if (r.isPlayer) this.app.hud.callout('SHORTCUT', '#ff8a1a', '');
          break;
        }
      }
      if (r.path === 0) r.s = T.main.wrap(r.s);
    } else {
      const sc = T.shortcuts[r.path - 1];
      if (r.s >= sc.len) {
        r.path = 0;
        r.s = T.main.wrap(sc.sB + (r.s - sc.len));
        r.x = r.x + sc.side * SC_OFF;
        r.skidLast = null;
      }
    }

    // ---- ramps & air
    // airborne motion is simulated in world height (airY / vy) so hills and drops work
    const ramp = T.rampAt(r.path, r.s, r.x);
    const po = T.pathObj(r.path);
    const g0 = po.sample(r.s, this._gf || (this._gf = newFrame()));
    const groundY = g0.pos.y, slope = g0.tan.y;
    if (!r.air) {
      if (ramp) { r.y = ramp.h; r.onRamp = ramp.r; }
      else {
        if (r.onRamp) {
          const rr = r.onRamp;
          r.air = true;
          r.vy = r.v * (rr.h / rr.len) * 1.25 + 3.2 + r.v * slope;
          r.airY = groundY + rr.h;
          r.airT = 0;
          if (rr.type === 'roll') {
            const T_air = (2 * (r.vy - r.v * slope)) / GRAV + 0.15;
            r.rollV = (TAU / T_air) * (r.x > 0 ? 1 : -1);
            r.roll = 0;
          }
        } else if (r.v > 22) {
          // crest: if the road falls away faster than gravity can follow, the car takes off
          const ahead = po.sample(r.s + 4, this._gf2 || (this._gf2 = newFrame())).tan.y;
          const kv = (ahead - slope) / 4;
          if (kv * r.v * r.v < -GRAV * 0.85) { r.air = true; r.airY = groundY; r.vy = r.v * slope; r.airT = 0; }
        }
        r.onRamp = null;
        if (!r.air) r.y = 0;
      }
    }
    if (r.air) {
      r.airT += dt;
      r.vy -= GRAV * dt;
      r.airY += r.vy * dt;
      r.y = r.airY - groundY;
      if (r.rollV) r.roll += r.rollV * dt;
      if (r.isPlayer) { r.nitro += 0.22 * dt; this.score += Math.round(80 * dt * this.mult); }
      if (r.y <= 0) {
        r.y = 0; r.air = false;
        const rolled = Math.abs(r.roll) > Math.PI;
        r.roll = 0; r.rollV = 0; r.vy = 0;
        if (r.isPlayer) {
          audio.land();
          this.cam.shake = Math.max(this.cam.shake, 0.3);
          for (let i = 0; i < 16; i++) this.smoke.emit(r.mesh.position.x + (Math.random() - 0.5) * 2, r.mesh.position.y + 0.2, r.mesh.position.z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 6, Math.random() * 2, (Math.random() - 0.5) * 6, 1, 1.2, 0.6, 0.6, 0.7, 0.35, 2, 1);
          if (rolled) { this.addScore(300, 'BARREL ROLL', '#ffe23a'); r.nitro += 0.25; }
          else if (r.airT > 0.6) this.addScore(120, 'BIG AIR', '#19f0ff');
        }
      }
    }

    // ---- nitro
    this.updateNitro(r, dt);
    if (r.isPlayer) {
      r.nitro += 0.018 * dt;
      if (r.drift) { r.nitro += 0.16 * dt; this.score += Math.round(50 * dt * this.mult); }
    } else {
      r.nitro += 0.06 * dt;
    }

    // ---- laps / progress
    const sm = r.sMain;
    const L = T.L;
    if (r.sMainLast > L * 0.75 && sm < L * 0.25) {
      r.laps++;
      if (r.isPlayer) {
        // lap 0 starts when the car first crosses the line; each later crossing completes a lap
        if (r.laps >= 1) {
          const lapTime = this.raceTime - (this.lapStart || 0);
          if (!this.bestLap || lapTime < this.bestLap) this.bestLap = lapTime;
        }
        this.lapStart = this.raceTime;
      }
    }
    else if (r.sMainLast < L * 0.25 && sm > L * 0.75) r.laps--;
    r.sMainLast = sm;
    r.prog = r.laps * L + sm;
    if (!r.finished && r.laps >= this.lapsTotal) {
      r.finished = true;
      r.finishTime = this.raceTime;
      if (r.isPlayer) this.onPlayerFinish();
    }

    // ---- gears/rpm
    const gears = r.def.gears, red = r.def.redline;
    const vf = clamp(r.v / (r.vmax * 1.02), 0, 1);
    let g = 1;
    while (g < gears && vf > Math.pow(g / gears, 0.8)) g++;
    if (g > r.gear && r.isPlayer) audio.shift(true);
    r.gear = g;
    const lo = g === 1 ? 0 : Math.pow((g - 1) / gears, 0.8), hi = Math.pow(g / gears, 0.8);
    const k = clamp((vf - lo) / (hi - lo), 0, 1);
    r.rpm = this.phase === 'countdown' ? 1000 + ctrl.throttle * (red - 1000) * 0.7 : 1100 + (red - 1100) * (g === 1 ? k : 0.45 + k * 0.55);
  }

  // ------------------------------------------------------------ AI
  aiSteer(r, dt, f) {
    const T = this.track;
    const t = this.time;
    // speed with rubber banding
    const p = this.player;
    const gap = p.prog - r.prog;
    // gentle catch-up: enough to keep races close, not enough to feel like cheating
    let rubber = gap > 0 ? 1 + Math.min(0.12, gap / 2000) : 1 - Math.min(0.08, -gap / 3000);
    if (this.phase === 'finished') rubber = 0.92;
    // slow for tight corners ahead (roughly what a drifting player can carry)
    const k = this.cornerKappa(r.path, r.s, 25 + r.v * 1.4);
    const vCorner = k > 0.004 ? (2.0 + 0.4 * r.skill) / k : Infinity;
    r.aiSpeed = Math.min(r.skill * rubber, vCorner / r.vmax);
    // shortcut decision (each racer rolls once per shortcut approach)
    let target = r.lane + Math.sin(t * 0.25 + r.phase) * 2.5 * ROAD_SCALE;
    if (r.path === 0) {
      r.scChoice ||= {};
      for (const sc of T.shortcuts) {
        const toA = this.dS(sc.sA, r.s, 0);
        if (toA > 0 && toA < 170) {
          if (r.scChoice[sc.id] === undefined) r.scChoice[sc.id] = Math.random() < 0.5;
          if (r.scChoice[sc.id]) target = sc.side * (SC_SPLIT + 6);
        } else r.scChoice[sc.id] = undefined;
      }
    }
    // avoid obstacles ahead
    const look = 12 + r.v * 0.7;
    let block = null, bd = Infinity;
    const consider = (s, x, path, hw) => {
      if (path !== r.path) return;
      const d = this.dS(s, r.s, r.path);
      if (d > 2 && d < look && Math.abs(x - target) < hw + 1.6 && d < bd) { bd = d; block = { x, hw }; }
    };
    if (r.path === 0) for (const tc of this.traffic) if (!tc.wreck && tc.mesh.visible) consider(tc.s, tc.x, 0, tc.hw);
    if (r.path === 0) for (const ob of T.obstacles) consider(ob.s, ob.x, 0, ob.hw);
    for (const o of this.racers) if (o !== r && !o.wreck) consider(o.s, o.x, o.path, 1);
    const [wl, wr] = T.walls(r.path, r.s);
    if (block) {
      const left = block.x - block.hw - 2.2, right = block.x + block.hw + 2.2;
      target = Math.abs(target - left) < Math.abs(target - right) ? left : right;
      if (target < -wl + 1.4) target = right;
      if (target > wr - 1.4) target = left;
    }
    target = clamp(target, -wl + 1.3, wr - 1.3);
    const vx = clamp((target - r.x) * 2.2, -11, 11);
    r.x += vx * dt + f.kappa * r.v * r.v * 0.004 * dt;
    r.h = damp(r.h, Math.asin(clamp(vx / Math.max(r.v, 5), -0.4, 0.4)), 8, dt);
    r.st = damp(r.st, clamp(vx / 8, -1, 1), 6, dt);
    // AI nitro
    r.aiNitroCD -= dt;
    if (r.aiNitroCD <= 0 && r.nitro > 0.45 && !r.nitroMode && this.phase === 'racing') {
      this.pressNitro(r);
      if (Math.random() < 0.25 * r.skill) setTimeout(() => this.pressNitro(r), 550);
      r.aiNitroCD = 5 + Math.random() * 6;
    }
  }

  // largest |curvature| over the next `dist` metres of a path
  cornerKappa(path, s, dist) {
    const po = this.track.pathObj(path);
    const f = this._kf || (this._kf = newFrame());
    let k = 0;
    for (let d = 0; d <= dist; d += 8) {
      if (path > 0 && s + d > po.length) break;
      k = Math.max(k, Math.abs(po.sample(s + d, f).kappa));
    }
    return k;
  }

  respawn(r) {
    r.wreck = 0;
    r.mesh.rotation.set(0, 0, 0);
    r.x = clamp(r.x, -6 * ROAD_SCALE, 6 * ROAD_SCALE);
    r.h = 0; r.y = 0; r.vy = 0; r.air = false; r.roll = 0; r.rollV = 0; r.onRamp = null; r.drift = 0;
    r.v = r.vmax * (r.isPlayer ? 0.6 : 0.45);
    if (r.isPlayer) { this.app.hud.callout('BACK IN!', '#19f0ff', ''); this.flash = 0.25; }
    r.nitroMode = null;
    r.mesh.visible = true;
    for (const t of r.trails) t.reset();
    // clear traffic directly ahead
    if (r.path === 0) for (const t of this.traffic) if (!t.wreck && Math.abs(this.dS(t.s, r.s, 0)) < 40) this.spawnTraffic(t, false);
  }

  wreckRacer(r, dir, power) {
    if (r.wreck > 0) return;
    r.wrecks++;
    const fwd = new THREE.Vector3(Math.sin(r.mesh.rotation.y), 0, Math.cos(r.mesh.rotation.y));
    const imp = fwd.multiplyScalar(r.v * 0.55).add(dir.clone().multiplyScalar(power)).add(new THREE.Vector3(0, 7 + Math.random() * 5, 0));
    const spin = new THREE.Vector3((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 10);
    this.startWreck(r, r.mesh, imp, spin, r.isPlayer ? 1.0 : 2.0);
    r.nitroMode = null;
    this.sparks(r.mesh.position, 30);
    for (let i = 0; i < 20; i++) this.smoke.emit(r.mesh.position.x, r.mesh.position.y + 0.5, r.mesh.position.z, (Math.random() - 0.5) * 5, Math.random() * 3, (Math.random() - 0.5) * 5, 1.4, 1.5, 0.3, 0.3, 0.32, 0.6, 2.5, 1);
  }

  // ------------------------------------------------------------ collisions
  collisions() {
    const p = this.player;
    const rs = this.racers;
    // racer vs racer
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      if (a.wreck || b.wreck || a.path !== b.path || Math.abs(a.y - b.y) > 1.2) continue;
      const ds = this.dS(b.s, a.s, a.path), dx = b.x - a.x;
      const lenSum = (a.ud.length + b.ud.length) / 2 - 0.2;
      if (Math.abs(ds) > lenSum || Math.abs(dx) > 1.95) continue;
      // who is hitting whom
      const pl = a.isPlayer ? a : b.isPlayer ? b : null;
      if (pl && this.phase === 'racing') {
        const ai = pl === a ? b : a;
        const rel = this.dS(ai.s, pl.s, pl.path); // >0 ai ahead
        const latV = pl.v * Math.sin(pl.h) - ai.v * Math.sin(ai.h);
        const rear = rel > 0 && pl.v - ai.v > 5;
        const slam = Math.abs(latV) > 4.5 && Math.sign(latV) === Math.sign(ai.x - pl.x);
        const boosted = pl.nitroMode === 'shock' || pl.nitroMode === 'perfect';
        if (rear || slam || (boosted && rel > -1)) {
          const dir = new THREE.Vector3().copy(pl.fr.right).multiplyScalar(Math.sign(ai.x - pl.x) || 1);
          this.wreckRacer(ai, dir, 6 + Math.abs(latV));
          pl.takedowns++;
          pl.nitro += 0.3;
          pl.v *= 0.97;
          audio.crash(1);
          this.addScore(500, 'TAKEDOWN!', '#ff2bd6');
          this.cam.shake = 0.5;
          this.slowMo(ai.mesh);
          continue;
        }
      }
      // generic bump
      const ov = 1.95 - Math.abs(dx);
      const sgn = Math.sign(dx) || 1;
      a.x -= sgn * ov * 0.5;
      b.x += sgn * ov * 0.5;
      a.h *= 0.5; b.h *= 0.5;
      if (ds > 0 && a.v > b.v) { const m = (a.v + b.v) / 2; a.v = m - 1; b.v = m + 1; }
      else if (ds < 0 && b.v > a.v) { const m = (a.v + b.v) / 2; b.v = m - 1; a.v = m + 1; }
      if (pl) { audio.crash(0.25); this.cam.shake = Math.max(this.cam.shake, 0.15); this.sparks(pl.mesh.position, 6); }
    }
    // racers vs traffic
    for (const r of rs) {
      if (r.wreck || r.path !== 0 || r.y > 1.0) continue;
      for (const t of this.traffic) {
        if (t.wreck || !t.mesh.visible) continue;
        const ds = this.dS(t.s, r.s, 0), dx = t.x - r.x;
        const lim = (r.ud.length + t.len) / 2 - 0.2;
        // near-miss tracking (player)
        if (r.isPlayer) {
          const side = ds > 0 ? 1 : -1;
          const prev = t.rel.side;
          if (prev === 1 && side === -1 && Math.abs(dx) < t.hw + 2.2 && Math.abs(dx) > t.hw + 0.85 && r.v > t.v + 8) {
            r.nearMisses++;
            r.nitro += 0.07;
            audio.whoosh();
            this.addScore(100, 'NEAR MISS', '#19f0ff');
          }
          t.rel.side = side;
        }
        // slightly forgiving hitbox: clipping a mirror's width past traffic doesn't count
        if (Math.abs(ds) > lim || Math.abs(dx) > 0.85 + t.hw) continue;
        const relV = r.v - t.v;
        const fwd = new THREE.Vector3(Math.sin(r.mesh.rotation.y), 0, Math.cos(r.mesh.rotation.y));
        const boosted = r.nitroMode === 'shock' || r.nitroMode === 'perfect';
        // consistent rule for every car: a dead-centre rear-end at 150+ km/h closing speed is a wreck
        if (r.isPlayer && !boosted && Math.abs(dx) < 0.9 && relV > 42 * SPEED_SCALE && ds > 0) {
          // head-on into the back of traffic: wreck
          this.wreckRacer(r, fwd, 2);
          this.startWreck(t, t.mesh, fwd.clone().multiplyScalar(relV * 0.5).add(new THREE.Vector3(0, 6, 0)), new THREE.Vector3(3, 2, 4), 3);
          audio.crash(1.2);
          this.cam.shake = 0.9;
          this.app.hud.callout('WRECKED', '#ff3b3b', '');
          this.mult = 1;
          this.slowMo(r.mesh, true);
          continue;
        }
        const side = new THREE.Vector3().copy(r.fr.right).multiplyScalar(Math.sign(dx) || 1);
        this.startWreck(t, t.mesh, fwd.multiplyScalar(Math.max(8, relV * 0.6)).add(side.multiplyScalar(8)).add(new THREE.Vector3(0, 5 + relV * 0.08, 0)), new THREE.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8), 3.5);
        if (r.isPlayer) {
          r.v *= boosted ? 0.97 : 0.7;
          r.nitro += 0.08;
          audio.crash(0.8);
          this.cam.shake = Math.max(this.cam.shake, boosted ? 0.35 : 0.5);
          this.sparks(t.mesh.position, 20);
          this.addScore(boosted ? 150 : 50, boosted ? 'SMASH!' : 'TRAFFIC CHECK', boosted ? '#ffe23a' : '#ff9a3a');
        } else r.v *= 0.8;
      }
    }
    // racers vs static barrier blocks
    for (const r of rs) {
      if (r.wreck || r.path !== 0 || r.y > 1.0) continue;
      for (const ob of this.track.obstacles) {
        const ds = this.dS(ob.s, r.s, 0), dx = ob.x - r.x;
        if (Math.abs(ds) > (r.ud.length + ob.len) / 2 - 0.2 || Math.abs(dx) > 0.98 + ob.hw) continue;
        const fwd = new THREE.Vector3(Math.sin(r.mesh.rotation.y), 0, Math.cos(r.mesh.rotation.y));
        if (r.isPlayer && r.nitroMode !== 'shock' && Math.abs(dx) < 1.1 && r.v > 45 * SPEED_SCALE && ds > 0) {
          this.wreckRacer(r, fwd, 2);
          audio.crash(1.2);
          this.cam.shake = 0.9;
          this.app.hud.callout('WRECKED', '#ff3b3b', '');
          this.mult = 1;
          this.slowMo(r.mesh, true);
          continue;
        }
        // glancing hit: shove sideways and scrub speed
        const sgn = Math.sign(-dx) || 1;
        r.x = ob.x + sgn * (0.99 + ob.hw);
        r.h *= 0.3;
        r.v *= r.isPlayer ? 0.8 : 0.85;
        if (r.isPlayer) { audio.crash(0.6); this.cam.shake = Math.max(this.cam.shake, 0.4); this.sparks(r.mesh.position, 14); }
      }
    }
    // pickups
    if (!p.wreck && p.path === 0) {
      for (const pk of this.track.pickups) {
        if (pk.taken > 0) continue;
        if (Math.abs(this.dS(pk.s, p.s, 0)) < 2.6 && Math.abs(pk.x - p.x) < 2.4 && p.y < 2.5) {
          pk.taken = 14;
          pk.mesh.visible = false;
          p.nitro += 0.3;
          audio.pickup();
          this.addScore(50, 'NITRO +', '#19f0ff');
          for (let i = 0; i < 24; i++) this.glow.emit(pk.mesh.position.x, pk.mesh.position.y, pk.mesh.position.z, (Math.random() - 0.5) * 8, Math.random() * 6, (Math.random() - 0.5) * 8, 0.6, 0.25, 0.1, 0.9, 1, 1, 0, 2);
        }
      }
    }
  }

  slowMo(target, isPlayer) {
    if (this.slowT > 0) return;
    this.slowT = isPlayer ? 0.6 : 1.0;
    this.crashCam = { target, a: Math.random() * TAU, isPlayer };
  }

  onPlayerFinish() {
    this.phase = 'finished';
    this.finishT = 0;
    const p = this.player;
    audio.confirm();
    this.app.hud.callout(this.mode === 'tt' ? 'FINISH' : `${ordinal(this.playerPos)} PLACE`, '#ffe23a', '', true);
  }

  computeResults() {
    const L = this.track.L;
    const list = this.racers.map((r) => {
      let time = r.finished ? r.finishTime : 0;
      if (!r.finished) {
        const remain = this.lapsTotal * L - r.prog;
        const avg = Math.max(22, r.vmax * (r.skill || 1) * 0.82);
        time = this.raceTime + remain / avg;
      }
      return { name: r.name, car: r.def.name, cls: r.def.badge, time, isPlayer: r.isPlayer };
    });
    list.sort((a, b) => a.time - b.time);
    const pos = list.findIndex((e) => e.isPlayer) + 1;
    const p = this.player;
    return {
      mode: this.mode, list, pos, time: p.finishTime, takedowns: p.takedowns, nearMisses: p.nearMisses, wrecks: p.wrecks, bestLap: this.bestLap || 0,
      score: this.score, targetTime: this.targetTime, topSpeed: Math.round(this.topSpeed || 0),
    };
  }

  // ------------------------------------------------------------ main update
  update(rdt) {
    rdt = Math.min(rdt, 0.05);
    if (this.paused) return;
    input.poll(this.app.save.settings.autoAccel);
    if (input.pausePressed && this.phase !== 'done') { this.app.pause(); return; }
    if (input.cameraPressed) this.camMode = (this.camMode + 1) % 3;

    // slow-mo
    if (this.slowT > 0) { this.slowT -= rdt; this.timeScale = damp(this.timeScale, 0.22, 12, rdt); if (this.slowT <= 0) this.crashCam = null; }
    else this.timeScale = damp(this.timeScale, 1, 6, rdt);
    const dt = rdt * this.timeScale;
    this.time += dt;

    const p = this.player;
    const ctrl = { steer: input.steer, throttle: input.throttle, brake: input.brake, brakePressed: input.brakePressed };
    this.nitroHeld = input.nitroHeld || (this.autopilot && this.autoNitro);
    if (this.autopilot && this.phase === 'racing') {
      // debug: simple lane-keeping controller for automated tests
      let tx = this.autopilotX || 0;
      if (p.path === 0) {
        if (this.autoShortcut) for (const sc of this.track.shortcuts) { const d = this.dS(sc.sA, p.s, 0); if (d > 0 && d < 200) tx = sc.side * (SC_SPLIT + 6); }
        for (const ob of this.track.obstacles) { const d = this.dS(ob.s, p.s, 0); if (d > -3 && d < 70 && Math.abs(tx - ob.x) < 3.2) tx = ob.x + (ob.x > 0 ? -3.6 : 3.6); }
      }
      const push = p.fr.kappa * p.v * p.v * p.grip;
      const wantH = Math.asin(clamp(((tx - p.x) * 1.2 - push) / Math.max(p.v, 10), -0.45, 0.45));
      ctrl.steer = clamp((wantH - p.h) * 6, -1, 1);
      // lift/brake for corners it cannot take flat
      const k = this.cornerKappa(p.path, p.s, 20 + p.v * 1.2);
      const vlim = k > 0.004 ? 1.7 / k : Infinity;
      ctrl.throttle = p.v < vlim ? 1 : 0;
      ctrl.brake = p.v > vlim + 6 ? 1 : 0;
      if (this.autoNitro && p.nitro > 0.5 && !p.nitroMode) this.pressNitro(p);
    }

    if (this.phase === 'countdown') {
      const before = Math.ceil(this.cd - 0.6);
      this.cd -= rdt;
      const n = Math.ceil(this.cd - 0.6);
      if (n !== before && n >= 1 && n <= 3) { this.app.hud.countdown(String(n)); audio.beep(false); }
      if (this.cd <= 0.6) {
        this.phase = 'racing';
        this.app.hud.countdown('GO!');
        audio.beep(true);
        this.perfectStartWindow = 0.4;
        for (const r of this.racers) r.v = 4;
      }
      for (const r of this.racers) { r.rpm = 1000 + ctrl.throttle * (r.def.redline - 1000) * 0.75; }
      p.rpm = 1000 + (input.throttle > 0.1 ? (Math.sin(this.time * 9) * 0.1 + 0.7) : 0) * (p.def.redline - 1000);
    } else {
      if (this.phase === 'racing' || this.phase === 'finished') this.raceTime += dt;
      if (this.perfectStartWindow > 0) {
        this.perfectStartWindow -= rdt;
        if (input.nitroPressed && p.nitro > 0) { this.app.hud.callout('PERFECT START', '#ffe23a', '+100'); this.score += 100; p.v += 12; }
      }
      // player control (AI-driven after finish)
      if (this.phase === 'finished') {
        ctrl.throttle = 1; ctrl.brake = 0; ctrl.steer = 0; ctrl.brakePressed = false;
        p.st = damp(p.st, 0, 4, dt);
      } else if (input.nitroPressed && !p.wreck) this.pressNitro(p);
      for (const r of this.racers) {
        if (r.isPlayer && this.phase === 'finished') { this.stepFinishedPlayer(r, dt, ctrl); continue; }
        this.stepRacer(r, dt, ctrl);
      }
      this.collisions();
      this.updateTraffic(dt);
      this.topSpeed = Math.max(this.topSpeed || 0, p.v * KMH);
      // combo decay
      if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.mult = 1; }
      // positions
      const sorted = [...this.racers].sort((a, b) => (b.finished && a.finished ? a.finishTime - b.finishTime : b.finished ? 1 : a.finished ? -1 : b.prog - a.prog));
      const newPos = sorted.indexOf(p) + 1;
      if (this.phase === 'racing' && newPos < this.playerPos && this.mode === 'race') this.app.hud.callout('OVERTAKE', '#7cff4f', '+80'), (this.score += 80);
      if (this.phase === 'racing') this.playerPos = newPos;
      if (this.phase === 'finished') {
        this.finishT += rdt;
        if (this.finishT > 4.5 && !this.results) {
          this.results = this.computeResults();
          this.phase = 'done';
          this.app.raceDone(this.results);
        }
      }
    }
    // pickups respawn & spin
    for (const pk of this.track.pickups) {
      if (pk.taken > 0) { pk.taken -= dt; if (pk.taken <= 0) pk.mesh.visible = true; }
      pk.mesh.rotation.y += rdt * 2;
      pk.ring.rotation.x = Math.sin(this.time * 2) * 0.4;
    }
    this.updateVisuals(dt, rdt);
    this.updateCamera(rdt);
    this.updateHud();
    audio.updateEngine(p.rpm, this.phase === 'countdown' ? input.throttle : ctrl.throttle, p.v * KMH, p.drift ? 1 : 0, !!p.nitroMode);
  }

  stepFinishedPlayer(r, dt, ctrl) {
    const save = r.isPlayer;
    r.isPlayer = false;
    r.aiSpeed = 0.85;
    this.stepRacer(r, dt, ctrl);
    r.isPlayer = save;
  }

  // ------------------------------------------------------------ visuals
  updateVisuals(dt, rdt = dt) {
    const tmp = new THREE.Vector3();
    for (const r of this.racers) {
      const m = r.mesh;
      if (r.wreck > 0) { updateFlames(r.flames, null); for (const t of r.trails) t.mat.uniforms.op.value = 0; continue; }
      const f = this.frameOf(r.path, r.s, r.fr);
      m.position.copy(f.pos).addScaledVector(f.right, r.x);
      m.position.y += r.y;
      const targetDrift = r.drift ? r.drift * 0.42 : 0;
      r.driftAng = damp(r.driftAng, targetDrift, 6, dt);
      const slope = -Math.asin(clamp(f.tan.y, -1, 1));
      r.pitch = r.air ? damp(r.pitch, -Math.atan2(r.vy, Math.max(r.v, 1)) * 0.75, 4, dt) : damp(r.pitch, slope, 12, dt);
      m.rotation.set(r.pitch, f.psi - r.h - r.driftAng, r.roll);
      // body lean & pitch
      const body = r.ud.body;
      body.rotation.z = damp(body.rotation.z, r.st * 0.045 * clamp(r.v / 60, 0, 1) + (r.drift ? r.drift * 0.03 : 0), 6, dt);
      body.rotation.x = damp(body.rotation.x, clamp(-r.acc_ * 0.0025, -0.03, 0.03), 6, dt);
      // wheels
      r.wheelSpin += (r.v / 0.35) * dt;
      for (const w of r.ud.wheels) {
        w.spin.rotation.x = r.wheelSpin;
        if (w.front) w.pivot.rotation.y = -r.st * 0.42;
      }
      if (r.ud.steerWheel) r.ud.steerWheel.rotation.z = r.st * 1.6;
      r.ud.M.tail.emissiveIntensity = r.brakeLight ? 5 : 1.6;
      updateFlames(r.flames, r.nitroMode, this.time);
      // trails
      const trailOp = clamp((r.v - 45) / 40, 0, 1) * 0.8;
      r.ud.tails.forEach((tp, i) => {
        const t = r.trails[i];
        tmp.copy(tp);
        m.localToWorld(tmp);
        t.push(tmp);
        t.mat.uniforms.op.value = trailOp;
      });
      // drift smoke + skids
      const isP = r.isPlayer;
      if (r.drift && !r.air) {
        for (const w of r.ud.wheels) {
          if (w.front) continue;
          w.pivot.getWorldPosition(tmp);
          if (Math.random() < (isP ? 0.9 : 0.4)) this.smoke.emit(tmp.x, tmp.y, tmp.z, (Math.random() - 0.5) * 2, 0.5 + Math.random(), (Math.random() - 0.5) * 2, 1.2, 0.9, 0.75, 0.75, 0.8, 0.28, 2.2, 1.2);
          const key = w.side;
          const last = (r.skidLast ||= {})[key];
          tmp.y = r.fr.pos.y;
          if (last) this.skids.add(last, tmp, r.fr.right);
          r.skidLast[key] = tmp.clone();
        }
      } else r.skidLast = null;
      // nitro particles
      if (r.nitroMode) {
        const col = new THREE.Color(FLAME_COLORS[r.nitroMode]);
        for (const e of r.ud.exhausts) {
          tmp.copy(e); tmp.z -= 0.4;
          r.ud.body.localToWorld(tmp);
          if (Math.random() < 0.6) this.glow.emit(tmp.x, tmp.y, tmp.z, (Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5), 0.3, 0.22, col.r, col.g, col.b, 0.45, -0.3, 3);
        }
      }
    }
    // nitro light
    const pm = this.player.nitroMode;
    this.nitroLight.intensity = damp(this.nitroLight.intensity, pm ? 7 : 0, 10, rdt);
    if (pm) this.nitroLight.color.setHex(FLAME_COLORS[pm]);
    // rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const rg = this.rings[i];
      rg.t += rdt;
      const s = 1 + rg.t * 40;
      rg.m.scale.set(s, 1, s);
      rg.m.material.opacity = Math.max(0, 1 - rg.t * 1.8);
      if (rg.t > 0.6) { this.scene.remove(rg.m); rg.m.material.dispose(); this.rings.splice(i, 1); }
    }
    this.smoke.update(dt, -0.4);
    this.glow.update(dt, 6);
  }

  // ------------------------------------------------------------ camera
  updateCamera(dt, snap = false) {
    const cam = this.camera, C = this.cam, p = this.player, m = p.mesh;
    const f = p.fr;
    const vk = (p.v * KMH) / 360;
    const nk = p.nitroMode === 'shock' ? 1.6 : p.nitroMode === 'perfect' ? 1.25 : p.nitroMode ? 1 : 0;
    C.kick = damp(C.kick, nk, nk > C.kick ? 6 : 2.5, dt);
    C.shake = Math.max(0, C.shake - dt * 1.4);
    const shake = C.shake + (p.nitroMode ? 0.012 + nk * 0.01 : 0);
    const sh = new THREE.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

    // crash cam
    if (this.crashCam) {
      const tgt = this.crashCam.target.position;
      this.crashCam.a += dt * 0.8;
      const d = 9;
      cam.position.set(tgt.x + Math.cos(this.crashCam.a) * d, tgt.y + 3.5, tgt.z + Math.sin(this.crashCam.a) * d);
      cam.lookAt(tgt);
      cam.fov = damp(cam.fov, 55, 6, dt);
      cam.updateProjectionMatrix();
      return;
    }
    // countdown sweep / finish orbit
    if (this.phase === 'countdown' || this.phase === 'finished' || this.phase === 'done') {
      let a, d, h;
      if (this.phase === 'countdown') {
        // sweep from the front of the car round to the chase position
        const k = clamp(1 - (this.cd - 0.6) / 3.0, 0, 1);
        const e = k * k * (3 - 2 * k);
        a = 0.45 + e * (Math.PI - 0.45);
        d = 6.0 + (1 - e) * 1.5;
        h = 1.1 + e * 0.9;
      } else {
        C.orbit += dt * 0.35;
        a = 0.8 + C.orbit;
        d = 8;
        h = 2.2;
      }
      const yaw = f.psi - p.h;
      const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
      const right = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
      const off = fwd.clone().multiplyScalar(Math.cos(a) * d).addScaledVector(right, Math.sin(a) * d * 0.7);
      cam.position.copy(m.position).add(off);
      C.dist = d; C.height = h;
      cam.position.y += h;
      cam.lookAt(m.position.x, m.position.y + 0.8, m.position.z);
      cam.fov = 60;
      cam.updateProjectionMatrix();
      C.yaw = yaw;
      return;
    }

    if (this.camMode === 2 && !p.wreck) {
      // cockpit
      const head = p.ud.head.clone();
      p.ud.body.localToWorld(head);
      cam.position.copy(head).add(sh.multiplyScalar(0.3));
      const q = new THREE.Quaternion();
      p.ud.body.getWorldQuaternion(q);
      cam.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
      cam.rotateX(-0.04);
      C.fov = damp(C.fov, 74 + vk * 6 + C.kick * 6, 5, dt);
      cam.fov = C.fov;
      cam.near = 0.05;
      cam.updateProjectionMatrix();
      return;
    }
    cam.near = 0.1;
    const close = this.camMode === 1;
    const yaw = f.psi - p.h - p.driftAng * 0.35;
    if (snap) C.yaw = yaw;
    let dy = yaw - C.yaw;
    while (dy > Math.PI) dy -= TAU;
    while (dy < -Math.PI) dy += TAU;
    C.yaw += dy * (1 - Math.exp(-dt * 7));
    const tDist = (close ? 4.2 : 6.0) + vk * (close ? 0.5 : 1.3) + C.kick * 1.1;
    const tH = (close ? 1.45 : 2.0) + vk * 0.35;
    C.dist = snap ? tDist : damp(C.dist, tDist, 3, dt);
    C.height = snap ? tH : damp(C.height, tH, 3, dt);
    const fwd = new THREE.Vector3(Math.sin(C.yaw), 0, Math.cos(C.yaw));
    const tgt = p.wreck ? m.position.clone() : m.position.clone();
    cam.position.copy(tgt).addScaledVector(fwd, -C.dist);
    cam.position.y = tgt.y + C.height + (p.air ? -p.y * 0.25 : 0);
    cam.position.add(sh);
    const look = tgt.clone().addScaledVector(fwd, close ? 9 : 6);
    look.y += close ? 0.9 : 1.1;
    cam.lookAt(look);
    C.fov = damp(C.fov, (close ? 66 : 62) + vk * 10 + C.kick * 7, 4, dt);
    cam.fov = C.fov;
    cam.updateProjectionMatrix();
  }

  drawDash() {
    const g = this.dashCtx, p = this.player;
    g.fillStyle = '#04060c';
    g.fillRect(0, 0, 256, 128);
    // rpm arc
    const k = Math.min(1, p.rpm / p.def.redline);
    g.lineWidth = 10;
    g.strokeStyle = '#1a2233';
    g.beginPath(); g.arc(128, 128, 110, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
    g.strokeStyle = k > 0.88 ? '#ff3b5c' : '#19f0ff';
    g.beginPath(); g.arc(128, 128, 110, Math.PI * 1.05, Math.PI * (1.05 + 0.9 * k)); g.stroke();
    g.fillStyle = '#ffffff';
    g.font = 'italic 900 52px Saira, Arial, sans-serif';
    g.textAlign = 'center';
    g.fillText(Math.round(p.v * KMH), 128, 88);
    g.font = '800 14px Saira, Arial, sans-serif';
    g.fillStyle = '#19f0ff';
    g.fillText('KM/H', 128, 106);
    g.fillStyle = '#ffe23a';
    g.font = 'italic 900 28px Saira, Arial, sans-serif';
    g.fillText(p.gear, 218, 50);
    // nitro bar
    g.fillStyle = '#111a2a';
    g.fillRect(20, 114, 216, 8);
    g.fillStyle = p.nitroMode === 'perfect' ? '#b45cff' : p.nitroMode ? '#ff9a2a' : '#19c0ff';
    g.fillRect(20, 114, 216 * p.nitro, 8);
    this.dashTex.needsUpdate = true;
  }

  // ------------------------------------------------------------ HUD
  updateHud() {
    const p = this.player;
    const H = this.app.hud;
    const lap = clamp(p.laps + 1, 1, this.lapsTotal);
    let window = null;
    if (p.nitroMode === 'normal' && p.nitroT < 0.85) window = { t: p.nitroT / 0.85, a: 0.45 / 0.85, b: 0.75 / 0.85 };
    H.update({
      speed: Math.round(p.v * KMH), gear: p.gear, nitro: p.nitro, mode: p.nitroMode, window,
      pos: this.playerPos, of: this.racers.length, lap, laps: this.lapsTotal, time: this.raceTime,
      score: this.score, mult: this.mult, tt: this.mode === 'tt' ? this.targetTime : 0,
      best: Math.min(this.bestLap || Infinity, this.opts.bestLap || Infinity) === Infinity ? 0 : Math.min(this.bestLap || Infinity, this.opts.bestLap || Infinity),
      maxKmh: this.gaugeMax || (this.gaugeMax = Math.ceil((p.vmax * (p.nBoost + 0.12) * KMH) / 50) * 50),
      rpmK: Math.min(1, p.rpm / p.def.redline),
    });
    // post fx parameters
    const nk = this.cam.kick;
    const vk = clamp((p.v / SPEED_SCALE - 50) / 70, 0, 1);
    const fx = this.app.fx;
    fx.blur = vk * 0.004 + nk * 0.01; // light: world stays readable at speed
    fx.ca = nk * 0.0012;
    fx.tintAmt = nk * 0.2;
    fx.tint = p.nitroMode ? FLAME_COLORS[p.nitroMode] : 0x19f0ff;
    fx.lines = nk * 0.45 + vk * 0.08;
    this.flash = Math.max(0, this.flash - 0.03);
    fx.flash = this.flash;
    if (this.camMode === 2 && this.dashFrame++ % 3 === 0) this.drawDash();
    this.app.drawMinimap(this);
  }
}

export function ordinal(n) { return n + (n === 1 ? 'ST' : n === 2 ? 'ND' : n === 3 ? 'RD' : 'TH'); }

export function makeGrid(pool) {
  const names = [...AI_NAMES].sort(() => Math.random() - 0.5);
  return Array.from({ length: 5 }, (_, i) => ({ def: pool[(i + Math.floor(Math.random() * pool.length)) % pool.length], name: names[i] }));
}

export function aiPoolFor(clsRank) {
  // pick opponents around the event class; always offer at least two models
  const ranks = { D: 0, C: 1, B: 2, A: 3, S: 4 };
  const pool = CARS.filter((c) => Math.abs(ranks[c.cls] - clsRank) <= 1);
  if (pool.length < 2) for (const c of CARS) if (!pool.includes(c) && ranks[c.cls] > clsRank) { pool.push(c); break; }
  return pool.length ? pool : CARS;
}

// AI cars from a higher class are restrained to the event class pace
export const CLASS_TOP = { D: 252, C: 300, B: 350, A: 388, S: 442 };
