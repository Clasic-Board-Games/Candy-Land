import type { Color, Place } from '@sugar/rules';

/** The four gumdrop pals: colour, darker base, ear style. */
export const PAL_ART = [
  { name: 'Berry', color: '#ff4fa3', dark: '#c02a78', ears: 1 },
  { name: 'Minty', color: '#19c2b0', dark: '#0d8a7d', ears: 2 },
  { name: 'Cocoa', color: '#c58556', dark: '#8a5530', ears: 3 },
  { name: 'Vanilla', color: '#fff1d6', dark: '#d9b88a', ears: 4 },
];

export function pawnSvg(pal: number, size = 34): string {
  const p = PAL_ART[pal] ?? PAL_ART[0];
  const ears = [
    `<ellipse cx="21" cy="16" rx="5.5" ry="14" fill="${p.color}"/><ellipse cx="39" cy="16" rx="5.5" ry="14" fill="${p.color}"/><ellipse cx="21" cy="17" rx="2.5" ry="9" fill="#fff" opacity=".35"/><ellipse cx="39" cy="17" rx="2.5" ry="9" fill="#fff" opacity=".35"/>`,
    `<circle cx="16" cy="28" r="7.5" fill="${p.color}"/><circle cx="44" cy="28" r="7.5" fill="${p.color}"/><circle cx="16" cy="28" r="3.5" fill="${p.dark}"/><circle cx="44" cy="28" r="3.5" fill="${p.dark}"/>`,
    `<path d="M12 34 L14 14 L26 26Z M48 34 L46 14 L34 26Z" fill="${p.color}"/>`,
    `<path d="M30 24 V9" stroke="${p.dark}" stroke-width="2.5"/><circle cx="30" cy="8" r="5.5" fill="#ffd34d"/>`,
  ][p.ears - 1];
  return `<svg viewBox="0 0 60 84" width="${size}" height="${Math.round(size * 1.4)}" aria-hidden="true">${ears}<path d="M8 76 C8 42 16 23 30 23 C44 23 52 42 52 76Z" fill="${p.color}"/><path d="M38 27 C48 36 52 52 52 76 L43 76 C45 56 43 40 38 27Z" fill="#000" opacity=".14"/><ellipse cx="20" cy="40" rx="5" ry="9" fill="#fff" opacity=".55"/><circle cx="16" cy="62" r="1.6" fill="#fff" opacity=".8"/><circle cx="44" cy="63" r="1.6" fill="#fff" opacity=".8"/><circle cx="30" cy="69" r="1.6" fill="#fff" opacity=".8"/><circle cx="24" cy="49" r="3.6" fill="#2a1630"/><circle cx="36" cy="49" r="3.6" fill="#2a1630"/><circle cx="25.2" cy="47.8" r="1.2" fill="#fff"/><circle cx="37.2" cy="47.8" r="1.2" fill="#fff"/><path d="M26 56 Q30 60 34 56" stroke="#2a1630" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="19" cy="55" r="3" fill="#ff7aa8" opacity=".6"/><circle cx="41" cy="55" r="3" fill="#ff7aa8" opacity=".6"/><ellipse cx="30" cy="76" rx="22" ry="5" fill="${p.dark}"/></svg>`;
}

/**
 * A pal drawn as one of the Locker's Sugar Trail racers (Gumdrop, Lollipop, Cupcake). The pal's colour stays,
 * so everyone can still tell the pals apart; anything else (or no racer) is the normal gumdrop pal.
 */
export function racerSvg(pal: number, racer: string | null | undefined, size = 34): string {
  const p = PAL_ART[pal] ?? PAL_ART[0];
  const svg = (body: string) => `<svg viewBox="0 0 60 84" width="${size}" height="${Math.round(size * 1.4)}" aria-hidden="true">${body}</svg>`;
  const face = (y: number) => `<circle cx="24" cy="${y}" r="3" fill="#3b2a3a"/><circle cx="36" cy="${y}" r="3" fill="#3b2a3a"/><path d="M25 ${y + 7} Q30 ${y + 11} 35 ${y + 7}" stroke="#3b2a3a" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  if (racer === 'gum') return svg(`<path d="M8 76 C8 40 18 18 30 18 C42 18 52 40 52 76Z" fill="${p.color}"/><path d="M8 76 C8 40 18 18 30 18 C42 18 52 40 52 76Z" fill="none" stroke="${p.dark}" stroke-width="2"/>`
    + [[18, 40], [38, 34], [28, 62], [44, 58], [16, 64], [30, 28]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2" fill="#fff" opacity=".8"/>`).join('') + face(46));
  if (racer === 'lolli') return svg(`<rect x="27.5" y="44" width="5" height="38" rx="2.5" fill="#fff" stroke="#d8cfc4"/><circle cx="30" cy="28" r="22" fill="${p.color}" stroke="${p.dark}" stroke-width="2"/>`
    + `<path d="M30 28 m-4 0 a4 4 0 1 1 8 0 a8 8 0 1 1 -16 0 a12 12 0 1 1 24 0 a16 16 0 1 1 -32 0" fill="none" stroke="#fff" stroke-width="3" opacity=".75"/>` + face(24));
  if (racer === 'cupcake') return svg(`<path d="M12 50 L48 50 L43 80 L17 80Z" fill="${p.dark}"/><path d="M18 50 L21 80 M26 50 L27 80 M34 50 L33 80 M42 50 L39 80" stroke="#fff" stroke-width="1.5" opacity=".5"/>`
    + `<path d="M8 52 C4 40 14 32 20 34 C20 22 40 20 42 32 C50 30 58 42 52 52Z" fill="${p.color}" stroke="${p.dark}" stroke-width="1.5"/><circle cx="31" cy="20" r="5.5" fill="#e11d48"/><path d="M31 15 Q34 8 38 8" stroke="#166534" stroke-width="2" fill="none"/>` + face(40));
  return pawnSvg(pal, size);
}

export const COLOR_HEX: Record<Color, { c: string; d: string }> = {
  red: { c: '#ef4444', d: '#b91c1c' }, purple: { c: '#a855f7', d: '#7e22ce' }, yellow: { c: '#facc15', d: '#ca8a04' },
  blue: { c: '#3b82f6', d: '#1d4ed8' }, orange: { c: '#fb923c', d: '#c2410c' }, green: { c: '#22c55e', d: '#15803d' },
};

/** Shape per colour (clip-path), so colour-blind kids can play. */
export const SHAPE_CLIP: Record<Color, string> = {
  red: 'polygon(50% 92%,8% 52%,6% 28%,22% 10%,40% 12%,50% 26%,60% 12%,78% 10%,94% 28%,92% 52%)',
  purple: 'polygon(50% 0,100% 50%,50% 100%,0 50%)',
  yellow: 'polygon(50% 0,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%)',
  blue: 'circle(48% at 50% 50%)',
  orange: 'polygon(50% 4%,96% 92%,4% 92%)',
  green: 'inset(8% round 16%)',
};

export function placeSvg(kind: Place | 'castle' | 'tree' | 'gumdrop', size: number): string {
  const s = (vb: string, body: string) => `<svg viewBox="${vb}" width="${size}" height="${size}" aria-hidden="true">${body}</svg>`;
  switch (kind) {
    case 'cottage': return s('0 0 100 100', '<path d="M14 52 L50 18 L86 52Z" fill="#c9783f"/><path d="M14 52 L50 18 L86 52" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round" stroke-dasharray="6 4"/><rect x="22" y="50" width="56" height="42" rx="4" fill="#e09a5b"/><rect x="42" y="66" width="16" height="26" rx="8" fill="#ff4f9a"/><circle cx="32" cy="62" r="6" fill="#7ad7ff" stroke="#fff" stroke-width="2"/><circle cx="68" cy="62" r="6" fill="#7ad7ff" stroke="#fff" stroke-width="2"/><circle cx="50" cy="38" r="5" fill="#ef4444"/>');
    case 'pines': return s('0 0 100 100', '<rect x="27" y="56" width="6" height="40" fill="#fff"/><path d="M27 62 l6 -4 M27 72 l6 -4 M27 82 l6 -4" stroke="#ef4444" stroke-width="3"/><path d="M30 8 L52 58 H8Z" fill="#22c55e"/><path d="M30 8 L52 58 H8Z" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="5 7"/><rect x="67" y="62" width="6" height="34" fill="#fff"/><path d="M67 68 l6 -4 M67 78 l6 -4" stroke="#ef4444" stroke-width="3"/><path d="M70 24 L90 66 H50Z" fill="#16a34a"/><circle cx="30" cy="8" r="5" fill="#ffd34d"/>');
    case 'hills': return s('0 0 100 100', '<path d="M6 94 C6 50 22 38 38 38 C54 38 70 50 70 94Z" fill="#a855f7"/><path d="M40 94 C40 60 52 50 66 50 C80 50 94 60 94 94Z" fill="#ff7ab6"/><path d="M24 94 C24 72 32 64 42 64 C52 64 60 72 60 94Z" fill="#facc15"/><g fill="#fff"><circle cx="20" cy="56" r="2"/><circle cx="32" cy="48" r="2"/><circle cx="56" cy="58" r="2"/><circle cx="74" cy="62" r="2"/><circle cx="36" cy="74" r="2"/></g>');
    case 'falls': return s('0 0 100 100', '<path d="M8 94 L22 26 L46 12 L60 30 L84 22 L94 94Z" fill="#c084fc"/><path d="M40 16 C44 40 38 60 44 94 H64 C58 62 62 40 56 22Z" fill="#7c4a2d"/><ellipse cx="54" cy="92" rx="22" ry="6" fill="#7c4a2d"/><path d="M22 26 L30 34 L36 24 M60 30 L70 36 L78 26" stroke="#fff" stroke-width="5" stroke-linejoin="round" fill="none"/>');
    case 'cloud': return s('0 0 100 100', '<path d="M50 10 L90 92 H10Z" fill="#7dd3fc"/><path d="M50 10 L64 40 C56 46 44 46 36 40Z" fill="#fff"/><circle cx="28" cy="70" r="16" fill="#ffc2e1"/><circle cx="46" cy="64" r="20" fill="#ffd6ec"/><circle cx="68" cy="70" r="16" fill="#ffc2e1"/><rect x="14" y="70" width="70" height="20" rx="10" fill="#ffd6ec"/>');
    case 'tree': return s('0 0 100 100', '<rect x="46" y="44" width="8" height="54" rx="4" fill="#fff"/><path d="M46 52 l8 -5 M46 64 l8 -5 M46 76 l8 -5 M46 88 l8 -5" stroke="#ff4f9a" stroke-width="3"/><circle cx="50" cy="30" r="26" fill="#ff7ab6"/><path d="M50 30 m0 -3 a3 3 0 1 1 -3 3 a8 8 0 1 1 8 8 a13 13 0 1 1 -13 -13 a18 18 0 1 1 18 18" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>');
    case 'gumdrop': return s('0 0 100 100', '<path d="M14 96 C14 44 32 30 50 30 C68 30 86 44 86 96Z" fill="#45c7f0"/><ellipse cx="36" cy="52" rx="7" ry="12" fill="#fff" opacity=".5"/><g fill="#fff"><circle cx="30" cy="76" r="2.5"/><circle cx="56" cy="60" r="2.5"/><circle cx="70" cy="80" r="2.5"/></g>');
    case 'castle': return s('0 0 300 300', '<path d="M30 300 V150 H70 V110 L90 80 L110 110 V150 H130 V90 L150 40 L170 90 V150 H190 V110 L210 80 L230 110 V150 H270 V300Z" fill="#fff4fb"/><path d="M70 110 L90 74 L110 110Z M130 90 L150 30 L170 90Z M190 110 L210 74 L230 110Z" fill="#ff4f9a"/><path d="M30 150 h240 v18 c-20 14 -40 0 -60 10 c-20 -10 -40 4 -60 -6 c-20 10 -40 -4 -60 6 c-20 -10 -40 4 -60 -10Z" fill="#ffb3d6"/><path d="M126 300 V230 a24 24 0 0 1 48 0 V300Z" fill="#8a3f9e"/><circle cx="150" cy="120" r="10" fill="#ffd34d"/><circle cx="90" cy="190" r="9" fill="#7ad7ff"/><circle cx="210" cy="190" r="9" fill="#7ad7ff"/><path d="M150 30 V8 l22 8 -22 8" fill="#ffd34d"/>');
  }
}

export const ICON = '<svg viewBox="0 0 120 120" width="34" height="34" aria-hidden="true"><defs><linearGradient id="stLogo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a3fd1"></stop><stop offset="1" stop-color="#e2459c"></stop></linearGradient></defs><rect width="120" height="120" rx="28" fill="url(#stLogo)"></rect><circle cx="88" cy="30" r="15" fill="#fff"></circle><path d="M88 30 m0 -2 a2 2 0 1 1 -2 2 a5 5 0 1 1 5 5 a8 8 0 1 1 -8 -8 a11 11 0 1 1 11 11" fill="none" stroke="#ff4f9a" stroke-width="2.6" stroke-linecap="round"></path><path d="M30 76 V54 h7 v-6 l4 -6 4 6 v6 h4 V44 l5 -10 5 10 v10 h4 v-6 l4 -6 4 6 v6 h7 v22Z" fill="#fff4fb"></path><path d="M37 48 l4 -7 4 7Z M49 44 l5 -11 5 11Z M63 48 l4 -7 4 7Z" fill="#ff4f9a"></path><path d="M50 76 v-8 a4 4 0 0 1 8 0 v8Z" fill="#8a3f9e"></path><path d="M8 118 C30 104 18 92 44 88 S64 82 54 76" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round"></path><path d="M8 118 C30 104 18 92 44 88 S64 82 54 76" fill="none" stroke="#ef4444" stroke-width="11" stroke-dasharray="7 35"></path><path d="M8 118 C30 104 18 92 44 88 S64 82 54 76" fill="none" stroke="#a855f7" stroke-width="11" stroke-dasharray="7 35" stroke-dashoffset="-7"></path><path d="M8 118 C30 104 18 92 44 88 S64 82 54 76" fill="none" stroke="#facc15" stroke-width="11" stroke-dasharray="7 35" stroke-dashoffset="-14"></path><path d="M8 118 C30 104 18 92 44 88 S64 82 54 76" fill="none" stroke="#3b82f6" stroke-width="11" stroke-dasharray="7 35" stroke-dashoffset="-21"></path><path d="M8 118 C30 104 18 92 44 88 S64 82 54 76" fill="none" stroke="#fb923c" stroke-width="11" stroke-dasharray="7 35" stroke-dashoffset="-28"></path><path d="M8 118 C30 104 18 92 44 88 S64 82 54 76" fill="none" stroke="#22c55e" stroke-width="11" stroke-dasharray="7 35" stroke-dashoffset="-35"></path></svg>';
