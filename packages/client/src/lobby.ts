import type { Room } from 'colyseus.js';
import { pawnSvg } from './art.js';
import { net, type RoomListing } from './net.js';
import { app } from './state.js';
import { enter, inTable, leave } from './table.js';
import { $, ask, esc, toast } from './ui.js';
import { bridge } from './launcher-bridge.js';

let lobby: Room | null = null;
let rooms: RoomListing[] = [];
let retry = 0;
let qPlayers = 4;
let qFill: 'bots' | 'family' = 'bots';

export async function connectLobby() {
  if (lobby) return;
  try {
    lobby = await net.joinLobby();
    retry = 0;
    $('#lobbyState').textContent = '';
  } catch (e: any) {
    $('#lobbyState').textContent = `Can't reach the game server (${e.message ?? e}). Trying again…`;
    setTimeout(connectLobby, Math.min(30000, 2000 * 2 ** retry++));
    return;
  }
  lobby.onMessage('rooms', (rs: RoomListing[]) => { rooms = rs; renderRooms(); });
  lobby.onMessage('+', ([id, r]: [string, RoomListing]) => { const i = rooms.findIndex(x => x.roomId === id); if (i >= 0) rooms[i] = r; else rooms.push(r); renderRooms(); });
  lobby.onMessage('-', (id: string) => { rooms = rooms.filter(r => r.roomId !== id); renderRooms(); });
  lobby.onMessage('chat', () => {});
  lobby.onMessage('chatHistory', () => {});
  lobby.onMessage('online', (ps: { id: string; name: string }[]) => { $('#online').textContent = `${ps.length} family online`; $('#online').title = ps.map(p => p.name).join(', '); });
  lobby.onMessage('me', () => {});
  // Opened from a friend's invite: go straight to their table.
  const invitedTo = bridge.takeJoin();
  if (invitedTo) void joinRoom(() => net.joinTable(invitedTo, app.settings.game.pal));
  lobby.onLeave(() => { lobby = null; $('#lobbyState').textContent = 'Lost the lobby. Reconnecting…'; setTimeout(connectLobby, 2000); });
}

function renderRooms() {
  const open = rooms.filter(r => r.metadata?.status === 'waiting' && !r.metadata?.quick);
  const live = rooms.filter(r => r.metadata?.status === 'playing');
  $('#openTables').innerHTML = open.length ? open.map(r => {
    const m = r.metadata, people = m.seated.filter((s: any) => !s.bot).length, host = m.seated[0];
    return `<div class="tbl">${pawnSvg(host?.pal ?? 0, 26)}<span><b>${esc(m.name)}</b><small>${m.seated.length} of ${m.players} seats · ${esc(m.summary?.[1] ?? '')}</small></span><button class="pri" data-join="${r.roomId}" ${people >= m.players ? 'disabled' : ''}>Join</button></div>`;
  }).join('') : '<p class="note">No open tables right now. Press Play now, or create one.</p>';
  $('#liveTables').innerHTML = live.length ? live.map(r => {
    const m = r.metadata;
    return `<div class="tbl"><span class="live" aria-hidden="true"></span><span><b>${m.seated.map((s: any) => esc(s.name)).join(', ')}</b><small>Round ${m.round}</small></span><button data-watch="${r.roomId}">Watch</button></div>`;
  }).join('') : '<p class="note">Nobody is playing right now.</p>';
}

function renderQuick() {
  $('#qPlayers').innerHTML = [2, 3, 4].map(n => `<button data-n="${n}" class="${n === qPlayers ? 'on' : ''}">${n}</button>`).join('');
  $('#qFill').innerHTML = ([['bots', 'Bot buddies', 'Start right away'], ['family', 'Wait for family', 'They join from the lobby']] as const)
    .map(([k, a, b]) => `<button data-fill="${k}" class="${k === qFill ? 'on' : ''}"><b>${a}</b><small>${b}</small></button>`).join('');
  $('#qPals').innerHTML = `${pawnSvg(app.settings.game.pal, 30)}`;
}

export async function joinRoom(p: () => Promise<Room>, startNow = false) {
  if (inTable()) {
    const ok = await ask('Leave your current game?', '<p>You are already at a table. Going to another one leaves it.</p><div class="row"><button class="pri" data-v="go">Leave and go</button><button data-v="x">Stay</button></div>');
    if (ok !== 'go') return;
    await leave(false);
  }
  try {
    const r = await p();
    await enter(r);
    if (startNow) setTimeout(() => r.send('start'), 300);
  } catch (e: any) { toast(e.message ?? 'Could not join that table'); }
}

export function initLobby() {
  renderQuick();
  $('#qPlayers').addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-n]'); if (b) { qPlayers = Number(b.dataset.n); renderQuick(); } });
  $('#qFill').addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-fill]'); if (b) { qFill = b.dataset.fill as any; renderQuick(); } });
  $('#playNow').addEventListener('click', () => {
    const name = `${app.me?.name ?? 'Family'}'s game`;
    void joinRoom(() => net.createTable({ name, players: qPlayers, ...(app.settings.game.savedRules as object ?? {}) }, app.settings.game.pal, qFill === 'bots'), qFill === 'bots');
  });
  document.body.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-join],[data-watch]');
    if (!b) return;
    if (b.dataset.join) void joinRoom(() => net.joinTable(b.dataset.join!, app.settings.game.pal));
    if (b.dataset.watch) void joinRoom(() => net.joinTable(b.dataset.watch!, app.settings.game.pal, true));
  });
  addEventListener('pal-changed', renderQuick);
}
