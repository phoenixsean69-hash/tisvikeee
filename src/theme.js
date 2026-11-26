// Dark design system. `white` is the card surface for legacy screen compatibility.
export const BASE = {
  canvas: '#060E1B', white: '#111E30', surface: '#111E30', elevated: '#18283C',
  ink: '#F5F7FA', muted: '#A6B5C8', border: '#293A50',
  blue: '#82B6FF', blueSoft: '#142842', orange: '#FF791E', orangeSoft: '#322318',
  red: '#FF646B', redSoft: '#391E2A', green: '#6AD5A6', greenSoft: '#14342F',
  onAccent: '#15100B', dangerFill: '#B92439', trueWhite: '#FFFFFF',
};
export function getTheme(accent = 'blue', contrast = false) {
  return { ...BASE, primary: BASE.orange, primarySoft: BASE.orangeSoft,
    border: contrast ? '#8B9BB0' : BASE.border, muted: contrast ? '#E2E8F0' : BASE.muted };
}
export const TYPE = { hero: 34, h1: 29, h2: 22, sub: 16, body: 16, small: 13 };
