export const BASE = {
  white: '#FFFFFF',
  canvas: '#F5F7FB',
  ink: '#17243A',
  muted: '#66748A',
  border: '#D7E0EC',
  blue: '#1556D5',
  blueSoft: '#EAF2FF',
  orange: '#F17800',
  orangeSoft: '#FFF1DE',
  red: '#CF2738',
  redSoft: '#FDECEE',
  green: '#1C8063',
  greenSoft: '#E5F6EE',
};

export function getTheme(accent = 'blue', contrast = false) {
  const primary = accent === 'orange' ? BASE.orange : BASE.blue;
  return {
    ...BASE,
    primary,
    primarySoft: accent === 'orange' ? BASE.orangeSoft : BASE.blueSoft,
    canvas: contrast ? '#FFFFFF' : BASE.canvas,
    border: contrast ? '#516175' : BASE.border,
    muted: contrast ? '#3D4B5C' : BASE.muted,
  };
}

export const TYPE = {
  hero: 34,
  h1: 29,
  h2: 22,
  sub: 16,
  body: 16,
  small: 13,
};
