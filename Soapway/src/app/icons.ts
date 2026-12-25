// Every icon of the interface, drawn in one hand: 48 x 48, a fat ink outline, flat candy fills, one white glint.
import { type CharmId, type DoorKind, type UpgradeId } from '../contracts';

const INK = 'var(--ink)';
const RED = '#ff8a73';
const SUN = '#ffd45c';
const SEA = '#5fd3cf';
const SKY = '#a6dcff';
const LEAF = '#8bd672';
const LILAC = '#c9a6f5';
const PINK = '#ffb0cc';
const MILK = '#ffffff';

const wrap = (body: string): string =>
  `<svg viewBox="0 0 48 48" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const glint = (d: string): string => `<path d="${d}" stroke="${MILK}" stroke-width="3"/>`;

export const charmIcon: Record<CharmId, string> = {
  glycerin: wrap(`<path d="M24 5c7 9 12 15 12 23a12 12 0 0 1-24 0c0-8 5-14 12-23z" fill="${SKY}"/>${glint('M18 28a6 6 0 0 0 5 6')}<path d="M27 23h5M27 28h7" stroke-width="2.5"/>`),
  straw: wrap(`<path d="M10 20h28l-4 22H14z" fill="${SKY}"/><path d="M12 29h24l-2 13H14z" fill="${PINK}"/><path d="M22 34L28 9l9-4" stroke-width="7"/><path d="M22 34L28 9l9-4" stroke="${RED}" stroke-width="3"/>`),
  goggles: wrap(`<path d="M3 20c4-4 8-5 12-5h18c4 0 8 1 12 5" /><circle cx="15" cy="26" r="10" fill="${SKY}"/><circle cx="33" cy="26" r="10" fill="${SKY}"/>${glint('M10 25a5 5 0 0 1 4-4M28 25a5 5 0 0 1 4-4')}`),
  level: wrap(`<rect x="4" y="16" width="40" height="17" rx="6" fill="${SUN}"/><rect x="13" y="20" width="22" height="9" rx="4.5" fill="${LEAF}"/><circle cx="24" cy="24.500" r="3" fill="${MILK}" stroke-width="2.5"/>`),
  barrel: wrap(`<path d="M13 6h22c4 11 4 25 0 36H13C9 31 9 17 13 6z" fill="#f2b477"/><path d="M10.500 16h27M10.500 32h27"/><circle cx="24" cy="24" r="3" fill="${SKY}" stroke-width="2.5"/>`),
  duck: wrap(`<path d="M6 27c4 2 8 1 11-1-3-3-4-6-4-9a10 10 0 0 1 20 0c0 3-1 5-2 7 6 1 11 4 11 9 0 6-6 10-15 10C15 43 6 37 6 27z" fill="${SUN}"/><path d="M33 15l9 2-9 5z" fill="${RED}"/><circle cx="25" cy="15" r="1.6" fill="${INK}" stroke-width="1"/><path d="M18 33c4 3 9 3 13 0"/>`),
  compass: wrap(`<circle cx="24" cy="25" r="18" fill="${MILK}"/><path d="M24 7V4" /><path d="M32 17l-5 11-3-3z" fill="${RED}" stroke-width="2.5"/><path d="M16 33l5-11 3 3 3 3z" fill="${SEA}" stroke-width="2.5"/>`),
  ribbon: wrap(`<path d="M16 26l-5 17 8-4 5 5 5-5 8 4-5-17" fill="${RED}"/><circle cx="24" cy="18" r="13" fill="${SUN}"/><path d="M24 11l2.200 4.400 4.800.7-3.500 3.400.8 4.800-4.300-2.300-4.300 2.300.8-4.800-3.500-3.400 4.800-.7z" fill="${MILK}" stroke-width="2"/>`),
  diver: wrap(`<circle cx="24" cy="23" r="16" fill="${SUN}"/><path d="M12 38h24l3 6H9z" fill="${SUN}"/><circle cx="24" cy="23" r="9" fill="${SKY}"/>${glint('M19 22a5 5 0 0 1 4-4')}<path d="M6 19v8M42 19v8" stroke-width="5"/>`),
  sponge: wrap(`<rect x="5" y="13" width="38" height="25" rx="7" fill="${SUN}"/><path d="M6 30h36v1a7 7 0 0 1-7 7H13a7 7 0 0 1-7-7z" fill="${LEAF}"/><circle cx="14" cy="21" r="2.500" fill="#e8a92c" stroke-width="2"/><circle cx="25" cy="23" r="3" fill="#e8a92c" stroke-width="2"/><circle cx="34" cy="20" r="2" fill="#e8a92c" stroke-width="2"/>`),
  cushion: wrap(`<path d="M8 12c10 3 22 3 32 0-3 8-3 17 0 25-10-3-22-3-32 0 3-8 3-17 0-25z" fill="${LILAC}"/><circle cx="24" cy="24.500" r="2.500" fill="${SUN}" stroke-width="2.500"/><path d="M15 18c2 2 4 3 6 4M33 18c-2 2-4 3-6 4" stroke-width="2.500"/>`),
  wind: wrap(`<path d="M4 18h24a6 6 0 1 0-6-6" stroke-width="9"/><path d="M4 28h34a6 6 0 1 1-6 6" stroke-width="9"/><path d="M4 18h24a6 6 0 1 0-6-6" stroke="${SKY}" stroke-width="4"/><path d="M4 28h34a6 6 0 1 1-6 6" stroke="${SEA}" stroke-width="4"/>`),
  kettle: wrap(`<path d="M15 14c2-9 16-9 18 0"/><path d="M12 20l-8-4 4 14" fill="${RED}"/><path d="M12 17h24c5 7 6 15 5 24H8c-1-9 0-17 4-24z" fill="${RED}"/><path d="M20 17h9" /><circle cx="24.500" cy="13.500" r="2.500" fill="${SUN}" stroke-width="2.500"/>${glint('M15 30c0-3 1-5 2-7')}`),
  penny: wrap(`<circle cx="24" cy="24" r="18" fill="${SUN}"/><circle cx="24" cy="24" r="12" stroke-width="2" stroke-dasharray="1 5"/><path d="M24 32c-1-4-1-6 0-8m0 0c-6 1-8-6-3-7 2 0 3 2 3 7zm0 0c0-5 1-7 3-7 5 1 3 8-3 7z" fill="${LEAF}" stroke-width="2.500"/>`),
};

export const soapIcon = wrap(`<rect x="5" y="19" width="38" height="21" rx="9" fill="${PINK}"/><path d="M14 29.500h20" stroke-width="2.500"/><circle cx="15" cy="12" r="5" fill="${SKY}" stroke-width="2.500"/><circle cx="28" cy="9" r="3.500" fill="${MILK}" stroke-width="2.500"/><circle cx="36" cy="14" r="2" fill="${SKY}" stroke-width="2"/>`);

export const pearlIcon = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.500" fill="#ffe3ef" stroke="${INK}" stroke-width="2"/><path d="M5.500 15a7.500 7.500 0 0 0 13 0 9 9 0 0 1-13 0z" fill="#ee9cc4"/><circle cx="9" cy="9" r="2.400" fill="#fff"/></svg>`;

export const doorIcon: Record<DoorKind, string> = {
  plain: wrap(`<path d="M4 18c5-5 9-5 13 0s9 5 13 0 9-5 14 0M4 31c5-5 9-5 13 0s9 5 13 0 9-5 14 0" stroke-width="9"/><path d="M4 18c5-5 9-5 13 0s9 5 13 0 9-5 14 0M4 31c5-5 9-5 13 0s9 5 13 0 9-5 14 0" stroke="${SEA}" stroke-width="4"/>`),
  thorns: wrap(`<path d="M24 3l4 9 8-6-1 10 10-1-6 8 6 8-10-1 1 10-8-6-4 9-4-9-8 6 1-10-10 1 6-8-6-8 10 1-1-10 8 6z" fill="${LEAF}"/><circle cx="24" cy="23" r="5" fill="${RED}"/>`),
  pearls: wrap(`<path d="M4 24C5 11 14 6 24 6s19 5 20 18z" fill="${PINK}"/><path d="M24 7v14M14 10l4 12M34 10l-4 12" stroke-width="2.500"/><path d="M4 27h40c-2 10-10 15-20 15S6 37 4 27z" fill="${PINK}"/><circle cx="24" cy="26" r="6.500" fill="${MILK}"/>`),
  boss: wrap(`<path d="M7 38L4 14l11 9 9-15 9 15 11-9-3 24z" fill="${SUN}"/><path d="M8 32h32"/><circle cx="24" cy="24" r="2.500" fill="${RED}" stroke-width="2.500"/>`),
  shop: wrap(`<path d="M8 22v20h32V22" fill="${MILK}"/><path d="M6 7h36l3 12a5 5 0 0 1-10 1 5.500 5.500 0 0 1-11 0 5.500 5.500 0 0 1-11 0 5 5 0 0 1-10-1z" fill="${RED}"/><path d="M17 7l-3.500 13M31 7l3.500 13" stroke-width="2.500"/><path d="M19 42V31h10v11" fill="${SUN}"/>`),
  spring: wrap(`<path d="M7 31h34c0 7-6 12-17 12S7 38 7 31z" fill="${SKY}"/><path d="M24 31V13M24 17c-2-8-13-8-13 3M24 17c2-8 13-8 13 3" stroke-width="8"/><path d="M24 31V13M24 17c-2-8-13-8-13 3M24 17c2-8 13-8 13 3" stroke="${SEA}" stroke-width="3.500"/><path d="M5 31h38"/>`),
};

export const upgradeIcon: Record<UpgradeId, string> = {
  tank: wrap(`<path d="M18 5h12v8c6 3 9 7 9 13v10a7 7 0 0 1-7 7H16a7 7 0 0 1-7-7V26c0-6 3-10 9-13z" fill="${MILK}"/><path d="M10.500 27h27v9a5.500 5.500 0 0 1-5.500 5.500H16a5.500 5.500 0 0 1-5.500-5.500z" fill="${SEA}" stroke="none"/><path d="M18 5h12v8c6 3 9 7 9 13v10a7 7 0 0 1-7 7H16a7 7 0 0 1-7-7V26c0-6 3-10 9-13zM15 5h18"/><path d="M24 30v8M20 34h8"/>`),
  pops: wrap(`<circle cx="20" cy="28" r="13" fill="${SKY}"/>${glint('M13 27a7 7 0 0 1 6-6')}<path d="M34 6v6M42 14h-6M39.500 8.500L36 12M31 17" /><circle cx="38" cy="25" r="4" fill="${PINK}" stroke-width="2.500"/>`),
  head: wrap(`<path d="M12 44V5" /><path d="M12 7c8-4 14 4 27 0v20c-13 4-19-4-27 0z" fill="${RED}"/><path d="M20 13l8 4-8 4z" fill="${MILK}" stroke-width="2.500"/>`),
  door: wrap(`<path d="M10 43V16a14 11 0 0 1 28 0v27z" fill="${LILAC}"/><path d="M5 43h38"/><circle cx="31" cy="28" r="2" fill="${SUN}" stroke-width="2.500"/><path d="M17 20v14" stroke-width="2.500"/>`),
  purse: wrap(`<path d="M12 17h24c6 8 8 26-1 26H13c-9 0-7-18-1-26z" fill="${PINK}"/><path d="M13 17c1-6 21-6 22 0" /><path d="M21 9a3 3 0 1 1 3 3 3 3 0 1 1 3-3" fill="${SUN}" stroke-width="2.500"/><circle cx="24" cy="30" r="5" fill="${MILK}" stroke-width="2.500"/>`),
};

const line = (body: string): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const ui = {
  menu: line('<path d="M4 6.500h16M4 12h16M4 17.500h16"/>'),
  close: line('<path d="M6 6l12 12M18 6L6 18"/>'),
  minus: line('<path d="M5 12h14"/>'),
  plus: line('<path d="M5 12h14M12 5v14"/>'),
  check: line('<path d="M4.500 12.500l5 5L20 7"/>'),
  soundOn: line('<path d="M4 9.500v5h3.500L12 19V5L7.500 9.500z" fill="currentColor"/><path d="M15.500 9.500a4 4 0 0 1 0 5M18.500 6.500a8 8 0 0 1 0 11"/>'),
  soundOff: line('<path d="M4 9.500v5h3.500L12 19V5L7.500 9.500z" fill="currentColor"/><path d="M16 9.500l5 5M21 9.500l-5 5"/>'),
  gear: line('<circle cx="12" cy="12" r="3.200"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100"/>'),
  help: line('<path d="M8 9a4 4 0 1 1 5.800 3.600c-1.200.6-1.800 1.300-1.800 2.600"/><path d="M12 19.300v.1" stroke-width="3.600"/>'),
  star: `<svg viewBox="0 0 48 48"><path d="M24 4l6.200 12.600 13.900 2-10 9.800 2.300 13.800L24 35.700l-12.400 6.500 2.300-13.800-10-9.800 13.900-2z" fill="var(--star, ${SUN})" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/></svg>`,
  crown: `<svg viewBox="0 0 24 24"><path d="M3.500 19L2 7l5.500 4.500L12 4l4.500 7.500L22 7l-1.500 12z" fill="currentColor"/></svg>`,
  hand: `<svg viewBox="0 0 48 60"><path d="M17 30V8a5 5 0 0 1 10 0v17l12 3c4 1 6 4 5 8l-3 15c-1 4-4 7-9 7H23c-4 0-6-1-9-5L4 38c-2-3-1-6 1-7s5-1 7 2z" fill="#fff" stroke="${INK}" stroke-width="3.500" stroke-linejoin="round"/></svg>`,
};
