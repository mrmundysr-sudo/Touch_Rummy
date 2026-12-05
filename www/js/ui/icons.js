const P = {
  menu: '<path d="M4 7h16M4 12h16M4 17h16" stroke-width="2.6" stroke-linecap="round" fill="none"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0V4zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v4M8 20h8M9 18h6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  gear: '<circle cx="12" cy="12" r="3.2" fill="none" stroke-width="2.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" stroke-width="2.4" stroke-linecap="round" fill="none"/>',
  help: '<circle cx="12" cy="12" r="9" fill="none" stroke-width="2.2"/><path d="M9.3 9.3a2.8 2.8 0 1 1 4.2 2.4c-.9.6-1.5 1.1-1.5 2.1M12 17.2v.1" stroke-width="2.4" stroke-linecap="round" fill="none"/>',
  stats: '<path d="M5 20V11M12 20V4M19 20v-7" stroke-width="3" stroke-linecap="round" fill="none"/>',
  sort: '<path d="M7 4v16M7 4L3.5 7.5M7 4l3.5 3.5M17 20V4M17 20l-3.5-3.5M17 20l3.5-3.5" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  hint: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  meld: '<rect x="3" y="7" width="9" height="13" rx="1.8" fill="none" stroke-width="2"/><rect x="12" y="4" width="9" height="13" rx="1.8" fill="none" stroke-width="2"/><path d="M14.5 10.5l2 2 3-3.6" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  discard: '<path d="M12 3v11M7.5 10l4.5 4.5L16.5 10M4 20h16" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  play: '<path d="M8 5.5v13l11-6.5z" stroke-width="1.6" stroke-linejoin="round"/>',
  close: '<path d="M6 6l12 12M18 6L6 18" stroke-width="2.8" stroke-linecap="round" fill="none"/>',
  sound: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5v-6h-6v6H4z" stroke-width="2" stroke-linejoin="round" fill="none"/>',
  redo: '<path d="M20 5v5h-5M19.5 10A8 8 0 1 0 20 14" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'
};
export function icon(name, cls = '') {
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" stroke="currentColor" fill="currentColor" aria-hidden="true">${P[name] || ''}</svg>`;
}
