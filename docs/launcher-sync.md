# Launcher sync contract

What the Game Launcher (https://github.com/Clasic-Board-Games/Game-Launcher) provides for Sugar Trail, and what the
game sends back. It is the same contract as Skyline Syndicate and Iron Horizon; only the game id, settings and stats
differ. `packages/launcher-mock` implements every endpoint below.

## Decisions

| Question | Decision |
| --- | --- |
| Where player data lives | The launcher owns it. The game keeps only live tables and undelivered results. |
| Ranking | **None.** Sugar Trail is pure luck, so every result has `ranked: false` and `ladder: null`. The launcher shows **sprinkle stars** (stat `sprinkleStars`) instead of a rating. |
| Profile settings | Saved in the launcher under the game id `sugar-trail`. |

## 1. Player tokens (launcher → game)

The launcher opens the game at `/play/sugar-trail/#lt=<JWT>`. Claims: `sub` (stable player id), `name`, `aud`
(`sugar-trail`, or `LAUNCHER_AUDIENCE`), optional `iss`, `exp`. RS256/ES256 via `LAUNCHER_JWKS_URL`, or HS256 via
`LAUNCHER_JWT_SECRET`. About 5 minutes before expiry the client calls
`POST {LAUNCHER_API}/v1/games/sugar-trail/token` with the current token and gets `{ "token": "<new JWT>" }`.

## 2. Settings and stats (game client → launcher)

```
GET  /v1/me/settings?game=sugar-trail   → { shared: {...}, game: {...} }
PUT  /v1/me/settings?game=sugar-trail   body { game: {...} }   (merge)
GET  /v1/me/stats?game=sugar-trail      → { casual: { wins, losses }, recent: [...] , ... }
```

Game settings keys: `pal` (0–3: Berry, Minty, Cocoa, Vanilla), `autoDraw` (boolean), `readAloud` (boolean, default
true), `sounds` (boolean), `savedRules` (the last table rules used).

## 3. Match results (game server → launcher)

```
POST {LAUNCHER_API}/v1/matches
Idempotency-Key: <matchId>
X-Game-Id: sugar-trail
X-Game-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>
```

```json
{
  "schema": 1, "matchId": "…", "game": "sugar-trail", "ranked": false, "ladder": null,
  "tableName": "Saturday sweets", "rules": { "trail": "full", "taffy": true, "goBack": true, "shortcuts": true, "first": "pick" },
  "startedAt": "…", "endedAt": "…", "endReason": "Mia reached the Frosting Castle", "rounds": 31, "seed": 1234,
  "seats": [
    { "seat": 0, "playerId": "p_mia", "displayName": "Mia", "bot": false, "botLevel": null, "place": 1,
      "finalCash": 134, "timedOutTurns": 0, "leftEarly": false,
      "stats": { "sprinkleStars": 4, "finalSpace": 134, "cardsDrawn": 31, "shortcutsTaken": 1, "taffyStuck": 0,
                 "picturesDrawn": 2, "slidBack": 1, "won": 1 } }
  ]
}
```

* `place` 1 is the winner; everyone else is ordered by how far along the trail they got (ties share a place).
* `finalCash` is the final space. Bot seats have `playerId: null`.
* `sprinkleStars` = 1 for finishing + 2 for winning + 1 per shortcut ridden.

Signature check, idempotency and retries (5 s back-off up to 1 hour, kept for 7 days, other `4xx` to `data/failed/`)
work exactly as in the Iron Horizon contract. Reports go to `POST /v1/reports`, signed the same way.

## Game server settings

| Env var | Meaning |
| --- | --- |
| `LAUNCHER_API_URL` | Launcher API base |
| `LAUNCHER_JWKS_URL` or `LAUNCHER_JWT_SECRET` | How to verify player tokens |
| `LAUNCHER_AUDIENCE`, `LAUNCHER_ISSUER` | Expected `aud` / `iss` |
| `LAUNCHER_RESULT_SECRET` | HMAC secret for results and reports |
| `GAME_ID` | Defaults to `sugar-trail` |
| `BOT_DELAY_MS` | Extra pause before a bot draws (default 700) |
| `WAIT_FOR_ANIMATION` | `0` makes bots skip waiting for move animations (tests) |

## Who's at the table (friends' invites and avatars)

`packages/client/src/launcher-bridge.ts` (the same file in every game) talks to the launcher page
this game is framed in, over `postMessage`. The waiting room tells the launcher which table you sit at,
shows every seated player with their launcher avatar, lists friends invited to the table (Invited, On the
way, Can't make it) and has an **Invite friends** button that opens the launcher's Friends drawer. A friend
who accepts opens the game with `#join=<table id>` and lands straight at your table. Protocol: "Who's at
the table" in the launcher's docs/LAUNCHER_SYNC.md. No server changes; outside the launcher nothing changes.
