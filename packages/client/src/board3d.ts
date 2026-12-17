import { TRAILS, PLACE_NAMES, type Step, type Trail, type TrailId } from '@sugar/rules';
import { COLOR_HEX, SHAPE_CLIP, placeSvg, racerSvg } from './art.js';

interface Pt { x: number; y: number; a: number }

/** Catmull-Rom through the waypoints, then one point every `spacing` px along the curve. */
function resample(way: number[][], spacing: number, count: number): Pt[] {
  const dense: number[][] = [];
  for (let i = 0; i < way.length - 1; i++) {
    const p0 = way[Math.max(0, i - 1)], p1 = way[i], p2 = way[i + 1], p3 = way[Math.min(way.length - 1, i + 2)];
    for (let k = 0; k < 30; k++) {
      const t = k / 30, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      dense.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  const out: Pt[] = [];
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

const OFF = [[-9, -6], [9, -6], [-9, 8], [9, 8]];
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

/**
 * The 3D trail: a tilted CSS-3D plane with candy tiles, sweet places, shortcuts and the castle standing up as
 * billboards, and gumdrop-pal pawns that hop along it. The camera follows whoever is playing.
 */
export class Board3D {
  readonly el: HTMLElement;
  private cam: HTMLElement;
  private plane: HTMLElement;
  private ring: HTMLElement;
  private pawns: HTMLElement[] = [];
  private trail: Trail | null = null;
  private pts: Pt[] = [];
  private W = 480;
  private H = 1000;
  private shown: number[] = [];
  private focusSeat = 0;
  overview = false;
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(host: HTMLElement) {
    this.el = host;
    host.classList.add('stage');
    host.innerHTML = '<div class="cloud c1"></div><div class="cloud c2"></div><div class="cam"><div class="plane"></div></div>';
    this.cam = host.querySelector('.cam')!;
    this.plane = host.querySelector('.plane')!;
    this.ring = document.createElement('div');
    new ResizeObserver(() => this.camera()).observe(host);
  }

  get tilt() { return this.el.clientWidth > 700 ? 48 : 52; }

  setTrail(id: TrailId) {
    if (this.trail?.id === id) return;
    const t = (this.trail = TRAILS[id]);
    const way: number[][] = [[40, 40]];
    let y = 0;
    for (let r = 0; r < 16; r++) {
      const ltr = r % 2 === 0;
      way.push([ltr ? 80 : 400, y], [ltr ? 400 : 80, y], [ltr ? 452 : 28, y - 55]);
      y -= 110;
    }
    const pts = resample(way, 40, t.finish + 1);
    const minY = Math.min(...pts.map(p => p.y));
    pts.forEach(p => { p.y += 230 - minY; });
    this.pts = pts;
    this.H = Math.max(...pts.map(p => p.y)) + 120;
    const P = this.plane;
    P.style.width = this.W + 'px';
    P.style.height = this.H + 'px';
    const html: string[] = ['<div class="ground"></div>'];
    for (const sc of t.shortcuts) {
      const a = pts[sc.from], b = pts[sc.to], len = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
      html.push(`<div class="band ${sc.name.startsWith('Rainbow') ? 'rainbow' : 'mallow'}" style="left:${(a.x + b.x) / 2 - len / 2}px;top:${(a.y + b.y) / 2 - 10}px;width:${len}px;transform:rotate(${ang}deg) translateZ(14px)"></div>`);
    }
    t.spaces.forEach((s, i) => {
      const p = pts[i];
      if (s.k === 'start') html.push(`<div class="tile start" style="left:${p.x - 26}px;top:${p.y - 26}px">GO</div>`);
      else if (s.k === 'finish') html.push(`<div class="tile finish" style="left:${p.x - 28}px;top:${p.y - 28}px"><i></i></div>`);
      else if (s.k === 'place') html.push(`<div class="tile" style="left:${p.x - 17}px;top:${p.y - 17}px;background:#ff8ac4;box-shadow:inset 0 -5px 0 rgba(0,0,0,.14),inset 0 3px 0 rgba(255,255,255,.4),0 6px 0 #d94f95;transform:rotate(${p.a}deg)"><i style="clip-path:${SHAPE_CLIP.yellow}"></i></div>`);
      else {
        const h = COLOR_HEX[s.c];
        html.push(`<div class="tile${s.taffy ? ' taffy' : ''}" title="${s.taffy ? 'Sticky Taffy: miss a turn' : ''}" style="left:${p.x - 17}px;top:${p.y - 17}px;background:${h.c};box-shadow:inset 0 -5px 0 rgba(0,0,0,.14),inset 0 3px 0 rgba(255,255,255,.4),0 6px 0 ${h.d}${s.taffy ? ',0 0 0 4px #7a4520' : ''};transform:rotate(${p.a}deg)">${s.taffy ? '<b></b>' : `<i style="clip-path:${SHAPE_CLIP[s.c]}"></i>`}</div>`);
      }
    });
    const bill = (x: number, y: number, w: number, h: number, inner: string, cls = '') =>
      `<div class="anchor" style="left:${x}px;top:${y}px"><div class="bb ${cls}" style="left:${-w / 2}px;top:${-h}px;width:${w}px;height:${h}px">${inner}</div></div>`;
    Object.entries(t.places).forEach(([place, i], n) => {
      const p = pts[i], side = n % 2 ? 1 : -1, r = p.a * Math.PI / 180;
      html.push(bill(p.x - Math.sin(r) * 46 * side, p.y + Math.cos(r) * 46 * side, 100, 84, `${placeSvg(place as any, 64)}<span>${PLACE_NAMES[place as keyof typeof PLACE_NAMES]}</span>`));
    });
    const f = pts[t.finish];
    html.push(bill(f.x, f.y - 40, 170, 170, placeSvg('castle', 170)));
    const rows = Math.ceil(t.finish / 12);
    for (let r = 0; r < rows; r++) {
      const gy = pts[0].y - 95 - r * 110;
      [0, 1].forEach(j => { const x = 110 + ((r * 97 + j * 190) % 270); html.push(bill(x, gy, 34, 34, placeSvg((r + j) % 2 ? 'tree' : 'gumdrop', 34))); });
    }
    P.innerHTML = html.join('');
    this.ring.className = 'ring';
    P.appendChild(this.ring);
    this.pawns = [];
    this.shown = [];
    this.camera();
  }

  /** Put pawns where the game says they are, without animation. */
  /** Each seat's Sugar Trail racer from the launcher Locker (null = the normal pal). */
  racers: (string | null)[] = [];
  place(pals: number[], pos: number[], turn: number) {
    if (!this.trail) return;
    while (this.pawns.length > pals.length) this.pawns.pop()!.remove();
    pals.forEach((pal, i) => {
      let el = this.pawns[i];
      const look = `${pal}|${this.racers[i] ?? ''}`;
      if (!el || el.dataset.pal !== look) {
        el?.remove();
        el = document.createElement('div');
        el.className = 'pawn';
        el.dataset.pal = look;
        el.innerHTML = `<div class="shadow"></div><div class="bb pawnbb"><div class="hop">${racerSvg(pal, this.racers[i], 34)}</div></div>`;
        this.plane.appendChild(el);
        this.pawns[i] = el;
      }
      this.shown[i] = pos[i];
      this.put(i, pos[i], 0);
    });
    this.focus(turn);
  }

  private put(i: number, at: number, ms: number) {
    const p = this.pts[Math.min(at, this.pts.length - 1)], el = this.pawns[i];
    if (!p || !el) return;
    el.style.transition = ms ? `left ${ms}ms ease-in-out, top ${ms}ms ease-in-out` : 'none';
    el.style.left = p.x + OFF[i][0] + 'px';
    el.style.top = p.y + OFF[i][1] + 'px';
  }

  focus(seat: number) {
    this.focusSeat = seat;
    const p = this.pts[this.shown[seat] ?? 0];
    if (p) { this.ring.style.left = p.x - 24 + 'px'; this.ring.style.top = p.y - 24 + 'px'; }
    this.camera();
  }

  setRingColor(c: string) { this.ring.style.borderColor = c; }

  toggleOverview() { this.overview = !this.overview; this.camera(); return this.overview; }

  private camera() {
    if (!this.pts.length) return;
    const w = this.el.clientWidth || 390, h = this.el.clientHeight || 500, tilt = this.tilt;
    const wide = w > 700;
    this.el.style.perspective = (wide ? 1100 : 640) + 'px';
    this.cam.style.top = (wide ? 60 : 64) + '%';
    let sc: number, cx: number, cy: number;
    if (this.overview) {
      sc = Math.min((h * 0.95) / (this.H * Math.cos(tilt * Math.PI / 180)), w / (this.W * 1.05));
      cx = this.W / 2; cy = this.H / 2 + (wide ? 170 : 140);
    } else {
      sc = Math.max(0.85, Math.min(1.6, w / 400));
      const p = this.pts[this.shown[this.focusSeat] ?? 0];
      cx = p.x; cy = p.y;
    }
    this.plane.style.transform = `rotateX(${tilt}deg) scale(${sc}) translate(${-cx}px,${-cy}px)`;
    this.plane.style.setProperty('--tilt', `-${tilt}deg`);
  }

  /** Animate a move step by step: hops tile to tile, flies to a picture space, slides up a shortcut. */
  async animate(seat: number, steps: Step[]) {
    const el = this.pawns[seat];
    if (!el) return;
    const hop = el.querySelector<HTMLElement>('.hop')!;
    this.focusSeat = seat;
    for (const st of steps) {
      const ms = st.how === 'hop' ? 230 : 1100;
      if (this.reduced) { this.shown[seat] = st.to; this.put(seat, st.to, 0); this.focus(seat); await wait(st.how === 'hop' ? 120 : 400); continue; }
      hop.style.animation = 'none';
      void hop.offsetWidth;
      hop.style.animation = `${st.how === 'hop' ? 'bHop' : st.how === 'fly' ? 'bFly' : 'bSlide'} ${ms}ms ease-out`;
      this.shown[seat] = st.to;
      this.put(seat, st.to, ms);
      this.focus(seat);
      await wait(ms + (st.how === 'hop' ? 30 : 150));
    }
  }
}
