// Static game data: cars, liveries, career events.

export const CLASS_RANK = { D: 0, C: 1, B: 2, A: 3, S: 4 };

// Base stats: top (km/h), accel / handling / nitro (0..100)
export const CARS = [
  {
    id: 'kaze', name: 'KAZE EVR', type: 'Rally Sedan', cls: 'D', badge: 'D',
    top: 252, accel: 44, handling: 72, nitro: 42, bp: 0, price: 0,
    engine: 'i4turbo', gears: 6, redline: 7500, cockpitY: 1.12, cockpitZ: -0.05,
    paints: ['#d01822', '#e8ecf2', '#1a3fae', '#0d0f14', '#f2b10a', '#2bd96b'],
    liveries: [['Stock', null], ['Rally Stripe', '#ffffff'], ['Black Hood', '#0a0a0c']],
  },
  {
    id: 'toro', name: 'TORO VULCANO', type: 'V12 Supercar', cls: 'B', badge: 'B',
    top: 350, accel: 70, handling: 56, nitro: 62, bp: 4, price: 18000,
    engine: 'v12', gears: 7, redline: 9000, cockpitY: 0.86, cockpitZ: 0.05,
    paints: ['#9fe31a', '#ff8a00', '#1d1f24', '#f4f6f8', '#7a1cff', '#ffd21a'],
    liveries: [['Stock', null], ['Carbon Accents', '#121316'], ['Pearl Strake', '#f5f5f5']],
  },
  {
    id: 'rossa', name: 'ROSSA FULMINE', type: 'Mid-Engine Supercar', cls: 'B', badge: 'B+',
    top: 346, accel: 75, handling: 72, nitro: 64, bp: 5, price: 24000,
    engine: 'v8', gears: 7, redline: 8500, cockpitY: 0.9, cockpitZ: 0.1,
    paints: ['#c8000f', '#f6c400', '#121318', '#f2f2f2', '#163a8a', '#5a5f66'],
    liveries: [['Stock', null], ['Racing Stripe', '#ffffff'], ['Tricolore', '#1a7a32']],
  },
  {
    id: 'spectre', name: 'APEX SPECTRE', type: 'Track Hypercar', cls: 'A', badge: 'A',
    top: 388, accel: 85, handling: 84, nitro: 70, bp: 6, price: 42000,
    engine: 'v8tt', gears: 7, redline: 8200, cockpitY: 0.9, cockpitZ: 0.25,
    paints: ['#ff6a00', '#1b1d22', '#e9eef4', '#0a60ff', '#ff1f4f', '#1fd1a5'],
    liveries: [['Stock', null], ['Carbon Aero', '#0f1012'], ['Track Day', '#ffd400']],
  },
  {
    id: 'lumiere', name: 'LUMIÈRE NOIRE', type: 'Luxury Hypercar', cls: 'S', badge: 'S',
    top: 442, accel: 88, handling: 74, nitro: 86, bp: 8, price: 85000,
    engine: 'w16', gears: 7, redline: 6800, cockpitY: 0.92, cockpitZ: 0.05,
    paints: ['#0d2c7a', '#7a0b18', '#e7e9ee', '#ff6b00', '#0a7a5a', '#a9b0bb'],
    liveries: [['Two-Tone Noir', '#08090b'], ['Mono', null], ['Silver Line', '#c9ced6']],
  },
];

export const carById = (id) => CARS.find((c) => c.id === id);

export const UPGRADE_COST = { D: [800, 1400, 2200, 3200, 4500], B: [2200, 3600, 5200, 7200, 9500], A: [3500, 5600, 8000, 11000, 14500], S: [6000, 9000, 13000, 18000, 24000] };

export function upgradedStats(car, up) {
  up = up || { speed: 0, accel: 0, handling: 0, nitro: 0 };
  return {
    top: car.top * (1 + up.speed * 0.022),
    accel: Math.min(100, car.accel + up.accel * 3.5),
    handling: Math.min(100, car.handling + up.handling * 3),
    nitro: Math.min(100, car.nitro + up.nitro * 3.5),
  };
}

export function rating(s) {
  return Math.round((s.top - 150) * 6 + s.accel * 9 + s.handling * 6 + s.nitro * 6);
}

// Career. Blueprints are awarded the first time an event is cleared.
export const EVENTS = [
  { id: 'e1', name: 'Street Debut', mode: 'race', track: 'metro', laps: 1, cls: 'D', skill: 0.8, credits: 2500, bp: { toro: 2 } },
  { id: 'e2', name: 'Night Shift', mode: 'tt', track: 'metro', laps: 1, cls: 'D', credits: 2200, bp: { toro: 1 } },
  { id: 'e3', name: 'Harbor Run', mode: 'race', track: 'harbor', laps: 2, cls: 'D', skill: 0.85, credits: 3500, bp: { toro: 1, rossa: 2 } },
  { id: 'e4', name: 'Neon Rush', mode: 'race', track: 'metro', laps: 2, cls: 'D', skill: 0.88, credits: 4200, bp: { rossa: 3 } },
  { id: 'e5', name: 'Bull Charge', mode: 'race', track: 'harbor', laps: 2, cls: 'B', skill: 0.88, credits: 6000, bp: { spectre: 2 } },
  { id: 'e6', name: 'Sunset Sprint', mode: 'tt', track: 'harbor', laps: 1, cls: 'B', credits: 5500, bp: { spectre: 2 } },
  { id: 'e7', name: 'Supercar Clash', mode: 'race', track: 'metro', laps: 3, cls: 'B', skill: 0.92, credits: 8000, bp: { spectre: 2, lumiere: 2 } },
  { id: 'e8', name: 'Apex Predator', mode: 'race', track: 'harbor', laps: 2, cls: 'A', skill: 0.93, credits: 11000, bp: { lumiere: 2 } },
  { id: 'e9', name: 'Hyper Clock', mode: 'tt', track: 'metro', laps: 2, cls: 'A', credits: 12000, bp: { lumiere: 2 } },
  { id: 'e10', name: 'Crown of Neon', mode: 'race', track: 'metro', laps: 3, cls: 'S', skill: 0.97, credits: 25000, bp: { lumiere: 2 } },
];

export const POSITION_PAY = [1, 0.65, 0.45, 0.3, 0.2, 0.12];
