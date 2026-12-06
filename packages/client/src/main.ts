import './style.css';
import { ICON } from './art.js';
import { devLogin, readLaunchToken, type Me } from './auth.js';
import { DEV_LOGIN } from './config.js';
import { loadSettings } from './launcher.js';
import { connectLobby, initLobby } from './lobby.js';
import { initSetup } from './setup.js';
import { renderStars } from './stars.js';
import { app } from './state.js';
import { initTable, inTable, tryResume } from './table.js';
import { $, $$, ask } from './ui.js';

const VIEWS = ['play', 'lobby', 'setup', 'stars'];

function route() {
  const h = location.hash.slice(1);
  let v = VIEWS.includes(h) ? h : 'lobby';
  if (v === 'play' && !inTable()) v = 'lobby';
  $$('.view').forEach(s => s.classList.toggle('on', s.id === v));
  $$('nav a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
  document.body.classList.toggle('playing', v === 'play');
  if (v === 'stars') void renderStars();
}

const RULES_HTML = `<ol class="rules">
  <li>2 to 4 players. The youngest player goes first.</li>
  <li>On your turn, draw the top card.</li>
  <li><b>One color:</b> hop to the next space of that color. <b>Two colors:</b> hop to the second one.</li>
  <li><b>Picture card:</b> go straight to that sweet place, even if it is behind you.</li>
  <li><b>Shortcuts:</b> stop right on the start of the Rainbow Slide or the Marshmallow Bridge and ride it.</li>
  <li><b>Sticky Taffy</b> (brown spaces): miss your next turn.</li>
  <li>The last space is a rainbow, so any card that gets you there wins. First pal to the Frosting Castle wins!</li>
</ol><p class="note">Every color has its own shape too: red heart, purple diamond, yellow star, blue circle, orange triangle, green square.</p><div class="row"><button class="pri" data-v="ok">Got it</button></div>`;

async function signIn(): Promise<Me> {
  const me = readLaunchToken();
  if (me) return me;
  const box = $('#login');
  box.hidden = false;
  if (!DEV_LOGIN) return new Promise(() => {});
  $('#devLogin').hidden = false;
  $('#loginMsg').textContent = 'No launcher sign-in found. This build allows a quick dev sign-in with just a name.';
  return new Promise(res => {
    $('#devLogin').addEventListener('submit', async e => {
      e.preventDefault();
      const n = $<HTMLInputElement>('#devName').value.trim();
      if (!n) return;
      try { const m = await devLogin(n); box.hidden = true; res(m); }
      catch (err: any) { $('#loginMsg').textContent = err.message; }
    });
  });
}

async function boot() {
  $$('.icon').forEach(e => (e.innerHTML = ICON));
  app.me = await signIn();
  try { app.settings = await loadSettings(); } catch { app.offline = true; }
  initTable(); initLobby(); initSetup();
  $$('[data-rules]').forEach(b => b.addEventListener('click', () => void ask('How to play', RULES_HTML)));
  addEventListener('hashchange', route);
  addEventListener('auth-expired', () => { $('#login').hidden = false; $('#loginMsg').textContent = 'Your sign-in ran out. Open Sugar Trail from the family launcher again.'; });
  route();
  void connectLobby();
  if (await tryResume()) location.hash = 'play';
  if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }).catch(() => {});
}

void boot();
