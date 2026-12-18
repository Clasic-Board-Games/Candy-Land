// Built by car/build.mjs from car/src (npm run build:car). Do not edit.
"use strict";
(() => {
  var __defProp = Object.defineProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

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
    const at = new Map(Object.entries(places).map(([p, i]) => [i, p]));
    const spaces = [];
    let ci = 0;
    for (let i = 0; i <= finish; i++) {
      if (i === 0) spaces.push({ k: "start" });
      else if (i === finish) spaces.push({ k: "finish" });
      else if (at.has(i)) spaces.push({ k: "place", p: at.get(i) });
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
    let at = from;
    for (let k = 0; k < times; k++) {
      let next = trail.finish;
      for (let i = at + 1; i < trail.finish; i++) {
        const s = trail.spaces[i];
        if (s.k === "color" && s.c === c) {
          next = i;
          break;
        }
      }
      at = next;
      if (at === trail.finish) break;
    }
    return at;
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
  function log(s, seat, text, at = Date.now()) {
    s.log.push({ at, seat, text });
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

  // packages/client/src/art.ts
  var PAL_ART = [
    { name: "Berry", color: "#ff4fa3", dark: "#c02a78", ears: 1 },
    { name: "Minty", color: "#19c2b0", dark: "#0d8a7d", ears: 2 },
    { name: "Cocoa", color: "#c58556", dark: "#8a5530", ears: 3 },
    { name: "Vanilla", color: "#fff1d6", dark: "#d9b88a", ears: 4 }
  ];
  function pawnSvg(pal, size = 34) {
    const p = PAL_ART[pal] ?? PAL_ART[0];
    const ears = [
      `<ellipse cx="21" cy="16" rx="5.5" ry="14" fill="${p.color}"/><ellipse cx="39" cy="16" rx="5.5" ry="14" fill="${p.color}"/><ellipse cx="21" cy="17" rx="2.5" ry="9" fill="#fff" opacity=".35"/><ellipse cx="39" cy="17" rx="2.5" ry="9" fill="#fff" opacity=".35"/>`,
      `<circle cx="16" cy="28" r="7.5" fill="${p.color}"/><circle cx="44" cy="28" r="7.5" fill="${p.color}"/><circle cx="16" cy="28" r="3.5" fill="${p.dark}"/><circle cx="44" cy="28" r="3.5" fill="${p.dark}"/>`,
      `<path d="M12 34 L14 14 L26 26Z M48 34 L46 14 L34 26Z" fill="${p.color}"/>`,
      `<path d="M30 24 V9" stroke="${p.dark}" stroke-width="2.5"/><circle cx="30" cy="8" r="5.5" fill="#ffd34d"/>`
    ][p.ears - 1];
    return `<svg viewBox="0 0 60 84" width="${size}" height="${Math.round(size * 1.4)}" aria-hidden="true">${ears}<path d="M8 76 C8 42 16 23 30 23 C44 23 52 42 52 76Z" fill="${p.color}"/><path d="M38 27 C48 36 52 52 52 76 L43 76 C45 56 43 40 38 27Z" fill="#000" opacity=".14"/><ellipse cx="20" cy="40" rx="5" ry="9" fill="#fff" opacity=".55"/><circle cx="16" cy="62" r="1.6" fill="#fff" opacity=".8"/><circle cx="44" cy="63" r="1.6" fill="#fff" opacity=".8"/><circle cx="30" cy="69" r="1.6" fill="#fff" opacity=".8"/><circle cx="24" cy="49" r="3.6" fill="#2a1630"/><circle cx="36" cy="49" r="3.6" fill="#2a1630"/><circle cx="25.2" cy="47.8" r="1.2" fill="#fff"/><circle cx="37.2" cy="47.8" r="1.2" fill="#fff"/><path d="M26 56 Q30 60 34 56" stroke="#2a1630" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="19" cy="55" r="3" fill="#ff7aa8" opacity=".6"/><circle cx="41" cy="55" r="3" fill="#ff7aa8" opacity=".6"/><ellipse cx="30" cy="76" rx="22" ry="5" fill="${p.dark}"/></svg>`;
  }
  function racerSvg(pal, racer, size = 34) {
    const p = PAL_ART[pal] ?? PAL_ART[0];
    const svg = (body) => `<svg viewBox="0 0 60 84" width="${size}" height="${Math.round(size * 1.4)}" aria-hidden="true">${body}</svg>`;
    const face = (y) => `<circle cx="24" cy="${y}" r="3" fill="#3b2a3a"/><circle cx="36" cy="${y}" r="3" fill="#3b2a3a"/><path d="M25 ${y + 7} Q30 ${y + 11} 35 ${y + 7}" stroke="#3b2a3a" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    if (racer === "gum") return svg(`<path d="M8 76 C8 40 18 18 30 18 C42 18 52 40 52 76Z" fill="${p.color}"/><path d="M8 76 C8 40 18 18 30 18 C42 18 52 40 52 76Z" fill="none" stroke="${p.dark}" stroke-width="2"/>` + [[18, 40], [38, 34], [28, 62], [44, 58], [16, 64], [30, 28]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2" fill="#fff" opacity=".8"/>`).join("") + face(46));
    if (racer === "lolli") return svg(`<rect x="27.5" y="44" width="5" height="38" rx="2.5" fill="#fff" stroke="#d8cfc4"/><circle cx="30" cy="28" r="22" fill="${p.color}" stroke="${p.dark}" stroke-width="2"/><path d="M30 28 m-4 0 a4 4 0 1 1 8 0 a8 8 0 1 1 -16 0 a12 12 0 1 1 24 0 a16 16 0 1 1 -32 0" fill="none" stroke="#fff" stroke-width="3" opacity=".75"/>` + face(24));
    if (racer === "cupcake") return svg(`<path d="M12 50 L48 50 L43 80 L17 80Z" fill="${p.dark}"/><path d="M18 50 L21 80 M26 50 L27 80 M34 50 L33 80 M42 50 L39 80" stroke="#fff" stroke-width="1.5" opacity=".5"/><path d="M8 52 C4 40 14 32 20 34 C20 22 40 20 42 32 C50 30 58 42 52 52Z" fill="${p.color}" stroke="${p.dark}" stroke-width="1.5"/><circle cx="31" cy="20" r="5.5" fill="#e11d48"/><path d="M31 15 Q34 8 38 8" stroke="#166534" stroke-width="2" fill="none"/>` + face(40));
    return pawnSvg(pal, size);
  }
  var COLOR_HEX = {
    red: { c: "#ef4444", d: "#b91c1c" },
    purple: { c: "#a855f7", d: "#7e22ce" },
    yellow: { c: "#facc15", d: "#ca8a04" },
    blue: { c: "#3b82f6", d: "#1d4ed8" },
    orange: { c: "#fb923c", d: "#c2410c" },
    green: { c: "#22c55e", d: "#15803d" }
  };
  var SHAPE_CLIP = {
    red: "polygon(50% 92%,8% 52%,6% 28%,22% 10%,40% 12%,50% 26%,60% 12%,78% 10%,94% 28%,92% 52%)",
    purple: "polygon(50% 0,100% 50%,50% 100%,0 50%)",
    yellow: "polygon(50% 0,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%)",
    blue: "circle(48% at 50% 50%)",
    orange: "polygon(50% 4%,96% 92%,4% 92%)",
    green: "inset(8% round 16%)"
  };
  function placeSvg(kind, size) {
    const s = (vb, body) => `<svg viewBox="${vb}" width="${size}" height="${size}" aria-hidden="true">${body}</svg>`;
    switch (kind) {
      case "cottage":
        return s("0 0 100 100", '<path d="M14 52 L50 18 L86 52Z" fill="#c9783f"/><path d="M14 52 L50 18 L86 52" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round" stroke-dasharray="6 4"/><rect x="22" y="50" width="56" height="42" rx="4" fill="#e09a5b"/><rect x="42" y="66" width="16" height="26" rx="8" fill="#ff4f9a"/><circle cx="32" cy="62" r="6" fill="#7ad7ff" stroke="#fff" stroke-width="2"/><circle cx="68" cy="62" r="6" fill="#7ad7ff" stroke="#fff" stroke-width="2"/><circle cx="50" cy="38" r="5" fill="#ef4444"/>');
      case "pines":
        return s("0 0 100 100", '<rect x="27" y="56" width="6" height="40" fill="#fff"/><path d="M27 62 l6 -4 M27 72 l6 -4 M27 82 l6 -4" stroke="#ef4444" stroke-width="3"/><path d="M30 8 L52 58 H8Z" fill="#22c55e"/><path d="M30 8 L52 58 H8Z" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="5 7"/><rect x="67" y="62" width="6" height="34" fill="#fff"/><path d="M67 68 l6 -4 M67 78 l6 -4" stroke="#ef4444" stroke-width="3"/><path d="M70 24 L90 66 H50Z" fill="#16a34a"/><circle cx="30" cy="8" r="5" fill="#ffd34d"/>');
      case "hills":
        return s("0 0 100 100", '<path d="M6 94 C6 50 22 38 38 38 C54 38 70 50 70 94Z" fill="#a855f7"/><path d="M40 94 C40 60 52 50 66 50 C80 50 94 60 94 94Z" fill="#ff7ab6"/><path d="M24 94 C24 72 32 64 42 64 C52 64 60 72 60 94Z" fill="#facc15"/><g fill="#fff"><circle cx="20" cy="56" r="2"/><circle cx="32" cy="48" r="2"/><circle cx="56" cy="58" r="2"/><circle cx="74" cy="62" r="2"/><circle cx="36" cy="74" r="2"/></g>');
      case "falls":
        return s("0 0 100 100", '<path d="M8 94 L22 26 L46 12 L60 30 L84 22 L94 94Z" fill="#c084fc"/><path d="M40 16 C44 40 38 60 44 94 H64 C58 62 62 40 56 22Z" fill="#7c4a2d"/><ellipse cx="54" cy="92" rx="22" ry="6" fill="#7c4a2d"/><path d="M22 26 L30 34 L36 24 M60 30 L70 36 L78 26" stroke="#fff" stroke-width="5" stroke-linejoin="round" fill="none"/>');
      case "cloud":
        return s("0 0 100 100", '<path d="M50 10 L90 92 H10Z" fill="#7dd3fc"/><path d="M50 10 L64 40 C56 46 44 46 36 40Z" fill="#fff"/><circle cx="28" cy="70" r="16" fill="#ffc2e1"/><circle cx="46" cy="64" r="20" fill="#ffd6ec"/><circle cx="68" cy="70" r="16" fill="#ffc2e1"/><rect x="14" y="70" width="70" height="20" rx="10" fill="#ffd6ec"/>');
      case "tree":
        return s("0 0 100 100", '<rect x="46" y="44" width="8" height="54" rx="4" fill="#fff"/><path d="M46 52 l8 -5 M46 64 l8 -5 M46 76 l8 -5 M46 88 l8 -5" stroke="#ff4f9a" stroke-width="3"/><circle cx="50" cy="30" r="26" fill="#ff7ab6"/><path d="M50 30 m0 -3 a3 3 0 1 1 -3 3 a8 8 0 1 1 8 8 a13 13 0 1 1 -13 -13 a18 18 0 1 1 18 18" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>');
      case "gumdrop":
        return s("0 0 100 100", '<path d="M14 96 C14 44 32 30 50 30 C68 30 86 44 86 96Z" fill="#45c7f0"/><ellipse cx="36" cy="52" rx="7" ry="12" fill="#fff" opacity=".5"/><g fill="#fff"><circle cx="30" cy="76" r="2.5"/><circle cx="56" cy="60" r="2.5"/><circle cx="70" cy="80" r="2.5"/></g>');
      case "castle":
        return s("0 0 300 300", '<path d="M30 300 V150 H70 V110 L90 80 L110 110 V150 H130 V90 L150 40 L170 90 V150 H190 V110 L210 80 L230 110 V150 H270 V300Z" fill="#fff4fb"/><path d="M70 110 L90 74 L110 110Z M130 90 L150 30 L170 90Z M190 110 L210 74 L230 110Z" fill="#ff4f9a"/><path d="M30 150 h240 v18 c-20 14 -40 0 -60 10 c-20 -10 -40 4 -60 -6 c-20 10 -40 -4 -60 6 c-20 -10 -40 4 -60 -10Z" fill="#ffb3d6"/><path d="M126 300 V230 a24 24 0 0 1 48 0 V300Z" fill="#8a3f9e"/><circle cx="150" cy="120" r="10" fill="#ffd34d"/><circle cx="90" cy="190" r="9" fill="#7ad7ff"/><circle cx="210" cy="190" r="9" fill="#7ad7ff"/><path d="M150 30 V8 l22 8 -22 8" fill="#ffd34d"/>');
    }
  }
  var ICON = '<svg viewBox="0 0 120 120" width="34" height="34" aria-hidden="true"><defs><linearGradient id="stLogo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a3fd1"></stop><stop offset="1" stop-color="#e2459c"></stop></linearGradient></defs><rect width="120" height="120" rx="28" fill="url(#stLogo)"></rect><circle cx="88" cy="30" r="15" fill="#fff"></circle><path d="M88 30 m0 -2 a2 2 0 1 1 -2 2 a5 5 0 1 1 5 5 a8 8 0 1 1 -8 -8 a11 11 0 1 1 11 11" fill="none" stroke="#ff4f9a" stroke-width="2.6" stroke-linecap="round"></path><path d="M30 76 V54 h7 v-6 l4 -6 4 6 v6 h4 V44 l5 -10 5 10 v10 h4 v-6 l4 -6 4 6 v6 h7 v22Z" fill="#fff4fb"></path><path d="M37 48 l4 -7 4 7Z M49 44 l5 -11 5 11Z M63 48 l4 -7 4 7Z" fill="#ff4f9a"></path><path d="M50 76 v-8 a4 4 0 0 1 8 0 v8Z" fill="#8a3f9e"></path><path d="M8 118 C30 104 18 92 44 88 S64 82 54 76" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round"></path><path d="M8 118 C30 104 18 92 44 88 S64 82 54 76" fill="none" stroke="#ef4444" stroke-width="11" stroke-dasharray="7 35"></path><path d="M8 118 C30 104 18 92 44 88 S64 82 54 76" fill="none" stroke="#a855f7" stroke-width="11" stroke-dasharray="7 35" stroke-dashoffset="-7"></path><path d="M8 118 C30 104 18 92 44 88 S64 82 54 76" fill="none" stroke="#facc15" stroke-width="11" stroke-dasharray="7 35" stroke-dashoffset="-14"></path><path d="M8 118 C30 104 18 92 44 88 S64 82 54 76" fill="none" stroke="#3b82f6" stroke-width="11" stroke-dasharray="7 35" stroke-dashoffset="-21"></path><path d="M8 118 C30 104 18 92 44 88 S64 82 54 76" fill="none" stroke="#fb923c" stroke-width="11" stroke-dasharray="7 35" stroke-dashoffset="-28"></path><path d="M8 118 C30 104 18 92 44 88 S64 82 54 76" fill="none" stroke="#22c55e" stroke-width="11" stroke-dasharray="7 35" stroke-dashoffset="-35"></path></svg>';

  // packages/client/src/board3d.ts
  function resample(way, spacing, count) {
    const dense = [];
    for (let i = 0; i < way.length - 1; i++) {
      const p0 = way[Math.max(0, i - 1)], p1 = way[i], p2 = way[i + 1], p3 = way[Math.min(way.length - 1, i + 2)];
      for (let k = 0; k < 30; k++) {
        const t = k / 30, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        dense.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
      }
    }
    const out = [];
    let acc = 0, next = 0;
    for (let i = 1; i < dense.length && out.length < count; i++) {
      const a = dense[i - 1], b = dense[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      while (acc + d >= next && out.length < count) {
        const r = (next - acc) / d;
        out.push({ x: a[0] + (b[0] - a[0]) * r, y: a[1] + (b[1] - a[1]) * r, a: Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI });
        next += spacing;
      }
      acc += d;
    }
    return out;
  }
  var OFF = [[-9, -6], [9, -6], [-9, 8], [9, 8]];
  var wait = (ms) => new Promise((r) => setTimeout(r, ms));
  var Board3D = class {
    constructor(host) {
      __publicField(this, "el");
      __publicField(this, "cam");
      __publicField(this, "plane");
      __publicField(this, "ring");
      __publicField(this, "pawns", []);
      __publicField(this, "trail", null);
      __publicField(this, "pts", []);
      __publicField(this, "W", 480);
      __publicField(this, "H", 1e3);
      __publicField(this, "shown", []);
      __publicField(this, "focusSeat", 0);
      __publicField(this, "overview", false);
      __publicField(this, "reduced", matchMedia("(prefers-reduced-motion: reduce)").matches);
      /** Put pawns where the game says they are, without animation. */
      /** Each seat's Sugar Trail racer from the launcher Locker (null = the normal pal). */
      __publicField(this, "racers", []);
      this.el = host;
      host.classList.add("stage");
      host.innerHTML = '<div class="cloud c1"></div><div class="cloud c2"></div><div class="cam"><div class="plane"></div></div>';
      this.cam = host.querySelector(".cam");
      this.plane = host.querySelector(".plane");
      this.ring = document.createElement("div");
      new ResizeObserver(() => this.camera()).observe(host);
    }
    get tilt() {
      return this.el.clientWidth > 700 ? 48 : 52;
    }
    setTrail(id) {
      if (this.trail?.id === id) return;
      const t = this.trail = TRAILS[id];
      const way = [[40, 40]];
      let y = 0;
      for (let r = 0; r < 16; r++) {
        const ltr = r % 2 === 0;
        way.push([ltr ? 80 : 400, y], [ltr ? 400 : 80, y], [ltr ? 452 : 28, y - 55]);
        y -= 110;
      }
      const pts = resample(way, 40, t.finish + 1);
      const minY = Math.min(...pts.map((p) => p.y));
      pts.forEach((p) => {
        p.y += 230 - minY;
      });
      this.pts = pts;
      this.H = Math.max(...pts.map((p) => p.y)) + 120;
      const P = this.plane;
      P.style.width = this.W + "px";
      P.style.height = this.H + "px";
      const html = ['<div class="ground"></div>'];
      for (const sc of t.shortcuts) {
        const a = pts[sc.from], b = pts[sc.to], len = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
        html.push(`<div class="band ${sc.name.startsWith("Rainbow") ? "rainbow" : "mallow"}" style="left:${(a.x + b.x) / 2 - len / 2}px;top:${(a.y + b.y) / 2 - 10}px;width:${len}px;transform:rotate(${ang}deg) translateZ(14px)"></div>`);
      }
      t.spaces.forEach((s, i) => {
        const p = pts[i];
        if (s.k === "start") html.push(`<div class="tile start" style="left:${p.x - 26}px;top:${p.y - 26}px">GO</div>`);
        else if (s.k === "finish") html.push(`<div class="tile finish" style="left:${p.x - 28}px;top:${p.y - 28}px"><i></i></div>`);
        else if (s.k === "place") html.push(`<div class="tile" style="left:${p.x - 17}px;top:${p.y - 17}px;background:#ff8ac4;box-shadow:inset 0 -5px 0 rgba(0,0,0,.14),inset 0 3px 0 rgba(255,255,255,.4),0 6px 0 #d94f95;transform:rotate(${p.a}deg)"><i style="clip-path:${SHAPE_CLIP.yellow}"></i></div>`);
        else {
          const h = COLOR_HEX[s.c];
          html.push(`<div class="tile${s.taffy ? " taffy" : ""}" title="${s.taffy ? "Sticky Taffy: miss a turn" : ""}" style="left:${p.x - 17}px;top:${p.y - 17}px;background:${h.c};box-shadow:inset 0 -5px 0 rgba(0,0,0,.14),inset 0 3px 0 rgba(255,255,255,.4),0 6px 0 ${h.d}${s.taffy ? ",0 0 0 4px #7a4520" : ""};transform:rotate(${p.a}deg)">${s.taffy ? "<b></b>" : `<i style="clip-path:${SHAPE_CLIP[s.c]}"></i>`}</div>`);
        }
      });
      const bill = (x, y2, w, h, inner, cls = "") => `<div class="anchor" style="left:${x}px;top:${y2}px"><div class="bb ${cls}" style="left:${-w / 2}px;top:${-h}px;width:${w}px;height:${h}px">${inner}</div></div>`;
      Object.entries(t.places).forEach(([place, i], n) => {
        const p = pts[i], side = n % 2 ? 1 : -1, r = p.a * Math.PI / 180;
        html.push(bill(p.x - Math.sin(r) * 46 * side, p.y + Math.cos(r) * 46 * side, 100, 84, `${placeSvg(place, 64)}<span>${PLACE_NAMES[place]}</span>`));
      });
      const f = pts[t.finish];
      html.push(bill(f.x, f.y - 40, 170, 170, placeSvg("castle", 170)));
      const rows = Math.ceil(t.finish / 12);
      for (let r = 0; r < rows; r++) {
        const gy = pts[0].y - 95 - r * 110;
        [0, 1].forEach((j) => {
          const x = 110 + (r * 97 + j * 190) % 270;
          html.push(bill(x, gy, 34, 34, placeSvg((r + j) % 2 ? "tree" : "gumdrop", 34)));
        });
      }
      P.innerHTML = html.join("");
      this.ring.className = "ring";
      P.appendChild(this.ring);
      this.pawns = [];
      this.shown = [];
      this.camera();
    }
    place(pals, pos, turn2) {
      if (!this.trail) return;
      while (this.pawns.length > pals.length) this.pawns.pop().remove();
      pals.forEach((pal, i) => {
        let el = this.pawns[i];
        const look = `${pal}|${this.racers[i] ?? ""}`;
        if (!el || el.dataset.pal !== look) {
          el?.remove();
          el = document.createElement("div");
          el.className = "pawn";
          el.dataset.pal = look;
          el.innerHTML = `<div class="shadow"></div><div class="bb pawnbb"><div class="hop">${racerSvg(pal, this.racers[i], 34)}</div></div>`;
          this.plane.appendChild(el);
          this.pawns[i] = el;
        }
        this.shown[i] = pos[i];
        this.put(i, pos[i], 0);
      });
      this.focus(turn2);
    }
    put(i, at, ms) {
      const p = this.pts[Math.min(at, this.pts.length - 1)], el = this.pawns[i];
      if (!p || !el) return;
      el.style.transition = ms ? `left ${ms}ms ease-in-out, top ${ms}ms ease-in-out` : "none";
      el.style.left = p.x + OFF[i][0] + "px";
      el.style.top = p.y + OFF[i][1] + "px";
    }
    focus(seat) {
      this.focusSeat = seat;
      const p = this.pts[this.shown[seat] ?? 0];
      if (p) {
        this.ring.style.left = p.x - 24 + "px";
        this.ring.style.top = p.y - 24 + "px";
      }
      this.camera();
    }
    setRingColor(c) {
      this.ring.style.borderColor = c;
    }
    toggleOverview() {
      this.overview = !this.overview;
      this.camera();
      return this.overview;
    }
    camera() {
      if (!this.pts.length) return;
      const w = this.el.clientWidth || 390, h = this.el.clientHeight || 500, tilt = this.tilt;
      const wide = w > 700;
      this.el.style.perspective = (wide ? 1100 : 640) + "px";
      this.cam.style.top = (wide ? 60 : 64) + "%";
      let sc, cx, cy;
      if (this.overview) {
        sc = Math.min(h * 0.95 / (this.H * Math.cos(tilt * Math.PI / 180)), w / (this.W * 1.05));
        cx = this.W / 2;
        cy = this.H / 2 + (wide ? 170 : 140);
      } else {
        sc = Math.max(0.85, Math.min(1.6, w / 400));
        const p = this.pts[this.shown[this.focusSeat] ?? 0];
        cx = p.x;
        cy = p.y;
      }
      this.plane.style.transform = `rotateX(${tilt}deg) scale(${sc}) translate(${-cx}px,${-cy}px)`;
      this.plane.style.setProperty("--tilt", `-${tilt}deg`);
    }
    /** Animate a move step by step: hops tile to tile, flies to a picture space, slides up a shortcut. */
    async animate(seat, steps) {
      const el = this.pawns[seat];
      if (!el) return;
      const hop = el.querySelector(".hop");
      this.focusSeat = seat;
      for (const st of steps) {
        const ms = st.how === "hop" ? 230 : 1100;
        if (this.reduced) {
          this.shown[seat] = st.to;
          this.put(seat, st.to, 0);
          this.focus(seat);
          await wait(st.how === "hop" ? 120 : 400);
          continue;
        }
        hop.style.animation = "none";
        void hop.offsetWidth;
        hop.style.animation = `${st.how === "hop" ? "bHop" : st.how === "fly" ? "bFly" : "bSlide"} ${ms}ms ease-out`;
        this.shown[seat] = st.to;
        this.put(seat, st.to, ms);
        this.focus(seat);
        await wait(ms + (st.how === "hop" ? 30 : 150));
      }
    }
  };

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

  // car/src/main.ts
  var ctx;
  var board;
  var animating = false;
  function cardFace(card) {
    if (!card) return '<div class="face empty"><span>The card shows up here</span></div>';
    if (card.t === "pic") return `<div class="face pic">${placeSvg(card.p, 96)}<b>${esc(PLACE_NAMES[card.p])}</b></div>`;
    const h = COLOR_HEX[card.c], n = card.t === "double" ? 2 : 1;
    const shapes = Array.from({ length: n }, () => `<i style="clip-path:${SHAPE_CLIP[card.c]}"></i>`).join("");
    return `<div class="face color" style="background:${h.c}"><div class="shapes">${shapes}</div><b>${n === 2 ? "2 × " : ""}${COLOR_NAMES[card.c]}</b></div>`;
  }
  function say(text) {
    const el = $("#say");
    el.textContent = text;
    el.classList.remove("pop");
    void el.offsetWidth;
    el.classList.add("pop");
  }
  function layout() {
    document.body.className = "sugar";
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
    board = new Board3D($("#stage"));
    $("#deck").addEventListener("click", () => {
      if (me !== null) void turn(me);
    });
  }
  var me = null;
  function render(s, who) {
    me = who;
    if (!board) layout();
    board.setTrail(s.rules.trail);
    if (!animating) board.place(s.players.map((p) => p.pal), s.players.map((p) => p.pos), s.turn);
    board.setRingColor(PAL_ART[s.players[s.turn].pal].color);
    const over = s.phase.k === "over";
    const finish = TRAILS[s.rules.trail].finish;
    $("#chips").innerHTML = s.players.map((p, i) => {
      const sub = p.stuck ? "Stuck in taffy" : p.pos === 0 ? "Start" : p.pos >= finish ? "Castle!" : `Space ${p.pos}`;
      return `<div class="chip${!over && s.turn === i ? " turn" : ""}" style="--pc:${PAL_ART[p.pal].dark};--kc:${esc(ctx.seats[i].color)}">${pawnSvg(p.pal, 40)}<span><b>${esc(p.name)}</b><small>${p.bot ? "Robot · " : ""}${sub}</small></span></div>`;
    }).join("");
    $("#log").innerHTML = s.log.slice(-8).reverse().map((l) => `<li>${esc(l.text)}</li>`).join("");
    $("#deckLeft").textContent = `${s.deck.length} cards`;
    const mine = who !== null && !over && !animating;
    const deck = $("#deck");
    deck.disabled = !mine;
    deck.classList.toggle("go", mine);
    const name = s.players[s.turn].name;
    $("#tapLabel").textContent = mine ? "Tap to draw" : over ? "Game over" : animating ? "Moving…" : `${name} draws`;
    $("#turnText").textContent = over ? s.phase.k === "over" ? s.phase.reason : "" : mine ? `Your turn, ${name}!` : `${name}’s turn`;
    const lc = s.last?.card;
    $("#hint").textContent = lc?.t === "double" ? "Double card: hop to the second space of that colour." : lc?.t === "pic" ? "Picture card: zoom straight to that place, even backwards." : "Draw a card, then hop to the next space of that colour.";
    if (mine && !$("#say").textContent) say(`${name}, tap the deck!`);
  }
  async function play(seat) {
    const s = ctx.state;
    if (!apply(s, seat, { t: "draw" }).ok) return;
    const m = s.last;
    const p = s.players[seat];
    animating = true;
    render(s, null);
    $("#card").innerHTML = `<div class="flip">${cardFace(m.card)}<div class="back"></div></div>`;
    say(`${p.name}: ${m.card.t === "pic" ? PLACE_NAMES[m.card.p] : cardName(m.card)}!`);
    board.focus(seat);
    await sleep(850);
    if (m.stayed) {
      say(`${p.name} stays put. No going back!`);
      await sleep(900);
    }
    const firstSpecial = m.steps.findIndex((st) => st.how !== "hop");
    const walk = firstSpecial < 0 ? m.steps : m.steps.slice(0, firstSpecial);
    if (walk.length) await board.animate(seat, walk);
    for (const st of m.steps.slice(walk.length)) {
      if (st.how === "slide") say(`${p.name} rides the ${m.shortcut}!`);
      await board.animate(seat, [st]);
    }
    if (m.won) {
      say(`${p.name} reached the Frosting Castle!`);
      await sleep(900);
    } else if (m.stuck) {
      say(`Sticky Taffy! ${p.name} misses a turn.`);
      await sleep(1100);
    }
    for (const k of m.skipped) {
      say(`${s.players[k].name} is stuck in taffy. Skip!`);
      await sleep(1100);
    }
    animating = false;
    $("#say").textContent = "";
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
      return createGame({ rules, players: m.seats.map((x, i) => ({ id: `seat${x.seat}`, name: x.name, bot: x.bot, pal: i % 4 })), first: 0 });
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
