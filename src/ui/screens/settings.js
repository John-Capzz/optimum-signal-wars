import { h, sky, iconButton, icon, button, modal } from '../dom.js';
import { store } from '../../core/store.js';
import { applySettings, sfx, setMusic } from '../../audio/audio.js';
import { go } from '../router.js';
import { volumeSlider } from '../volume.js';

export function settingsScreen() {
  const toggle = (key, label, sub, ic) => {
    const sw = h('button.switch', { role: 'switch', 'aria-label': label });
    const sync = () => { const v = !!store.get().settings[key]; sw.classList.toggle('on', v); sw.setAttribute('aria-checked', String(v)); };
    sw.addEventListener('click', () => { store.setSetting(key, !store.get().settings[key]); sync(); applySettings(); sfx('tap'); });
    sync();
    return h('div.setting', {}, h('div', { style: { display: 'flex', gap: '12px', alignItems: 'center' } }, icon(ic), h('div', {}, label, h('small', sub))), sw);
  };

  const reset = () => {
    const content = h('div', {},
      h('h2.panel-title', 'Reset all progress?'),
      h('p.muted', { style: { fontWeight: 700, lineHeight: 1.45 } }, 'This erases your profile, campaign progress, Opti Coins, upgrades and TurboCard on this device. It cannot be undone.'),
      h('div', { style: { display: 'grid', gap: '12px', marginTop: '16px' } },
        button('Yes, reset everything', { cls: 'red block', icon: 'refresh', on: () => { store.resetAll(); m.close(); go('splash'); } }),
        button('Cancel', { cls: 'silver block', on: () => m.close() })));
    const m = modal(el, content);
  };

  const el = h('section', {},
    sky({ night: true }),
    h('header.topbar', {}, iconButton('back', 'Back', () => go('menu')), h('h1', 'Settings')),
    h('div.page-body.scroll', {},
      h('div.page-inner', {},
        h('div.card', {},
          toggle('music', 'Music', 'Original looping soundtrack', 'music'),
          volumeSlider('musicVol', 'Music volume'),
          toggle('sfx', 'Sound effects', 'Soldiers, tankers, coins, rewards', 'sound'),
          volumeSlider('sfxVol', 'Effects volume'),
          ),
        h('div.card.about', {},
          h('b', 'How to play'), h('br'),
          '• Press one of your towers and drag to another tower to LINK them: soldiers keep flowing until you swipe across the track to break it.', h('br'),
          '• Drag across several of your towers to link them all to one target. Towers hold up to 100 soldiers; Bastions never send but shoot nearby enemies.', h('br'),
          '• Drag your tanker to a tower to drive it there. Tap your tower to upgrade or break its links. Keys: S shield, R reinforce, P/Esc pause.', h('br'), h('br'),
          h('b', 'About'), h('br'),
          'Optimum: Signal Wars is a free community game. Opti Coins are earned only by playing — there are no purchases. ',
          'The TurboCard is a digital collectible image: nothing is minted, no wallet is connected and no blockchain transaction ever happens.', h('br'), h('br'),
          'All sounds are synthesised in your browser. Progress is saved on this device only.'),
        h('div.card', { style: { padding: '16px' } },
          button('Edit profile', { cls: 'silver block', icon: 'user', on: () => go(store.get().profile ? 'setup' : 'setup', { edit: !!store.get().profile }) }),
          h('div', { style: { height: '12px' } }),
          button('Reset progress', { cls: 'red block', icon: 'refresh', on: reset })))));
  el.querySelectorAll('.setting svg').forEach((s) => s.setAttribute('style', 'width:24px;height:24px;color:var(--blue);flex:none'));
  return { el, mounted() { setMusic('menu'); } };
}
