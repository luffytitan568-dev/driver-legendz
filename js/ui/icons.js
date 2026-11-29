// Line icon set (24x24, stroke = currentColor). <i data-ic="name"></i> placeholders are filled by applyIcons().
const P = {
  play: '<path d="M7 4.5v15l12.5-7.5z" fill="currentColor" stroke="none"/>',
  car: '<path d="M3 15.5v-3l2.2-4.6A2 2 0 0 1 7 6.8h10a2 2 0 0 1 1.8 1.1l2.2 4.6v3"/><path d="M2.5 15.5h19v2.5h-19z"/><circle cx="7" cy="18.5" r="1.6"/><circle cx="17" cy="18.5" r="1.6"/><path d="M5 12h14"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4M8.5 20h7M10 17h4"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h12l-2.5 4L17 12H5"/>',
  clock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M10 2.5h4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M4.2 6.3l2.1 2.1M17.7 15.6l2.1 2.1M2.5 12h3M18.5 12h3M4.2 17.7l2.1-2.1M17.7 8.4l2.1-2.1"/>',
  power: '<path d="M12 3v8"/><path d="M6.3 7.3a8 8 0 1 0 11.4 0"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  left: '<path d="M14.5 5l-7 7 7 7" stroke-width="3"/>',
  right: '<path d="M9.5 5l7 7-7 7" stroke-width="3"/>',
  check: '<path d="M4.5 12.5l5 5 10-11"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  brush: '<path d="M14.5 4.5l5 5-8 8-5-5z"/><path d="M6.5 12.5l-2 2a2.5 2.5 0 0 0 0 3.5 2.5 2.5 0 0 0 3.5 0l2-2"/>',
  upgrade: '<path d="M6 13l6-6 6 6M6 19l6-6 6 6"/>',
  cart: '<path d="M3 4h2.5l2 11h10l2-8H6.5"/><circle cx="9" cy="19" r="1.4"/><circle cx="16.5" cy="19" r="1.4"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  pause: '<path d="M8.5 5v14M15.5 5v14" stroke-width="3"/>',
  camera: '<path d="M4 8h3.5l1.5-2.5h6L16.5 8H20v11H4z"/><circle cx="12" cy="13.2" r="3.4"/>',
  user: '<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
  menu: '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z"/>',
  restart: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4 4v4.5h4.5"/>',
  cash: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9.5v5M18 9.5v5"/>',
  gem: '<path d="M7 4h10l4 5-9 11L3 9z"/><path d="M3 9h18M9.5 4l-2 5 4.5 11M14.5 4l2 5-4.5 11"/>',
  brake: '<circle cx="12" cy="12" r="6"/><path d="M5 5.5a9.5 9.5 0 0 0 0 13M19 5.5a9.5 9.5 0 0 1 0 13"/><path d="M12 9v3.5" stroke-width="2.5"/><circle cx="12" cy="15" r=".6" fill="currentColor"/>',
  nos: '<rect x="7.5" y="6.5" width="9" height="15" rx="3"/><path d="M10 6.5V4.5h4v2M9.5 2.5h5"/><path d="M7.5 11h9M7.5 17h9"/><path d="M10.6 14h2.8"/>',
};

export function icon(name, cls = '') {
  const body = P[name] || '';
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export function applyIcons(root = document) {
  for (const el of root.querySelectorAll('i[data-ic]')) {
    el.outerHTML = icon(el.dataset.ic);
  }
}
