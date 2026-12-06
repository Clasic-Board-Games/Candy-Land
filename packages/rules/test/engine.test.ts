import { describe, expect, it } from 'vitest';
import {
  COLORS, DEFAULT_RULES, TRAILS, apply, botAction, colorTarget, createGame, fullDeck, moveMillis, sanitizeTable, viewFor,
  type Card, type GameState, type Rules,
} from '../src/index.js';

const players = (n: number) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i, bot: i > 0 }));
const game = (n = 4, rules: Partial<Rules> = {}, seed = 7) => createGame({ rules: { ...DEFAULT_RULES, ...rules }, players: players(n), seed });
const stack = (s: GameState, ...cards: Card[]) => { s.deck.push(...[...cards].reverse()); };

function playOut(s: GameState, max = 5000) {
  let n = 0;
  while (s.phase.k === 'play' && n++ < max) {
    const r = apply(s, s.turn, botAction(s, s.turn)!);
    if (!r.ok) throw new Error(r.error);
  }
  return n;
}

describe('deck and trail', () => {
  it('has the 44-card deck: 21 singles, 18 doubles, 5 picture cards', () => {
    const d = fullDeck();
    expect(d).toHaveLength(44);
    expect(d.filter(c => c.t === 'single')).toHaveLength(21);
    expect(d.filter(c => c.t === 'double')).toHaveLength(18);
    expect(d.filter(c => c.t === 'pic')).toHaveLength(5);
  });
  for (const t of Object.values(TRAILS)) {
    it(`${t.name}: special spaces sit on the right kinds of space`, () => {
      expect(t.spaces).toHaveLength(t.finish + 1);
      for (const [p, i] of Object.entries(t.places)) expect(t.spaces[i]).toEqual({ k: 'place', p });
      for (const i of t.taffy) expect(t.spaces[i]).toMatchObject({ k: 'color', taffy: true });
      for (const sc of t.shortcuts) { expect(t.spaces[sc.from].k).toBe('color'); expect(t.spaces[sc.to].k).toBe('color'); expect(sc.to).toBeGreaterThan(sc.from); }
      const colors = t.spaces.filter(s => s.k === 'color').map(s => (s as any).c);
      expect(colors.slice(0, 6)).toEqual([...COLORS]);
    });
  }
  it('the full trail has 134 spaces', () => expect(TRAILS.full.finish).toBe(134));
});

describe('moves', () => {
  it('single moves to the next space of that color, double to the second', () => {
    const s = game(2, { shortcuts: false });
    stack(s, { t: 'single', c: 'yellow' }, { t: 'double', c: 'red' });
    apply(s, 0, { t: 'draw' });
    expect(s.players[0].pos).toBe(3);
    expect(s.last!.steps.map(x => x.to)).toEqual([1, 2, 3]);
    apply(s, 1, { t: 'draw' });
    expect(s.players[1].pos).toBe(colorTarget(TRAILS.full, 0, 'red', 2));
    expect(s.players[1].pos).toBe(7);
  });
  it('picture cards fly to the place, backward too unless going back is off', () => {
    const s = game(2);
    s.players[0].pos = 30;
    stack(s, { t: 'pic', p: 'cottage' });
    apply(s, 0, { t: 'draw' });
    expect(s.players[0].pos).toBe(9);
    expect(s.players[0].stats.back).toBe(1);
    const k = game(2, { goBack: false });
    k.players[0].pos = 30;
    stack(k, { t: 'pic', p: 'cottage' });
    apply(k, 0, { t: 'draw' });
    expect(k.players[0].pos).toBe(30);
    expect(k.last!.stayed).toBe(true);
  });
  it('stopping on a shortcut start rides it', () => {
    const s = game(2);
    s.players[0].pos = 4; // space 5 is purple? find the color of space 5
    const c = (TRAILS.full.spaces[5] as any).c;
    stack(s, { t: 'single', c });
    apply(s, 0, { t: 'draw' });
    expect(s.players[0].pos).toBe(59);
    expect(s.last!.shortcut).toBe('Rainbow Slide');
    const off = game(2, { shortcuts: false });
    off.players[0].pos = 4;
    stack(off, { t: 'single', c });
    apply(off, 0, { t: 'draw' });
    expect(off.players[0].pos).toBe(5);
  });
  it('Sticky Taffy skips exactly one turn', () => {
    const s = game(3);
    s.players[0].pos = 47;
    const c = (TRAILS.full.spaces[48] as any).c;
    stack(s, { t: 'single', c }, { t: 'single', c: 'red' }, { t: 'single', c: 'red' });
    apply(s, 0, { t: 'draw' });
    expect(s.players[0].pos).toBe(48);
    expect(s.players[0].stuck).toBe(true);
    apply(s, 1, { t: 'draw' });
    apply(s, 2, { t: 'draw' });
    expect(s.last!.skipped).toEqual([0]);
    expect(s.turn).toBe(1);
    apply(s, 1, { t: 'draw' });
    expect(s.turn).toBe(2);
    apply(s, 2, { t: 'draw' });
    expect(s.turn).toBe(0);
  });
  it('any card reaching the rainbow finish wins', () => {
    const s = game(2);
    s.players[0].pos = 130;
    stack(s, { t: 'double', c: 'purple' });
    apply(s, 0, { t: 'draw' });
    expect(s.phase).toMatchObject({ k: 'over', winner: 0 });
    expect(s.final![0]).toMatchObject({ seat: 0, place: 1 });
    expect(apply(s, 1, { t: 'draw' }).ok).toBe(false);
  });
  it('refuses moves out of turn', () => {
    const s = game(2);
    expect(apply(s, 1, { t: 'draw' })).toEqual({ ok: false, error: 'It is not your turn' });
  });
});

describe('full games', () => {
  for (const trail of ['full', 'short'] as const) for (const n of [2, 3, 4]) {
    it(`${n} players on the ${trail} trail finish, with sane standings`, () => {
      for (let seed = 1; seed <= 20; seed++) {
        const s = game(n, { trail }, seed);
        playOut(s);
        expect(s.phase.k).toBe('over');
        const f = s.final!;
        expect(f).toHaveLength(n);
        expect(f.filter(x => x.place === 1)).toHaveLength(1);
        expect(f.every(x => x.stars >= 1)).toBe(true);
        expect(moveMillis(s.last)).toBeGreaterThan(0);
      }
    });
  }
  it('reshuffles when the deck runs out and keeps 44 cards in play', () => {
    const s = game(4, { goBack: true }, 3);
    for (let i = 0; i < 200 && s.phase.k === 'play'; i++) {
      expect(s.deck.length + s.played).toBe(44);
      apply(s, s.turn, { t: 'draw' });
    }
  });
  it('random first player and the picked first player', () => {
    expect(createGame({ rules: DEFAULT_RULES, players: players(3), first: 2, seed: 1 }).turn).toBe(2);
    const seen = new Set(Array.from({ length: 30 }, (_, i) => createGame({ rules: { ...DEFAULT_RULES, first: 'random' }, players: players(3), seed: i }).turn));
    expect(seen.size).toBeGreaterThan(1);
  });
  it('pals are unique and the view hides the deck order', () => {
    const s = createGame({ rules: DEFAULT_RULES, players: [{ id: 'a', name: 'A', bot: false, pal: 2 }, { id: 'b', name: 'B', bot: false, pal: 2 }, { id: 'c', name: 'C', bot: true }], seed: 1 });
    expect(new Set(s.players.map(p => p.pal)).size).toBe(3);
    expect(s.players[0].pal).toBe(2);
    const v = viewFor(s, 0);
    expect(JSON.stringify(v)).not.toContain('"deck"');
    expect(v.deckLeft).toBe(44);
  });
  it('sanitizes table settings', () => {
    expect(sanitizeTable({ players: 9, trail: 'nope' as any })).toMatchObject({ players: 4, trail: 'full', taffy: true });
  });
});
