// Menu / garage showroom scene: car on a glowing turntable.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildCar, setSilhouette, disposeCar } from './cars/models.js';

export class Showroom {
  constructor(renderer) {
    this.renderer = renderer;
    const s = (this.scene = new THREE.Scene());
    s.background = new THREE.Color(0x05040b);
    s.fog = new THREE.Fog(0x05040b, 18, 45);
    const pm = new THREE.PMREMGenerator(renderer);
    s.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture;
    s.environmentIntensity = 0.55;
    this.camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 200);

    // reflective floor
    const refl = new Reflector(new THREE.CircleGeometry(40, 64), { textureWidth: 1024, textureHeight: 1024, color: 0x4a4a5a });
    refl.rotation.x = -Math.PI / 2;
    s.add(refl);
    this.reflector = refl;
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(128, 128, 20, 128, 128, 128);
    grd.addColorStop(0, 'rgba(5,4,11,0.35)');
    grd.addColorStop(0.5, 'rgba(5,4,11,0.75)');
    grd.addColorStop(1, 'rgba(5,4,11,1)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 256);
    const dim = new THREE.Mesh(new THREE.CircleGeometry(40, 64), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    dim.rotation.x = -Math.PI / 2;
    dim.position.y = 0.01;
    s.add(dim);

    // turntable
    const tt = (this.turntable = new THREE.Group());
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.5, 0.14, 72), new THREE.MeshPhysicalMaterial({ color: 0x0d0e14, metalness: 0.8, roughness: 0.25, clearcoat: 1 }));
    disc.position.y = 0.07;
    tt.add(disc);
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.035, 8, 120), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xb57cff).multiplyScalar(2.2) }));
    ringA.rotation.x = Math.PI / 2;
    ringA.position.y = 0.14;
    tt.add(ringA);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.018, 8, 120), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2bd6).multiplyScalar(2) }));
    ringB.rotation.x = Math.PI / 2;
    ringB.position.y = 0.145;
    tt.add(ringB);
    for (let i = 0; i < 24; i++) {
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.01, 0.25), new THREE.MeshBasicMaterial({ color: 0xb57cff }));
      const a = (i / 24) * Math.PI * 2;
      tick.position.set(Math.cos(a) * 3.15, 0.145, Math.sin(a) * 3.15);
      tick.rotation.y = -a;
      tt.add(tick);
    }
    s.add(tt);
    this.ringA = ringA;

    // backdrop neon bars
    const barMat = (col) => new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(1.1) });
    for (let i = 0; i < 9; i++) {
      const a = -1.2 + i * 0.3;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 6 + (i % 3) * 2, 0.08), barMat(i % 2 ? 0xff4fd8 : 0x8b45ff));
      bar.position.set(Math.sin(a) * 22, 3, -Math.cos(a) * 22);
      s.add(bar);
    }
    const arch = new THREE.Mesh(new THREE.TorusGeometry(11, 0.06, 8, 100, Math.PI), barMat(0xa052ff));
    arch.position.set(0, 0, -14);
    s.add(arch);

    // lights
    s.add(new THREE.HemisphereLight(0x8090ff, 0x100818, 0.5));
    const key = new THREE.SpotLight(0xffffff, 30, 30, 0.6, 0.5, 1.3);
    key.position.set(4, 9, 6);
    s.add(key);
    const rimL = new THREE.SpotLight(0xff2bd6, 9, 30, 0.5, 0.6, 1.3);
    rimL.position.set(-7, 6, 1);
    s.add(rimL);
    const rimR = new THREE.SpotLight(0x8b45ff, 9, 30, 0.5, 0.6, 1.3);
    rimR.position.set(7, 6, -3);
    s.add(rimR);
    for (const L of [key, rimL, rimR]) { L.target.position.set(0, 0.5, 0); s.add(L.target); }

    this.car = null;
    this.mode = 'menu';
    this.t = 0;
    this.yaw = 0.6;
    this.dragV = 0;
    this.dragging = false;
    this.camPos = new THREE.Vector3(7, 2.5, 7);
    this.lookAt = new THREE.Vector3();
    this.blend = 1;
    const el = renderer.domElement;
    el.addEventListener('pointerdown', (e) => { if (this.active && this.mode === 'garage') { this.dragging = true; this.lastX = e.clientX; } });
    addEventListener('pointerup', () => (this.dragging = false));
    addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      this.lastX = e.clientX;
      this.dragV = dx * 0.006;
      this.turntable.rotation.y += dx * 0.006;
    });
  }

  setCar(def, paint, locked) {
    if (this.car) { this.turntable.remove(this.car); disposeCar(this.car); }
    this.car = buildCar(def, paint);
    this.car.position.y = 0.14;
    if (locked) setSilhouette(this.car, true);
    this.turntable.add(this.car);
    this.ringA.scale.setScalar(0.96);
  }

  update(dt) {
    this.t += dt;
    if (!this.dragging) {
      this.dragV *= Math.exp(-3 * dt);
      this.turntable.rotation.y += (this.mode !== 'garage' ? 0.18 : 0.08) * dt + this.dragV;
    }
    this.ringA.scale.setScalar(this.ringA.scale.x + (1 - this.ringA.scale.x) * (1 - Math.exp(-6 * dt)));
    // camera framing
    const aspect = (innerWidth || 1280) / (innerHeight || 720);
    const menu = this.mode !== 'garage'; // menu + login share the wide hero framing
    const a = (menu ? 0.75 : 0.62) + Math.sin(this.t * 0.15) * 0.05;
    const d = (menu ? 10.5 : 10) * Math.max(1, 1.6 / aspect);
    const tp = new THREE.Vector3(Math.sin(a) * d, menu ? 2.6 : 2.9, Math.cos(a) * d);
    const right = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
    // shift the look-at point so the car sits in the free part of the screen:
    // menu = car on the right (menu list is left), login = car on the left (form is right)
    const shift = { menu: -1.7, login: 1.3, garage: 0.35 }[this.mode] ?? 0;
    const tl = new THREE.Vector3(0, 0.6, 0).addScaledVector(right, shift);
    const k = 1 - Math.exp(-4 * dt);
    this.camPos.lerp(tp, k);
    this.lookAt.lerp(tl, k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.lookAt);
  }
}
