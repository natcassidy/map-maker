/* The line drawings used on buttons */
export const TOOLS = {
  move: ['Move', 'M9 14V6.500a2 2 0 0 1 4 0V12M13 12V4.500a2 2 0 0 1 4 0V12M17 12V6a2 2 0 0 1 4 0v10c0 5-3 8.500-7.500 8.500-4 0-5.500-2-7-5L4.300 15.800a1.900 1.900 0 0 1 3.200-2L9 16'],
  highlight: ['Highlight', 'M4 8l7-3 6 3 7-3v15l-7 3-6-3-7 3zM11 5v15M17 8v15'],
  area: ['Area', 'M6 9l8-5 9 5-2 12-12 2zM6 9m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M23 9m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M9 23m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0'],
  route: ['Route', 'M6 22a2.500 2.500 0 1 0 0-.1M22 6a2.500 2.500 0 1 0 0-.1M8.500 22H18a4.500 4.500 0 0 0 0-9h-8a4.500 4.500 0 0 1-4.300-5.500C6.200 5.500 8 4.500 10 4.500h9.500'],
  marker: ['Marker', 'M14 3a8 8 0 0 0-8 8c0 6 8 14 8 14s8-8 8-14a8 8 0 0 0-8-8zM14 8.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z'],
  label: ['Label', 'M5 9V5h18v4M14 5v18M10 23h8'],
};
export const ZOOM = 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM18 18l6 6M12 9v6M9 12h6';
export const LABELS = [['label', 'Words', 'M8 19a3 3 0 1 0-.01 0M14 9h15M14 15h9'], ['circle', 'Circle', 'M20 5C10 2 5 9 7 16s16 8 20 0S24 3 13 6'], ['arrow', 'Arrow', 'M30 5C22 2 12 6 8 19M4 12l4 8 8-4']];
export const MOVES = {
  Pans: 'M3 11h30M26 4l8 7-8 7', 'Zooms in': 'M3 3l9 6M12 3.500V9H6.500M35 3l-9 6M26 3.500V9h5.500M3 19l9-6M6.500 13H12v5.500M35 19l-9-6M31.500 13H26v5.500',
  'Zooms out': 'M12 9L3 3M3 8V3h5.500M26 9l9-6M29.500 3H35v5M12 13l-9 6M8.500 19H3v-5M26 13l9 6M35 14v5h-5.500', 'Follows route': 'M3 17C10 2 18 22 25 9M22 5.500l4.500 2L25 12M31 5a2 2 0 1 0 0-.1', Stays: 'M9 11h20', Cuts: 'M14 2v18M24 2v18M3 11h7M28 11h7',
};
export const Line = ({ d, size = 28, w, h, box, width = 2.2, fill = 'none', stroke = 'currentColor' }) => <svg width={w || size} height={h || size} viewBox={box || '0 0 28 28'} aria-hidden="true"><path d={d} fill={fill} stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" /></svg>;
export const Cross = () => <Line d="M1 1l7 7M8 1 1 8" w={10} h={10} box="0 0 9 9" width={1.6} />;
/* the engine's own marker pictures. 'none' is a plain line */
export const Art = ({ k, size = 26 }) => { const a = k === 'none' ? { s: 'M3 18L21 6' } : window.MapCore.icons[k]; return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{a.f && <path d={a.f} fill="currentColor" fillRule="evenodd" />}{a.s && <path d={a.s} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />}</svg>; };
