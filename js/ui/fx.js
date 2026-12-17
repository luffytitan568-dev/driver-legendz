// UI effects: game logo emblem, favicon, liquid-glass panels, mouse spotlight.
// Glass technique adapted from React Bits' GlassSurface: an SVG displacement map
// (red = x, blue = y gradients) bends the backdrop, with the R/G/B channels displaced
// by slightly different amounts for a prism edge. Chromium only; others get frosted blur.

let uid = 0;

// "DL" shield emblem. `sz` is optional px size; ids are unique per instance.
export function logoSVG(cls = '', textFont = "'Racing Sans One', 'Arial Black', sans-serif") {
  const n = ++uid;
  return `<svg class="emblem ${cls}" viewBox="0 0 120 120" aria-hidden="true">
  <defs>
    <linearGradient id="dls${n}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#efe0ff"/><stop offset=".45" stop-color="#9b5cff"/><stop offset="1" stop-color="#ff4fd8"/></linearGradient>
    <linearGradient id="dlf${n}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2d1466"/><stop offset="1" stop-color="#0a0520"/></linearGradient>
    <linearGradient id="dlt${n}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#c9a4ff"/></linearGradient>
  </defs>
  <path class="em-fill" d="M60 6 L110 24 L102 80 L60 114 L18 80 L10 24 Z" fill="url(#dlf${n})"/>
  <path class="em-inner" d="M60 17 L99 31 L93 76 L60 102 L27 76 L21 31 Z" fill="none" stroke="#b57cff" stroke-opacity=".35" stroke-width="1.5"/>
  <g class="em-speed" fill="url(#dls${n})">
    <path d="M20 48 h22 l-3 5 h-22 z"/><path d="M24 58 h16 l-3 5 h-16 z"/><path d="M28 68 h10 l-3 5 h-10 z"/>
  </g>
  <text class="em-text" x="68" y="77" text-anchor="middle" font-family="${textFont}" font-size="44" font-style="italic" font-weight="900" fill="url(#dlt${n})">DL</text>
  <path class="em-ring" d="M60 6 L110 24 L102 80 L60 114 L18 80 L10 24 Z" fill="none" stroke="url(#dls${n})" stroke-width="5" stroke-linejoin="round" pathLength="100"/>
</svg>`;
}

// browser-tab icon from the same emblem (fonts cannot load inside a favicon, so it uses Arial Black)
export function setFavicon() {
  const svg = logoSVG('', "'Arial Black', Arial, sans-serif").replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
  let link = document.querySelector('link[rel="icon"]');
  if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.appendChild(link); }
  link.type = 'image/svg+xml';
  link.href = 'data:image/svg+xml,' + encodeURIComponent(svg);
}

export function fillLogos(root = document) {
  for (const el of root.querySelectorAll('[data-logo]')) el.innerHTML = logoSVG(el.dataset.logo || '');
}

// ---------------------------------------------------------------- liquid glass
const chromium = typeof window !== 'undefined' && !!window.chrome && !/Firefox/.test(navigator.userAgent);
let defs = null;

function mapURL(w, h, r) {
  const edge = Math.min(w, h) * 0.07;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="r" x1="100%" y1="0%" x2="0%" y2="0%"><stop offset="0%" stop-color="#0000"/><stop offset="100%" stop-color="red"/></linearGradient>
    <linearGradient id="b" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#0000"/><stop offset="100%" stop-color="blue"/></linearGradient>
    <filter id="s" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse"><feGaussianBlur stdDeviation="9"/></filter>
  </defs>
  <rect width="${w}" height="${h}" fill="black"/>
  <rect width="${w}" height="${h}" rx="${r}" fill="url(#r)"/>
  <rect width="${w}" height="${h}" rx="${r}" fill="url(#b)" style="mix-blend-mode:difference"/>
  <rect x="${edge}" y="${edge}" width="${w - edge * 2}" height="${h - edge * 2}" rx="${r}" fill="hsl(0 0% 50% / .93)" filter="url(#s)"/>
</svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}

function filterFor(id, scale) {
  const ch = (c, s, m) => `<feDisplacementMap in="SourceGraphic" in2="map" scale="${s}" xChannelSelector="R" yChannelSelector="B" result="d${c}"/>
    <feColorMatrix in="d${c}" type="matrix" values="${m}" result="${c}"/>`;
  return `<filter id="${id}" color-interpolation-filters="sRGB" x="0%" y="0%" width="100%" height="100%">
    <feImage x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="map"/>
    ${ch('r', scale, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0')}
    ${ch('g', scale + 10, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0')}
    ${ch('b', scale + 20, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0')}
    <feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen" result="o"/>
    <feGaussianBlur in="o" stdDeviation="0.7"/>
  </filter>`;
}

// Turns every [data-glass] element into a refracting glass panel (frosted blur where unsupported).
export function initGlass(root = document) {
  const els = [...root.querySelectorAll('[data-glass]')];
  // data-glass="frost" always gets plain frosted glass (forms stay crisp)
  for (const el of els) if (el.dataset.glass === 'frost' || !chromium) el.classList.add('glass-frost');
  if (!chromium) return;
  if (!defs) {
    defs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    defs.setAttribute('width', '0'); defs.setAttribute('height', '0');
    defs.style.position = 'absolute';
    document.body.appendChild(defs);
  }
  for (const el of els) {
    if (el.dataset.glass === 'frost') continue;
    const id = 'glass' + ++uid;
    const scale = Number(el.dataset.glass) || -90;
    defs.insertAdjacentHTML('beforeend', filterFor(id, scale));
    const img = defs.querySelector(`#${id} feImage`);
    const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 12;
    // The refraction lives on an empty layer painted *behind* the element's content,
    // so it can only bend the scene behind the panel, never the panel's own text.
    const layer = document.createElement('div');
    layer.className = 'glass-layer';
    layer.setAttribute('aria-hidden', 'true');
    el.prepend(layer);
    const update = () => {
      const w = el.offsetWidth, h = el.offsetHeight;
      if (!w || !h) return;
      img.setAttribute('href', mapURL(w, h, radius));
    };
    update();
    new ResizeObserver(update).observe(el);
    el.classList.add('glass-liquid');
    layer.style.backdropFilter = `url(#${id}) saturate(1.6) brightness(1.08)`;
  }
}

// Mouse-following light on [data-spot] elements (React Bits SpotlightCard idea).
export function initSpotlight(root = document) {
  root.addEventListener('pointermove', (e) => {
    const el = e.target.closest && e.target.closest('[data-spot], .panel, .event, .trackcard');
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', ((e.clientX - r.left) / r.width) * 100 + '%');
    el.style.setProperty('--my', ((e.clientY - r.top) / r.height) * 100 + '%');
  });
}
