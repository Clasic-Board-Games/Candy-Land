import type { GameState, LastMove, LogLine, FinalSeat, Rules, PlayerState } from './engine.js';

/** Everything on the table is public in this game except the order of the deck. */
export interface GameView {
  rules: Rules;
  players: PlayerState[];
  turn: number;
  round: number;
  deckLeft: number;
  last: LastMove | null;
  phase: GameState['phase'];
  log: LogLine[];
  final: FinalSeat[] | null;
  you: number | null;
  canAct: boolean;
}

export function viewFor(s: GameState, seat: number | null): GameView {
  return {
    rules: s.rules,
    players: s.players.map(p => ({ ...p, stats: { ...p.stats } })),
    turn: s.turn,
    round: s.round,
    deckLeft: s.deck.length,
    last: s.last,
    phase: s.phase,
    log: s.log.slice(-12),
    final: s.final,
    you: seat,
    canAct: seat !== null && s.phase.k === 'play' && s.turn === seat,
  };
}
