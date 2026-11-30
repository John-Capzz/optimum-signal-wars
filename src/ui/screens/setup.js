// Player setup: username + searchable region selector (also used to edit).
import { h, sky, button, iconButton, flagEl, icon } from '../dom.js';
import { store } from '../../core/store.js';
import { REGIONS, getRegion, searchRegions } from '../../data/regions.js';
import { TEAM_PALETTE } from '../../data/palette.js';
import { sfx } from '../../audio/audio.js';
import { go } from '../router.js';

const NAME_RE = /^[\p{L}\p{N} _.-]+$/u;

export function validateName(raw) {
  const v = raw.trim().replace(/\s+/g, ' ');
  if (!v) return { ok: false, msg: 'Please enter a username.' };
  if (v.length < 2) return { ok: false, msg: 'Use at least 2 characters.' };
  if (v.length > 16) return { ok: false, msg: 'Keep it to 16 characters or fewer.' };
  if (!NAME_RE.test(v)) return { ok: false, msg: 'Letters, numbers, spaces, “_”, “-” and “.” only.' };
  return { ok: true, value: v };
}

function guessRegion() {
  try {
    const loc = (navigator.language || '').split('-')[1]?.toLowerCase();
    if (loc && getRegion(loc)) return loc;
  } catch { /* ignore */ }
  return null;
}

export function setupScreen({ edit = false } = {}) {
  const prof = store.get().profile;
  let region = prof?.region || guessRegion();

  const nameInput = h('input.input', {
    id: 'username', type: 'text', maxLength: 16, autocomplete: 'nickname', spellcheck: false,
    placeholder: 'e.g. SignalRunner', value: prof?.name || '', 'aria-describedby': 'name-err',
  });
  const nameErr = h('div.err#name-err', { role: 'alert' });
  const search = h('input.input', { type: 'search', placeholder: 'Search country or region…', 'aria-label': 'Search regions', autocomplete: 'off' });
  const list = h('div.region-list', { role: 'listbox', 'aria-label': 'Regions' });
  const regionErr = h('div.err', { role: 'alert' });
  const chosen = h('div.chosen');

  const renderChosen = () => {
    chosen.replaceChildren();
    const r = getRegion(region);
    if (!r) { chosen.append(h('span.muted', 'No region selected yet')); return; }
    const pal = TEAM_PALETTE[r.colorId];
    chosen.append(flagEl(r.code), h('div', {}, r.name, h('small', `Team colour: ${pal.name}`)),
      h('i', { style: { marginLeft: 'auto', width: '26px', height: '26px', borderRadius: '50%', background: pal.main, boxShadow: '0 0 0 3px #fff, 0 0 0 4px rgba(0,0,0,0.15)' } }));
  };

  const renderList = () => {
    const items = searchRegions(search.value);
    list.replaceChildren();
    if (!items.length) { list.append(h('div.region-empty', 'No matching region')); return; }
    // render in chunks for snappy first paint
    const frag = document.createDocumentFragment();
    for (const r of items) {
      const pal = TEAM_PALETTE[r.colorId];
      const b = h('button.region-item', { role: 'option', 'aria-selected': String(r.code === region), 'data-code': r.code },
        flagEl(r.code, '', true), h('span', r.name), h('i.swatch', { style: { background: pal.main } }));
      if (r.code === region) b.classList.add('sel');
      frag.append(b);
    }
    list.append(frag);
  };

  list.addEventListener('click', (e) => {
    const b = e.target.closest('.region-item');
    if (!b) return;
    sfx('select');
    region = b.dataset.code;
    list.querySelectorAll('.sel').forEach((x) => { x.classList.remove('sel'); x.setAttribute('aria-selected', 'false'); });
    b.classList.add('sel'); b.setAttribute('aria-selected', 'true');
    regionErr.textContent = '';
    renderChosen();
  });
  search.addEventListener('input', renderList);
  nameInput.addEventListener('input', () => { nameInput.classList.remove('invalid'); nameErr.textContent = ''; });

  const submit = () => {
    const v = validateName(nameInput.value);
    let ok = true;
    if (!v.ok) { nameInput.classList.add('invalid'); nameErr.textContent = v.msg; ok = false; }
    if (!getRegion(region)) { regionErr.textContent = 'Pick your region from the list.'; ok = false; }
    if (!ok) { sfx('deny'); return; }
    store.setProfile({ name: v.value, region });
    sfx('buy');
    go(edit ? 'profile' : 'campaign', { justCreated: !edit });
  };
  nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') search.focus(); });

  const el = h('section', {},
    sky({ night: true }),
    h('header.topbar', {}, iconButton('back', 'Back', () => go(edit ? 'profile' : 'menu')), h('h1', edit ? 'Edit profile' : 'Create your commander')),
    h('div.setup-body', {},
      h('div.setup-card.card', {},
        h('div.field', {}, h('label', { for: 'username' }, 'Username'), nameInput, nameErr),
        h('div.field', { style: { display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 } },
          h('label', 'Region'),
          h('div', { style: { marginBottom: '10px' } }, search),
          list, regionErr),
        chosen,
        h('p.muted', { style: { margin: 0, fontSize: '13px', fontWeight: 700 } }, icon('flag', ''), ' Your region is your colours and flag on the battlefield. It is cosmetic only — every region plays the same.'),
        button(edit ? 'Save changes' : 'Start campaign', { cls: 'big green block', icon: 'check', on: submit }))),
  );
  // tiny inline icon inside the note
  el.querySelector('p.muted svg').setAttribute('style', 'width:14px;height:14px;vertical-align:-2px');

  return {
    el,
    mounted() {
      renderChosen(); renderList();
      const sel = list.querySelector('.sel');
      if (sel) sel.scrollIntoView({ block: 'center' });
      if (!edit && !prof) setTimeout(() => nameInput.focus({ preventScroll: true }), 350);
    },
  };
}

export { REGIONS };
