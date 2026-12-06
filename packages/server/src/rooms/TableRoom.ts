import { Room, updateLobby, type Client, type AuthContext } from '@colyseus/core';
import {
  PALS, apply, botAction, canAct, createGame, moveMillis, rulesSummary, sanitizeTable, viewFor,
  type Action, type GameState, type TableSettings,
} from '@sugar/rules';
import { randomUUID } from 'node:crypto';
import { verifyPlayerToken, type Player } from '../auth.js';
import { config } from '../config.js';
import { outbox, type DeliveryReply } from '../outbox.js';
import { seatRegistry } from '../registry.js';
import { buildResult } from '../results.js';

const BOT_NAMES = ['Sprinkles', 'Jellybean', 'Taffy', 'Bonbon', 'Toffee', 'Fudge', 'Caramel', 'Licorella'];
const MAX_SPECTATORS = 30;
const RECONNECT_SECONDS = 90;

interface Seat {
  id: string;
  name: string;
  bot: boolean;
  /** Chosen gumdrop pal (0..3). */
  pal: number;
  sessionId: string | null;
  connected: boolean;
  /** A bot is playing for this person (they left or were kicked). */
  autopilot: boolean;
  left: boolean;
}

interface ChatLine { at: number; id: string; name: string; text: string; spectator?: boolean; sys?: boolean }

export interface TableMeta {
  name: string;
  status: 'waiting' | 'playing' | 'over';
  players: number;
  seated: { name: string; bot: boolean }[];
  host: string;
  summary: string[];
  round: number;
  quick: boolean;
}

export interface CreateOptions { settings?: Partial<TableSettings>; quick?: boolean; pal?: number }

export class TableRoom extends Room {
  settings!: TableSettings;
  seats: Seat[] = [];
  hostId = '';
  status: TableMeta['status'] = 'waiting';
  game: GameState | null = null;
  matchId = '';
  chat: ChatLine[] = [];
  spectators = new Map<string, Player>();
  kicked = new Set<string>();
  deadline = 0;
  private lastMeta = '';
  quick = false;
  /** Seat that goes first when the rules say "pick" (the youngest player). */
  firstSeat = 0;
  private turnTimer: { clear(): void } | null = null;
  private lastChat = new Map<string, number>();
  private onDelivered = (r: DeliveryReply) => { if (r.matchId === this.matchId) this.broadcast('ratings', r); };

  onCreate(options: CreateOptions) {
    this.settings = sanitizeTable(options.settings ?? {});
    this.quick = !!options.quick;
    this.maxClients = this.settings.players + MAX_SPECTATORS;
    this.autoDispose = true;
    outbox.on('delivered', this.onDelivered);

    this.onMessage('start', client => this.hostOnly(client, () => this.start()));
    this.onMessage('addBot', client => this.hostOnly(client, () => this.addBot()));
    this.onMessage('first', (client, m: { seat: number }) => this.hostOnly(client, () => this.setFirst(m?.seat)));
    this.onMessage('pal', (client, m: { pal: number }) => this.pickPal(client, m?.pal));
    this.onMessage('removeSeat', (client, m: { seat: number }) => this.hostOnly(client, () => this.removeSeat(m?.seat)));
    this.onMessage('kick', (client, m: { playerId: string }) => this.hostOnly(client, () => this.kick(m?.playerId)));
    this.onMessage('rematch', client => this.hostOnly(client, () => this.rematch()));
    this.onMessage('act', (client, a: Action) => this.act(client, a));
    this.onMessage('chat', (client, m: { text: string }) => this.say(client, m?.text));
    this.onMessage('report', (client, m: { playerId: string; reason?: string }) => this.report(client, m));
    this.onMessage('ping', client => client.send('pong', Date.now()));

    void this.publishMeta();
  }

  async onAuth(_client: Client, _options: any, context: AuthContext): Promise<Player> {
    const player = await verifyPlayerToken(context.token);
    if (this.kicked.has(player.id)) throw new Error('The host removed you from this table');
    return player;
  }

  onJoin(client: Client, options: { spectate?: boolean; pal?: number }, player: Player) {
    const existing = this.seats.find(s => s.id === player.id && !s.bot);
    if (existing && (!existing.left || this.status !== 'over')) {
      // Same person rejoining (new tab, or after a drop): take the seat back from autopilot.
      existing.sessionId = client.sessionId;
      existing.connected = true;
      existing.autopilot = false;
      existing.left = false;
      this.system(`${existing.name} is back at the table.`);
    } else if (options?.spectate || this.status !== 'waiting') {
      if (this.spectators.size >= MAX_SPECTATORS) throw new Error('Too many spectators');
      this.spectators.set(client.sessionId, player);
    } else {
      if (this.seats.filter(s => !s.bot).length >= this.settings.players) throw new Error('This table is full');
      if (this.seats.length >= this.settings.players) this.seats.splice(this.seats.findIndex(s => s.bot), 1);
      this.seats.push({ id: player.id, name: this.uniqueName(player.name), bot: false, pal: this.freePal(options?.pal), sessionId: client.sessionId, connected: true, autopilot: false, left: false });
      if (!this.hostId) this.hostId = player.id;
      this.system(`${player.name} sat down.`);
    }
    client.send('chatHistory', this.chat.slice(-100));
    this.changed();
  }

  async onLeave(client: Client, consented: boolean) {
    if (this.spectators.delete(client.sessionId)) return this.changed();
    const seat = this.seats.find(s => s.sessionId === client.sessionId);
    if (!seat) return;
    seat.connected = false;
    if (this.status === 'waiting') {
      this.seats.splice(this.seats.indexOf(seat), 1);
      this.system(`${seat.name} left.`);
      if (seat.id === this.hostId) this.hostId = this.seats.find(s => !s.bot)?.id ?? '';
      return this.changed();
    }
    if (this.status === 'playing' && !consented) {
      this.system(`${seat.name} lost connection. Holding the seat for ${RECONNECT_SECONDS} seconds.`);
      this.changed();
      try {
        const back = await this.allowReconnection(client, RECONNECT_SECONDS);
        seat.sessionId = back.sessionId;
        seat.connected = true;
        this.system(`${seat.name} reconnected.`);
        return this.changed();
      } catch { /* timed out */ }
    }
    if (this.status === 'playing') {
      seat.autopilot = true;
      seat.left = true;
      this.system(`${seat.name} left. A bot buddy finishes the game for them.`);
    }
    if (seat.id === this.hostId) this.hostId = this.seats.find(s => !s.bot && s.connected)?.id ?? this.hostId;
    this.changed();
  }

  onDispose() {
    outbox.off('delivered', this.onDelivered);
    seatRegistry.remove(this.roomId);
    this.turnTimer?.clear();
  }

  /* ---------------------------------------------------------------- host actions */

  private hostOnly(client: Client, fn: () => void) {
    const seat = this.seats.find(s => s.sessionId === client.sessionId);
    if (!seat || seat.id !== this.hostId) return client.send('error', 'Only the host can do that');
    fn();
  }

  private uniqueName(name: string) {
    let n = name, k = 2;
    while (this.seats.some(s => s.name === n)) n = `${name} ${k++}`;
    return n;
  }

  /** The requested pal if nobody has it, else the first free one. */
  private freePal(want?: number, except?: Seat) {
    const taken = new Set(this.seats.filter(s => s !== except).map(s => s.pal));
    if (Number.isInteger(want) && want! >= 0 && want! < 4 && !taken.has(want!)) return want!;
    return [0, 1, 2, 3].find(k => !taken.has(k)) ?? 0;
  }

  private pickPal(client: Client, pal: number) {
    const seat = this.seats.find(s => s.sessionId === client.sessionId);
    if (!seat || this.status !== 'waiting') return;
    const want = Number(pal);
    const holder = this.seats.find(s => s !== seat && s.pal === want);
    if (holder && !holder.bot) return client.send('error', `${holder.name} already has ${PALS[want]}`);
    if (holder) holder.pal = this.freePal(seat.pal, holder); // a bot happily swaps
    seat.pal = this.freePal(want, seat);
    this.changed();
  }

  private setFirst(seat: number) {
    if (this.status !== 'waiting' || !this.seats[seat]) return;
    this.firstSeat = seat;
    this.changed();
  }

  private addBot() {
    if (this.status !== 'waiting' || this.seats.length >= this.settings.players) return;
    const used = new Set(this.seats.map(s => s.name));
    const base = BOT_NAMES.find(n => !used.has(n)) ?? 'Bot buddy';
    this.seats.push({ id: `bot-${randomUUID().slice(0, 8)}`, name: this.uniqueName(base), bot: true, pal: this.freePal(), sessionId: null, connected: true, autopilot: false, left: false });
    this.changed();
  }

  private removeSeat(i: number) {
    const s = this.seats[i];
    if (this.status !== 'waiting' || !s || !s.bot) return;
    this.seats.splice(i, 1);
    this.changed();
  }

  private kick(playerId: string) {
    const seat = this.seats.find(s => s.id === playerId && !s.bot);
    if (!seat || seat.id === this.hostId) return;
    this.kicked.add(playerId);
    const client = this.clients.find(c => c.sessionId === seat.sessionId);
    if (this.status === 'waiting') this.seats.splice(this.seats.indexOf(seat), 1);
    else { seat.autopilot = true; seat.left = true; seat.sessionId = null; seat.connected = false; }
    this.system(`The host removed ${seat.name}${this.status === 'playing' ? '. A bot buddy takes over their seat' : ''}.`);
    client?.leave(4001, 'The host removed you from this table');
    this.changed();
  }

  private start() {
    if (this.status !== 'waiting') return;
    while (this.seats.length < this.settings.players) this.addBot();
    this.matchId = randomUUID();
    this.game = createGame({
      rules: this.settings, first: Math.min(this.firstSeat, this.seats.length - 1),
      players: this.seats.map(s => ({ id: s.id, name: s.name, bot: s.bot, pal: s.pal })),
    });
    this.status = 'playing';
    seatRegistry.set(this.roomId, this.seats.filter(s => !s.bot).map(s => s.id));
    this.system(`Off we go! ${rulesSummary(this.settings).slice(0, 2).join(' ')}`);
    this.changed();
  }

  private rematch() {
    if (this.status !== 'over') return;
    this.seats = this.seats.filter(s => s.bot || (s.connected && !s.left));
    if (this.firstSeat >= this.seats.length) this.firstSeat = 0;
    this.seats.forEach(s => { s.autopilot = false; });
    this.game = null;
    this.status = 'waiting';
    this.system('The host set up a rematch.');
    this.changed();
  }

  /* ---------------------------------------------------------------- play */

  private seatOf(client: Client) {
    const i = this.seats.findIndex(s => s.sessionId === client.sessionId);
    return i;
  }

  private act(client: Client, a: Action) {
    if (!this.game || this.status !== 'playing') return client.send('error', 'The game has not started');
    const seat = this.seatOf(client);
    if (seat < 0) return client.send('error', 'Spectators cannot move');
    if (!canAct(this.game, seat)) return client.send('error', 'It is not your turn');
    const r = apply(this.game, seat, a, Date.now());
    if (!r.ok) return client.send('error', r.error);
    this.changed();
  }

  private botMove() {
    if (!this.game || this.status !== 'playing') return;
    const i = this.autoSeat();
    if (i < 0) return;
    const a = botAction(this.game, i);
    if (a) apply(this.game, i, a, Date.now());
    this.changed();
  }

  /** A bot or autopilot seat that may move now (several can during the setup choices), or -1. */
  private autoSeat() {
    const g = this.game!;
    return this.seats.findIndex((s, i) => (s.bot || s.autopilot) && canAct(g, i));
  }

  /** Called after every change: schedule the next bot move, finish the game, push views. */
  private changed() {
    this.turnTimer?.clear();
    this.turnTimer = null;
    this.deadline = 0;
    const g = this.game;
    if (g && this.status === 'playing') {
      if (g.phase.k === 'over') this.finish();
      else {
        const i = this.autoSeat();
        // No turn timers: a person takes as long as they like. Bots and autopilot seats move on their own.
        if (i >= 0) {
          // Let everyone watch the last move's card flip and hops before the bot draws.
          const wait = (config.waitForAnimation ? moveMillis(g.last) : 0) + config.botDelayMs * (this.seats[i].bot ? 1 + Math.random() * 0.5 : 0.5);
          this.turnTimer = this.clock.setTimeout(() => this.botMove(), wait);
        }
      }
    }
    this.pushViews();
    void this.publishMeta();
  }

  private finish() {
    this.status = 'over';
    const result = buildResult({ matchId: this.matchId, game: config.gameId, tableName: this.settings.name, state: this.game!, seats: this.seats });
    void outbox.enqueue(result).catch(err => console.error('[outbox] enqueue failed', err));
    this.broadcast('result', result);
    seatRegistry.remove(this.roomId);
  }

  private tableInfo() {
    return {
      roomId: this.roomId, matchId: this.matchId, status: this.status, hostId: this.hostId, settings: this.settings,
      summary: rulesSummary(this.settings), firstSeat: this.firstSeat, spectators: this.spectators.size, quick: this.quick,
      seats: this.seats.map(s => ({ id: s.id, name: s.name, bot: s.bot, pal: s.pal, connected: s.connected, autopilot: s.autopilot, host: s.id === this.hostId })),
    };
  }

  private pushViews() {
    const info = this.tableInfo();
    for (const c of this.clients) {
      const seat = this.seatOf(c);
      c.send('table', { ...info, you: seat >= 0 ? seat : null, spectator: seat < 0, view: this.game ? viewFor(this.game, seat >= 0 ? seat : null) : null });
    }
  }

  private async publishMeta() {
    const meta: TableMeta = {
      name: this.settings.name, status: this.status,
      players: this.settings.players, seated: this.seats.map(s => ({ name: s.name, bot: s.bot, pal: s.pal })),
      host: this.seats.find(s => s.id === this.hostId)?.name ?? '', summary: rulesSummary(this.settings), round: this.game?.round ?? 0,
      quick: this.quick,
    };
    const key = JSON.stringify(meta);
    if (key === this.lastMeta) return;
    this.lastMeta = key;
    await this.setMetadata(meta);
    updateLobby(this); // setMetadata alone does not refresh the lobby list
  }

  /* ---------------------------------------------------------------- chat and safety */

  private system(text: string) {
    const line: ChatLine = { at: Date.now(), id: '', name: '', text, sys: true };
    this.chat.push(line);
    if (this.chat.length > 300) this.chat.shift();
    this.broadcast('chat', line);
  }

  private say(client: Client, raw: unknown) {
    const text = String(raw ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 300);
    if (!text) return;
    const now = Date.now();
    if (now - (this.lastChat.get(client.sessionId) ?? 0) < 700) return client.send('error', 'Slow down a little');
    this.lastChat.set(client.sessionId, now);
    const seat = this.seats.find(s => s.sessionId === client.sessionId);
    const spec = this.spectators.get(client.sessionId);
    const who = seat ? { id: seat.id, name: seat.name } : spec ? { id: spec.id, name: spec.name } : null;
    if (!who) return;
    const line: ChatLine = { at: now, id: who.id, name: who.name, text, spectator: !seat || undefined };
    this.chat.push(line);
    if (this.chat.length > 300) this.chat.shift();
    this.broadcast('chat', line);
  }

  private report(client: Client, m: { playerId: string; reason?: string }) {
    const from = this.seats.find(s => s.sessionId === client.sessionId) ?? this.spectators.get(client.sessionId);
    if (!from || !m?.playerId) return;
    const entry = { at: new Date().toISOString(), room: this.roomId, matchId: this.matchId, from: from.id, about: m.playerId, reason: String(m.reason ?? '').slice(0, 500), recentChat: this.chat.filter(c => c.id === m.playerId).slice(-20) };
    console.warn('[report]', JSON.stringify(entry));
    void reportToLauncher(entry);
    client.send('notice', 'Thanks. The report was sent to the family admins.');
  }
}

async function reportToLauncher(entry: object) {
  const { apiUrl, resultSecret } = config.launcher;
  const fs = await import('node:fs/promises');
  await fs.mkdir(config.dataDir, { recursive: true });
  await fs.appendFile(`${config.dataDir}/reports.jsonl`, JSON.stringify(entry) + '\n');
  if (!apiUrl || !resultSecret) return;
  const { signBody } = await import('../outbox.js');
  const body = JSON.stringify(entry);
  await fetch(`${apiUrl.replace(/\/$/, '')}/v1/reports`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-game-id': config.gameId, 'x-game-signature': signBody(body, resultSecret) }, body }).catch(() => {});
}
