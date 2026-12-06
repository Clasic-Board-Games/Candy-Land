import { DEFAULT_RULES, PALS, sanitizeRules, type Rules } from '@sugar/rules';
import { pawnSvg } from './art.js';
import { joinRoom } from './lobby.js';
import { net } from './net.js';
import { app, setSetting } from './state.js';
import { $ } from './ui.js';

let players = 4;
let rules: Rules = { ...DEFAULT_RULES };

const TOGGLES: [keyof Rules, string, string][] = [
  ['taffy', 'Sticky Taffy spaces', 'Land on one and miss your next turn'],
  ['goBack', 'Picture cards can go back', 'Off: little kids never move backward'],
  ['shortcuts', 'Shortcuts', 'Rainbow Slide and Marshmallow Bridge'],
];

function render() {
  $('#sPals').innerHTML = PALS.map((n, i) => `<button data-pal="${i}" class="${app.settings.game.pal === i ? 'on' : ''}">${pawnSvg(i, 40)}<b>${n}</b></button>`).join('');
  $('#sPlayers').innerHTML = [2, 3, 4].map(n => `<button data-n="${n}" class="${n === players ? 'on' : ''}">${n}</button>`).join('');
  $('#sTrail').innerHTML = ([['full', 'Full trail', '134 spaces, about 20 minutes'], ['short', 'Short trail', '64 spaces, for toddlers']] as const)
    .map(([k, a, b]) => `<button data-trail="${k}" class="${rules.trail === k ? 'on' : ''}"><b>${a}</b><small>${b}</small></button>`).join('');
  $('#sRules').innerHTML = TOGGLES.map(([k, a, b]) => `<button class="toggle" role="switch" aria-checked="${!!rules[k]}" data-rule="${k}"><span><b>${a}</b><small>${b}</small></span><i class="sw ${rules[k] ? 'on' : ''}"></i></button>`).join('');
  $('#sFirst').innerHTML = ([['pick', 'Youngest player'], ['random', 'Random']] as const).map(([k, a]) => `<button data-first="${k}" class="${rules.first === k ? 'on' : ''}">${a}</button>`).join('');
  $('#sSummary').textContent = `${players} players · ${rules.trail === 'short' ? 'short trail' : 'full trail'} · ${rules.goBack ? 'classic rules' : 'no going back'} · just for fun (sprinkle stars, no ranks)`;
}

export function initSetup() {
  const saved = app.settings.game.savedRules;
  if (saved && typeof saved === 'object') rules = sanitizeRules(saved as Partial<Rules>);
  render();
  $('#setup').addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    if (b.dataset.pal) { setSetting('pal', Number(b.dataset.pal)); dispatchEvent(new Event('pal-changed')); }
    else if (b.dataset.n) players = Number(b.dataset.n);
    else if (b.dataset.trail) rules.trail = b.dataset.trail as Rules['trail'];
    else if (b.dataset.rule) (rules as any)[b.dataset.rule] = !(rules as any)[b.dataset.rule];
    else if (b.dataset.first) rules.first = b.dataset.first as Rules['first'];
    else if (b.id === 'create') {
      setSetting('savedRules', rules);
      const name = $<HTMLInputElement>('#sName').value.trim() || `${app.me?.name ?? 'Family'}'s game`;
      void joinRoom(() => net.createTable({ ...rules, name, players }, app.settings.game.pal));
      return;
    } else return;
    render();
  });
}
