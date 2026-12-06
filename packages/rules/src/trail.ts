/**
 * The trail, the deck and the sweet places. Everything here is original naming; the structure follows the classic
 * color-card race (2021 deck): 44 cards, six colors, single and double cards, picture cards, two "lose a turn"
 * spaces, two shortcuts and a rainbow finish.
 */

export const COLORS = ['red', 'purple', 'yellow', 'blue', 'orange', 'green'] as const;
export type Color = (typeof COLORS)[number];
export const COLOR_NAMES: Record<Color, string> = { red: 'Red', purple: 'Purple', yellow: 'Yellow', blue: 'Blue', orange: 'Orange', green: 'Green' };
/** Each color also has a shape, so color-blind players can play. */
export const COLOR_SHAPES: Record<Color, string> = { red: 'heart', purple: 'diamond', yellow: 'star', blue: 'circle', orange: 'triangle', green: 'square' };

export const PLACES = ['cottage', 'pines', 'hills', 'falls', 'cloud'] as const;
export type Place = (typeof PLACES)[number];
export const PLACE_NAMES: Record<Place, string> = {
  cottage: 'Cookie Cottage', pines: 'Peppermint Pines', hills: 'Gumdrop Hills', falls: 'Cocoa Falls', cloud: 'Cotton Cloud Peak',
};

export type Card = { t: 'single'; c: Color } | { t: 'double'; c: Color } | { t: 'pic'; p: Place };

/** Single cards per color in the current deck; every color also has 3 doubles; plus one card per sweet place. */
export const SINGLES: Record<Color, number> = { red: 3, purple: 3, yellow: 4, blue: 3, orange: 4, green: 4 };
export const DOUBLES_PER_COLOR = 3;

export function fullDeck(): Card[] {
  const d: Card[] = [];
  for (const c of COLORS) {
    for (let i = 0; i < SINGLES[c]; i++) d.push({ t: 'single', c });
    for (let i = 0; i < DOUBLES_PER_COLOR; i++) d.push({ t: 'double', c });
  }
  for (const p of PLACES) d.push({ t: 'pic', p });
  return d;
}

export type TrailId = 'full' | 'short';

export type Space =
  | { k: 'start' }
  | { k: 'color'; c: Color; taffy: boolean }
  | { k: 'place'; p: Place }
  | { k: 'finish' };

export interface Shortcut { from: number; to: number; name: string }

export interface Trail {
  id: TrailId;
  name: string;
  /** Index of the rainbow finish (space count, start is 0). */
  finish: number;
  spaces: Space[];
  places: Record<Place, number>;
  taffy: number[];
  shortcuts: Shortcut[];
}

function build(id: TrailId, name: string, finish: number, places: Record<Place, number>, taffy: number[], shortcuts: Shortcut[]): Trail {
  const at = new Map(Object.entries(places).map(([p, i]) => [i, p as Place]));
  const spaces: Space[] = [];
  let ci = 0;
  for (let i = 0; i <= finish; i++) {
    if (i === 0) spaces.push({ k: 'start' });
    else if (i === finish) spaces.push({ k: 'finish' });
    else if (at.has(i)) spaces.push({ k: 'place', p: at.get(i)! });
    else spaces.push({ k: 'color', c: COLORS[ci++ % COLORS.length], taffy: taffy.includes(i) });
  }
  return { id, name, finish, spaces, places, taffy, shortcuts };
}

export const TRAILS: Record<TrailId, Trail> = {
  full: build('full', 'Full trail', 134,
    { cottage: 9, pines: 20, hills: 42, falls: 69, cloud: 92 }, [48, 86],
    [{ from: 5, to: 59, name: 'Rainbow Slide' }, { from: 34, to: 47, name: 'Marshmallow Bridge' }]),
  short: build('short', 'Short trail', 64,
    { cottage: 5, pines: 12, hills: 24, falls: 37, cloud: 50 }, [28, 44],
    [{ from: 3, to: 21, name: 'Rainbow Slide' }, { from: 16, to: 27, name: 'Marshmallow Bridge' }]),
};

/** Where a color card sends a pawn from `from`: the next space of that color (twice for a double), else the finish. */
export function colorTarget(trail: Trail, from: number, c: Color, times: number): number {
  let at = from;
  for (let k = 0; k < times; k++) {
    let next = trail.finish;
    for (let i = at + 1; i < trail.finish; i++) {
      const s = trail.spaces[i];
      if (s.k === 'color' && s.c === c) { next = i; break; }
    }
    at = next;
    if (at === trail.finish) break;
  }
  return at;
}

export function cardName(card: Card): string {
  if (card.t === 'pic') return PLACE_NAMES[card.p];
  const n = COLOR_NAMES[card.c];
  return card.t === 'double' ? `Two ${n.toLowerCase()}s` : n;
}
