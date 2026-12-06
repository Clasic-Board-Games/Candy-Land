# Sugar Trail

A candy-trail race for little kids and their families. Draw a card, hop your gumdrop pal to the next space of that
colour, ride the Rainbow Slide, dodge the Sticky Taffy and be the first to reach the Frosting Castle. Two to four
players, with bot buddies for empty seats. 3D board with hop, fly and slide animations, and every card can be read
aloud. Works on phones, tablets and computers.

Everything here is original: the name, the pals, the places, the art and the rules text. Colour-card racing is a classic
game mechanic; no other game's name, characters, artwork or wording is used.

## Rules

Matched one for one to the classic colour-card race (2021 deck):

* 44 cards: 21 singles (red 3, purple 3, yellow 4, blue 3, orange 4, green 4), 18 doubles (3 of each colour) and
  5 picture cards (Cookie Cottage, Peppermint Pines, Gumdrop Hills, Cocoa Falls, Cotton Cloud Peak).
* Full trail: 134 spaces, picture spaces at 9, 20, 42, 69 and 92. Short trail: 64 spaces for toddlers.
* One colour: hop to the next space of that colour. Two colours: the second one. Picture card: go straight to that
  place, even backwards (a table switch turns going back off).
* Stop exactly on the start of the Rainbow Slide (5 → 59) or the Marshmallow Bridge (34 → 47) and ride it.
* Sticky Taffy (spaces 48 and 86): miss your next turn.
* The last space is a rainbow, so any card that would pass it reaches it and wins.
* The youngest player goes first (or random). Every colour also has its own shape for colour-blind players.

There are no bot levels and no ranked ladder: the game is pure luck. Players earn **sprinkle stars** instead
(1 for finishing a game, +2 for winning, +1 per shortcut). Results go to the launcher with `ranked: false`.

## What's in the repo

The layout follows Skyline Syndicate and Iron Horizon, so all three deploy and talk to the launcher the same way.

| Package | What it is |
| --- | --- |
| `packages/rules` | The whole game as one pure TypeScript module: deck, both trails, moves, shortcuts, taffy, standings and stars. |
| `packages/server` | The game server (Node.js + [Colyseus](https://colyseus.io) 0.16): lobby with live table list, tables with bot buddies, pal picking, reconnects, spectators, rematch. Sends signed match results to the launcher. Bots wait for each move's animation before playing. |
| `packages/client` | The web client (Vite + plain TypeScript, CSS 3D board): lobby with quick play, create-table screen, the 3D trail with a follow camera and whole-trail view, card flips, read aloud, auto-draw, win screen and sprinkle stars. Installs as a web app. |
| `packages/launcher-mock` | A stand-in for the Game Launcher, for local play. |
| `docs/launcher-sync.md` | The contract between this game and the Game Launcher. |
| `deploy/` | One Dockerfile for game server plus client. |

## Run it locally

You need Node.js 20 or newer.

```bash
npm install
npm run dev
```

This starts the dev launcher on :4000, the game server on :2567 and the client on http://localhost:5173. Type a name,
then press Play now. Open a private window with another name to play against yourself.

## Test

```bash
npm run build
npm test
```

The rules tests check the deck, both trails, every card type, going back on and off, shortcuts, taffy, full games
for 2 to 4 players and that no card is ever lost across reshuffles. The server test plays a game with two people and
two bots and checks the signed result reaches the launcher.

## Deploy behind the Game Launcher

Sugar Trail runs as its own container behind the launcher's proxy at `/play/sugar-trail/`.

```bash
docker build -f deploy/Dockerfile --build-arg VITE_BASE=/play/sugar-trail/ -t sugar-trail .
```

The container serves the client and the WebSocket on port 2567 and keeps undelivered results in `/data`. Set
`LAUNCHER_JWKS_URL` (or `LAUNCHER_JWT_SECRET`), `LAUNCHER_API_URL` and `LAUNCHER_RESULT_SECRET`. See
`docs/launcher-sync.md`.
