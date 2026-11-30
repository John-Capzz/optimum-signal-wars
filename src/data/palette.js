// Team colours. Region -> palette id comes from regionColors.json (generated
// from each flag by tools/build_region_colors.mjs). Neutral is never a team colour.

export const TEAM_PALETTE = {
  red:     { main: '#e5484d', dark: '#a3262b', light: '#ff9a9d', name: 'Red' },
  crimson: { main: '#b8233f', dark: '#7a1328', light: '#e8798d', name: 'Crimson' },
  orange:  { main: '#f07c2b', dark: '#ad4d0e', light: '#ffbb85', name: 'Orange' },
  gold:    { main: '#eeb21e', dark: '#a87700', light: '#ffe08a', name: 'Gold' },
  lime:    { main: '#7fbf2e', dark: '#4d7d10', light: '#c4ec8c', name: 'Lime' },
  green:   { main: '#22a35f', dark: '#11683a', light: '#86e0ad', name: 'Green' },
  teal:    { main: '#13a597', dark: '#0a6b62', light: '#7fe3d8', name: 'Teal' },
  sky:     { main: '#2fb0e6', dark: '#11739e', light: '#9be0ff', name: 'Sky' },
  blue:    { main: '#3a6ff0', dark: '#1e44a8', light: '#9db8ff', name: 'Blue' },
  navy:    { main: '#3f4fc4', dark: '#232d84', light: '#a3acf2', name: 'Indigo' },
  purple:  { main: '#8b5cf6', dark: '#5a2fbf', light: '#c9b3ff', name: 'Purple' },
  pink:    { main: '#e05a9b', dark: '#a02a63', light: '#ffa9d1', name: 'Pink' },
};

export const NEUTRAL = { main: '#9aa3ad', dark: '#5f6873', light: '#d5dae0', name: 'Neutral' };

/** Two colours are "too close" to share a battlefield. */
const FAMILIES = [['red', 'crimson', 'pink', 'orange'], ['blue', 'navy', 'sky', 'purple'], ['green', 'lime', 'teal'], ['gold', 'orange']];
export function colorsClash(a, b) {
  if (a === b) return true;
  return FAMILIES.some((f) => f.includes(a) && f.includes(b));
}
