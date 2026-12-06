import { Client, type Room } from 'colyseus.js';
import type { GameView, TableSettings } from '@sugar/rules';
import { getToken } from './auth.js';
import { SERVER_WS } from './config.js';

export const client = new Client(SERVER_WS);
const authed = () => { client.auth.token = getToken(); return client; };

export interface SeatInfo { id: string; name: string; bot: boolean; pal: number; connected: boolean; autopilot: boolean; host: boolean }
export interface TableInfo {
  roomId: string; matchId: string; status: 'waiting' | 'playing' | 'over'; hostId: string; settings: TableSettings;
  summary: string[]; firstSeat: number; spectators: number; quick: boolean; seats: SeatInfo[];
  you: number | null; spectator: boolean; view: GameView | null;
}
export interface RoomListing { roomId: string; name: string; clients: number; maxClients: number; metadata: any }

const RKEY = 'st-reconnect';
export const remember = (room: Room) => sessionStorage.setItem(RKEY, room.reconnectionToken);
export const forget = () => sessionStorage.removeItem(RKEY);

export const net = {
  joinLobby: () => authed().joinOrCreate('lobby'),
  createTable: (settings: Partial<TableSettings>, pal: number, quick = false) => authed().create('table', { settings, pal, quick }),
  joinTable: (roomId: string, pal: number, spectate = false) => authed().joinById(roomId, { spectate, pal }),
  async resume(): Promise<Room | null> {
    const t = sessionStorage.getItem(RKEY);
    if (!t) return null;
    try { return await authed().reconnect(t); } catch { forget(); return null; }
  },
};
