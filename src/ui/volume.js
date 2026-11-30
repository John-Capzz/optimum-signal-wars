// Volume slider row shared by Settings and the in-battle pause menu.
import { h } from './dom.js';
import { store } from '../core/store.js';
import { applySettings, sfx } from '../audio/audio.js';

export function volumeSlider(key, label) {
  const val = Math.round((store.get().settings[key] ?? 0.7) * 100);
  const out = h('b.vol-val', `${val}%`);
  const input = h('input.vol', { type: 'range', min: '0', max: '100', step: '5', value: String(val), 'aria-label': label });
  input.addEventListener('input', () => {
    const v = +input.value / 100;
    out.textContent = `${input.value}%`;
    store.setSetting(key, v);
    applySettings();
  });
  input.addEventListener('change', () => { if (key === 'sfxVol') sfx('coin'); });
  return h('div.setting.vol-row', {}, h('span', label), input, out);
}
