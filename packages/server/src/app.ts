import { Server, matchMaker } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { DEFAULT_RULES, TRAILS, rulesSummary } from '@sugar/rules';
import cors from 'cors';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { bearer, verifyPlayerToken } from './auth.js';
import { config } from './config.js';
import { outbox } from './outbox.js';
import { SugarLobby } from './rooms/SugarLobby.js';
import { TableRoom } from './rooms/TableRoom.js';
import { voiceEnabled, voiceToken } from './voice.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', true);
  app.use(cors({ origin: config.clientOrigins.length ? config.clientOrigins : true }));
  app.use(express.json({ limit: '32kb' }));

  app.get('/health', async (_req, res) => {
    res.json({ ok: true, rooms: (await matchMaker.query({})).length, outboxPending: await outbox.pending().catch(() => null), voice: voiceEnabled() });
  });

  app.get('/api/rules', (_req, res) => {
    res.json({ defaults: DEFAULT_RULES, summary: rulesSummary(DEFAULT_RULES), trails: Object.values(TRAILS).map(t => ({ id: t.id, name: t.name, finish: t.finish })) });
  });

  /** LiveKit token for lobby or table voice. Body: { room: "lobby" | "table:<roomId>" }. */
  app.post('/api/voice-token', async (req, res) => {
    try {
      const player = await verifyPlayerToken(bearer(req.header('authorization')));
      res.json(await voiceToken(player, String(req.body?.room ?? '')));
    } catch (err: any) {
      res.status(err.status ?? 401).json({ error: err.message });
    }
  });

  if (config.clientDir) {
    // Same container serves the built client. index.html is never cached so new builds show up right away.
    app.use(express.static(config.clientDir, { index: false, maxAge: '7d', setHeaders: (res, file) => { if (/(index\.html|sw\.js|manifest\.webmanifest)$/.test(file)) res.setHeader('cache-control', 'no-cache'); } }));
    app.get('/', (_req, res) => { res.setHeader('cache-control', 'no-cache'); res.sendFile(path.join(config.clientDir, 'index.html')); });
  }

  const server = http.createServer(app);
  const gameServer = new Server({ transport: new WebSocketTransport({ server, pingInterval: 5000, pingMaxRetries: 4 }) });
  gameServer.define('lobby', SugarLobby);
  gameServer.define('table', TableRoom).enableRealtimeListing();
  return { app, server, gameServer };
}
