// The compass from the logo, drawn in light lines. It lies behind the welcome, and says nothing.
export const CompassRose = ({ className }) => (
  <svg className={className} viewBox="0 0 540 540" aria-hidden="true" focusable="false">
    <circle cx="270" cy="270" r="262" fill="#FFFFFF" fillOpacity="0.03" stroke="#FFFFFF" strokeOpacity="0.14" />
    <circle cx="270" cy="270" r="244" fill="none" stroke="#9CC6EA" strokeOpacity="0.5" strokeWidth="12" strokeDasharray="2 19.3" />
    <circle cx="270" cy="270" r="210" fill="none" stroke="#9CC6EA" strokeOpacity="0.35" strokeWidth="2" />
    <circle cx="270" cy="270" r="150" fill="#FFFFFF" fillOpacity="0.04" />
    {[45, 135, 225, 315].map((turn) => (
      <g key={turn} transform={`rotate(${turn} 270 270)`}>
        <path d="M270 128 288 252 270 270Z" fill="#9CC6EA" fillOpacity="0.16" />
        <path d="M270 128 252 252 270 270Z" fill="#9CC6EA" fillOpacity="0.28" />
      </g>
    ))}
    {[0, 90, 180, 270].map((turn) => (
      <g key={turn} transform={`rotate(${turn} 270 270)`}>
        <path d="M270 50 302 238 270 270Z" fill={turn ? '#5FA3DA' : '#E9A21C'} fillOpacity={turn ? 0.45 : 0.9} />
        <path d="M270 50 238 238 270 270Z" fill={turn ? '#9CC6EA' : '#FFE08A'} fillOpacity={turn ? 0.65 : 0.95} />
      </g>
    ))}
    <circle cx="270" cy="270" r="17" fill="#0C2340" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="4" />
  </svg>
);
