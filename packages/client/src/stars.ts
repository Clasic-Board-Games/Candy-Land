import { loadStats } from './launcher.js';
import { app } from './state.js';
import { $, esc } from './ui.js';

export async function renderStars() {
  const box = $('#starsBody');
  if (app.offline) { box.innerHTML = '<p class="note">Your games show up here when you open Sugar Trail from the family launcher.</p>'; return; }
  box.innerHTML = '<p class="note">Loading…</p>';
  try {
    const s = await loadStats();
    const games = s.casual.wins + s.casual.losses;
    const stars = games + s.casual.wins * 2;
    box.innerHTML = `<div class="statgrid">
      <div><b>${stars}</b><small>Sprinkle stars (shortcuts add more)</small></div>
      <div><b>${games}</b><small>Games finished</small></div>
      <div><b>${s.casual.wins}</b><small>Castle wins</small></div></div>
      <h3>Recent games</h3>
      ${s.recent.length ? `<ul class="recent">${s.recent.map(r => `<li><b>${r.place === 1 ? 'Won' : `Place ${r.place}`}</b> of ${r.players ?? '?'} <small>${esc(new Date(r.at).toLocaleDateString())}</small></li>`).join('')}</ul>` : '<p class="note">No games yet. Go find the castle!</p>'}`;
  } catch {
    box.innerHTML = '<p class="note">Could not load your games from the launcher right now.</p>';
  }
}
