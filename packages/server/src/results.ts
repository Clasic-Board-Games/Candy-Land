import type { GameState, Rules } from '@sugar/rules';

/** One finished match, as sent to the launcher. Schema documented in docs/launcher-sync.md. */
export interface MatchResult {
  schema: 1;
  matchId: string;
  game: string;
  /** Always false: Sugar Trail is pure luck, so there is no ranked ladder. Sprinkle stars are the stat to show. */
  ranked: false;
  ladder: null;
  tableName: string;
  rules: Rules;
  startedAt: string;
  endedAt: string;
  endReason: string;
  rounds: number;
  seed: number;
  seats: SeatResult[];
}

export interface SeatResult {
  seat: number;
  playerId: string | null;
  displayName: string;
  bot: boolean;
  botLevel: number | null;
  place: number;
  /** The launcher's shared score field: how far along the trail the pawn got (the winner is on the finish). */
  finalCash: number;
  timedOutTurns: number;
  leftEarly: boolean;
  stats: { sprinkleStars: number; finalSpace: number; cardsDrawn: number; shortcutsTaken: number; taffyStuck: number; picturesDrawn: number; slidBack: number; won: number };
}

export interface SeatMeta { left: boolean }

export function buildResult(opts: { matchId: string; game: string; tableName: string; state: GameState; seats: SeatMeta[] }): MatchResult {
  const { state: s } = opts;
  if (s.phase.k !== 'over' || !s.final) throw new Error('Game is not over');
  return {
    schema: 1, matchId: opts.matchId, game: opts.game, ranked: false, ladder: null, tableName: opts.tableName, rules: s.rules,
    startedAt: new Date(s.startedAt).toISOString(), endedAt: new Date(s.endedAt ?? Date.now()).toISOString(),
    endReason: s.phase.reason, rounds: s.round, seed: s.seed,
    seats: s.final.map(f => {
      const p = s.players[f.seat];
      return {
        seat: f.seat, playerId: p.bot ? null : p.id, displayName: p.name, bot: p.bot, botLevel: null, place: f.place,
        finalCash: f.pos, timedOutTurns: 0, leftEarly: opts.seats[f.seat]?.left ?? false,
        stats: {
          sprinkleStars: f.stars, finalSpace: f.pos, cardsDrawn: p.stats.cards, shortcutsTaken: p.stats.shortcuts, taffyStuck: p.stats.taffy,
          picturesDrawn: p.stats.pictures, slidBack: p.stats.back, won: f.place === 1 ? 1 : 0,
        },
      };
    }).sort((a, b) => a.seat - b.seat),
  };
}
