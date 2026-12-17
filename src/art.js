import portrait0 from './assets/portrait0.webp';
import portrait1 from './assets/portrait1.webp';
import portrait2 from './assets/portrait2.webp';
import portrait3 from './assets/portrait3.webp';
import portrait4 from './assets/portrait4.webp';
import portrait5 from './assets/portrait5.webp';
import map0 from './assets/map0.webp';
import map1 from './assets/map1.webp';
import map2 from './assets/map2.webp';
import map3 from './assets/map3.webp';

const portraits = [portrait0, portrait1, portrait2, portrait3, portrait4, portrait5];
const places = [map0, map1, map2, map3];
export const photo = (i) => `<img draggable="false" class="photo" src="${places[i]}" alt="">`;
const paths = {
  shield: '<path fill="currentColor" stroke="none" d="M12 1 21 4V11Q21 18 12 23 3 18 3 11V4Z"/>',
  group:
    '<circle cx="9.1" cy="8" r="3.32"/><path d="M2.5 19.8v-1.6A4.2 4.2 0 0 1 6.7 14h4.8a4.2 4.2 0 0 1 4.2 4.2v1.6M15.8 4.95a3.28 3.28 0 0 1 0 6.11M17.66 14.1a4.18 4.18 0 0 1 3.84 4.17v1.53"/>',
  wifi: '<path d="M2 8.5a16.1 16.1 0 0 1 20 0M5.4 12a10.5 10.5 0 0 1 13.2 0M9.1 15.4a5.1 5.1 0 0 1 5.8 0"/><circle cx="12" cy="19" r=".9" fill="currentColor"/>',
  copy: '<rect x="7" y="7" width="13" height="14" rx="2.5"/><path d="M4 16a2 2 0 0 1-1-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 1"/>',
  qr: '<path d="M3 3h6v6H3zm12 0h6v6h-6zM3 15h6v6H3zm11-1h2v4h-2zm6 0h1v1h-1zm0 6h1v1h-1zm-5 1h-1"/>',
  video: '<rect x="2" y="4" width="20" height="16" rx="4"/><path d="m10 8 6 4-6 4z" fill="currentColor"/>',
  camera:
    '<path d="M2 8q0-2 2-2h3l1.6-2h6.8L17 6h3q2 0 2 2v10q0 2-2 2H4q-2 0-2-2Z"/><circle cx="12" cy="12.6" r="4.1"/>',
  play: '<path fill="currentColor" stroke="none" d="M6 4.2q0-2 1.8-.9l13 7.8q1.4.91 0 1.82l-13 7.8Q6 21.8 6 19.8Z"/>',
  flag: '<path d="M4 21V4m0 1c6-6 10 4 17-1v12c-7 5-11-5-17 1"/><path stroke="none" fill="currentColor" d="M5 5q2-1 4-.6v5Q7 9 5 10zm4 4q2 .2 4 1.3v5Q11 14 9 14zm4-3.3q2.1 1.2 4 1v5q-2 0-4-1.5zm4 6q2 0 4-1v5q-1.5 1.3-4 1Z"/>',
  compass:
    '<circle cx="12" cy="12" r="9.5"/><path fill="currentColor" stroke="none" fill-rule="evenodd" d="M18.3 5.7l-4 8.6-8.6 4 4-8.6zm-5.1 6.4a1.3 1.3 0 1 0-2.6 0 1.3 1.3 0 0 0 2.6 0"/>',
  paw: '<g fill="currentColor" stroke="none"><ellipse cx="4" cy="10" rx="2.65" ry="3.56" transform="rotate(-25 4 10)"/><ellipse cx="9.1" cy="5.5" rx="2.55" ry="3.49" transform="rotate(-9 9.1 5.5)"/><ellipse cx="15.4" cy="5.6" rx="2.57" ry="3.48" transform="rotate(12 15.4 5.6)"/><ellipse cx="20.1" cy="10.4" rx="2.55" ry="3.53" transform="rotate(25 20.1 10.4)"/><path d="M12 10c-2.6 0-3.7 2.2-6 4.5-3.1 3.3-1.6 8.1 2.6 7.1 3.3-.9 3.5-1.1 6.7 0 4.3 1.3 6.1-3.6 2.9-7.1C15.6 11.9 14.8 10 12 10"/></g>',
  fast: '<path d="m5 5 6 7-6 7m9-14 6 7-6 7" stroke-width="3.4"/>',
  next: '<path d="m9 5 7 7-7 7" stroke-width="3"/>',
  prev: '<path d="m15 5-7 7 7 7" stroke-width="3"/>',
  vol: '<path d="M3 9h4l5-5v16l-5-5H3Z" fill="currentColor"/><path d="M16 8q4 4 0 8m3-11q7 7 0 14"/>',
  mute: '<path d="M3 9h4l5-5v16l-5-5H3Z" fill="currentColor"/><path d="m16 9 6 6m0-6-6 6"/>',
  gear: '<path d="M9.7 2h4.6l.7 3.1 2.1 1.2 3.1-.8 2.1 3.8-2.4 2.1v1.5l2.4 2-2.2 3.8-3.1-.9-2.1 1.1-.7 3H9.8L9 19l-2.1-1.2-3.1.9-2.1-3.8L4 12.8v-1.6L1.7 9.3l2.2-3.8 3.1.8L9.1 5Z"/><circle cx="12" cy="12" r="3.54"/>',
  help: '<path d="M8 8a4.07 4.07 0 1 1 6.2 3.4q-2.2 1-2.2 3.2" stroke-width="2.7"/><circle cx="12" cy="19" r="1.6" fill="currentColor" stroke="none"/>',
  full: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
  exitfull: '<path d="M3 8h5V3m13 5h-5V3M3 16h5v5m13-5h-5v5"/>',
  x: '<path d="m6 6 12 12M18 6 6 18" stroke-width="2.8"/>',
  restart: '<path d="M4.6 8.1a8 8 0 1 1-.5 6.6M3 3l.4 6 6 .1" stroke-width="2.6"/>',
  home: '<path d="m2 11 10-9 10 9M5 9v12h5v-7h4v7h5V9"/>',
  cup: '<path d="M6 3h12v4c0 5-2 9-6 9s-6-4-6-9V3Z" fill="currentColor"/><path d="M6 5H2q-.5 7 6 7M18 5h4q.5 7-6 7M12 15v6m-5 0h10" stroke-width="2.5"/>',
  clock: '<circle cx="12" cy="13.4" r="8.25"/><path d="M9 2h6m-3 4V2m6 5 2-2m-8 5v4l3 1.6"/>',
  bolt: '<path fill="currentColor" stroke="none" d="M14 1 3 14h7l-1 9 12-14h-8z"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="4"/>',
  fish: '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M7 11q8-11 16 1-8 12-16 1L1 18l1-6-1-6Zm11 0a1.21 1.21 0 1 0-2.42 0A1.21 1.21 0 0 0 18 11"/>',
  noise: '<path d="M2 10v4m5-8v12m5-16v20m5-16v12m5-8v4" stroke-width="2.4"/>',
  star: '<path fill="currentColor" stroke="none" d="m12 .6 3.7 7.3 8.1 1.3-5.9 5.7 1.4 8.1-7.3-3.8L4.7 23l1.4-8.1L.2 9.2l8.1-1.3Z"/>',
  jump: '<path stroke-width="3.4" d="M12 21V4M4 11l8-8 8 8"/>',
  claw: '<path stroke="none" fill="currentColor" d="M20 1C10 7 3 14 2 21 7 13 11 11 19 6zm2 6C12 12 8 16 7 22c4-5 6-7 14-10zm.5 7c-6 3-9 5-10 9l9-5Z"/>',
  chat: '<path d="M3 12a9 8 0 1 1 4 6.7L3 21l.8-5.6A8 8 0 0 1 3 12Z"/><path d="M7 11h.2m4.7 0h.2m4.7 0h.2" stroke-width="2.7"/>',
  sleep: '<path d="M2 10h9L2 21h9M14 3h8l-8 10h8" stroke-width="2.6"/>',
  check: '<path d="m4 12 5 5L20 6" stroke-width="3.4"/>',
  pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  vase: '<path d="M8 2h8q-3 5 1 9 5 5 0 11H7Q2 16 7 11q4-4 1-9Zm6 6-4 6h4l-3 6"/>',
  eye: '<path d="M1 12q11-16 22 0Q12 28 1 12Z"/><circle cx="12" cy="12" r="3.36"/>',
  crown: '<path fill="currentColor" d="M3 8l5 4 4-8 4 8 5-4-2 11H5Z"/>',
  moon: '<path fill="currentColor" d="M11 2a9 9 0 1 0 11 11A9 9 0 0 1 11 2Z"/>',
  list: '<path d="M4 6h1m4 0h12M4 12h1m4 0h12M4 18h1m4 0h12" stroke-width="2.8"/>',
};
export function icon(name) {
  return (
    '<svg aria-hidden="true" class="icon icon-' +
    name +
    '" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    (paths[name] || '') +
    '</svg>'
  );
}
export const face = (i) => `<img draggable="false" class="avatar" alt="" src="${portraits[i]}">`;

export function logo() {
  return `<svg class="wordmark" viewBox="-2 -3 492 158" role="img" aria-label="午夜猫车 Midnight Zoomies">
    <defs>
      <linearGradient id="titleWhite" x2=".125" y2="1">
        <stop stop-color="#fff"/><stop offset=".666" stop-color="#fff9ed"/><stop offset="1" stop-color="#dfdedb"/>
      </linearGradient>
      <linearGradient id="titleGold" x2=".22" y2="1">
        <stop stop-color="#ffe7a6"/><stop offset=".555" stop-color="#ffce73"/><stop offset="1" stop-color="#eba458"/>
      </linearGradient>
      <path id="wu" d="M21 3H44L39 15H105L100 34H68V51H110L105 71H68V102H44V71H-2L2 51H44V34H30L24 44H0Z"/>
      <path id="ye" d="M38 2H64L69 11H109L105 26H3L6 11H42ZM19 29H40L30 46V102H11V68L0 76V55Q13 45 19 29ZM53 29H74L70 36H106L101 52Q94 66 83 77Q94 82 110 83L102 102Q83 99 66 89Q52 99 33 103L36 85L52 77L43 67L33 75V53Q47 42 53 29ZM57 56L67 66L73 61L64 51L77 51L80 54L84 48H63Z" fill-rule="evenodd"/>
      <path id="mao" fill-rule="evenodd" d="M2 7L21 16L31 4L42 13L32 27Q41 43 38 76Q37 102 20 102H3L5 86H14Q20 86 20 77V68L3 81L1 59L19 44L17 37L3 48L0 30L8 24L-4 17ZM51 14L49-7Q50-11 54-9L72 10H81L99-9Q103-11 103-7L101 14H112L109 30H100V39H81V30H69V39H50V30H41L43 14ZM41 43H108V102H41ZM59 56V66H67V56ZM82 56V66H90V56ZM59 78V88H67V78ZM82 78V88H90V78Z"/>
      <path id="che" d="M30 3H54L49 14H111L106 32H42L32 48H52V36H75V48H103L99 65H75V72H111L107 90H75V103H52V90H-1L3 72H52V65H6L8 50L19 32H2L6 14H26Z"/>
    </defs>
    <g transform="translate(18 9) skewX(-8.5)">
      <use href="#wu" fill="url(#titleWhite)"/><use href="#ye" x="118" fill="url(#titleWhite)"/>
      <use href="#mao" x="239" fill="url(#titleGold)"/><use href="#che" x="360" fill="url(#titleGold)"/>
    </g>
    <path d="M-1 140H38M438 140H477" stroke="#fad294" stroke-width="2.1"/>
    <text x="242" y="148" fill="#f7ead8" font-family="Avenir Next,Arial,sans-serif" text-anchor="middle" font-weight="600" font-style="italic" font-size="23" letter-spacing="6.3" textLength="375" lengthAdjust="spacingAndGlyphs">MIDNIGHT ZOOMIES</text>
  </svg>`;
}
