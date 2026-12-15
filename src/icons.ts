/**
 * The menu icons, drawn for this game: rounded, chunky outlines in the text colour, with a small
 * sprout-green or honey accent. They are inline SVG, so they take the colour of the text around them.
 * Set `--ic-leaf` and `--ic-honey` on a parent to recolour the accents.
 */
const LEAF = 'fill="var(--ic-leaf,#7ed957)"';
const HONEY = 'fill="var(--ic-honey,#f5b041)"';
const LINE = 'fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"';

const ICONS = {
  // A house with a sprout growing from the roof.
  home: `<g ${LINE}><path d="M3.5 12 12 5l8.5 7"/><path d="M6 10.6V19a1.3 1.3 0 0 0 1.3 1.3h9.4A1.3 1.3 0 0 0 18 19v-8.4"/><path d="M10 20.3v-4.4a2 2 0 0 1 4 0v4.4"/></g><path ${LEAF} d="M12 5c0-2.4 1.7-3.6 3.8-3.6 0 2.2-1.5 3.6-3.8 3.6z"/>`,
  // A floating island with a sprout.
  worlds: `<g ${LINE}><ellipse cx="12" cy="12.5" rx="8.5" ry="3"/><path d="M4.2 14.2c1 3.6 4 6 7.8 7.2 3.8-1.2 6.8-3.6 7.8-7.2"/><path d="M12 9.6V6.4"/></g><path ${LEAF} d="M12 7.2c0-2.3 1.6-3.5 3.6-3.5 0 2.1-1.4 3.5-3.6 3.5zM12 8c0-1.8-1.3-2.7-3-2.7 0 1.7 1.1 2.7 3 2.7z"/>`,
  // Two friends, one with a leaf.
  multi: `<g ${LINE}><circle cx="8.3" cy="10.4" r="3.2"/><path d="M2.6 20.4c0-3.3 2.5-5.6 5.7-5.6s5.7 2.3 5.7 5.6z"/><circle cx="17.2" cy="11.4" r="2.6"/><path d="M15.2 15.6c.7-.3 1.4-.4 2-.4 2.6 0 4.4 2 4.4 5.2h-4.8"/></g><path ${LEAF} d="M8.3 7.2c0-2.1 1.4-3.1 3.2-3.1 0 1.9-1.2 3.1-3.2 3.1z"/>`,
  // An open recipe book.
  howto: `<g ${LINE}><path d="M12 6.8C9.8 5.2 6.6 4.9 3.6 5.5v12.6c3-.6 6.2-.3 8.4 1.3 2.2-1.6 5.4-1.9 8.4-1.3V5.5c-3-.6-6.2-.3-8.4 1.3zM12 6.8v12.6"/></g><path ${HONEY} d="M14.6 9.2c1.5-.5 3.2-.6 4.6-.3v2c-1.5-.3-3.1-.2-4.6.3z"/>`,
  // A gear with a sprout-green hub.
  settings: `<g ${LINE}><circle cx="12" cy="12" r="5.6"/><g stroke-width="3.4"><path d="M12 2.7v1.4"/><path d="M12 19.9v1.4"/><path d="M2.7 12h1.4"/><path d="M19.9 12h1.4"/><path d="M5.4 5.4l1 1"/><path d="M17.6 17.6l1 1"/><path d="M18.6 5.4l-1 1"/><path d="M6.4 17.6l-1 1"/></g></g><circle ${LEAF} cx="12" cy="12" r="2.2"/>`,
  soundOn: `<path fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M4 9.6v4.8h3.4l4.3 3.7V5.9L7.4 9.6z"/><g ${LINE}><path d="M15.2 9.2a4.2 4.2 0 0 1 0 5.6"/><path d="M17.9 6.6a8 8 0 0 1 0 10.8"/></g>`,
  soundOff: `<path fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M4 9.6v4.8h3.4l4.3 3.7V5.9L7.4 9.6z"/><g ${LINE}><path d="M15.4 9.6l4.6 4.8"/><path d="M20 9.6l-4.6 4.8"/></g>`,
  fullscreen: `<g ${LINE} stroke-width="2.4"><path d="M4.5 9V4.5H9"/><path d="M15 4.5h4.5V9"/><path d="M19.5 15v4.5H15"/><path d="M9 19.5H4.5V15"/></g>`,
  salad: `<path ${LEAF} d="M7 11C6 7.5 8.5 5 12 5c-.2 3.6-2.2 6-5 6zM13 11c-.6-3 1-5.6 4.6-6 .6 3.2-1.2 5.6-4.6 6z"/><g ${LINE}><path d="M3.5 12h17a8.5 7.5 0 0 1-17 0z"/></g>`,
  soup: `<g ${LINE}><path d="M4.5 11.5h15v5.5a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3z"/><path d="M4.5 13H2.5M19.5 13h2"/><path d="M9 8.5c-1-1.2 1-2 0-3.5M14 8.5c-1-1.2 1-2 0-3.5"/></g><path ${HONEY} d="M6.5 14h11v2.6a1.4 1.4 0 0 1-1.4 1.4H7.9a1.4 1.4 0 0 1-1.4-1.4z"/>`,
  plate: `<g ${LINE}><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/></g><circle ${HONEY} cx="12" cy="12" r="2.3"/>`,
  grow: `<g ${LINE}><path d="M6.5 14h11l-1.2 6.2H7.7z"/><path d="M12 14V9"/></g><path ${LEAF} d="M12 10c0-3 2-4.8 5-4.8 0 3-1.9 4.8-5 4.8zM12 11.5c0-2.2-1.6-3.6-3.9-3.6 0 2.3 1.4 3.6 3.9 3.6z"/>`,
  compost: `<g ${LINE}><path d="M5.5 8.5h13l-1.2 11.2H6.7z"/><path d="M4 8.5h16"/><path d="M9.5 8.5V6.5h5v2"/></g><path ${LEAF} d="M12 17.2c-2.4-.4-3.6-2-3.4-4.4 2.4.2 3.7 1.8 3.4 4.4zM12 17.2c2.2-.6 3.2-2.2 2.8-4.3-2.2.3-3.2 1.9-2.8 4.3z"/>`,
  pizza: `<path ${HONEY} d="M3.6 7.4c5.2-3 11.6-3 16.8 0L12 20.6z"/><g ${LINE}><path d="M3.6 7.4c5.2-3 11.6-3 16.8 0L12 20.6z"/></g><circle fill="#d9534f" cx="9.6" cy="9.4" r="1.3"/><circle fill="#d9534f" cx="14.4" cy="9.8" r="1.3"/><circle fill="#d9534f" cx="12" cy="13.6" r="1.3"/>`,
  pasta: `<g ${LINE}><path d="M3.5 12.5h17a8.5 7 0 0 1-17 0z"/><path d="M7 12c0-3 2-4.5 2-6.5M11 12c0-3 2-4.5 2-6.5M15 12c0-3 2-4.5 2-6.5" stroke-width="1.8"/></g><path ${HONEY} d="M5.5 13.6h13a6.5 5 0 0 1-13 0z"/>`,
  weather: `<circle ${HONEY} cx="15.5" cy="8.5" r="4"/><g ${LINE}><path d="M7 19.5h9.2a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.4 1.2A3 3 0 0 0 7 19.5z"/></g><path fill="#8ecae6" d="M7.5 16.5h8.5v1.6H7.5z" opacity=".0"/>`,
  orders: `<g ${LINE}><circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.6 1.6"/><path d="M9.5 3.5h5"/></g><circle ${HONEY} cx="12" cy="13" r="1.4"/>`,
  lock: `<path ${HONEY} stroke="#5d4037" stroke-width="1.8" stroke-linejoin="round" d="M5.5 10.5h13a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19v-7a1.5 1.5 0 0 1 1.5-1.5z"/><path fill="none" stroke="#5d4037" stroke-width="2.4" stroke-linecap="round" d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/><circle fill="#5d4037" cx="12" cy="15.2" r="1.5"/>`,
} as const;

export type IconName = keyof typeof ICONS;

/** An inline SVG icon, `size` px wide, in the current text colour. */
export function icon(name: IconName, size = 24): string {
  return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name]}</svg>`;
}
