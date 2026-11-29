// Light Tisvike design: blue actions, orange accents, red reserved for emergency.
export const BASE = {
 canvas:'#F4F7FB', white:'#FFFFFF', surface:'#FFFFFF', elevated:'#E8EFF8',
 ink:'#102544', muted:'#53647A', border:'#D4DEEA', blue:'#124B9D', blueSoft:'#E8F0FC',
 orange:'#B84B00', orangeSoft:'#FFF2E5', red:'#B51D35', redSoft:'#FCE9ED',
 green:'#167653', greenSoft:'#E6F5EE', onAccent:'#FFFFFF', dangerFill:'#B51D35', trueWhite:'#FFFFFF',
};
export function getTheme(accent='blue',contrast=false){return {...BASE,primary:BASE.blue,primarySoft:BASE.blueSoft,
 border:contrast?'#63758D':BASE.border, muted:contrast?'#334155':BASE.muted};}
export const TYPE={hero:34,h1:29,h2:22,sub:16,body:16,small:13};
