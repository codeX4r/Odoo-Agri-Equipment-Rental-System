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
