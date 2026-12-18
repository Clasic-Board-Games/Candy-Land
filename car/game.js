// Built by car/build.mjs from car/src (npm run build:car). Do not edit.
"use strict";
(() => {
  // packages/rules/src/trail.ts
  var COLORS = ["red", "purple", "yellow", "blue", "orange", "green"];
  var COLOR_NAMES = { red: "Red", purple: "Purple", yellow: "Yellow", blue: "Blue", orange: "Orange", green: "Green" };
  var PLACES = ["cottage", "pines", "hills", "falls", "cloud"];
  var PLACE_NAMES = {
    cottage: "Cookie Cottage",
    pines: "Peppermint Pines",
    hills: "Gumdrop Hills",
    falls: "Cocoa Falls",
    cloud: "Cotton Cloud Peak"
  };
  var SINGLES = { red: 3, purple: 3, yellow: 4, blue: 3, orange: 4, green: 4 };
  var DOUBLES_PER_COLOR = 3;
  function fullDeck() {
    const d = [];
    for (const c of COLORS) {
      for (let i = 0; i < SINGLES[c]; i++) d.push({ t: "single", c });
      for (let i = 0; i < DOUBLES_PER_COLOR; i++) d.push({ t: "double", c });
    }
    for (const p of PLACES) d.push({ t: "pic", p });
    return d;
  }
  function build(id, name, finish, places, taffy, shortcuts) {
    const at2 = new Map(Object.entries(places).map(([p, i]) => [i, p]));
    const spaces = [];
    let ci = 0;
    for (let i = 0; i <= finish; i++) {
      if (i === 0) spaces.push({ k: "start" });
      else if (i === finish) spaces.push({ k: "finish" });
      else if (at2.has(i)) spaces.push({ k: "place", p: at2.get(i) });
      else spaces.push({ k: "color", c: COLORS[ci++ % COLORS.length], taffy: taffy.includes(i) });
    }
    return { id, name, finish, spaces, places, taffy, shortcuts };
  }
  var TRAILS = {
    full: build(
      "full",
      "Full trail",
      134,
      { cottage: 9, pines: 20, hills: 42, falls: 69, cloud: 92 },
      [48, 86],
      [{ from: 5, to: 59, name: "Rainbow Slide" }, { from: 34, to: 47, name: "Marshmallow Bridge" }]
    ),
    short: build(
      "short",
      "Short trail",
      64,
      { cottage: 5, pines: 12, hills: 24, falls: 37, cloud: 50 },
      [28, 44],
      [{ from: 3, to: 21, name: "Rainbow Slide" }, { from: 16, to: 27, name: "Marshmallow Bridge" }]
    )
  };
  function colorTarget(trail, from, c, times) {
    let at2 = from;
    for (let k = 0; k < times; k++) {
      let next = trail.finish;
      for (let i = at2 + 1; i < trail.finish; i++) {
        const s = trail.spaces[i];
        if (s.k === "color" && s.c === c) {
          next = i;
          break;
        }
      }
      at2 = next;
      if (at2 === trail.finish) break;
    }
    return at2;
  }
  function cardName(card) {
    if (card.t === "pic") return PLACE_NAMES[card.p];
    const n = COLOR_NAMES[card.c];
    return card.t === "double" ? `Two ${n.toLowerCase()}s` : n;
  }

  // packages/rules/src/engine.ts
  function sanitizeRules(r = {}) {
    return {
      taffy: r.taffy !== false,
      goBack: r.goBack !== false,
      shortcuts: r.shortcuts !== false,
      trail: r.trail === "short" ? "short" : "full",
      first: r.first === "random" ? "random" : "pick"
    };
  }
  function rnd(s) {
    let t = s.rs = s.rs + 1831565813 | 0;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
  function shuffle(s, a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd(s) * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function createGame(o) {
    if (o.players.length < 2 || o.players.length > 4) throw new Error("Sugar Trail needs 2 to 4 players");
    const seed = o.seed ?? Math.floor(Math.random() * 2 ** 31);
    const used = /* @__PURE__ */ new Set();
    const players = o.players.map((p) => {
      let pal = Number.isInteger(p.pal) && p.pal >= 0 && p.pal < 4 && !used.has(p.pal) ? p.pal : -1;
      if (pal < 0) pal = [0, 1, 2, 3].find((k) => !used.has(k) && !o.players.some((q) => q !== p && q.pal === k)) ?? [0, 1, 2, 3].find((k) => !used.has(k));
      used.add(pal);
      return { id: p.id, name: p.name, bot: p.bot, pal, pos: 0, stuck: false, stats: { cards: 0, shortcuts: 0, taffy: 0, back: 0, pictures: 0 } };
    });
    const now = o.now ?? Date.now();
    const s = {
      v: 1,
      rules: sanitizeRules(o.rules),
      seed,
      rs: seed,
      players,
      deck: [],
      played: 0,
      turn: 0,
      round: 1,
      moves: 0,
      last: null,
      phase: { k: "play" },
      log: [],
      startedAt: now,
      endedAt: null,
      final: null
    };
    s.deck = shuffle(s, fullDeck());
    s.turn = s.rules.first === "random" ? Math.floor(rnd(s) * players.length) : Math.min(players.length - 1, Math.max(0, o.first ?? 0));
    log(s, s.turn, `${players[s.turn].name} goes first.`, now);
    return s;
  }
  function log(s, seat, text, at2 = Date.now()) {
    s.log.push({ at: at2, seat, text });
    if (s.log.length > 60) s.log.shift();
  }
  var trailOf = (s) => TRAILS[s.rules.trail];
  function apply(s, seat, a, now = Date.now()) {
    if (s.phase.k !== "play") return { ok: false, error: "The game is over" };
    if (s.turn !== seat) return { ok: false, error: "It is not your turn" };
    if (!a || a.t !== "draw") return { ok: false, error: "Unknown move" };
    const trail = trailOf(s);
    const p = s.players[seat];
    if (!s.deck.length) {
      s.deck = shuffle(s, fullDeck());
      s.played = 0;
      log(s, seat, "The deck ran out, so it was shuffled.", now);
    }
    const card = s.deck.pop();
    s.played++;
    s.moves++;
    p.stats.cards++;
    const from = p.pos;
    const steps = [];
    let stayed = false;
    if (card.t === "pic") {
      p.stats.pictures++;
      const to = trail.places[card.p];
      if (to < from && !s.rules.goBack) stayed = true;
      else if (to !== from) {
        if (to < from) p.stats.back++;
        steps.push({ to, how: "fly" });
        p.pos = to;
      }
    } else {
      const to = colorTarget(trail, from, card.c, card.t === "double" ? 2 : 1);
      for (let i = from + 1; i <= to; i++) steps.push({ to: i, how: "hop" });
      p.pos = to;
    }
    let shortcut = null;
    const sc = s.rules.shortcuts ? trail.shortcuts.find((x) => x.from === p.pos) : void 0;
    if (sc && p.pos !== trail.finish) {
      shortcut = sc.name;
      p.stats.shortcuts++;
      steps.push({ to: sc.to, how: "slide" });
      p.pos = sc.to;
    }
    const won = p.pos >= trail.finish;
    const space = trail.spaces[p.pos];
    const stuck = !won && s.rules.taffy && space.k === "color" && space.taffy;
    if (stuck) {
      p.stuck = true;
      p.stats.taffy++;
    }
    let text = `${p.name} drew ${cardName(card)}`;
    if (stayed) text += ` but stays put (no going back)`;
    else if (card.t === "pic") text += from > p.pos && !shortcut ? ` and went back to ${PLACE_NAMES[card.p]}` : ` and went to ${PLACE_NAMES[card.p]}`;
    else if (won) text += " and reached the Frosting Castle";
    else text += ` and moved to space ${steps.at(-1)?.to ?? from}`;
    if (shortcut) text += `, then rode the ${shortcut}`;
    if (stuck) text += ". Stuck in Sticky Taffy!";
    log(s, seat, text + (text.endsWith("!") ? "" : "."), now);
    const last = { n: s.moves, seat, card, from, steps, stayed, stuck, shortcut, won, skipped: [] };
    s.last = last;
    if (won) {
      s.phase = { k: "over", winner: seat, reason: `${p.name} reached the Frosting Castle` };
      s.endedAt = now;
      s.final = finalStandings(s);
      return { ok: true };
    }
    let next = (seat + 1) % s.players.length;
    for (let guard = 0; guard < s.players.length * 2; guard++) {
      if (next === 0) s.round++;
      const q = s.players[next];
      if (!q.stuck) break;
      q.stuck = false;
      last.skipped.push(next);
      log(s, next, `${q.name} is stuck in Sticky Taffy and misses this turn.`, now);
      next = (next + 1) % s.players.length;
    }
    s.turn = next;
    return { ok: true };
  }
  function finalStandings(s) {
    const winner = s.phase.k === "over" ? s.phase.winner : -1;
    const key = (i) => i === winner ? Infinity : s.players[i].pos;
    const order = s.players.map((_, i) => i).sort((a, b) => key(b) - key(a));
    return order.map((seat, k) => {
      let place = k + 1;
      for (let j = 0; j < k; j++) if (key(order[j]) === key(seat)) {
        place = j + 1;
        break;
      }
      const p = s.players[seat];
      return { seat, place, pos: p.pos, stars: sprinkleStars(p, seat === winner) };
    });
  }
  var sprinkleStars = (p, won) => 1 + (won ? 2 : 0) + p.stats.shortcuts;

  // car/src/kit.ts
  var sdk = () => window.BackseatGames;
  var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  var esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  var $ = (sel) => document.querySelector(sel);
  async function run(game2) {
    const m = await sdk().start();
    const ctx2 = {
      state: m.state ?? game2.create(m),
      seats: m.seats,
      options: m.options || {},
      busy: false,
      save: () => {
        void sdk().save(ctx2.state, game2.status(ctx2.state, ctx2.seats));
      },
      done: async () => {
        if (ctx2.busy) return;
        ctx2.busy = true;
        try {
          for (; ; ) {
            ctx2.save();
            const t = game2.turn(ctx2.state);
            if (t === null) {
              game2.render(ctx2.state, null);
              await sleep(900);
              await sdk().finish(game2.result(ctx2.state));
              return;
            }
            const seat = ctx2.seats[t];
            if (seat.bot) {
              game2.render(ctx2.state, null);
              await sleep(500);
              await game2.bot(ctx2.state, t, seat.level);
              continue;
            }
            game2.render(ctx2.state, null);
            if (!game2.noCover) await sdk().cover(t, game2.coverNote?.(ctx2.state, t));
            game2.render(ctx2.state, t);
            return;
          }
        } finally {
          ctx2.busy = false;
        }
      }
    };
    game2.ready?.(ctx2);
    await ctx2.done();
    return ctx2;
  }
  function seatsBar(seats, turn2, extra = () => "") {
    return `<div class="k-seats">${seats.map((s, i) => `<div class="k-seat ${turn2 === i ? "on" : ""}" style="--sc:${esc(s.color)}">
    <span class="k-dot">${s.bot ? "🤖" : esc(s.name.slice(0, 1).toUpperCase())}</span><span class="k-nm">${esc(s.name)}</span>${extra(i)}</div>`).join("")}</div>`;
  }

  // car/src/main.ts
  var HEX = { red: "#ff5a6e", purple: "#a77bff", yellow: "#ffd23f", blue: "#4cc2ff", orange: "#ff9f43", green: "#3ddc97" };
  var PLACE_ICON = { cottage: "🍪", pines: "🌲", hills: "🍬", falls: "🍫", cloud: "☁️" };
  var COLS = 15;
  var ctx;
  var shown = null;
  var at = /* @__PURE__ */ new Map();
  function cardHtml(c) {
    if (!c) return '<div class="st-card back">🍭</div>';
    if (c.t === "pic") return `<div class="st-card pic"><span>${PLACE_ICON[c.p]}</span><b>${esc(PLACE_NAMES[c.p])}</b></div>`;
    const dot = `<i style="background:${HEX[c.c]}"></i>`;
    return `<div class="st-card"><div class="dots">${dot}${c.t === "double" ? dot : ""}</div><b>${esc(cardName(c))}</b></div>`;
  }
  function board(s) {
    const trail = TRAILS[s.rules.trail];
    const n = trail.spaces.length;
    const rows = Math.ceil(n / COLS);
    const cells = [];
    trail.spaces.forEach((sp, i) => {
      const r = Math.floor(i / COLS);
      const c = r % 2 ? COLS - 1 - i % COLS : i % COLS;
      const pawns = s.players.map((_, k) => k).filter((k) => (at.get(k) ?? s.players[k].pos) === i).map((k) => `<span class="pawn ${s.turn === k ? "up" : ""}" style="background:${ctx.seats[k].color}"></span>`).join("");
      let cls = "sp";
      let inner = "";
      let style = `grid-row:${rows - r};grid-column:${c + 1};`;
      if (sp.k === "color") {
        style += `background:${HEX[sp.c]};`;
        if (sp.taffy) {
          cls += " taffy";
          inner = "🍯";
        }
      } else if (sp.k === "place") {
        cls += " place";
        inner = PLACE_ICON[sp.p];
      } else if (sp.k === "start") {
        cls += " start";
        inner = "GO";
      } else {
        cls += " finish";
        inner = "🏰";
      }
      const sc = s.rules.shortcuts && trail.shortcuts.find((x) => x.from === i);
      if (sc) cls += " shortcut";
      cells.push(`<div class="${cls}" style="${style}" title="${sc ? esc(sc.name) : ""}">${inner ? `<span class="ic">${inner}</span>` : ""}${sc ? '<span class="sc">🌈</span>' : ""}<span class="pw">${pawns}</span></div>`);
    });
    return `<div class="st-board" style="grid-template-columns:repeat(${COLS},1fr);grid-template-rows:repeat(${rows},1fr)">${cells.join("")}</div>`;
  }
  function render(s, me) {
    const p = s.players[s.turn];
    const over = s.phase.k === "over";
    const msg = over ? `<b>${esc(s.phase.k === "over" ? s.phase.reason : "")}</b>!` : me !== null ? `<b>${esc(p.name)}</b>, draw a card and hop to that colour.` : `${esc(p.name)} is drawing…`;
    document.body.innerHTML = `
    <div class="k-top"><div class="k-title">🍭 Sugar Trail</div>${seatsBar(ctx.seats, over ? null : s.turn, (i) => `<b>${s.players[i].pos}</b>`)}</div>
    <div class="k-main">
      <div class="k-stage">${board(s)}</div>
      <div class="k-side">
        ${cardHtml(shown)}
        <div class="k-msg">${msg}</div>
        <div class="k-log">${s.log.slice(-6).map((l) => `<div>${esc(l.text)}</div>`).join("")}</div>
        <div class="k-actions">${me !== null && !over ? '<button class="bsg-btn" id="draw">Draw a card</button>' : ""}</div>
      </div>
    </div>`;
    $("#draw")?.addEventListener("click", () => turn(me));
  }
  async function play(seat) {
    const s = ctx.state;
    const r = apply(s, seat, { t: "draw" });
    if (!r.ok) return;
    const m = s.last;
    shown = m.card;
    at.set(seat, m.from);
    render(s, null);
    await sleep(700);
    for (const st of m.steps) {
      at.set(seat, st.to);
      render(s, null);
      await sleep(st.how === "hop" ? 170 : 650);
    }
    at.delete(seat);
    if (m.stuck || m.shortcut) await sleep(500);
  }
  async function turn(seat) {
    if (ctx.busy) return;
    ctx.busy = true;
    await play(seat);
    ctx.busy = false;
    await ctx.done();
  }
  var game = {
    ready: (c) => {
      ctx = c;
    },
    create(m) {
      const rules = { trail: m.options.trail === "short" ? "short" : "full", first: "pick" };
      return createGame({ rules, players: m.seats.map((x) => ({ id: `seat${x.seat}`, name: x.name, bot: x.bot })), first: 0 });
    },
    turn: (s) => s.phase.k === "over" ? null : s.turn,
    result(s) {
      const places = s.players.map((_, i) => s.final.find((f) => f.seat === i).place);
      return { places, stats: s.players.map((p) => ({ cards: p.stats.cards, shortcuts: p.stats.shortcuts })), endReason: s.phase.k === "over" ? s.phase.reason : "", rounds: s.round };
    },
    status: (s) => `${s.players[s.turn].name}’s turn · ${s.players.map((p) => p.pos).sort((a, b) => b - a)[0]} of ${TRAILS[s.rules.trail].finish} spaces`,
    render,
    bot: (_s, seat) => play(seat).then(() => sleep(400)),
    coverNote(s, seat) {
      const m = s.last;
      return m ? `${s.players[m.seat].name} drew ${cardName(m.card)}. Pass the screen to ${s.players[seat].name}.` : void 0;
    }
  };
  void run(game);
})();
