// Player profiles (local login) + per-player progress, stored in this browser's localStorage.
import { CARS } from './data.js';

const LEGACY_KEY = 'redline-zero-save-v1'; // single save from before profiles existed
const ACCOUNTS_KEY = 'redline-zero-accounts-v1';
const saveKey = (id) => `redline-zero-save-v1:${id}`;

function fresh() {
  const s = {
    credits: 3000,
    owned: { kaze: true },
    blueprints: {},
    upgrades: {},
    paint: {},
    selected: 'kaze',
    career: {},
    stats: { races: 0, wins: 0, takedowns: 0 },
    bestLaps: {},
    settings: { quality: 'high', master: 0.8, music: 0.55, sfx: 0.9, autoAccel: true, camera: 0, steer: 1 },
  };
  for (const c of CARS) {
    s.blueprints[c.id] = 0;
    s.upgrades[c.id] = { speed: 0, accel: 0, handling: 0, nitro: 0 };
    s.paint[c.id] = { color: c.paints[0], livery: 0 };
  }
  return s;
}

function normalize(d) {
  const s = fresh();
  if (!d) return s;
  Object.assign(s, d, { settings: { ...s.settings, ...(d.settings || {}) }, stats: { ...s.stats, ...(d.stats || {}) } });
  if (!Number.isFinite(s.credits)) s.credits = 3000;
  for (const c of CARS) {
    s.upgrades[c.id] = { speed: 0, accel: 0, handling: 0, nitro: 0, ...(s.upgrades[c.id] || {}) };
    s.paint[c.id] = s.paint[c.id] || { color: c.paints[0], livery: 0 };
    s.blueprints[c.id] = s.blueprints[c.id] || 0;
  }
  return s;
}

// The live save object. Other modules keep a reference to it, so it is mutated in place on login.
export const save = fresh();
let currentId = null;

function replaceSave(data) {
  for (const k of Object.keys(save)) delete save[k];
  Object.assign(save, normalize(data));
}

export function persist() {
  if (!currentId) return; // nothing is saved until a player is logged in
  try { localStorage.setItem(saveKey(currentId), JSON.stringify(save)); } catch (e) { /* storage full / blocked */ }
}

// ---------------------------------------------------------------- accounts
function readAccounts() {
  try { return JSON.parse(localStorage.getItem(ACCOUNTS_KEY)) || { users: {}, remember: null }; } catch (e) { return { users: {}, remember: null }; }
}
function writeAccounts(a) { localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(a)); }

const idOf = (name) => name.trim().toLowerCase();
const GOOGLE_PREFIX = '#google-';

// Reads the profile fields out of a Google ID token (JWT). The token is only used to tell players
// apart on this computer, so it is decoded, not cryptographically verified (there is no server).
function decodeGoogleToken(token) {
  const part = token.split('.')[1];
  const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
  const json = decodeURIComponent([...atob(b64)].map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''));
  return JSON.parse(json);
}

async function hash(password, salt) {
  const data = new TextEncoder().encode(salt + ':' + password);
  if (crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // fallback for non-secure contexts (no SubtleCrypto): simple FNV-style hash
  let h = 2166136261;
  for (const b of data) { h ^= b; h = Math.imul(h, 16777619); }
  return 'f' + (h >>> 0).toString(16);
}

export const auth = {
  get current() { return currentId ? readAccounts().users[currentId] : null; },
  list() {
    return Object.values(readAccounts().users).sort((a, b) => (b.lastLogin || 0) - (a.lastLogin || 0));
  },
  hasLegacySave() { return !!localStorage.getItem(LEGACY_KEY); },

  validate(name, password) {
    const n = name.trim();
    if (!n) return 'Type a player name';
    if (n.length > 40) return 'Name is too long (40 characters max)';
    if (n.toLowerCase().startsWith(GOOGLE_PREFIX)) return 'Choose a different name';
    if (!password) return 'Type a password';
    return null;
  },

  async register(name, password, remember) {
    const err = this.validate(name, password);
    if (err) throw new Error(err);
    const a = readAccounts();
    const id = idOf(name);
    if (a.users[id]) throw new Error('That name is taken on this computer');
    const salt = crypto.getRandomValues ? [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16)).join('') : String(Math.random());
    a.users[id] = { id, name: name.trim(), salt, hash: await hash(password, salt), created: Date.now(), lastLogin: Date.now() };
    // the very first player inherits progress saved before profiles existed
    let data = null;
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy && Object.keys(a.users).length === 1) {
      try { data = JSON.parse(legacy); } catch (e) { data = null; }
      localStorage.removeItem(LEGACY_KEY);
    }
    a.remember = remember ? id : null;
    writeAccounts(a);
    currentId = id;
    replaceSave(data);
    persist();
    return a.users[id];
  },

  // Sign in with a Google ID token: creates the player the first time, then reuses it.
  loginGoogle(credential, remember) {
    const t = decodeGoogleToken(credential);
    if (!t.sub) throw new Error('Google sign-in failed');
    const a = readAccounts();
    const id = GOOGLE_PREFIX + t.sub;
    const first = !a.users[id];
    a.users[id] = { ...(a.users[id] || { created: Date.now() }), id, name: t.name || t.email || 'Google player', email: t.email || '', picture: t.picture || '', google: true, lastLogin: Date.now() };
    let data = null;
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (first && legacy && Object.keys(a.users).length === 1) {
      try { data = JSON.parse(legacy); } catch (e) { data = null; }
      localStorage.removeItem(LEGACY_KEY);
    }
    a.remember = remember ? id : null;
    writeAccounts(a);
    if (first) { currentId = id; replaceSave(data); persist(); } else this._load(id);
    return a.users[id];
  },

  async login(name, password, remember) {
    const a = readAccounts();
    const u = a.users[idOf(name)];
    if (u && u.google) throw new Error('This player signs in with Google');
    if (!u || (await hash(password, u.salt)) !== u.hash) throw new Error('Wrong name or password');
    u.lastLogin = Date.now();
    a.remember = remember ? u.id : null;
    writeAccounts(a);
    this._load(u.id);
    return u;
  },

  // auto-login for "remember me"
  resume() {
    const a = readAccounts();
    if (!a.remember || !a.users[a.remember]) return null;
    this._load(a.remember);
    return a.users[a.remember];
  },

  _load(id) {
    currentId = id;
    let data = null;
    try { data = JSON.parse(localStorage.getItem(saveKey(id))); } catch (e) { data = null; }
    replaceSave(data);
  },

  logout() {
    persist();
    const a = readAccounts();
    a.remember = null;
    writeAccounts(a);
    currentId = null;
    replaceSave(null);
  },

  deleteCurrent() {
    if (!currentId) return;
    const a = readAccounts();
    delete a.users[currentId];
    if (a.remember === currentId) a.remember = null;
    writeAccounts(a);
    localStorage.removeItem(saveKey(currentId));
    currentId = null;
    replaceSave(null);
  },
};

export function resetSave() {
  // wipes the logged-in player's progress only
  replaceSave(null);
  persist();
}
