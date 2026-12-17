import * as THREE from 'three';
import { CARS, carById, CLASS_RANK, EVENTS, UPGRADE_COST, upgradedStats, rating, POSITION_PAY } from './data.js';
import { save, persist, resetSave, auth } from './save.js';
import { GOOGLE_CLIENT_ID } from './config.js';
import { Showroom } from './showroom.js';
import { PostFX } from './game/postfx.js';
import { SpeedLines } from './game/effects.js';
import { Track, TRACKS, drawTrackMap } from './game/track.js';
import { Race, aiPoolFor, makeGrid, ordinal, SPEED_SCALE } from './game/race.js';
import { setPaintColor, buildCar, disposeCar } from './cars/models.js';
import { icon, applyIcons } from './ui/icons.js';
import { setFavicon, fillLogos, initGlass, initSpotlight } from './ui/fx.js?v=20261217d';
import { audio } from './audio/audio.js';
import { input } from './game/input.js';
import { $, $$, show, back, resetStack, overlay, current, fmtTime, fmtNum, Hud, countUp, askConfirm } from './ui/ui.js';

applyIcons();
setFavicon();
fillLogos();
initGlass();
initSpotlight();
if (/[?&]touch\b/.test(location.search) || 'ontouchstart' in window) document.body.classList.add('touch-on');

// ---------------------------------------------------------------- renderer
const canvas = $('#gl');
const DEBUG = location.search.includes('debug');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: DEBUG });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const W = () => innerWidth || 1280, H = () => innerHeight || 720;
const pixelRatio = () => Math.min(devicePixelRatio || 1, save.settings.quality === 'high' ? 1.5 : save.settings.quality === 'medium' ? 1.1 : 0.85);
renderer.setPixelRatio(pixelRatio());
renderer.setSize(W(), H(), false);

const showroom = new Showroom(renderer);
const post = new PostFX(renderer, showroom.scene, showroom.camera);
const speedLines = new SpeedLines($('#speedlines'));
const hud = new Hud();
audio.setVolumes({ master: save.settings.master, music: save.settings.music, sfx: save.settings.sfx });

let race = null;
let state = 'loading';
let lastSpec = null;
const trackCache = {};
const envCache = {};

const app = {
  save, hud,
  fx: { blur: 0, ca: 0, tint: 0x19f0ff, tintAmt: 0, lines: 0, flash: 0 },
  envFor(track) {
    const id = track.def.id;
    if (envCache[id]) return envCache[id];
    const pal = track.pal;
    const s = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { top: { value: new THREE.Color(pal.skyTop) }, hor: { value: new THREE.Color(pal.horizon) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 hor; varying vec3 vP; void main(){ gl_FragColor = vec4(mix(hor * 0.8, top, smoothstep(-0.1, 0.5, vP.y)), 1.0); }',
    }));
    s.add(sky);
    const panel = (col, x, y, z, w, h, k = 3) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      s.add(m);
    };
    panel(pal.neonL, -30, 6, 10, 20, 3); panel(pal.neonR, 30, 6, -10, 20, 3); panel(pal.neonL, 10, 5, -35, 16, 2);
    panel(pal.neonR, -12, 5, 35, 16, 2); panel(pal.lamp, 0, 30, 0, 30, 30, 1.2); panel(0xffffff, 25, 10, 25, 8, 4, 2);
    const pm = new THREE.PMREMGenerator(renderer);
    envCache[id] = pm.fromScene(s, 0.02).texture;
    return envCache[id];
  },
  pause() {
    if (!race || state !== 'race') return;
    race.paused = true;
    audio.stopEngine();
    overlay('pause', true);
  },
  raceDone(res) { onRaceDone(res); },
  drawMinimap(r) { drawMinimap(r); },
};

function getTrack(id) {
  const key = id + save.settings.quality;
  if (!trackCache[key]) trackCache[key] = new Track(TRACKS[id], save.settings.quality);
  return trackCache[key];
}

// ---------------------------------------------------------------- resize
let lastW = 0, lastH = 0;
function checkResize() {
  const w = W(), h = H();
  if (w === lastW && h === lastH) return;
  lastW = w; lastH = h;
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(w, h, false);
  post.setPixelRatio(pixelRatio());
  post.setSize(w, h);
  speedLines.resize();
  // scale the DOM UI so layouts designed for ~1440x810 fit any window
  const k = Math.min(1.25, Math.min(w / 1440, h / 810));
  const ui = $('#ui');
  ui.style.transformOrigin = '0 0';
  ui.style.transform = `scale(${k})`;
  ui.style.width = w / k + 'px';
  ui.style.height = h / k + 'px';
  ui.style.right = 'auto';
  ui.style.bottom = 'auto';
  for (const cam of [showroom.camera, race && race.camera]) if (cam) { cam.aspect = w / h; cam.updateProjectionMatrix(); }
}

// ---------------------------------------------------------------- main loop
let prev = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - prev) / 1000);
  prev = now;
  tick(dt);
}
function tick(dt) {
  checkResize();
  const fx = app.fx;
  let scene, camera;
  if (state === 'race' && race) {
    race.update(dt);
    scene = race.scene; camera = race.camera;
    race.camera.aspect = W() / H();
  } else {
    showroom.active = state === 'menu';
    showroom.update(dt);
    scene = showroom.scene; camera = showroom.camera;
    for (const k of ['blur', 'ca', 'tintAmt', 'lines', 'flash']) fx[k] *= Math.exp(-6 * dt);
    if (state === 'menu') {
      input.poll(false);
      if (input.pausePressed && current() !== 'menu' && !$('#s-settings').classList.contains('active')) doBack();
    }
  }
  post.bloom.strength = state === 'race' ? 0.8 : 0.5;
  post.bloom.threshold = state === 'race' ? 0.8 : 1.0;
  const u = post.speed.uniforms;
  u.uBlur.value = fx.blur;
  u.uCA.value = fx.ca;
  u.uTint.value.setHex(fx.tint);
  u.uTintAmt.value = fx.tintAmt;
  $('#edgeglow').style.opacity = Math.min(1, fx.tintAmt * 1.2).toFixed(2);
  $('#edgeglow').style.setProperty('--glowc', '#' + new THREE.Color(fx.tint).getHexString() + 'aa');
  $('#flash').style.opacity = (fx.flash * 0.7).toFixed(2);
  speedLines.draw(fx.lines, dt);
  if (save.settings.quality === 'low') renderer.render(scene, camera);
  else { post.set(scene, camera); post.draw(dt); }
}

// ---------------------------------------------------------------- loading
async function boot() {
  checkResize();
  const fill = $('#loadfill'), txt = $('#loadtext');
  const step = (p, t) => new Promise((r) => { fill.style.width = p + '%'; txt.textContent = t; setTimeout(r, 30); });
  await step(10, 'Tuning engines…');
  showroom.setCar(carById(save.selected), save.paint[save.selected], false);
  await step(35, 'Building Neon Metro…');
  getTrack('metro');
  await step(70, 'Lighting the skyline…');
  app.envFor(getTrack('metro'));
  // warm up shaders by rendering the race scene once
  await step(90, 'Warming up…');
  await step(100, 'Ready');
  txt.textContent = '';
  $('.loadbar').classList.add('hidden');
  $('#btn-start').classList.remove('hidden');
  state = 'menu';
  requestAnimationFrame(frame);
}
$('#btn-start').addEventListener('click', () => {
  audio.init();
  audio.playMusic('menu');
  audio.confirm();
  if (auth.resume()) enterGame();
  else openLogin();
});

// ---------------------------------------------------------------- login
let lgMode = 'login';
function openLogin() {
  state = 'login';
  showroom.mode = 'login';
  resetStack('login');
  show('login', false);
  const players = auth.list();
  setLoginMode(players.length ? 'login' : 'new');
  renderPlayers();
  $('#lg-name').value = players[0] ? players[0].name : '';
  $('#lg-pass').value = $('#lg-pass2').value = '';
  $('#lg-error').textContent = '';
  initGoogle();
  setTimeout(() => ($('#lg-name').value ? $('#lg-pass') : $('#lg-name')).focus(), 50);
}

// ---------------------------------------------------------------- Google sign-in (Google Identity Services)
let gState = 'idle'; // idle | loading | ready | failed
function initGoogle() {
  if (!GOOGLE_CLIENT_ID || gState === 'loading') return;
  if (gState === 'ready') { renderGoogleButton(); return; }
  gState = 'loading';
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client';
  s.async = true;
  const fail = () => {
    if (gState === 'ready') return;
    gState = 'failed';
    // say why up front instead of waiting for a click
    const fb = $('#lg-google-fallback');
    fb.style.opacity = 0.55;
    fb.title = googleProblem();
    if (state === 'login') $('#lg-note').textContent = 'Google sign-in is not available on this page. Use a player name, or play with Play.bat for Google.';
  };
  const timer = setTimeout(fail, 8000);
  s.onerror = () => { clearTimeout(timer); fail(); };
  s.onload = () => {
    clearTimeout(timer);
    try {
      google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: onGoogleCredential, auto_select: false });
      gState = 'ready';
      renderGoogleButton();
    } catch (e) { fail(); }
  };
  document.head.appendChild(s);
}
function renderGoogleButton() {
  const host = $('#lg-google-btn');
  host.innerHTML = '';
  google.accounts.id.renderButton(host, { theme: 'filled_black', size: 'large', shape: 'pill', text: 'signin_with', width: 360 });
  $('#lg-google-fallback').classList.add('hidden');
}
function onGoogleCredential(resp) {
  try {
    auth.loginGoogle(resp.credential, $('#lg-remember').checked);
    audio.confirm();
    enterGame();
  } catch (e) {
    $('#lg-error').textContent = e.message;
  }
}
$('#lg-google-fallback').addEventListener('click', () => {
  if (gState === 'ready') { google.accounts.id.prompt(); return; }
  $('#lg-error').textContent = googleProblem();
});
function googleProblem() {
  if (!GOOGLE_CLIENT_ID) return 'Google sign-in is not set up yet: add your Google Client ID in js/config.js (steps in README).';
  if (gState === 'loading') return 'Google sign-in is still loading, try again in a moment.';
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  return local
    ? 'Could not reach Google. Check your internet connection, then reload.'
    : 'Google sign-in is blocked on this page (the claude.ai link blocks Google\'s sign-in). Play with Play.bat or from your own website to use it, or use a player name below.';
}
function renderPlayers() {
  const players = auth.list();
  const ago = (t) => { const d = (Date.now() - t) / 864e5; return d < 1 ? 'today' : d < 2 ? 'yesterday' : Math.floor(d) + ' days ago'; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  $('#lg-players').innerHTML = lgMode === 'login' ? players.slice(0, 6).map((p) => `<button type="button" class="${p.google ? 'g' : ''}" data-p="${esc(p.name)}" data-g="${p.google ? 1 : ''}">${esc(p.name)}<small>last played ${ago(p.lastLogin)}</small></button>`).join('') : '';
  $$('#lg-players button').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.g) {
      if (gState === 'ready') google.accounts.id.prompt();
      else $('#lg-error').textContent = 'This player signs in with Google: use the Google button above.';
      return;
    }
    $('#lg-name').value = b.dataset.p;
    $$('#lg-players button').forEach((x) => x.classList.toggle('on', x === b));
    $('#lg-pass').focus();
  }));
  $('#lg-note').textContent = lgMode === 'new'
    ? (auth.hasLegacySave() && !players.length ? 'Your existing progress will be moved into this new player.' : 'Each player has their own cars, credits and career on this computer.')
    : 'Progress is saved to your player on this computer.';
}
function setLoginMode(m) {
  lgMode = m;
  $$('#lg-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === m));
  $('#lg-pass2-row').classList.toggle('hidden', m !== 'new');
  $('#lg-submit').textContent = m === 'new' ? 'CREATE PLAYER' : 'LOG IN';
  $('#lg-error').textContent = '';
  renderPlayers();
}
$('#lg-tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setLoginMode(b.dataset.v); });
$('#lg-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('#lg-name').value, pass = $('#lg-pass').value, remember = $('#lg-remember').checked;
  const err = $('#lg-error');
  try {
    if (lgMode === 'new') {
      if (pass !== $('#lg-pass2').value) throw new Error('Passwords do not match');
      await auth.register(name, pass, remember);
    } else await auth.login(name, pass, remember);
    err.textContent = '';
    audio.confirm();
    enterGame();
  } catch (ex) {
    err.textContent = ex.message;
    audio.tone({ type: 'square', f0: 220, f1: 140, dur: 0.18, gain: 0.08 });
  }
});
function enterGame() {
  state = 'menu';
  lastW = 0; // re-apply this player's graphics setting
  audio.setVolumes({ master: save.settings.master, music: save.settings.music, sfx: save.settings.sfx });
  resetStack('menu');
  show('menu', false);
  showroom.carKey = null;
  onEnter('menu');
  const u = auth.current;
  toast(`WELCOME${u ? ', ' + u.name.toUpperCase() : ''}!`);
}
function logout() {
  if (race) { race.dispose(); race = null; }
  overlay('settings', false);
  overlay('pause', false);
  auth.logout();
  try { if (gState === 'ready') google.accounts.id.disableAutoSelect(); } catch (e) { /* ignore */ }
  openLogin();
}
$('#m-player').addEventListener('click', async () => { if (await askConfirm('Switch player? Your progress is saved.', 'SWITCH PLAYER')) logout(); });

// ---------------------------------------------------------------- generic buttons
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) audio.click();
});
function doBack() {
  const prev = back();
  onEnter(prev);
}
$$('[data-back]').forEach((b) => b.addEventListener('click', doBack));
$$('[data-go]').forEach((b) => b.addEventListener('click', () => go(b.dataset.go)));

function go(id) {
  if (id === 'settings') return openSettings();
  if (id === 'timetrial') { quickMode = 'tt'; id = 'quick'; }
  else if (id === 'quick') quickMode = 'race';
  show(id);
  onEnter(id);
}
function onEnter(id) {
  showroom.mode = id === 'garage' ? 'garage' : 'menu';
  if (id !== 'garage') {
    const key = save.selected + JSON.stringify(save.paint[save.selected]);
    if (showroom.carKey !== key) { showroom.setCar(carById(save.selected), save.paint[save.selected], false); showroom.carKey = key; }
  } else showroom.carKey = null;
  if (id === 'menu') refreshMenu();
  if (id === 'garage') { gIndex = CARS.findIndex((c) => c.id === save.selected); gTab = 'stats'; renderGarage(true); }
  if (id === 'career') renderCareer();
  if (id === 'quick') renderQuick();
  updateCredits();
}
function updateCredits() {
  $$('.credits-val').forEach((e) => (e.textContent = fmtNum(save.credits)));
  const bp = Object.values(save.blueprints || {}).reduce((a, b) => a + b, 0);
  $$('.bp-val').forEach((e) => (e.textContent = fmtNum(bp)));
}
function toast(msg) {
  const d = document.createElement('div');
  d.textContent = msg;
  Object.assign(d.style, { position: 'absolute', left: '50%', top: '80px', transform: 'translateX(-50%)', background: 'linear-gradient(180deg,#a866ff,#5a1fc4)', border: '1px solid #c79bff', borderRadius: '8px', boxShadow: '0 0 24px rgba(139,69,255,.6)', color: '#fff', padding: '10px 26px', fontWeight: '800', fontStyle: 'italic', letterSpacing: '.05em', zIndex: 20, pointerEvents: 'none', transition: 'opacity .4s' });
  $('#ui').appendChild(d);
  setTimeout(() => (d.style.opacity = 0), 2200);
  setTimeout(() => d.remove(), 2700);
}

// ---------------------------------------------------------------- menu
function nextEvent() { return EVENTS.find((e) => !save.career[e.id]?.done) || EVENTS[EVENTS.length - 1]; }
function refreshMenu() {
  const c = carById(save.selected);
  const st = upgradedStats(c, save.upgrades[c.id]);
  $('#m-carname').textContent = c.name;
  $('#m-carsub').textContent = `${c.type} · Rating ${fmtNum(rating(st))}`;
  const b = $('#m-class');
  b.textContent = c.badge;
  b.className = 'badge ' + c.cls;
  $('#play-sub').textContent = 'Career · ' + nextEvent().name;
  $('#m-playername').textContent = (auth.current ? auth.current.name : 'GUEST').toUpperCase();
  updateCredits();
}
$('#btn-play').addEventListener('click', () => openEvent(nextEvent()));
$('#m-quit').addEventListener('click', async () => { if (await askConfirm('Quit to the login screen? Your progress is saved.', 'QUIT')) logout(); });

// in-race HUD buttons
$('#h-pause').addEventListener('click', () => app.pause());
$('#h-cam').addEventListener('click', () => { if (race) race.camMode = (race.camMode + 1) % 3; });
// touch controls (phones / tablets)
for (const [id, key] of [['#t-left', 'left'], ['#t-right', 'right'], ['#t-brake', 'brake'], ['#t-nitro', 'nitro']]) {
  const el = $(id);
  const set = (on) => (e) => { e.preventDefault(); input.setTouch(key, on); el.classList.toggle('held', on); };
  el.addEventListener('pointerdown', (e) => { el.setPointerCapture?.(e.pointerId); set(true)(e); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, set(false));
}

// ---------------------------------------------------------------- garage
let gIndex = 0;
const STAT_DEF = [
  ['speed', 'TOP SPEED', (s) => Math.round(s.top) + ' km/h', (s) => (s.top - 200) / 280],
  ['accel', 'ACCELERATION', (s) => Math.round(s.accel), (s) => s.accel / 100],
  ['handling', 'HANDLING', (s) => Math.round(s.handling), (s) => s.handling / 100],
  ['nitro', 'NITRO', (s) => Math.round(s.nitro), (s) => s.nitro / 100],
];
let gTab = 'stats'; // stats | paint | up
const thumbCache = new Map();
let thumbScene = null, thumbCam = null;
// Renders a small 3/4 picture of a car with the main renderer and returns it as an image URL.
function carThumb(c) {
  const key = c.id + JSON.stringify(save.paint[c.id]);
  if (thumbCache.has(key)) return thumbCache.get(key);
  if (!thumbScene) {
    thumbScene = new THREE.Scene();
    thumbScene.background = new THREE.Color(0x150c30);
    thumbScene.add(new THREE.HemisphereLight(0xc8b2ff, 0x140828, 1.1));
    const dl = new THREE.DirectionalLight(0xffffff, 2.2); dl.position.set(4, 6, 5); thumbScene.add(dl);
    const rim = new THREE.DirectionalLight(0xb57cff, 2.5); rim.position.set(-5, 3, -4); thumbScene.add(rim);
    thumbCam = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 50);
    thumbCam.position.set(5.6, 2.2, 6.4); thumbCam.lookAt(0, 0.5, 0);
  }
  thumbScene.environment = showroom.scene.environment;
  const car = buildCar(c, save.paint[c.id]);
  thumbScene.add(car);
  const W = 320, H = 180, pr = renderer.getPixelRatio();
  const size = renderer.getSize(new THREE.Vector2());
  renderer.setScissorTest(true);
  renderer.setViewport(0, 0, W / pr, H / pr);
  renderer.setScissor(0, 0, W / pr, H / pr);
  renderer.render(thumbScene, thumbCam);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const gl = renderer.domElement;
  cv.getContext('2d').drawImage(gl, 0, gl.height - H, W, H, 0, 0, W, H);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, size.x, size.y);
  thumbScene.remove(car);
  disposeCar(car);
  const url = cv.toDataURL('image/jpeg', 0.85);
  thumbCache.set(key, url);
  return url;
}
function renderGarageList() {
  $('#g-list').innerHTML = CARS.map((c, i) => {
    const owned = !!save.owned[c.id];
    return `<button class="gcar ${i === gIndex ? 'on' : ''} ${owned ? '' : 'locked'}" data-gi="${i}" title="${c.name}">
      <img alt="" src="${carThumb(c)}"><span class="gcn">${c.name}</span><span class="badge ${c.cls}">${c.badge}</span>
      ${owned ? (save.selected === c.id ? `<span class="gsel">${icon('check')}</span>` : '') : `<span class="glock">${icon('lock')}</span>`}</button>`;
  }).join('');
  $$('#g-list .gcar').forEach((b) => b.addEventListener('click', () => { gIndex = Number(b.dataset.gi); renderGarage(true); }));
}
function setGarageTab(t) {
  gTab = gTab === t ? 'stats' : t;
  renderGarage(false);
}
$('#g-tab-paint').addEventListener('click', () => setGarageTab('paint'));
$('#g-tab-up').addEventListener('click', () => setGarageTab('up'));
function renderGarage(rebuild) {
  const c = CARS[gIndex];
  const owned = !!save.owned[c.id];
  if (!owned && gTab !== 'stats') gTab = 'stats';
  const up = save.upgrades[c.id];
  const base = upgradedStats(c, null), st = upgradedStats(c, up);
  $('#g-name').textContent = c.name;
  $('#g-sub').textContent = c.type;
  const b = $('#g-class');
  b.textContent = c.badge;
  b.className = 'badge ' + c.cls;
  $('#g-rating').textContent = fmtNum(rating(st));
  $('#g-stats').classList.toggle('hidden', gTab === 'paint');
  $('#g-stats').classList.toggle('g-stats-only', gTab !== 'up');
  $('#g-paint').classList.toggle('hidden', gTab !== 'paint');
  $('#g-tab-paint').classList.toggle('on', gTab === 'paint');
  $('#g-tab-up').classList.toggle('on', gTab === 'up');
  $('#g-tab-paint').disabled = $('#g-tab-up').disabled = !owned;
  const costs = UPGRADE_COST[c.cls] || UPGRADE_COST.B;
  $('#g-stats').innerHTML = STAT_DEF.map(([k, label, fmt, norm]) => {
    const lvl = up[k];
    const cost = costs[lvl];
    return `<div class="stat"><div class="sh"><span>${label}</span><span>${fmt(st)}</span></div>
      <div class="bar"><u style="width:${Math.min(100, norm(st) * 100)}%"></u><i style="width:${Math.min(100, norm(base) * 100)}%"></i></div>
      <div class="up"><div class="pips">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</div>
      ${owned ? (lvl < 5 ? `<button class="upbtn" data-up="${k}" ${save.credits < cost ? 'disabled' : ''}>${icon('upgrade')}${fmtNum(cost)}</button>` : '<span class="dim">MAXED</span>') : ''}</div></div>`;
  }).join('');
  $$('[data-up]').forEach((btn) => btn.addEventListener('click', () => {
    const k = btn.dataset.up, lvl = up[k], cost = costs[lvl];
    if (save.credits < cost || lvl >= 5) return;
    save.credits -= cost;
    up[k]++;
    persist();
    audio.confirm();
    renderGarage(false);
    updateCredits();
  }));
  // paints
  const p = save.paint[c.id];
  $('#g-swatches').innerHTML = c.paints.map((col) => `<button style="background:${col}" data-col="${col}" class="${p.color === col ? 'on' : ''}"></button>`).join('');
  $$('#g-swatches button').forEach((btn) => btn.addEventListener('click', () => {
    if (!owned) return toast('Unlock this car to paint it');
    p.color = btn.dataset.col;
    persist();
    setPaintColor(showroom.car, p.color);
    renderGarage(false);
  }));
  $('#g-color').value = p.color;
  $('#g-liveries').innerHTML = c.liveries.map(([name, col], i) => `<button data-liv="${i}" class="${(p.livery || 0) === i ? 'on' : ''}"><em><span style="background:${p.color}"></span><span style="background:${col || p.color}"></span></em>${name}</button>`).join('');
  $$('#g-liveries button').forEach((btn) => btn.addEventListener('click', () => {
    if (!owned) return toast('Unlock this car to change livery');
    p.livery = Number(btn.dataset.liv);
    persist();
    showroom.setCar(c, p, false);
    renderGarage(false);
  }));
  // action
  const act = $('#g-action'), info = $('#g-lockinfo');
  if (owned) {
    info.classList.add('hidden');
    const eq = save.selected === c.id;
    act.innerHTML = `${icon(eq ? 'check' : 'car')}<span>${eq ? 'EQUIPPED' : 'EQUIP'}</span>`;
    act.disabled = false;
    act.classList.toggle('equipped', eq);
  } else {
    act.classList.remove('equipped');
    info.classList.remove('hidden');
    info.innerHTML = `Collect <b>${save.blueprints[c.id]}/${c.bp}</b> blueprints in Career, or buy it now`;
    act.innerHTML = `${icon('cart')}<span>BUY ${fmtNum(c.price)}</span>`;
    act.disabled = save.credits < c.price;
  }
  renderGarageList();
  if (rebuild) showroom.setCar(c, p, false); // locked cars are shown in full so players see what they are working toward
}
$('#g-color').addEventListener('input', (e) => {
  const c = CARS[gIndex];
  if (!save.owned[c.id]) return;
  save.paint[c.id].color = e.target.value;
  setPaintColor(showroom.car, e.target.value);
});
$('#g-color').addEventListener('change', () => { persist(); renderGarage(false); });
$('#g-action').addEventListener('click', () => {
  const c = CARS[gIndex];
  if (save.owned[c.id]) { save.selected = c.id; persist(); audio.confirm(); renderGarage(false); return; }
  if (save.credits < c.price) return;
  save.credits -= c.price;
  save.owned[c.id] = true;
  save.selected = c.id;
  persist();
  audio.confirm();
  toast(`${c.name} UNLOCKED!`);
  renderGarage(true);
  updateCredits();
});

// ---------------------------------------------------------------- career
function eventUnlocked(i) { return i === 0 || !!save.career[EVENTS[i - 1].id]?.done; }
function renderCareer() {
  $('#c-events').innerHTML = EVENTS.map((e, i) => {
    const st = save.career[e.id];
    const unlocked = eventUnlocked(i);
    const bp = Object.entries(e.bp).map(([id, n]) => `${n}× ${carById(id).name}`).join(', ');
    return `<button class="event ${unlocked ? '' : 'locked'} ${st?.done ? 'done' : ''}" data-ev="${i}">
      <div class="req"><div class="badge ${e.cls}">${e.cls}</div></div>
      <div class="num">EVENT ${String(i + 1).padStart(2, '0')} · ${e.mode === 'tt' ? 'TIME TRIAL' : 'RACE'}</div>
      <div class="en">${e.name}</div>
      <div class="ei">${TRACKS[e.track].name} · ${e.laps} lap${e.laps > 1 ? 's' : ''}</div>
      <div class="er">₵${fmtNum(e.credits)}${st?.done ? '' : ` + blueprints: ${bp}`}</div>
      ${st?.done ? `<div class="stamp">${e.mode === 'tt' ? 'CLEARED' : 'BEST ' + ordinal(st.best)}</div>` : unlocked ? '' : '<div class="stamp">🔒 LOCKED</div>'}
    </button>`;
  }).join('');
  $$('[data-ev]').forEach((btn) => btn.addEventListener('click', () => {
    const i = Number(btn.dataset.ev);
    if (!eventUnlocked(i)) return toast('Clear the previous event first');
    openEvent(EVENTS[i]);
  }));
}
function openEvent(e) {
  const need = CLASS_RANK[e.cls];
  let car = carById(save.selected);
  if (CLASS_RANK[car.cls] < need) {
    const ok = CARS.filter((c) => save.owned[c.id] && CLASS_RANK[c.cls] >= need);
    if (!ok.length) return toast(`Needs a class ${e.cls} car — unlock one in the Garage`);
    save.selected = ok[0].id;
    persist();
    toast(`Switched to ${ok[0].name} (class ${e.cls} required)`);
    car = ok[0];
  }
  openPrerace({ mode: e.mode, track: e.track, laps: e.laps, skill: e.skill || 0.9, event: e });
}

// ---------------------------------------------------------------- quick race / time trial
let quickMode = 'race', quickTrack = 'metro';
function renderQuick() {
  $('#q-title').textContent = quickMode === 'tt' ? 'TIME TRIAL' : 'QUICK RACE';
  $('#q-diff').style.display = $('#q-difflabel').style.display = quickMode === 'tt' ? 'none' : '';
  $('#q-tracks').innerHTML = Object.values(TRACKS).map((t) => `<button class="trackcard ${t.id === quickTrack ? 'on' : ''}" data-tr="${t.id}"><b>${t.name}</b><small>${t.sub}</small><canvas width="400" height="260"></canvas></button>`).join('');
  $$('.trackcard').forEach((btn) => {
    drawTrackMap(btn.querySelector('canvas'), TRACKS[btn.dataset.tr]);
    btn.addEventListener('click', () => { quickTrack = btn.dataset.tr; renderQuick(); });
  });
}
for (const id of ['#q-laps', '#q-diff', '#st-quality', '#st-auto', '#st-cam']) {
  $(id).addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    $$(id + ' button').forEach((x) => x.classList.toggle('on', x === b));
    $(id).dispatchEvent(new CustomEvent('seg', { detail: b.dataset.v }));
  });
}
const segVal = (id) => $(id + ' button.on')?.dataset.v;
$('#q-go').addEventListener('click', () => openPrerace({ mode: quickMode, track: quickTrack, laps: Number(segVal('#q-laps')), skill: Number(segVal('#q-diff')) || 0.9 }));

// ---------------------------------------------------------------- pre-race
let pendingSpec = null;
function ttTarget(spec, car) {
  const len = getTrack(spec.track).L * spec.laps;
  const ref = { D: 252, C: 300, B: 350, A: 388, S: 442 }[spec.event ? spec.event.cls : car.cls] / 3.6 * SPEED_SCALE;
  // pace = expected average speed as a share of top speed (twistier tracks are slower)
  return len / (ref * (TRACKS[spec.track].pace || 0.9)) + 2.5 * spec.laps;
}
function openPrerace(spec) {
  const car = carById(save.selected);
  spec.car = car;
  if (spec.mode === 'race') spec.ai = makeGrid(aiPoolFor(CLASS_RANK[spec.event ? spec.event.cls : car.cls]));
  if (spec.mode === 'tt') spec.targetTime = ttTarget(spec, car);
  pendingSpec = spec;
  const T = TRACKS[spec.track];
  $('#p-title').textContent = spec.event ? spec.event.name.toUpperCase() : spec.mode === 'tt' ? 'TIME TRIAL' : 'QUICK RACE';
  $('#p-mode').textContent = spec.mode === 'tt' ? 'TIME TRIAL' : 'RACE';
  $('#p-trackname').textContent = T.name;
  const info = drawTrackMap($('#p-map'), T, { color: T.id === 'harbor' ? '#ffb02e' : '#c29aff' });
  $('#p-info').innerHTML = `<span>LAPS <b>${spec.laps}</b></span><span>LENGTH <b>${(info.length / 1000).toFixed(2)} km</b></span>` +
    (spec.mode === 'tt' ? `<span>TARGET <b>${fmtTime(spec.targetTime)}</b></span>` : `<span>REWARD <b>₵${fmtNum(rewardBase(spec))}</b></span>`);
  const st = upgradedStats(car, save.upgrades[car.id]);
  const rows = [{ name: 'YOU', car, me: true, r: rating(st) }];
  if (spec.ai) {
    const lvl = Math.min(5, Math.max(0, Math.round((spec.skill - 0.8) * 15)));
    for (const a of spec.ai) rows.push({ name: a.name, car: a.def, r: rating(upgradedStats(a.def, { speed: lvl, accel: lvl, handling: lvl, nitro: lvl })) });
  }
  const order = spec.mode === 'race' ? [1, 2, 3, 4, 0, 5] : [0];
  $('#p-grid').innerHTML = order.map((i, k) => rows[i] && `<div class="gridrow ${rows[i].me ? 'me' : ''}"><div class="gp">${k + 1}</div><div class="badge ${rows[i].car.cls}">${rows[i].car.badge}</div>
    <div class="gn">${rows[i].name}<small>${rows[i].car.name}</small></div><div class="gr">${fmtNum(rows[i].r)}</div></div>`).join('');
  show('prerace');
}
function rewardBase(spec) {
  if (spec.event) return spec.event.credits * (save.career[spec.event.id]?.done ? 0.5 : 1);
  return Math.round(900 * spec.laps * (1 + ((spec.skill || 0.9) - 0.8) * 4) * (spec.mode === 'tt' ? 0.8 : 1));
}
$('#p-start').addEventListener('click', () => startRace(pendingSpec));

// ---------------------------------------------------------------- race lifecycle
function startRace(spec) {
  lastSpec = spec;
  if (race) { race.dispose(); race = null; }
  const car = carById(save.selected);
  const track = getTrack(spec.track);
  for (const p of track.pickups) { p.taken = 0; if (p.mesh) p.mesh.visible = true; }
  race = new Race(app, {
    track, mode: spec.mode, laps: spec.laps, skill: spec.skill, ai: spec.ai, targetTime: spec.targetTime, eventCls: spec.event ? spec.event.cls : null,
    bestLap: (save.bestLaps || {})[spec.track] || 0,
    playerCar: car, paint: save.paint[car.id], upgrades: save.upgrades[car.id],
  });
  race.camera.aspect = W() / H();
  race.camera.updateProjectionMatrix();
  hud.clear();
  state = 'race';
  resetStack('menu');
  show('hud', false);
  input.flush();
}

function onRaceDone(res) {
  const spec = lastSpec;
  state = 'results';
  audio.stopEngine();
  audio.playMusic('menu');
  const ev = spec.event;
  let credits = 0, success = false;
  const rewards = [];
  const base = rewardBase(spec);
  if (res.mode === 'race') {
    credits = base * POSITION_PAY[res.pos - 1];
    success = res.pos <= 3;
  } else {
    success = res.time <= res.targetTime;
    credits = success ? base : base * 0.25;
  }
  const bonus = Math.round(res.score / 25 + res.takedowns * 120);
  credits = Math.round(credits + bonus) || 0;
  if (ev) {
    const st = (save.career[ev.id] ||= { done: false, best: 99 });
    if (success && !st.done) {
      for (const [id, n] of Object.entries(ev.bp)) {
        save.blueprints[id] = (save.blueprints[id] || 0) + n;
        rewards.push(`+${n} BLUEPRINT${n > 1 ? 'S' : ''} · ${carById(id).name}`);
        const c = carById(id);
        if (!save.owned[c.id] && save.blueprints[id] >= c.bp) { save.owned[c.id] = true; rewards.push(`🔓 ${c.name} UNLOCKED!`); }
      }
      st.done = true;
    }
    if (res.mode === 'race') st.best = Math.min(st.best, res.pos);
  }
  save.credits += credits;
  save.stats.races++;
  if (res.mode === 'race' && res.pos === 1) save.stats.wins++;
  save.stats.takedowns += res.takedowns;
  save.bestLaps ||= {};
  if (res.bestLap && (!save.bestLaps[spec.track] || res.bestLap < save.bestLaps[spec.track])) save.bestLaps[spec.track] = res.bestLap;
  persist();
  // UI
  $('#r-title').textContent = ev ? ev.name.toUpperCase() : res.mode === 'tt' ? 'TIME TRIAL' : 'QUICK RACE';
  if (res.mode === 'race') $('#r-big').textContent = ordinal(res.pos);
  else $('#r-big').textContent = success ? 'CLEARED' : 'MISSED';
  $('#r-list').innerHTML = res.mode === 'race'
    ? res.list.map((e, i) => `<div class="resrow ${e.isPlayer ? 'me' : ''}" style="animation-delay:${i * 0.08}s"><div class="rp">${i + 1}</div><div class="badge ${e.cls[0]}" style="width:28px;height:28px;font-size:13px">${e.cls}</div><div class="rn">${e.name} <span class="dim">· ${e.car}</span></div><div class="rt">${fmtTime(e.time)}</div></div>`).join('')
    : `<div class="resrow me"><div class="rn">YOUR TIME</div><div class="rt">${fmtTime(res.time)}</div></div><div class="resrow"><div class="rn">TARGET</div><div class="rt">${fmtTime(res.targetTime)}</div></div>`;
  $('#r-stats').innerHTML = [
    ['TIME', fmtTime(res.time)], ['TOP SPEED', res.topSpeed + ' km/h'], ['TAKEDOWNS', res.takedowns], ['NEAR MISSES', res.nearMisses], ['STYLE SCORE', fmtNum(res.score)], ['STYLE BONUS', '₵' + fmtNum(bonus)],
  ].map(([k, v]) => `<div class="statline"><span>${k}</span><b>${v}</b></div>`).join('');
  $('#r-rewards').innerHTML = rewards.map((r, i) => `<div class="reward" style="animation-delay:${0.6 + i * 0.15}s">${r}</div>`).join('') || (ev && !success ? `<div class="reward">${res.mode === 'race' ? 'Finish top 3' : 'Beat the target'} to earn blueprints</div>` : '');
  countUp($('#r-credits'), credits);
  const nxt = ev ? nextEvent() : null;
  $('#r-next').querySelector('span').textContent = ev && success && nxt !== ev ? 'NEXT' : 'AGAIN';
  show('results', false);
}
$('#r-menu').addEventListener('click', quitToMenu);
$('#r-retry').addEventListener('click', () => { const s = { ...lastSpec }; if (s.mode === 'race') s.ai = lastSpec.ai; startRace(s); });
$('#r-next').addEventListener('click', () => {
  if (lastSpec.event) {
    const n = nextEvent();
    if (n !== lastSpec.event || !save.career[n.id]?.done) return openEvent(n);
  }
  openPrerace({ ...lastSpec, ai: null });
});
function quitToMenu() {
  if (race) { race.dispose(); race = null; }
  overlay('pause', false);
  state = 'menu';
  app.fx.tintAmt = 0;
  audio.stopEngine();
  audio.playMusic('menu');
  resetStack('menu');
  show('menu', false);
  onEnter('menu');
}
$('#pa-resume').addEventListener('click', resume);
function resume() {
  overlay('pause', false);
  if (!race) return;
  race.paused = false;
  audio.startEngine(race.player.def.engine);
  input.flush();
}
$('#pa-restart').addEventListener('click', () => { overlay('pause', false); startRace(lastSpec); });
$('#pa-quit').addEventListener('click', quitToMenu);
$('#pa-settings').addEventListener('click', openSettings);
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && race && race.paused && $('#s-pause').classList.contains('active') && !$('#s-settings').classList.contains('active')) resume();
});

// ---------------------------------------------------------------- minimap
let mapCache = null;
function drawMinimap(r) {
  const c = $('#h-map');
  const g = c.getContext('2d');
  const W2 = c.width, H2 = c.height;
  if (!mapCache || mapCache.track !== r.track) {
    const pts = r.track.mapPoints();
    let minx = Infinity, maxx = -Infinity, minz = Infinity, maxz = -Infinity;
    for (const [x, z] of [...pts.main, ...pts.sc.flat()]) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
    const sc = Math.min((W2 - 30) / (maxx - minx), (H2 - 30) / (maxz - minz));
    const cx = (minx + maxx) / 2, cz = (minz + maxz) / 2;
    const tx = (x) => W2 / 2 - (x - cx) * sc, tz = (z) => H2 / 2 - (z - cz) * sc;
    const base = document.createElement('canvas');
    base.width = W2; base.height = H2;
    const b = base.getContext('2d');
    b.fillStyle = 'rgba(14,9,32,0.62)';
    b.beginPath(); b.arc(W2 / 2, H2 / 2, W2 / 2 - 2, 0, Math.PI * 2); b.fill();
    b.strokeStyle = 'rgba(181,124,255,0.6)'; b.lineWidth = 2; b.stroke();
    b.lineJoin = 'round';
    const line = (arr, col, w, close) => { b.strokeStyle = col; b.lineWidth = w; b.beginPath(); arr.forEach(([x, z], i) => (i ? b.lineTo(tx(x), tz(z)) : b.moveTo(tx(x), tz(z)))); if (close) b.closePath(); b.stroke(); };
    line(pts.main, 'rgba(255,255,255,0.25)', 8, true);
    line(pts.main, '#e8f4ff', 3, true);
    for (const sc of pts.sc) line(sc, 'rgba(255,138,26,0.9)', 2, false);
    mapCache = { track: r.track, base, tx, tz };
  }
  g.clearRect(0, 0, W2, H2);
  g.drawImage(mapCache.base, 0, 0);
  for (const rc of r.racers) {
    if (rc.isPlayer) continue;
    const p = rc.mesh.position;
    g.fillStyle = '#ff2bd6';
    g.beginPath(); g.arc(mapCache.tx(p.x), mapCache.tz(p.z), 4, 0, Math.PI * 2); g.fill();
  }
  const p = r.player.mesh.position;
  const yaw = r.player.mesh.rotation.y;
  g.save();
  g.translate(mapCache.tx(p.x), mapCache.tz(p.z));
  g.rotate(yaw + Math.PI);
  g.fillStyle = '#ffe23a';
  g.shadowColor = '#ffe23a'; g.shadowBlur = 8;
  g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 6); g.lineTo(0, 3); g.lineTo(-6, 6); g.closePath(); g.fill();
  g.restore();
}

// ---------------------------------------------------------------- settings
function openSettings() {
  const s = save.settings;
  $$('#st-quality button').forEach((b) => b.classList.toggle('on', b.dataset.v === s.quality));
  $$('#st-auto button').forEach((b) => b.classList.toggle('on', b.dataset.v === (s.autoAccel ? '1' : '0')));
  $$('#st-cam button').forEach((b) => b.classList.toggle('on', Number(b.dataset.v) === s.camera));
  $('#st-master').value = s.master; $('#st-music').value = s.music; $('#st-sfx').value = s.sfx;
  const u = auth.current;
  $('#st-player').textContent = u ? u.name : '-';
  $('#st-pstats').textContent = u ? `${save.stats.races} races · ${save.stats.wins} wins · ${save.stats.takedowns} takedowns` : '';
  $('#st-steer').value = s.steer || 1;
  $('#st-steer-val').textContent = Math.round((s.steer || 1) * 100) + '%';
  overlay('settings', true);
}
$('#st-quality').addEventListener('seg', (e) => { save.settings.quality = e.detail; persist(); lastW = 0; });
$('#st-auto').addEventListener('seg', (e) => { save.settings.autoAccel = e.detail === '1'; persist(); });
$('#st-cam').addEventListener('seg', (e) => { save.settings.camera = Number(e.detail); persist(); if (race) race.camMode = save.settings.camera; });
for (const k of ['master', 'music', 'sfx']) $('#st-' + k).addEventListener('input', (e) => { save.settings[k] = Number(e.target.value); audio.setVolumes({ [k]: save.settings[k] }); persist(); });
$('#st-steer').addEventListener('input', (e) => {
  save.settings.steer = Number(e.target.value);
  $('#st-steer-val').textContent = Math.round(save.settings.steer * 100) + '%';
  persist();
});
$('#st-close').addEventListener('click', () => overlay('settings', false));
$('#st-reset').addEventListener('click', async () => {
  if (!(await askConfirm('Reset ALL progress for this player? This cannot be undone.', 'RESET PROGRESS', true))) return;
  if (race) { race.dispose(); race = null; }
  resetSave();
  overlay('settings', false); overlay('pause', false);
  enterGame();
});
$('#st-logout').addEventListener('click', logout);
$('#st-delete').addEventListener('click', async () => {
  const u = auth.current;
  if (!u || !(await askConfirm(`Delete player "${u.name}" and all their progress? This cannot be undone.`, 'DELETE PLAYER', true))) return;
  if (race) { race.dispose(); race = null; }
  overlay('settings', false); overlay('pause', false);
  auth.deleteCurrent();
  openLogin();
});

// debug hooks (used for automated testing)
window.__game = {
  app, showroom, renderer, post, auth, onGoogleCredential, get race() { return race; }, get state() { return state; }, save, startRace, openPrerace, getTrack, go, input,
  // step the game n frames of dt seconds synchronously (testing in throttled/background tabs)
  tick(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) tick(dt); },
  // simulate without rendering
  sim(n = 1, dt = 1 / 60) { for (let i = 0; i < n && race && state === 'race'; i++) race.update(dt); },
};
if (DEBUG) document.body.classList.add('debug');

boot();
