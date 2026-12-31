import { useId } from 'react';

// The pictures of the modules: one family, each on a tile of its own colour, lit from the top
// left, with one thing in gold. They are drawn on a square of 96 and stay sharp at any size.
// Next to the name of the module they say nothing new, so screen readers skip them.
//
// A new module: its two colours in TILES, its drawing in DRAWINGS. url(name) points at the
// shared colours: gold, paper (white to grey) and tint (white to a light shade of the tile).

const TILES = {
  people: ['#2E7CC4', '#0F3A66', '#BFDCF5'],
  academics: ['#38A3D8', '#155A8C', '#C5E8F8'],
  finance: ['#2FA868', '#0E5530', '#C6EED7'],
  library: ['#DE8A2C', '#824408', '#FBE2C0'],
  sports: ['#8E63D6', '#472588', '#DFD1F7'],
  transport: ['#DB4C74', '#7A1433', '#FBD3DF'],
  stores: ['#1C9C8C', '#07443D', '#BFEAE3'],
  settings: ['#61758C', '#263647', '#D5DEE7'],
};

const DRAWINGS = {
  // Three people, the one in front with a gold collar.
  people: (url) => (
    <>
      <g fill={url('tint')} opacity="0.62">
        <circle cx="26" cy="38" r="8.5" />
        <path d="M10 68c0-11 7-18 16-18s16 7 16 18v3H10Z" />
        <circle cx="70" cy="38" r="8.5" />
        <path d="M54 68c0-11 7-18 16-18s16 7 16 18v3H54Z" />
      </g>
      <g fill={url('paper')}>
        <circle cx="48" cy="33" r="12" />
        <path d="M25 74c0-15 9.5-25 23-25s23 10 23 25c0 2.2-1.8 4-4 4H29c-2.2 0-4-1.8-4-4Z" />
      </g>
      <path d="M39 50.8 48 62l9-11.2c-2.7-1.2-5.7-1.8-9-1.8s-6.3.6-9 1.8Z" fill={url('gold')} />
      <path d="m48 62 4.2 6-4.2 10-4.2-10Z" fill={url('gold')} />
    </>
  ),
  // A graduation cap above an open book.
  academics: (url) => (
    <>
      <path d="M48 80c-7-5.5-17-7.5-30-7V53c13-.5 23 1.5 30 7Z" fill={url('paper')} />
      <path d="M48 80c7-5.5 17-7.5 30-7V53c-13-.5-23 1.5-30 7Z" fill={url('tint')} />
      <path d="M24 60c7 0 13 1 18 3.5M24 66c7 0 13 1 18 3.5M72 60c-7 0-13 1-18 3.5M72 66c-7 0-13 1-18 3.5" fill="none" stroke="#155A8C" strokeOpacity="0.4" strokeWidth="2" strokeLinecap="round" />
      <path d="M29 34v13c4 5 11 7.5 19 7.5S63 52 67 47V34Z" fill="#0E3F66" />
      <path d="M48 16 87 33 48 50 9 33Z" fill={url('paper')} />
      <path d="M48 16 87 33 48 50Z" fill={url('tint')} />
      <path d="M48 33 76 39v13" fill="none" stroke={url('gold')} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M76 50c3 0 4.5 2 4.5 5L82 64H70l1.5-9c0-3 1.5-5 4.5-5Z" fill={url('gold')} />
    </>
  ),
  // A wallet with notes in it, and coins beside it.
  finance: (url) => (
    <>
      <g transform="rotate(-8 44 32)">
        <rect x="22" y="18" width="46" height="30" rx="4" fill={url('tint')} />
        <circle cx="45" cy="29" r="6" fill="#0E5530" fillOpacity="0.28" />
        <path d="M28 24h6M56 24h6" stroke="#0E5530" strokeOpacity="0.35" strokeWidth="2.5" strokeLinecap="round" />
      </g>
      <path d="M14 38c0-4 3-7 7-7h48c4 0 7 3 7 7v32c0 4-3 7-7 7H21c-4 0-7-3-7-7Z" fill={url('paper')} />
      <path d="M14 38c0-4 3-7 7-7h48c4 0 7 3 7 7v3H14Z" fill="#0E5530" fillOpacity="0.2" />
      <path d="M58 48h20c2.2 0 4 1.8 4 4v8c0 2.2-1.8 4-4 4H58c-4.4 0-8-3.6-8-8s3.6-8 8-8Z" fill="#17693D" />
      <circle cx="59" cy="56" r="3.5" fill={url('gold')} />
      <g fill={url('gold')} stroke="#9A6208" strokeWidth="1.2">
        <ellipse cx="68" cy="80" rx="13" ry="4.8" />
        <ellipse cx="68" cy="75.5" rx="13" ry="4.8" />
        <ellipse cx="68" cy="71" rx="13" ry="4.8" />
      </g>
    </>
  ),
  // Books on a shelf, one of them leaning.
  library: (url) => (
    <>
      <rect x="16" y="26" width="14" height="46" rx="2.5" fill={url('paper')} />
      <path d="M16 34h14M16 64h14" stroke="#824408" strokeOpacity="0.45" strokeWidth="2.5" />
      <rect x="31.5" y="18" width="16" height="54" rx="2.5" fill="#5B2C04" />
      <rect x="35.5" y="26" width="8" height="13" rx="1.5" fill={url('gold')} />
      <path d="M31.5 62h16" stroke={url('gold')} strokeWidth="2.5" />
      <rect x="49" y="31" width="11" height="41" rx="2.5" fill={url('tint')} />
      <path d="M49 39h11M49 43.5h11" stroke="#824408" strokeOpacity="0.45" strokeWidth="2" />
      <g transform="rotate(-17 68 72)">
        <rect x="64.5" y="26.5" width="13.5" height="46" rx="2.5" fill={url('paper')} />
        <path d="M69 26.5h5v15l-2.5-2.8-2.5 2.8Z" fill="#B3301F" />
        <path d="M64.5 63h13.5" stroke="#824408" strokeOpacity="0.45" strokeWidth="2.5" />
      </g>
      <rect x="9" y="72" width="78" height="6.5" rx="3.2" fill={url('paper')} />
      <path d="M9 75.5h78v0c0 1.7-1.4 3-3.2 3H12.2C10.4 78.5 9 77.2 9 75.5Z" fill="#5B2C04" fillOpacity="0.35" />
    </>
  ),
  // The cup, on its stand, between laurels.
  sports: (url) => (
    <>
      <g fill={url('tint')} opacity="0.7">
        {[0, 1].map((side) => (
          <g key={side} transform={side ? 'translate(96 0) scale(-1 1)' : undefined}>
            <ellipse cx="15" cy="35" rx="3.6" ry="7.5" transform="rotate(14 15 35)" />
            <ellipse cx="14" cy="49" rx="3.6" ry="7.5" transform="rotate(-10 14 49)" />
            <ellipse cx="19" cy="62" rx="3.6" ry="7.5" transform="rotate(-34 19 62)" />
            <ellipse cx="29" cy="72" rx="3.6" ry="7.5" transform="rotate(-58 29 72)" />
          </g>
        ))}
      </g>
      <path d="M33 25h-9c0 12 4 19 13 21M63 25h9c0 12-4 19-13 21" fill="none" stroke={url('gold')} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M32 18h32v17c0 12-6.5 20-16 20s-16-8-16-20Z" fill={url('gold')} />
      <path d="M50 18h14v17c0 12-6.5 20-16 20 5-4 8-11 8-20 0-6-2-12-6-17Z" fill="#8A5200" fillOpacity="0.22" />
      <path d="M44 54h8l1.5 12h-11Z" fill="#D9921B" />
      <rect x="35" y="65" width="26" height="6" rx="2" fill={url('gold')} />
      <rect x="31" y="70" width="34" height="10" rx="3" fill={url('paper')} />
      <path d="m48 24.5 2.9 5.9 6.5.9-4.7 4.6 1.1 6.4-5.8-3-5.8 3 1.1-6.4-4.7-4.6 6.5-.9Z" fill="#FFFFFF" />
    </>
  ),
  // A school bus from the front, with a gold stripe.
  transport: (url) => (
    <>
      <g fill={url('tint')} opacity="0.7">
        <rect x="12" y="40" width="8" height="15" rx="3.5" />
        <rect x="76" y="40" width="8" height="15" rx="3.5" />
      </g>
      <rect x="27" y="70" width="11" height="13" rx="3.5" fill="#3D0A19" />
      <rect x="58" y="70" width="11" height="13" rx="3.5" fill="#3D0A19" />
      <path d="M22 30c0-9 6-14 14-14h24c8 0 14 5 14 14v40c0 3-2 5-5 5H27c-3 0-5-2-5-5Z" fill={url('paper')} />
      <rect x="36" y="20" width="24" height="6.5" rx="3.2" fill={url('gold')} />
      <path d="M28 33c0-1.7 1.3-3 3-3h34c1.7 0 3 1.3 3 3v16H28Z" fill="#5E1028" />
      <path d="M28 33c0-1.7 1.3-3 3-3h15L35 49h-7Z" fill="#FFFFFF" fillOpacity="0.28" />
      <path d="M22 53h52v7H22Z" fill={url('gold')} />
      <circle cx="31" cy="67" r="3.6" fill={url('gold')} />
      <circle cx="65" cy="67" r="3.6" fill={url('gold')} />
      <rect x="40" y="64.5" width="16" height="5" rx="2" fill="#5E1028" fillOpacity="0.45" />
    </>
  ),
  // A full sack tied with gold, beside boxes on a shelf.
  stores: (url) => (
    <>
      <rect x="47" y="20" width="31" height="25" rx="3" fill={url('tint')} />
      <path d="M58 20h9v10l-4.5-3-4.5 3Z" fill="#07443D" fillOpacity="0.32" />
      <rect x="45" y="47" width="37" height="29" rx="3" fill={url('paper')} />
      <path d="M58.5 47h10v12l-5-3.4-5 3.4Z" fill={url('gold')} />
      <path d="M69 70h8" stroke="#07443D" strokeOpacity="0.4" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M26 36c-9 7-14 17-14 27 0 9 6 14 19 14s19-5 19-14c0-10-5-20-14-27Z" fill={url('paper')} />
      <path d="M36 36c9 7 14 17 14 27 0 9-6 14-19 14 9-10 10-28 5-41Z" fill="#07443D" fillOpacity="0.14" />
      <path d="M23 24c5 2.5 11 2.5 16 0l-3.5 9h-9Z" fill={url('tint')} />
      <rect x="23.5" y="32" width="15" height="5.5" rx="2.7" fill={url('gold')} />
      <path d="M31 50v15M25 53.5c4 0 6 1.5 6 4.5M37 53.5c-4 0-6 1.5-6 4.5M25 60c4 0 6 1.5 6 4.5M37 60c-4 0-6 1.5-6 4.5" fill="none" stroke="#0E6B62" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="10" y="78" width="76" height="5" rx="2.5" fill="#04302B" />
    </>
  ),
  // A wheel that turns, and what it sets.
  settings: (url) => (
    <>
      <g fill={url('paper')}>
        {[0, 45, 90, 135].map((turn) => <rect key={turn} x="36" y="12" width="16" height="64" rx="5" transform={`rotate(${turn} 44 44)`} />)}
        <circle cx="44" cy="44" r="25" />
      </g>
      <circle cx="44" cy="44" r="15.5" fill="#263647" fillOpacity="0.9" />
      <circle cx="44" cy="44" r="8" fill={url('gold')} />
      <g>
        <rect x="42" y="60" width="44" height="24" rx="12" fill="#17222E" />
        <rect x="43.5" y="61.5" width="41" height="21" rx="10.5" fill="#2F9E62" />
        <circle cx="74" cy="72" r="8.5" fill={url('paper')} />
      </g>
    </>
  ),
};

export default function ModuleArt({ name, size = 64, className }) {
  const id = useId();
  const [bright, deep, light] = TILES[name];
  const url = (what) => `url(#${id}${what})`;
  const fade = (what, from, to) => <linearGradient id={id + what} x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stopColor={from} /><stop offset="1" stopColor={to} /></linearGradient>;
  return (
    <svg className={className ? `ui-art ${className}` : 'ui-art'} width={size} height={size} viewBox="0 0 96 96" aria-hidden="true" focusable="false">
      <defs>
        {fade('tile', bright, deep)}
        {fade('gold', '#FFE08A', '#E9A21C')}
        {fade('paper', '#FFFFFF', '#E3EAF1')}
        {fade('tint', '#FFFFFF', light)}
        <radialGradient id={`${id}light`} cx="0.2" cy="0" r="0.95"><stop offset="0" stopColor="#FFFFFF" stopOpacity="0.38" /><stop offset="1" stopColor="#FFFFFF" stopOpacity="0" /></radialGradient>
        <filter id={`${id}shade`} x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="2.5" stdDeviation="2.5" floodColor="#000000" floodOpacity="0.3" /></filter>
      </defs>
      <rect width="96" height="96" rx="25" fill={url('tile')} />
      <rect width="96" height="96" rx="25" fill={url('light')} />
      <rect x="0.75" y="0.75" width="94.5" height="94.5" rx="24.25" fill="none" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1.5" />
      <g filter={url('shade')}>{DRAWINGS[name](url)}</g>
    </svg>
  );
}
