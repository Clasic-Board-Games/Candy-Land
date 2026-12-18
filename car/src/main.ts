// Sugar Trail on a car screen: draw a card, hop to that colour, first to the Frosting Castle wins.
import { apply, createGame, cardName, PLACE_NAMES, TRAILS, type Card, type GameState, type Rules } from '../../packages/rules/src/index';
import { $, esc, run, seatsBar, sleep, type Ctx, type Game } from './kit';

const HEX: Record<string, string> = { red: '#ff5a6e', purple: '#a77bff', yellow: '#ffd23f', blue: '#4cc2ff', orange: '#ff9f43', green: '#3ddc97' };
const PLACE_ICON: Record<string, string> = { cottage: '🍪', pines: '🌲', hills: '🍬', falls: '🍫', cloud: '☁️' };
const COLS = 15;

let ctx: Ctx<GameState>;
let shown: Card | null = null;        // the card on the table
const at = new Map<number, number>(); // seat -> space drawn (follows the hops)

function cardHtml(c: Card | null) {
  if (!c) return '<div class="st-card back">🍭</div>';
  if (c.t === 'pic') return `<div class="st-card pic"><span>${PLACE_ICON[c.p]}</span><b>${esc(PLACE_NAMES[c.p])}</b></div>`;
  const dot = `<i style="background:${HEX[c.c]}"></i>`;
  return `<div class="st-card"><div class="dots">${dot}${c.t === 'double' ? dot : ''}</div><b>${esc(cardName(c))}</b></div>`;
}

function board(s: GameState) {
  const trail = TRAILS[s.rules.trail];
  const n = trail.spaces.length;
  const rows = Math.ceil(n / COLS);
  const cells: string[] = [];
  trail.spaces.forEach((sp, i) => {
    const r = Math.floor(i / COLS);
    const c = r % 2 ? COLS - 1 - (i % COLS) : i % COLS;
    const pawns = s.players.map((_, k) => k).filter((k) => (at.get(k) ?? s.players[k].pos) === i)
      .map((k) => `<span class="pawn ${s.turn === k ? 'up' : ''}" style="background:${ctx.seats[k].color}"></span>`).join('');
    let cls = 'sp';
    let inner = '';
    let style = `grid-row:${rows - r};grid-column:${c + 1};`;
    if (sp.k === 'color') { style += `background:${HEX[sp.c]};`; if (sp.taffy) { cls += ' taffy'; inner = '🍯'; } }
    else if (sp.k === 'place') { cls += ' place'; inner = PLACE_ICON[sp.p]; }
    else if (sp.k === 'start') { cls += ' start'; inner = 'GO'; }
    else { cls += ' finish'; inner = '🏰'; }
    const sc = s.rules.shortcuts && trail.shortcuts.find((x) => x.from === i);
    if (sc) cls += ' shortcut';
    cells.push(`<div class="${cls}" style="${style}" title="${sc ? esc(sc.name) : ''}">${inner ? `<span class="ic">${inner}</span>` : ''}${sc ? '<span class="sc">🌈</span>' : ''}<span class="pw">${pawns}</span></div>`);
  });
  return `<div class="st-board" style="grid-template-columns:repeat(${COLS},1fr);grid-template-rows:repeat(${rows},1fr)">${cells.join('')}</div>`;
}

function render(s: GameState, me: number | null) {
  const p = s.players[s.turn];
  const over = s.phase.k === 'over';
  const msg = over ? `<b>${esc(s.phase.k === 'over' ? s.phase.reason : '')}</b>!`
    : me !== null ? `<b>${esc(p.name)}</b>, draw a card and hop to that colour.` : `${esc(p.name)} is drawing…`;
  document.body.innerHTML = `
    <div class="k-top"><div class="k-title">🍭 Sugar Trail</div>${seatsBar(ctx.seats, over ? null : s.turn, (i) => `<b>${s.players[i].pos}</b>`)}</div>
    <div class="k-main">
      <div class="k-stage">${board(s)}</div>
      <div class="k-side">
        ${cardHtml(shown)}
        <div class="k-msg">${msg}</div>
        <div class="k-log">${s.log.slice(-6).map((l) => `<div>${esc(l.text)}</div>`).join('')}</div>
        <div class="k-actions">${me !== null && !over ? '<button class="bsg-btn" id="draw">Draw a card</button>' : ''}</div>
      </div>
    </div>`;
  $('#draw')?.addEventListener('click', () => turn(me!));
}

/** Play the drawn card for this seat and walk the pawn along its path. */
async function play(seat: number) {
  const s = ctx.state;
  const r = apply(s, seat, { t: 'draw' });
  if (!r.ok) return;
  const m = s.last!;
  shown = m.card;
  at.set(seat, m.from);
  render(s, null);
  await sleep(700);
  for (const st of m.steps) {
    at.set(seat, st.to);
    render(s, null);
    await sleep(st.how === 'hop' ? 170 : 650);
  }
  at.delete(seat);
  if (m.stuck || m.shortcut) await sleep(500);
}

async function turn(seat: number) {
  if (ctx.busy) return;
  ctx.busy = true;
  await play(seat);
  ctx.busy = false;
  await ctx.done();
}

const game: Game<GameState> = {
  ready: (c) => { ctx = c; },
  create(m) {
    const rules: Partial<Rules> = { trail: m.options.trail === 'short' ? 'short' : 'full', first: 'pick' };
    return createGame({ rules: rules as Rules, players: m.seats.map((x) => ({ id: `seat${x.seat}`, name: x.name, bot: x.bot })), first: 0 });
  },
  turn: (s) => (s.phase.k === 'over' ? null : s.turn),
  result(s) {
    const places = s.players.map((_, i) => s.final!.find((f) => f.seat === i)!.place);
    return { places, stats: s.players.map((p) => ({ cards: p.stats.cards, shortcuts: p.stats.shortcuts })), endReason: s.phase.k === 'over' ? s.phase.reason : '', rounds: s.round };
  },
  status: (s) => `${s.players[s.turn].name}’s turn · ${s.players.map((p) => p.pos).sort((a, b) => b - a)[0]} of ${TRAILS[s.rules.trail].finish} spaces`,
  render,
  bot: (_s, seat) => play(seat).then(() => sleep(400)),
  coverNote(s, seat) {
    const m = s.last;
    return m ? `${s.players[m.seat].name} drew ${cardName(m.card)}. Pass the screen to ${s.players[seat].name}.` : undefined;
  },
};

void run(game);
