/** Small decorative pictures used inside headings and cards. */
const pictures: Record<string, React.ReactNode> = {
  tractor: (
    <>
      <path d="M30 24h30l7 27H30z" fill="#fff3dc" stroke="#2a2410" strokeWidth="3" />
      <path d="M24 18h42v8H24z" fill="#b83a12" />
      <path d="M56 48h40q8 0 8 9v18H34V52z" fill="#fb6a07" />
      <path d="M60 56h38v5H60z" fill="#ffb27a" />
      <path d="M88 48V28h6v20z" fill="#2a2410" />
      <circle cx="37" cy="74" r="24" fill="#332c1c" />
      <circle cx="37" cy="74" r="12" fill="#fcc06a" />
      <circle cx="37" cy="74" r="4" fill="#332c1c" />
      <circle cx="93" cy="83" r="15" fill="#332c1c" />
      <circle cx="93" cy="83" r="7" fill="#fcc06a" />
    </>
  ),
  sun: (
    <>
      <path
        d="M60 6v14M60 80v14M16 50h14M90 50h14M29 19l10 10M81 71l10 10M91 19L81 29M39 71L29 81"
        stroke="#fb6a07"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <circle cx="60" cy="50" r="27" fill="#fcc06a" />
      <circle cx="60" cy="50" r="20" fill="#fff3dc" />
      <path d="M60 38v13l9 6" stroke="#2a2410" strokeWidth="4" strokeLinecap="round" fill="none" />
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
      <path d="M103 14l5-7M107 20l9-3M108 27l8 3" stroke="#7ba6dc" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  wheat: (
    <>
      <path d="M60 96C60 66 60 44 60 14M52 96C44 66 36 48 26 30M68 96c8-30 16-48 26-66" stroke="#b9791a" strokeWidth="4" fill="none" />
      <g fill="#f2ab35" stroke="#b9791a" strokeWidth="1.5">
        {[14, 27, 40].map((y) => (
          <g key={y}>
            <ellipse cx="53" cy={y} rx="5" ry="10" transform={`rotate(-28 53 ${y})`} />
            <ellipse cx="67" cy={y} rx="5" ry="10" transform={`rotate(28 67 ${y})`} />
            <ellipse cx={18 + (y - 14) * 0.4} cy={y + 14} rx="5" ry="10" transform={`rotate(-58 ${18 + (y - 14) * 0.4} ${y + 14})`} />
            <ellipse cx={34 + (y - 14) * 0.4} cy={y + 8} rx="5" ry="10" transform={`rotate(4 ${34 + (y - 14) * 0.4} ${y + 8})`} />
            <ellipse cx={102 - (y - 14) * 0.4} cy={y + 14} rx="5" ry="10" transform={`rotate(58 ${102 - (y - 14) * 0.4} ${y + 14})`} />
            <ellipse cx={86 - (y - 14) * 0.4} cy={y + 8} rx="5" ry="10" transform={`rotate(-4 ${86 - (y - 14) * 0.4} ${y + 8})`} />
          </g>
        ))}
      </g>
      <path d="M46 72h28v9H46z" fill="#b83a12" />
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

const iconPaths: Record<string, string> = {
  rain: 'M7 14a4 4 0 1 1 1-7.9A5 5 0 0 1 17.5 8 3 3 0 0 1 17 14M8 17l-1 3M12 17l-1 3M16 17l-1 3',
  queue: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  operator: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21c0-4 3-7 8-7s8 3 8 7',
  offline: 'M4 4l16 16M8 12a6 6 0 0 1 2-1M5 9a10 10 0 0 1 3-2M12 5a11 11 0 0 1 7 4M15 12l1 1M12 18h.01',
  bill: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
}

export function Icon({ name }: { name: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={iconPaths[name]} />
    </svg>
  )
}
