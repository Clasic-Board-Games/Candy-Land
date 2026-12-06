import { TRAILS, cardName, colorTarget, fullDeck, PLACE_NAMES, type Card, type TrailId } from './trail.js';

/* ------------------------------------------------------------------ rules */

export interface Rules {
  /** Sticky Taffy spaces make you miss your next turn. */
  taffy: boolean;
  /** Picture cards can send you backward. Off: a picture card behind you is ignored (little kids). */
  goBack: boolean;
  /** Stopping on the start of a shortcut rides it. */
  shortcuts: boolean;
  trail: TrailId;
  /** Who goes first: the seat the host picked (the youngest player, by the official rule), or random. */
  first: 'pick' | 'random';
}

export const DEFAULT_RULES: Rules = { taffy: true, goBack: true, shortcuts: true, trail: 'full', first: 'pick' };

export interface TableSettings extends Rules { name: string; players: number }

export function sanitizeRules(r: Partial<Rules> = {}): Rules {
  return {
    taffy: r.taffy !== false,
    goBack: r.goBack !== false,
    shortcuts: r.shortcuts !== false,
    trail: r.trail === 'short' ? 'short' : 'full',
    first: r.first === 'random' ? 'random' : 'pick',
  };
}

export function sanitizeTable(t: Partial<TableSettings> = {}): TableSettings {
  const name = String(t.name ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40) || 'Sugar Trail table';
  return { ...sanitizeRules(t), name, players: Math.min(4, Math.max(2, Math.round(Number(t.players) || 4))) };
}

export function rulesSummary(r: Rules): string[] {
  const out = [r.trail === 'short' ? 'Short trail (64 spaces).' : 'Full trail (134 spaces).'];
  out.push(r.goBack ? 'Picture cards can send you back.' : 'Little kids: never move backward.');
  if (!r.taffy) out.push('No Sticky Taffy.');
  if (!r.shortcuts) out.push('No shortcuts.');
  return out;
}

/* ------------------------------------------------------------------ state */

export const PALS = ['Berry', 'Minty', 'Cocoa', 'Vanilla'] as const;

export interface PlayerState {
  id: string;
  name: string;
  bot: boolean;
  /** Which gumdrop pal pawn (0..3). */
  pal: number;
  pos: number;
  /** Misses the next turn (Sticky Taffy). */
  stuck: boolean;
  stats: { cards: number; shortcuts: number; taffy: number; back: number; pictures: number };
}

export type Step = { to: number; how: 'hop' | 'fly' | 'slide' };

/** The last card played, with the path the pawn took, so every screen can animate the same move. */
export interface LastMove {
  n: number;
  seat: number;
  card: Card;
  from: number;
  steps: Step[];
  /** Picture card behind the pawn with going back turned off. */
  stayed: boolean;
  stuck: boolean;
  shortcut: string | null;
  won: boolean;
  /** Seats whose turn was skipped right after this move (Sticky Taffy). */
  skipped: number[];
}

export interface LogLine { at: number; seat: number; text: string }
export interface FinalSeat { seat: number; place: number; pos: number; stars: number }

export interface GameState {
  v: 1;
  rules: Rules;
  seed: number;
  rs: number;
  players: PlayerState[];
  deck: Card[];
  /** Cards played since the last shuffle. */
  played: number;
  turn: number;
  round: number;
  moves: number;
  last: LastMove | null;
  phase: { k: 'play' } | { k: 'over'; winner: number; reason: string };
  log: LogLine[];
  startedAt: number;
  endedAt: number | null;
  final: FinalSeat[] | null;
}

export type Action = { t: 'draw' };
export type ApplyResult = { ok: true } | { ok: false; error: string };

function rnd(s: GameState) {
  // mulberry32
  let t = (s.rs = (s.rs + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function shuffle<T>(s: GameState, a: T[]) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export interface NewPlayer { id: string; name: string; bot: boolean; pal?: number }

export function createGame(o: { rules: Rules; players: NewPlayer[]; first?: number; seed?: number; now?: number }): GameState {
  if (o.players.length < 2 || o.players.length > 4) throw new Error('Sugar Trail needs 2 to 4 players');
  const seed = o.seed ?? Math.floor(Math.random() * 2 ** 31);
  const used = new Set<number>();
  const players: PlayerState[] = o.players.map(p => {
    let pal = Number.isInteger(p.pal) && p.pal! >= 0 && p.pal! < 4 && !used.has(p.pal!) ? p.pal! : -1;
    if (pal < 0) pal = [0, 1, 2, 3].find(k => !used.has(k) && !o.players.some(q => q !== p && q.pal === k)) ?? [0, 1, 2, 3].find(k => !used.has(k))!;
    used.add(pal);
    return { id: p.id, name: p.name, bot: p.bot, pal, pos: 0, stuck: false, stats: { cards: 0, shortcuts: 0, taffy: 0, back: 0, pictures: 0 } };
  });
  const now = o.now ?? Date.now();
  const s: GameState = {
    v: 1, rules: sanitizeRules(o.rules), seed, rs: seed, players, deck: [], played: 0, turn: 0, round: 1, moves: 0, last: null,
    phase: { k: 'play' }, log: [], startedAt: now, endedAt: null, final: null,
  };
  s.deck = shuffle(s, fullDeck());
  s.turn = s.rules.first === 'random' ? Math.floor(rnd(s) * players.length) : Math.min(players.length - 1, Math.max(0, o.first ?? 0));
  log(s, s.turn, `${players[s.turn].name} goes first.`, now);
  return s;
}

function log(s: GameState, seat: number, text: string, at = Date.now()) {
  s.log.push({ at, seat, text });
  if (s.log.length > 60) s.log.shift();
}

export const canAct = (s: GameState, seat: number) => s.phase.k === 'play' && s.turn === seat;
export const trailOf = (s: GameState) => TRAILS[s.rules.trail];

export function apply(s: GameState, seat: number, a: Action, now = Date.now()): ApplyResult {
  if (s.phase.k !== 'play') return { ok: false, error: 'The game is over' };
  if (s.turn !== seat) return { ok: false, error: 'It is not your turn' };
  if (!a || a.t !== 'draw') return { ok: false, error: 'Unknown move' };
  const trail = trailOf(s);
  const p = s.players[seat];
  if (!s.deck.length) { s.deck = shuffle(s, fullDeck()); s.played = 0; log(s, seat, 'The deck ran out, so it was shuffled.', now); }
  const card = s.deck.pop()!;
  s.played++;
  s.moves++;
  p.stats.cards++;
  const from = p.pos;
  const steps: Step[] = [];
  let stayed = false;
  if (card.t === 'pic') {
    p.stats.pictures++;
    const to = trail.places[card.p];
    if (to < from && !s.rules.goBack) stayed = true;
    else if (to !== from) {
      if (to < from) p.stats.back++;
      steps.push({ to, how: 'fly' });
      p.pos = to;
    }
  } else {
    const to = colorTarget(trail, from, card.c, card.t === 'double' ? 2 : 1);
    for (let i = from + 1; i <= to; i++) steps.push({ to: i, how: 'hop' });
    p.pos = to;
  }
  let shortcut: string | null = null;
  const sc = s.rules.shortcuts ? trail.shortcuts.find(x => x.from === p.pos) : undefined;
  if (sc && p.pos !== trail.finish) {
    shortcut = sc.name;
    p.stats.shortcuts++;
    steps.push({ to: sc.to, how: 'slide' });
    p.pos = sc.to;
  }
  const won = p.pos >= trail.finish;
  const space = trail.spaces[p.pos];
  const stuck = !won && s.rules.taffy && space.k === 'color' && space.taffy;
  if (stuck) { p.stuck = true; p.stats.taffy++; }

  let text = `${p.name} drew ${cardName(card)}`;
  if (stayed) text += ` but stays put (no going back)`;
  else if (card.t === 'pic') text += from > p.pos && !shortcut ? ` and went back to ${PLACE_NAMES[card.p]}` : ` and went to ${PLACE_NAMES[card.p]}`;
  else if (won) text += ' and reached the Frosting Castle';
  else text += ` and moved to space ${steps.at(-1)?.to ?? from}`;
  if (shortcut) text += `, then rode the ${shortcut}`;
  if (stuck) text += '. Stuck in Sticky Taffy!';
  log(s, seat, text + (text.endsWith('!') ? '' : '.'), now);

  const last: LastMove = { n: s.moves, seat, card, from, steps, stayed, stuck, shortcut, won, skipped: [] };
  s.last = last;

  if (won) {
    s.phase = { k: 'over', winner: seat, reason: `${p.name} reached the Frosting Castle` };
    s.endedAt = now;
    s.final = finalStandings(s);
    return { ok: true };
  }
  // Next turn, skipping anyone stuck in taffy (each stuck player misses exactly one turn).
  let next = (seat + 1) % s.players.length;
  for (let guard = 0; guard < s.players.length * 2; guard++) {
    if (next === 0) s.round++;
    const q = s.players[next];
    if (!q.stuck) break;
    q.stuck = false;
    last.skipped.push(next);
    log(s, next, `${q.name} is stuck in Sticky Taffy and misses this turn.`, now);
    next = (next + 1) % s.players.length;
  }
  s.turn = next;
  return { ok: true };
}

/** Winner first, then by how far along the trail each pawn got. Equal positions share a place. */
export function finalStandings(s: GameState): FinalSeat[] {
  const winner = s.phase.k === 'over' ? s.phase.winner : -1;
  const key = (i: number) => (i === winner ? Infinity : s.players[i].pos);
  const order = s.players.map((_, i) => i).sort((a, b) => key(b) - key(a));
  return order.map((seat, k) => {
    let place = k + 1;
    for (let j = 0; j < k; j++) if (key(order[j]) === key(seat)) { place = j + 1; break; }
    const p = s.players[seat];
    return { seat, place, pos: p.pos, stars: sprinkleStars(p, seat === winner) };
  });
}

/** Sprinkle stars: 1 for finishing a game, 2 more for winning, 1 per shortcut ridden. Never goes down. */
export const sprinkleStars = (p: PlayerState, won: boolean) => 1 + (won ? 2 : 0) + p.stats.shortcuts;

/** Bots have nothing to decide in this game: they draw. */
export const botAction = (s: GameState, seat: number): Action | null => (canAct(s, seat) ? { t: 'draw' } : null);

/** How long the client animation for a move takes, so bots wait until everyone has seen it. */
export function moveMillis(m: LastMove | null): number {
  if (!m) return 0;
  let ms = 900; // card flip
  for (const st of m.steps) ms += st.how === 'hop' ? 260 : 1250;
  if (m.stuck || m.shortcut) ms += 600;
  return ms + m.skipped.length * 1200;
}
