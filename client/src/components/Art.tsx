import '../portal/art.css'

function Tire({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g className="art-roll">
      <circle cx={x} cy={y} r={r} fill="#332c1c" />
      <circle cx={x} cy={y} r={r - 3} stroke="#a08c60" strokeWidth="3" strokeDasharray="3 6" />
      <circle cx={x} cy={y} r={r / 2} fill="#fcc06a" />
      <path d={`M${x - r / 2} ${y}h${r}M${x} ${y - r / 2}v${r}`} stroke="#332c1c" strokeWidth="2.5" />
    </g>
  )
}

/** Small decorative pictures used inside headings and cards. The `art-` classes move them; see art.css. */
const pictures: Record<string, React.ReactNode> = {
  tractor: (
    <>
      <g fill="#665d45">
        <circle cx="91" cy="20" r="5" opacity="0" className="art-puff-back" />
        <circle cx="91" cy="20" r="5" opacity="0" className="art-puff-back art-late-1" />
      </g>
      <g className="art-bob">
        <path d="M30 24h30l7 27H30z" fill="#fff3dc" stroke="#2a2410" strokeWidth="3" />
        <path d="M24 18h42v8H24z" fill="#b83a12" />
        <path d="M56 48h40q8 0 8 9v18H34V52z" fill="#fb6a07" />
        <path d="M60 56h38v5H60z" fill="#ffb27a" />
        <path d="M88 48V28h6v20z" fill="#2a2410" />
      </g>
      <Tire x={37} y={74} r={24} />
      <Tire x={93} y={83} r={15} />
    </>
  ),
  sun: (
    <>
      <path
        d="M60 6v14M60 80v14M16 50h14M90 50h14M29 19l10 10M81 71l10 10M91 19L81 29M39 71L29 81"
        stroke="#fb6a07"
        strokeWidth="6"
        strokeLinecap="round"
        className="art-beat"
      />
      <circle cx="60" cy="50" r="27" fill="#fcc06a" />
      <circle cx="60" cy="50" r="20" fill="#fff3dc" />
      <g stroke="#2a2410" strokeLinecap="round">
        <path d="M60 50l8 5" strokeWidth="4.5" />
        <g className="art-tick" style={{ transformOrigin: '60px 50px' }}>
          <path d="M60 50V35" strokeWidth="3" className="art-tick-settle" style={{ transformOrigin: '60px 50px' }} />
        </g>
      </g>
      <circle cx="60" cy="50" r="3" fill="#2a2410" />
    </>
  ),
  straw: (
    <>
      <path d="M6 88h108" stroke="#b9791a" strokeWidth="4" strokeLinecap="round" />
      <path d="M12 88l-3-14M20 88l2-16M100 88l-2-16M109 88l3-14" stroke="#d9972b" strokeWidth="4" strokeLinecap="round" />
      <rect x="28" y="46" width="64" height="42" rx="6" fill="#f2ab35" stroke="#b9791a" strokeWidth="2" />
      <rect x="40" y="12" width="42" height="34" rx="6" fill="#fcc06a" stroke="#b9791a" strokeWidth="2" />
      <path d="M34 58h22M62 54h24M36 70h26M66 74h20M34 80h16M46 22h16M58 32h18M46 38h12" stroke="#c98a22" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M44 46v42M76 46v42M61 12v34" stroke="#b83a12" strokeWidth="4" />
      <path d="M14 34l12-7M98 30l10 7M100 52l12-3" stroke="#d9972b" strokeWidth="3" strokeLinecap="round" className="art-float" />
    </>
  ),
  sprayer: (
    <>
      <path d="M30 26c-14 12-14 44 0 58" stroke="#2a2410" strokeWidth="6" strokeLinecap="round" />
      <rect x="28" y="20" width="44" height="70" rx="11" fill="#fb6a07" />
      <rect x="36" y="30" width="28" height="30" rx="5" fill="#ffb27a" />
      <path d="M36 48h28v7q0 5-5 5H41q-5 0-5-5z" fill="#c4e6fb" />
      <rect x="40" y="10" width="20" height="12" rx="4" fill="#2a2410" />
      <rect x="28" y="72" width="44" height="18" rx="8" fill="#332c1c" />
      <circle cx="50" cy="81" r="4" fill="#fcc06a" />
      <path d="M72 80c22 6 26-14 16-26" stroke="#332c1c" strokeWidth="4" />
      <path d="M84 60l16-38" stroke="#3f7d5a" strokeWidth="6" strokeLinecap="round" />
      <g stroke="#7ba6dc" strokeWidth="4" strokeLinecap="round">
        <path d="M103 14l5-7" className="art-spray" />
        <path d="M107 20l9-3" className="art-spray art-late-half" />
        <path d="M108 27l8 3" className="art-spray" />
      </g>
    </>
  ),
  wheat: (
    <>
      {[
        { x: 26, y: 30, lean: -24, late: '' },
        { x: 94, y: 30, lean: 24, late: 'art-late-1' },
        { x: 60, y: 12, lean: 0, late: 'art-late-half' },
      ].map((ear) => (
        <g key={ear.x} className={`art-wave ${ear.late}`} style={{ transformOrigin: '60px 96px' }}>
          <path d={`M60 96Q60 66 ${ear.x} ${ear.y}`} stroke="#b9791a" strokeWidth="4" />
          <g transform={`translate(${ear.x} ${ear.y}) rotate(${ear.lean})`} fill="#f2ab35" stroke="#b9791a" strokeWidth="1.5">
            {[0, 13, 26].map((y) => (
              <g key={y}>
                <ellipse cx="-7" cy={y} rx="5" ry="10" transform={`rotate(-28 -7 ${y})`} />
                <ellipse cx="7" cy={y} rx="5" ry="10" transform={`rotate(28 7 ${y})`} />
              </g>
            ))}
          </g>
        </g>
      ))}
      <path d="M46 78h28v9H46z" fill="#b83a12" />
      {[
        { x: 24, y: 38, late: '' },
        { x: 96, y: 34, late: 'art-late-1' },
        { x: 74, y: 28, late: 'art-late-2' },
      ].map((leaf) => (
        <path key={leaf.x} d={`M${leaf.x} ${leaf.y}q9-7 15 1q-9 6-15-1z`} fill="#d9972b" stroke="#b9791a" opacity="0" className={`art-leaf ${leaf.late}`} />
      ))}
    </>
  ),
}

export function Art({ name }: { name: string }) {
  return (
    <svg aria-hidden viewBox="0 0 120 100" fill="none" className="size-full">
      {pictures[name]}
    </svg>
  )
}
