// Sugar Trail on a car screen: the same 3D candy trail, gumdrop pals and card deck as the online game, passed
// around the car. Draw a card, hop to that colour, first to the Frosting Castle wins.
import { apply, createGame, cardName, COLOR_NAMES, PLACE_NAMES, TRAILS, type Card, type GameState, type Rules } from '../../packages/rules/src/index';
import { Board3D } from '../../packages/client/src/board3d';
import { COLOR_HEX, ICON, PAL_ART, SHAPE_CLIP, pawnSvg, placeSvg } from '../../packages/client/src/art';
import { $, esc, run, sleep, type Ctx, type Game } from './kit';

let ctx: Ctx<GameState>;
let board: Board3D;
let animating = false;

/** The card face, exactly as the online game draws it. */
function cardFace(card: Card | null) {
  if (!card) return '<div class="face empty"><span>The card shows up here</span></div>';
  if (card.t === 'pic') return `<div class="face pic">${placeSvg(card.p, 96)}<b>${esc(PLACE_NAMES[card.p])}</b></div>`;
  const h = COLOR_HEX[card.c], n = card.t === 'double' ? 2 : 1;
  const shapes = Array.from({ length: n }, () => `<i style="clip-path:${SHAPE_CLIP[card.c]}"></i>`).join('');
  return `<div class="face color" style="background:${h.c}"><div class="shapes">${shapes}</div><b>${n === 2 ? '2 × ' : ''}${COLOR_NAMES[card.c]}</b></div>`;
}

function say(text: string) {
  const el = $('#say');
  el.textContent = text;
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
}

/** Built once: the board keeps its 3D scene between turns so pawns can hop instead of jumping. */
function layout() {
  document.body.className = 'sugar';
  document.body.innerHTML = `
    <div class="game">
      <aside class="players">
        <div class="ghead"><span class="icon">${ICON}</span><h1>Sugar Trail</h1></div>
        <div id="chips" class="chips"></div>
        <div class="logbox"><ol id="log"></ol></div>
      </aside>
      <div class="stagewrap"><div id="stage"></div><div id="say" class="say"></div><span id="deckLeft" class="pill left"></span></div>
      <section class="tray">
        <button id="deck" class="deck" aria-label="Draw a card" disabled><span class="s1"></span><span class="s2"></span><span class="top"><span class="icon">${ICON}</span></span><span id="tapLabel" class="tap">Tap to draw</span></button>
        <div id="card" class="cardwrap">${cardFace(null)}</div>
        <div class="side"><b id="turnText"></b><span id="hint"></span></div>
      </section>
    </div>`;
  board = new Board3D($('#stage'));
  $('#deck').addEventListener('click', () => { if (me !== null) void turn(me); });
}

let me: number | null = null;

function render(s: GameState, who: number | null) {
  me = who;
  if (!board) layout();
  board.setTrail(s.rules.trail);
  if (!animating) board.place(s.players.map((p) => p.pal), s.players.map((p) => p.pos), s.turn);
  board.setRingColor(PAL_ART[s.players[s.turn].pal].color);
  const over = s.phase.k === 'over';
  const finish = TRAILS[s.rules.trail].finish;
  $('#chips').innerHTML = s.players.map((p, i) => {
    const sub = p.stuck ? 'Stuck in taffy' : p.pos === 0 ? 'Start' : p.pos >= finish ? 'Castle!' : `Space ${p.pos}`;
    return `<div class="chip${!over && s.turn === i ? ' turn' : ''}" style="--pc:${PAL_ART[p.pal].dark};--kc:${esc(ctx.seats[i].color)}">${pawnSvg(p.pal, 40)}<span><b>${esc(p.name)}</b><small>${p.bot ? 'Robot · ' : ''}${sub}</small></span></div>`;
  }).join('');
  $('#log').innerHTML = s.log.slice(-8).reverse().map((l) => `<li>${esc(l.text)}</li>`).join('');
  $('#deckLeft').textContent = `${s.deck.length} cards`;
  const mine = who !== null && !over && !animating;
  const deck = $<HTMLButtonElement>('#deck');
  deck.disabled = !mine;
  deck.classList.toggle('go', mine);
  const name = s.players[s.turn].name;
  $('#tapLabel').textContent = mine ? 'Tap to draw' : over ? 'Game over' : animating ? 'Moving…' : `${name} draws`;
  $('#turnText').textContent = over ? (s.phase.k === 'over' ? s.phase.reason : '') : mine ? `Your turn, ${name}!` : `${name}’s turn`;
  const lc = s.last?.card;
  $('#hint').textContent = lc?.t === 'double' ? 'Double card: hop to the second space of that colour.'
    : lc?.t === 'pic' ? 'Picture card: zoom straight to that place, even backwards.'
    : 'Draw a card, then hop to the next space of that colour.';
  if (mine && !$('#say').textContent) say(`${name}, tap the deck!`);
}

/** Draw for this seat and play the move the way the online game does: card flip, hops, slides. */
async function play(seat: number) {
  const s = ctx.state;
  if (!apply(s, seat, { t: 'draw' }).ok) return;
  const m = s.last!;
  const p = s.players[seat];
  animating = true;
  render(s, null);
  $('#card').innerHTML = `<div class="flip">${cardFace(m.card)}<div class="back"></div></div>`;
  say(`${p.name}: ${m.card.t === 'pic' ? PLACE_NAMES[m.card.p] : cardName(m.card)}!`);
  board.focus(seat);
  await sleep(850);
  if (m.stayed) { say(`${p.name} stays put. No going back!`); await sleep(900); }
  const firstSpecial = m.steps.findIndex((st) => st.how !== 'hop');
  const walk = firstSpecial < 0 ? m.steps : m.steps.slice(0, firstSpecial);
  if (walk.length) await board.animate(seat, walk);
  for (const st of m.steps.slice(walk.length)) {
    if (st.how === 'slide') say(`${p.name} rides the ${m.shortcut}!`);
    await board.animate(seat, [st]);
  }
  if (m.won) { say(`${p.name} reached the Frosting Castle!`); await sleep(900); }
  else if (m.stuck) { say(`Sticky Taffy! ${p.name} misses a turn.`); await sleep(1100); }
  for (const k of m.skipped) { say(`${s.players[k].name} is stuck in taffy. Skip!`); await sleep(1100); }
  animating = false;
  $('#say').textContent = '';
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
    return createGame({ rules: rules as Rules, players: m.seats.map((x, i) => ({ id: `seat${x.seat}`, name: x.name, bot: x.bot, pal: i % 4 })), first: 0 });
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
