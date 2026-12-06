import type { Me } from './auth.js';
import { DEFAULTS, saveSettings, type GameSettings, type Settings, type SharedSettings } from './launcher.js';

export const app = {
  me: null as Me | null,
  settings: structuredClone(DEFAULTS) as Settings,
  /** Settings could not be loaded from the launcher (offline): changes are kept in memory only. */
  offline: false,
};

let saveT = 0;
let pending: { shared?: Partial<SharedSettings>; game?: Partial<GameSettings> } = {};

/** Change a setting locally right away, then save it to the launcher (debounced). */
export function setSetting<K extends keyof GameSettings>(key: K, value: GameSettings[K]) {
  app.settings.game[key] = value;
  (pending.game ??= {})[key] = value;
  clearTimeout(saveT);
  saveT = window.setTimeout(async () => {
    const p = pending; pending = {};
    if (app.offline) return;
    try { await saveSettings(p); } catch { /* kept locally */ }
  }, 600);
}
