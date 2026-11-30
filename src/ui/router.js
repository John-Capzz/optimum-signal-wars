// Screen router: each screen is a function (params) => { el, destroy? }.
const registry = {};
let current = null;
let root = null;

export function registerScreens(map) { Object.assign(registry, map); }
export function initRouter(el) { root = el; }

export function go(name, params = {}) {
  const make = registry[name];
  if (!make) throw new Error(`Unknown screen ${name}`);
  const prev = current;
  const next = make(params);
  next.name = name;
  next.el.classList.add('screen');
  root.append(next.el);
  current = next;
  if (prev) {
    prev.destroy?.();
    prev.el.classList.add('leaving');
    setTimeout(() => prev.el.remove(), 260);
  }
  next.mounted?.();
  return next;
}

export const currentScreen = () => current;
