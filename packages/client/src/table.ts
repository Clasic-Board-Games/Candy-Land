import type { Room } from 'colyseus.js';
import { cardName, COLOR_NAMES, PALS, PLACE_NAMES, TRAILS, type Card, type GameView, type LastMove } from '@sugar/rules';
import { gameLook, onLooksChange, wantLooks } from './cosmetics.js';
import { COLOR_HEX, PAL_ART, SHAPE_CLIP, pawnSvg, placeSvg } from './art.js';
import { Board3D } from './board3d.js';
import { forget, net, remember, type TableInfo } from './net.js';
import { setSetting, app } from './state.js';
import { $, esc, toast } from './ui.js';
import { bridge } from './launcher-bridge.js';
import { turnAlerts } from './launcher-turn.js';

let room: Room | null = null;
let T: TableInfo | null = null;
let board: Board3D | null = null;
let shownN = -1;
let busy = false;
let queue: Promise<void> = Promise.resolve();
let autoT = 0;
let lastTrail = '';

export const inTable = () => !!room;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

/* ---------------------------------------------------------------- sound and voice */

let ac: AudioContext | null = null;
function blip(freq: number, ms = 90, type: OscillatorType = 'sine', vol = 0.08) {
  if (!app.settings.game.sounds) return;
  try {
    ac ??= new AudioContext();
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + ms / 1000);
    o.connect(g).connect(ac.destination);
    o.start(); o.stop(ac.currentTime + ms / 1000);
  } catch { /* no audio */ }
}
const tune = (notes: number[], gap = 120) => notes.forEach((f, i) => setTimeout(() => blip(f, 160, 'triangle', 0.1), i * gap));

function speak(text: string) {
  if (!app.settings.game.readAloud || !('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.95; u.pitch = 1.15;
  speechSynthesis.speak(u);
}

/* ---------------------------------------------------------------- cards */

function cardFace(card: Card | null) {
  if (!card) return '<div class="face empty"><span>Your card shows up here</span></div>';
  if (card.t === 'pic') return `<div class="face pic">${placeSvg(card.p, 70)}<b>${esc(PLACE_NAMES[card.p])}</b></div>`;
  const h = COLOR_HEX[card.c], n = card.t === 'double' ? 2 : 1;
  const shapes = Array.from({ length: n }, () => `<i style="clip-path:${SHAPE_CLIP[card.c]}"></i>`).join('');
  return `<div class="face color" style="background:${h.c}"><div class="shapes">${shapes}</div><b>${n === 2 ? '2 × ' : ''}${COLOR_NAMES[card.c]}</b></div>`;
}

function sayCard(name: string, m: LastMove) {
  return `${name}: ${m.card.t === 'pic' ? PLACE_NAMES[m.card.p] : cardName(m.card)}!`;
}

let sayN = 0;
function say(text: string) {
  const el = $('#say');
  el.textContent = text;
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  sayN++;
}

/* ---------------------------------------------------------------- entering and leaving */

export async function enter(r: Room) {
  if (room && room !== r) await leave(false);
  room = r;
  shownN = -1; busy = false; pendingMoves = 0; queue = Promise.resolve(); lastTrail = ''; turnKey = '';
  remember(r);
  location.hash = 'play';
  r.onMessage('table', (t: TableInfo) => { T = t; onTable(); });
  r.onMessage('chat', () => {});
  r.onMessage('chatHistory', () => {});
  r.onMessage('error', (m: string) => toast(m));
  r.onMessage('notice', (m: string) => toast(m));
  r.onMessage('result', () => {});
  r.onMessage('ratings', () => {});
  r.onMessage('pong', () => {});
  r.onLeave(code => {
    if (room !== r) return;
    room = null; T = null; forget(); bridge.setTable(null);
    if (code === 4001) toast('The host removed you from this table.');
    if (location.hash === '#play') location.hash = 'lobby';
  });
}

export async function leave(goLobby = true) {
  turnAlerts.report(null);
  const r = room;
  room = null; T = null; forget(); bridge.setTable(null);
  clearTimeout(autoT);
  await r?.leave().catch(() => {});
  if (goLobby) location.hash = 'lobby';
}

export async function tryResume() {
  const r = await net.resume();
  if (!r) return false;
  await enter(r);
  return true;
}

/* ---------------------------------------------------------------- rendering */

function onTable() {
  if (!T) return;
  const v = T.view;
  board ??= new Board3D($('#stage'));
  // Locker looks: each seat's Sugar Trail racer (Gumdrop, Lollipop, Cupcake) in their pal's colour.
  wantLooks(T.seats.filter(s => !s.bot).map(s => s.id));
  board.racers = T.seats.map(s => (s.bot ? null : (gameLook(s.id)?.a[2] as string | undefined) ?? null));
  const trail = (v?.rules.trail ?? T.settings.trail);
  if (trail !== lastTrail) { board.setTrail(trail); lastTrail = trail; shownN = -1; }
  if (!v) {
    shownN = -1;
    board.place(T.seats.map(s => s.pal), T.seats.map(() => 0), 0);
    renderAll(null);
    return;
  }
  const n = v.last?.n ?? 0;
  if (shownN < 0) {
    // First look at this game (or after a reconnect): no replay, just put everyone in place.
    shownN = n;
    board.place(v.players.map(p => p.pal), v.players.map(p => p.pos), v.turn);
    renderAll(v);
    return;
  }
  if (n > shownN) {
    shownN = n;
    const snap = v;
    busy = true;
    pendingMoves++;
    renderAll(v);
    queue = queue.then(() => playMove(snap)).catch(() => {}).then(() => { pendingMoves--; busy = pendingMoves > 0; renderAll(T?.view ?? null); });
    return;
  }
  if (!busy) renderAll(v);
}

let pendingMoves = 0;
let turnKey = '';

async function playMove(v: GameView) {
  const m = v.last!;
  const p = v.players[m.seat];
  // 1. The card flips over.
  const card = $('#card');
  card.innerHTML = `<div class="flip">${cardFace(m.card)}<div class="back"></div></div>`;
  const text = sayCard(p.name, m);
  say(text);
  speak(text.replace(':', ','));
  blip(660, 80); setTimeout(() => blip(880, 90), 90);
  board!.focus(m.seat);
  await wait(850);
  // 2. The pawn moves.
  if (m.stayed) { say(`${p.name} stays put. No going back!`); await wait(900); }
  const firstSpecial = m.steps.findIndex(s => s.how !== 'hop');
  const walk = firstSpecial < 0 ? m.steps : m.steps.slice(0, firstSpecial);
  if (walk.length) await animateWithBlips(m.seat, walk);
  for (const st of m.steps.slice(walk.length)) {
    if (st.how === 'slide') { say(`${p.name} rides the ${m.shortcut}!`); speak(`Whee! The ${m.shortcut}!`); tune([523, 659, 784, 1047], 90); }
    else { tune(m.from > st.to ? [784, 659, 523] : [523, 784, 1047], 110); }
    await board!.animate(m.seat, [st]);
  }
  // 3. What happened.
  if (m.won) { say(`${p.name} reached the Frosting Castle!`); speak(`${p.name} wins!`); tune([523, 659, 784, 1047, 1319], 140); await wait(900); }
  else if (m.stuck) { say(`Sticky Taffy! ${p.name} misses a turn.`); speak('Oh no, sticky taffy!'); blip(180, 400, 'sawtooth', 0.05); await wait(1100); }
  for (const s of m.skipped) { say(`${v.players[s].name} is stuck in taffy. Skip!`); await wait(1100); }
  board!.place(v.players.map(q => q.pal), v.players.map(q => q.pos), v.turn);
}

async function animateWithBlips(seat: number, steps: LastMove['steps']) {
  const scale = [523, 587, 659, 698, 784, 880, 988, 1047];
  steps.forEach((_, i) => setTimeout(() => blip(scale[i % scale.length], 70, 'triangle', 0.05), i * 260));
  await board!.animate(seat, steps);
}

function renderAll(v: GameView | null) {
  if (!T) return;
  const me = T.you;
  const waiting = T.status === 'waiting';
  $('#deckLeft').textContent = v ? `${v.deckLeft} cards` : `${T.settings.players} seats`;
  renderPlayers(v);
  renderWaiting(waiting);
  // Tray
  const myTurn = !!v && !!v.canAct && !busy && T.status === 'playing';
  const deck = $<HTMLButtonElement>('#deck');
  deck.disabled = !myTurn;
  deck.classList.toggle('go', myTurn);
  const turnName = v ? v.players[v.turn].name : '';
  $('#tapLabel').textContent = myTurn ? 'Tap to draw' : !v ? 'Waiting' : T.status === 'over' ? 'Game over' : busy ? 'Moving…' : T.spectator ? `${turnName} draws` : `${turnName} draws`;
  $('#turnText').textContent = !v ? (waiting ? 'Getting ready' : '') : T.status === 'over' ? 'Game over' : myTurn ? `Your turn, ${v.players[me!].name}` : T.spectator ? `Watching · ${turnName}'s turn` : `${turnName}'s turn`;
  const lc = v?.last?.card;
  $('#hint').textContent = !v ? 'The host starts the game when everyone is in.' : lc?.t === 'double' ? 'Double card: hop to the second space of that color.' : lc?.t === 'pic' ? 'Picture card: zoom straight to that place, even backwards.' : 'Draw a card, then hop to the next space of that color.';
  $('#autoBtn').textContent = `Auto-draw: ${app.settings.game.autoDraw ? 'on' : 'off'}`;
  $('#autoBtn').classList.toggle('on', app.settings.game.autoDraw);
  $('#autoBtn').hidden = T.spectator;
  $('#speakBtn').textContent = `Read aloud: ${app.settings.game.readAloud ? 'on' : 'off'}`;
  if (!v) $('#card').innerHTML = `<div class="flip still">${cardFace(null)}</div>`;
  else if (!busy && v.last && !$('#card .flip')) $('#card').innerHTML = `<div class="flip still">${cardFace(v.last.card)}<div class="back"></div></div>`;
  if (v && !busy) {
    board?.setRingColor(PAL_ART[v.players[v.turn].pal].dark);
    const k = `${v.last?.n ?? 0}:${v.turn}:${T.status}`;
    if (k !== turnKey && T.status === 'playing') {
      turnKey = k;
      // The launcher plays the turn sound; Sugar Trail reads names out loud by default (kids).
      turnAlerts.report({ key: k, isMe: !T.spectator && me !== null && v.turn === me, name: turnName, names: true });
      setTimeout(() => { if (!busy && T?.view?.turn === v.turn) say(myTurn ? 'Your turn! Tap the deck.' : `${turnName}'s turn`); }, v.last ? 700 : 0);
    }
  }
  if (!v || T.status !== 'playing') turnAlerts.report(null);
  // Log (wide screens)
  $('#log').innerHTML = v ? [...v.log].reverse().slice(0, 8).map(l => `<li>${esc(l.text)}</li>`).join('') : '';
  renderOver(v);
  clearTimeout(autoT);
  if (myTurn && app.settings.game.autoDraw) autoT = window.setTimeout(draw, 1100);
}

function renderPlayers(v: GameView | null) {
  if (!T) return;
  const list = v ? v.players.map((p, i) => ({ name: p.name, pal: p.pal, pos: p.pos, stuck: p.stuck, bot: p.bot, turn: v.turn === i, you: T!.you === i, seat: T!.seats[i] }))
    : T.seats.map((s, i) => ({ name: s.name, pal: s.pal, pos: 0, stuck: false, bot: s.bot, turn: false, you: T!.you === i, seat: s }));
  const finish = TRAILS[v?.rules.trail ?? T.settings.trail].finish;
  $('#players').innerHTML = list.map(p => {
    const sub = p.stuck ? 'Stuck in taffy' : p.pos === 0 ? 'Start' : p.pos >= finish ? 'Castle!' : `Space ${p.pos}`;
    const who = p.you ? 'You' : p.bot ? 'Bot buddy' : p.seat && !p.seat.connected ? 'Away' : 'Family';
    return `<div class="chip${p.turn ? ' turn' : ''}" style="--pc:${PAL_ART[p.pal].dark}">${pawnSvg(p.pal, 22)}<span><b>${esc(p.name)}</b><small><span class="who">${who} · </span>${sub}</small></span></div>`;
  }).join('');
}

/** Tell the launcher which table you sit at, so friends you invite land here and show up in the waiting room. */
function reportTable() {
  const t = T;
  if (!t || t.spectator || t.you === null) { bridge.setTable(null); return; }
  const people = t.seats.filter(s => !s.bot).length;
  bridge.setTable({ id: t.roomId, name: t.settings.name, status: t.status === 'waiting' ? 'waiting' : 'playing', openSeats: Math.max(0, t.settings.players - people) });
}

function renderWaiting(on: boolean) {
  reportTable();
  const box = $('#waiting');
  box.hidden = !on || !T;
  if (!on || !T) return;
  const word: Record<string, string> = { sent: 'Invited, waiting for them', later: 'Coming after their game', joined: 'On the way!', declined: "Can't play right now" };
  const inv = bridge.invited(T.roomId, T.seats.map(s => s.id));
  const coming = inv.filter(i => i.status !== 'declined').length;
  const host = T.seats.find(s => s.host);
  const iAmHost = T.you !== null && T.seats[T.you]?.host;
  const mine = T.you !== null ? T.seats[T.you] : null;
  const taken = new Set(T.seats.filter(s => !s.bot && s !== mine).map(s => s.pal));
  box.innerHTML = `<div class="wbox">
    <h2>${esc(T.settings.name)}</h2>
    <p class="note">${esc(T.summary.join(' '))}</p>
    ${mine ? `<div class="label">Pick your pal</div><div class="pals">${PALS.map((n, i) => `<button data-pal="${i}" class="${mine.pal === i ? 'on' : ''}" ${taken.has(i) ? 'disabled' : ''}>${pawnSvg(i, 34)}<b>${n}</b></button>`).join('')}</div>` : ''}
    <div class="label">Seats (${T.seats.length} of ${T.settings.players})</div>
    <div class="seats">${T.seats.map((s, i) => `<div class="seat">${pawnSvg(s.pal, 24)}${s.bot ? '' : bridge.avatarImg(s.id, s.name, 30)}<span><b>${esc(s.name)}</b><small>${s.bot ? 'Bot buddy' : s.host ? 'Host' : 'Family'}${T!.settings.first === 'pick' && T!.firstSeat === i ? ' · goes first' : ''}</small></span>
      ${iAmHost && T!.settings.first === 'pick' ? `<button data-first="${i}" class="${T!.firstSeat === i ? 'on' : ''}" title="The youngest player goes first">${T!.firstSeat === i ? 'First' : 'Go first'}</button>` : ''}
      ${iAmHost && s.bot ? `<button data-remove="${i}" aria-label="Remove ${esc(s.name)}">Remove</button>` : ''}</div>`).join('')}
      ${inv.map(i => `<div class="seat open lb-invited lb-${i.status}"><img class="lb-av" src="${bridge.avatar(i.id, i.name)}" width="30" height="30" alt=""><span><b>${esc(i.name)}</b><small>${word[i.status] ?? 'Invited'}</small></span></div>`).join('')}
      ${Array.from({ length: Math.max(0, T.settings.players - T.seats.length - coming) }, () => `<div class="seat open"><span><b>Open seat</b><small>Family can join from the lobby${iAmHost ? ', or add a bot buddy' : ''}</small></span>${iAmHost ? '<button data-addbot>Add bot</button>' : ''}</div>`).join('')}
    </div>
    ${T.settings.first === 'pick' && iAmHost ? '<p class="note">Official rule: the youngest player goes first. Tap "Go first" on them.</p>' : ''}
    ${mine ? bridge.inviteButtonHtml('Invite family to play', 'pri') : ''}
    ${iAmHost ? '<button class="big" data-start>Start the game</button><small class="note">Empty seats get bot buddies.</small>' : `<p class="note">Waiting for ${esc(host?.name ?? 'the host')} to start.</p>`}
  </div>`;
}

function renderOver(v: GameView | null) {
  const box = $('#over');
  const show = !!v && T?.status === 'over' && !busy && !!v.final;
  box.hidden = !show;
  if (!show || !v || !T) return;
  const w = v.phase.k === 'over' ? v.phase.winner : 0;
  const winner = v.players[w];
  const iAmHost = T.you !== null && T.seats[T.you]?.host;
  const conf = ['#ef4444', '#a855f7', '#facc15', '#3b82f6', '#fb923c', '#22c55e', '#ff4f9a'];
  box.innerHTML = `${Array.from({ length: 26 }, (_, i) => `<i class="conf" style="left:${(i * 37) % 100}%;background:${conf[i % 7]};animation-duration:${2.2 + (i % 5) * 0.4}s;animation-delay:${(i % 9) * 0.25}s"></i>`).join('')}
  <div class="obox">${placeSvg('castle', 100)}
    <h2>${T.you === w ? `You win, ${esc(winner.name)}!` : `${esc(winner.name)} wins!`}</h2>
    <p class="note">First to the Frosting Castle. Everyone gets sprinkle stars for finishing.</p>
    <ol class="stand">${v.final!.map(f => `<li>${pawnSvg(v.players[f.seat].pal, 22)}<b>${f.place}. ${esc(v.players[f.seat].name)}</b><span class="stars">+${f.stars} ★</span></li>`).join('')}</ol>
    <div class="row">${iAmHost ? '<button class="big" data-rematch>Play again</button>' : '<span class="note">The host can start another game.</span>'}<button class="big ghost" data-lobby>Lobby</button></div>
  </div>`;
}

function draw() {
  if (!room || !T?.view?.canAct || busy) return;
  clearTimeout(autoT);
  room.send('act', { t: 'draw' });
  $<HTMLButtonElement>('#deck').disabled = true;
}

export function initTable() {
  bridge.onChange(() => { if (T && T.status === 'waiting') renderWaiting(true); });
  $('#deck').addEventListener('click', draw);
  $('#viewBtn').addEventListener('click', () => { const o = board?.toggleOverview(); $('#viewBtn').textContent = o ? 'Follow pawn' : 'Whole trail'; });
  $('#autoBtn').addEventListener('click', () => { setSetting('autoDraw', !app.settings.game.autoDraw); renderAll(T?.view ?? null); });
  $('#speakBtn').addEventListener('click', () => { setSetting('readAloud', !app.settings.game.readAloud); renderAll(T?.view ?? null); if (app.settings.game.readAloud) speak('Read aloud is on'); });
  $('#leaveBtn').addEventListener('click', () => void leave());
  document.addEventListener('keydown', e => { if (location.hash === '#play' && (e.key === ' ' || e.key === 'Enter') && document.activeElement === document.body) { e.preventDefault(); draw(); } });
  $('#waiting').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b || !room) return;
    if (b.dataset.pal) { room.send('pal', { pal: Number(b.dataset.pal) }); setSetting('pal', Number(b.dataset.pal)); }
    else if (b.dataset.first) room.send('first', { seat: Number(b.dataset.first) });
    else if (b.dataset.remove) room.send('removeSeat', { seat: Number(b.dataset.remove) });
    else if (b.hasAttribute('data-addbot')) room.send('addBot');
    else if (b.hasAttribute('data-start')) room.send('start');
  });
  $('#over').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b || !room) return;
    if (b.hasAttribute('data-rematch')) room.send('rematch');
    if (b.hasAttribute('data-lobby')) void leave();
  });
}

onLooksChange(() => { if (T && board) { shownN = -1; onTable(); } });
