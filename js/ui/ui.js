// DOM UI helpers: screen stack, HUD, results animation.
import { audio } from '../audio/audio.js';

export const $ = (s) => document.querySelector(s);
export const $$ = (s) => [...document.querySelectorAll(s)];

const stack = [];
export function show(id, push = true) {
  const cur = $$('.screen.active').filter((e) => !e.classList.contains('overlay'));
  for (const el of cur) el.classList.remove('active');
  $('#s-' + id).classList.add('active');
  if (push) stack.push(id);
}
export function back() {
  stack.pop();
  const prev = stack[stack.length - 1] || 'menu';
  show(prev, false);
  return prev;
}
export function resetStack(id) { stack.length = 0; stack.push(id); }
export function overlay(id, on) { $('#s-' + id).classList.toggle('active', on); }
export const current = () => stack[stack.length - 1];

export function fmtTime(t) {
  if (!isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
}
export const fmtNum = (n) => Math.round(n).toLocaleString('en-US');

// ---------------------------------------------------------------- HUD
export class Hud {
  constructor() {
    this.el = {
      pos: $('#h-pos'), posof: $('#h-posof'), lap: $('#h-lap'), time: $('#h-time'), speed: $('#h-speed'), gear: $('#h-gear'),
      nitro: $('#h-nitro'), win: $('#h-window'), cur: $('#h-cursor'), nlabel: $('#h-nitrolabel'), score: $('#h-score'), mult: $('#h-mult'),
      callouts: $('#callouts'), cd: $('#countdown'), target: $('#h-target'), targetRow: $('#h-target-row'), posBox: $('.hud-tr .pos'),
      best: $('#h-best'), gauge: $('#h-gauge'),
    };
    this.g = this.el.gauge.getContext('2d');
    this.last = {};
  }
  set(k, v, fn) { if (this.last[k] !== v) { this.last[k] = v; fn(v); } }
  update(d) {
    const e = this.el;
    this.set('speed', d.speed, (v) => (e.speed.textContent = v));
    this.set('gear', d.gear, (v) => (e.gear.textContent = v));
    this.set('pos', d.pos, (v) => (e.pos.textContent = v));
    this.set('of', d.of, (v) => (e.posof.textContent = '/' + v));
    this.set('lap', d.lap + '/' + d.laps, (v) => (e.lap.textContent = v));
    this.set('time', Math.floor(d.time * 100), () => (e.time.textContent = fmtTime(d.time)));
    this.set('best', d.best || 0, (v) => (e.best.textContent = v ? fmtTime(v) : '--:--.--'));
    this.set('score', d.score, (v) => (e.score.textContent = fmtNum(v)));
    this.set('mult', d.mult, (v) => (e.mult.textContent = 'x' + (Math.floor(v * 2) / 2)));
    this.set('posbox', d.of > 1, (v) => (e.posBox.style.display = v ? '' : 'none'));
    this.set('tt', d.tt, (v) => { e.targetRow.classList.toggle('hidden', !v); if (v) e.target.textContent = fmtTime(v); });
    this.set('gauge', `${d.speed}|${d.maxKmh}|${d.mode}|${d.rpmK.toFixed(2)}`, () => this.drawGauge(d.speed, d.maxKmh, d.mode, d.rpmK));
    e.nitro.style.width = (d.nitro * 100).toFixed(1) + '%';
    this.set('mode', d.mode, (v) => {
      e.nitro.className = 'nitro-fill' + (v === 'normal' ? ' active' : v ? ' ' + v : '');
      e.nlabel.textContent = v === 'perfect' ? 'PERFECT NITRO' : v === 'shock' ? 'SHOCKWAVE' : v ? 'NITRO' : d.nitro > 0.08 ? 'NITRO READY' : 'NITRO';
    });
    if (d.window) {
      e.win.style.opacity = 1; e.cur.style.opacity = 1;
      e.win.style.left = d.window.a * 100 + '%';
      e.win.style.width = (d.window.b - d.window.a) * 100 + '%';
      e.cur.style.left = d.window.t * 100 + '%';
    } else if (this.last.win !== false) { e.win.style.opacity = 0; e.cur.style.opacity = 0; }
    this.last.win = !!d.window;
  }
  // round analog speedometer: 240° dial, numbered ticks, red zone, purple sweep + needle, rpm ring
  drawGauge(speed, maxKmh, mode, rpmK) {
    const cv = this.el.gauge, g = this.g;
    const S = cv.width, c = S / 2, R = S * 0.44;
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, span = a1 - a0;
    const ang = (v) => a0 + span * Math.min(1, v / maxKmh);
    g.clearRect(0, 0, S, S);
    // backplate
    const bg = g.createRadialGradient(c, c, R * 0.2, c, c, R * 1.12);
    bg.addColorStop(0, 'rgba(30,18,64,0.85)');
    bg.addColorStop(1, 'rgba(8,5,20,0.82)');
    g.fillStyle = bg;
    g.beginPath(); g.arc(c, c, R * 1.1, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(181,124,255,0.55)'; g.lineWidth = 2;
    g.beginPath(); g.arc(c, c, R * 1.1, 0, Math.PI * 2); g.stroke();
    // track + red zone
    g.lineCap = 'butt';
    g.lineWidth = 10;
    g.strokeStyle = 'rgba(255,255,255,0.08)';
    g.beginPath(); g.arc(c, c, R, a0, a1); g.stroke();
    g.strokeStyle = 'rgba(255,60,90,0.75)';
    g.beginPath(); g.arc(c, c, R, a0 + span * 0.86, a1); g.stroke();
    // sweep
    const col = mode === 'perfect' ? '#d9a6ff' : mode === 'shock' ? '#ff6ae6' : mode ? '#ffb04a' : '#a866ff';
    const sw = g.createLinearGradient(0, S, S, 0);
    sw.addColorStop(0, '#5a1fc4'); sw.addColorStop(1, col);
    g.strokeStyle = sw; g.lineWidth = 10;
    g.shadowColor = col; g.shadowBlur = 14;
    g.beginPath(); g.arc(c, c, R, a0, ang(speed)); g.stroke();
    g.shadowBlur = 0;
    // ticks + numbers
    const step = maxKmh > 360 ? 50 : 40;
    g.fillStyle = 'rgba(235,225,255,0.85)';
    g.font = `italic 800 ${Math.round(S * 0.052)}px Saira, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let v = 0; v <= maxKmh + 0.1; v += step / 4) {
      const a = ang(v), major = Math.abs(v % step) < 0.01;
      const r0 = R - (major ? 20 : 13), r1 = R - 7;
      g.strokeStyle = v / maxKmh > 0.86 ? 'rgba(255,90,120,0.9)' : major ? 'rgba(240,230,255,0.9)' : 'rgba(200,180,255,0.4)';
      g.lineWidth = major ? 2.5 : 1.2;
      g.beginPath(); g.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0); g.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1); g.stroke();
      if (major) g.fillText(String(v), c + Math.cos(a) * (R - 36), c + Math.sin(a) * (R - 36));
    }
    // rpm ring (inner)
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(255,255,255,0.06)';
    g.beginPath(); g.arc(c, c, R * 0.58, a0, a1); g.stroke();
    g.strokeStyle = rpmK > 0.9 ? '#ff5a7a' : 'rgba(120,180,255,0.9)';
    g.beginPath(); g.arc(c, c, R * 0.58, a0, a0 + span * rpmK); g.stroke();
    // needle
    const a = ang(speed);
    g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.lineCap = 'round';
    g.shadowColor = col; g.shadowBlur = 12;
    g.beginPath(); g.moveTo(c + Math.cos(a) * R * 0.66, c + Math.sin(a) * R * 0.66); g.lineTo(c + Math.cos(a) * (R - 4), c + Math.sin(a) * (R - 4)); g.stroke();
    g.shadowBlur = 0;
  }
  callout(text, color = '#fff', sub = '', big = false) {
    const div = document.createElement('div');
    div.className = 'callout' + (big ? ' big' : '');
    div.style.color = color;
    div.innerHTML = `${text}${sub ? `<small>${sub}</small>` : ''}`;
    this.el.callouts.appendChild(div);
    while (this.el.callouts.children.length > 3) this.el.callouts.firstChild.remove();
    setTimeout(() => div.remove(), 1300);
    audio.callout();
  }
  countdown(t) {
    const colors = { 3: '#ff2bd6', 2: '#ffe23a', 1: '#19f0ff', 'GO!': '#7cff4f' };
    this.el.cd.innerHTML = `<span style="color:${colors[t] || '#fff'}">${t}</span>`;
    clearTimeout(this.cdT);
    this.cdT = setTimeout(() => (this.el.cd.innerHTML = ''), 1000);
  }
  clear() { this.el.callouts.innerHTML = ''; this.el.cd.innerHTML = ''; this.last = {}; }
}

// In-game yes/no dialog (browser confirm() is blocked when the game runs embedded)
export function askConfirm(message, yes = 'YES', danger = false) {
  return new Promise((resolve) => {
    const wrap = document.createElement('section');
    wrap.className = 'screen overlay active';
    wrap.style.zIndex = 50;
    wrap.innerHTML = `<div class="modal"><div class="title" style="font-size:28px">ARE YOU SURE?</div>
      <div style="font-weight:600;line-height:1.5;max-width:380px;text-align:center"></div>
      <button class="btn ${danger ? 'danger' : 'primary'}" data-a="1">${yes}</button><button class="btn" data-a="0">CANCEL</button></div>`;
    wrap.querySelector('.modal div:nth-child(2)').textContent = message;
    const done = (v) => { wrap.remove(); removeEventListener('keydown', onKey, true); resolve(v); };
    const onKey = (e) => { if (e.code === 'Escape') { e.stopPropagation(); done(false); } };
    wrap.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) done(b.dataset.a === '1'); });
    addEventListener('keydown', onKey, true);
    $('#ui').appendChild(wrap);
  });
}

export function countUp(el, to, dur = 1200) {
  const t0 = performance.now();
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / dur);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmtNum(to * e);
    if (k < 1) requestAnimationFrame(step);
  };
  step();
}
