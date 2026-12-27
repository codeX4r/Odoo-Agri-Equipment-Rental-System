import type { ReactNode } from 'react'
import './art.css'

/* Our own line drawings. Each one stands on the bottom right of its card. The `art-` classes move them; see art.css. */

const ink = 'var(--color-ink)'
const cream = 'var(--color-cream)'
const amber = 'var(--color-amber)'
const blue = 'var(--color-accent)'
const red = '#e2543b'
const leaf = 'var(--color-leaf)'

function Drawing({ children }: { children: ReactNode }) {
  return (
    <svg aria-hidden viewBox="0 0 180 140" fill="none" stroke={ink} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" className="block h-full w-full overflow-visible" preserveAspectRatio="xMaxYMax meet">
      {children}
    </svg>
  )
}

const Ground = () => <path d="M-80 138h260" />

/** `--turn` keeps the wheel in step with the road, whatever its size. */
function Wheel({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g className="art-wheel" style={{ '--turn': 57.3 / r } as React.CSSProperties}>
      <circle cx={x} cy={y} r={r} fill={ink} />
      <circle cx={x} cy={y} r={r - 4} stroke={cream} strokeWidth="3" strokeDasharray="2 7" />
      <circle cx={x} cy={y} r={r * 0.5} fill={cream} />
      <path d={`M${x - r * 0.42} ${y}h${r * 0.84}M${x} ${y - r * 0.42}v${r * 0.84}`} />
      <circle cx={x} cy={y} r={r * 0.16} fill={ink} />
    </g>
  )
}

function Smoke({ x, y }: { x: number; y: number }) {
  return (
    <g fill={cream} stroke="none" opacity="0.9">
      {['', 'art-late-1', 'art-late-2'].map((late) => (
        <circle key={late} cx={x} cy={y} r="7" opacity="0" className={`art-puff ${late}`} />
      ))}
    </g>
  )
}

export function Coin({ x, y, className = '' }: { x: number; y: number; className?: string }) {
  return (
    <g className={className}>
      <circle cx={x} cy={y} r="9" fill={amber} />
      <path d={`M${x - 3.5} ${y - 4}h7M${x - 3.5} ${y - 1}h7M${x - 2} ${y - 4}c5 0 5 5.5 0 5.5h-1l4.5 4`} strokeWidth="1.3" />
    </g>
  )
}

export function TractorArt({ paint = amber }: { paint?: string }) {
  return (
    <Drawing>
      <Ground />
      <g className="art-drive">
        <Tractor paint={paint} />
      </g>
    </Drawing>
  )
}

export function Tractor({ paint }: { paint: string }) {
  return (
    <>
      <Smoke x={58} y={24} />
      <g className="art-bob">
        <path d="M96 66 103 24h40l9 46" fill={cream} />
        <path d="M121 24v44" />
        <path d="M94 16h58v8H94z" fill={ink} />
        <path d="M56 62V34h5v28" fill={ink} />
        <path d="M24 70c0-5 3-8 8-8h66l18 8h38v36H24z" fill={paint} />
        <path d="M34 72v26M41 72v26M48 72v26M62 74h28" />
      </g>
      <path d="M16 106h100" strokeWidth="5" />
      <Wheel x={132} y={100} r={38} />
      <Wheel x={42} y={116} r={22} />
    </>
  )
}

export function BlueTractorArt() {
  return <TractorArt paint={blue} />
}

export function HarvesterArt() {
  return (
    <Drawing>
      <Ground />
      <path d="M4 138V96M14 138v-36M-6 138v-34M-16 138v-42M-28 138v-36" stroke={leaf} strokeWidth="3" />
      <g className="art-drive">
        <Smoke x={150} y={34} />
        <g className="art-bob">
          <path d="M148 58V40h6v18" fill={ink} />
          <path d="M70 58h92l8 14v36H62V76z" fill={leaf} />
          <path d="M66 60 72 26h34v34" fill={cream} />
          <path d="M66 18h46v8H66z" fill={ink} />
          <path d="M112 58l8-14h26l4 14" fill={amber} />
          <path d="M84 84h60M84 92h44" stroke={cream} />
          <path d="M64 96 40 112h-8v10h34l14-14" fill={amber} />
        </g>
        <g className="art-spin-back">
          <circle cx="28" cy="104" r="19" fill={red} />
          <path d="M9 104h38M28 85v38M14.5 90.5l27 27M41.5 90.5l-27 27" />
          <circle cx="28" cy="104" r="4" fill={ink} />
        </g>
        <Wheel x={90} y={110} r={28} />
        <Wheel x={148} y={121} r={17} />
      </g>
    </Drawing>
  )
}

/** Furrows that meet at the horizon: a field waiting for a machine. */
export function FieldArt() {
  return (
    <Drawing>
      <circle cx="122" cy="52" r="26" fill={cream} className="art-rise" />
      <path d="M-80 66c30-6 50 0 80-4 40-12 70 6 104-2 30-7 52-6 76 0v80H-80z" fill={amber} />
      {[-300, -190, -130, -78, -34, 6, 44, 82, 122, 168, 226, 300].map((x) => (
        <path key={x} d={`M104 60Q${(104 + x) / 2 + 6} 92 ${x} 142`} />
      ))}
      <path d="M22 62V38M22 48c-8 0-10-5-10-10 7 0 10 4 10 10Zm0-6c8 0 10-5 10-10-7 0-10 4-10 10Z" fill={ink} className="art-sway" />
      <path d="M44 24c0-7 10-9 13-3 6-3 12 2 9 8H40c-5 0-4-6 4-5Z" fill={cream} className="art-float" />
    </Drawing>
  )
}

export function PhoneArt() {
  return (
    <Drawing>
      <g className="art-pop">
        <path d="M20 20h78v46H52L38 80V66H20z" fill={amber} />
        <path d="M34 36h50M34 49h32" />
      </g>
      <g className="art-ring">
        <g transform="rotate(10 130 100)">
          <rect x="98" y="42" width="62" height="118" rx="9" fill={blue} />
          <rect x="104" y="54" width="50" height="100" fill={cream} />
          <path d="M122 48h14" stroke={cream} />
          <circle cx="129" cy="86" r="15" fill={amber} />
          <path d="M124 79c-2 6 5 14 11 13l1-4-4-2-2 1-3-4 1-2-1-3z" fill={ink} strokeWidth="1" />
          <path d="M113 114h32M113 124h22" />
        </g>
      </g>
    </Drawing>
  )
}

export function SackArt() {
  return (
    <Drawing>
      <Ground />
      <Falling x={63} y={62} late="art-late-1" />
      <Falling x={123} y={42} />
      <g className="art-squash art-late-1">
        <path d="M36 138c-16-22-8-52 14-62h26c20 10 28 40 14 62z" fill={blue} />
        <path d="M48 76 40 60c8 4 10-3 23-3s16 7 24 3l-9 16z" fill={blue} />
        <path d="M46 76h34" strokeWidth="4" />
      </g>
      <g className="art-squash">
        <path d="M92 138c-18-26-10-60 16-72h30c24 12 32 46 16 72z" fill={amber} />
        <path d="M106 66 96 46c10 5 12-3 27-3s18 8 28 3l-11 20z" fill={amber} />
        <path d="M103 66h40" strokeWidth="4" />
        <path d="M112 88h24M112 97h24M116 88c18 0 18 18 0 18h-4l18 19" strokeWidth="2.6" />
      </g>
    </Drawing>
  )
}

/** Seen only while it moves. */
function Falling({ x, y, late = '' }: { x: number; y: number; late?: string }) {
  return (
    <g opacity="0" className={`art-coin ${late}`}>
      <Coin x={x} y={y} />
    </g>
  )
}

/** The red cloth-bound khata where dues used to be written. */
export function KhataArt() {
  return (
    <Drawing>
      <Ground />
      <path d="M30 122h124v16H30z" fill={amber} />
      <path d="M44 122v16M140 122v16" />
      <g className="art-sway">
        <g transform="rotate(-9 100 110)">
          <path d="M48 44h104v78H48z" fill={cream} />
          <path d="M42 38h104v78H42z" fill={red} />
          <path d="M56 38v78" />
          <path d="M72 54h58v22H72z" fill={cream} />
          <path d="M80 62h42" pathLength="1" className="art-write" />
          <path d="M80 69h26" pathLength="1" className="art-write art-late-1" />
          <path d="M42 94h104" stroke={cream} strokeWidth="3" />
          <path d="M112 94c-10-12-18-3-8 0-10 4-1 14 8 0Zm0 0c10-12 18-3 8 0 10 4 1 14-8 0Zm0 0-6 22m6-22 8 22" stroke={cream} />
        </g>
      </g>
      <Coin x={28} y={112} className="art-float" />
      <Coin x={164} y={128} />
    </Drawing>
  )
}

/** The engine hour meter that decides when a service is due. */
export function MeterArt() {
  return (
    <Drawing>
      <circle cx="104" cy="104" r="66" fill={ink} />
      <circle cx="104" cy="104" r="56" fill={cream} />
      {[-90, -60, -30, 0, 30, 60, 90].map((turn) => (
        <path key={turn} d="M104 54v9" transform={`rotate(${turn} 104 104)`} />
      ))}
      <path d="M60 104a44 44 0 0 1 82-22" stroke={blue} strokeWidth="6" />
      <path d="m104 104 30-26" strokeWidth="3.5" className="art-needle" style={{ transformOrigin: '104px 104px' }} />
      <circle cx="104" cy="104" r="6" fill={ink} />
      <path d="M80 118h48v16H80z" fill={ink} />
      <path d="M92 118v16M104 118v16M116 118v16" stroke={cream} />
    </Drawing>
  )
}

function Gear({ x, y, size, paint, className }: { x: number; y: number; size: number; paint: string; className: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`} strokeWidth={1.8 / size}>
      <g className={className}>
        {[0, 45, 90, 135].map((turn) => (
          <path key={turn} d="M-8-44H8V44H-8z" transform={`rotate(${turn})`} fill={paint} />
        ))}
        <circle r="34" fill={paint} />
        <circle r="14" fill={cream} />
      </g>
    </g>
  )
}

export function PartsArt() {
  return (
    <Drawing>
      <Gear x={118} y={92} size={1.15} paint={amber} className="art-spin" />
      <Gear x={44} y={108} size={0.7} paint={cream} className="art-spin-back" />
    </Drawing>
  )
}

export function CalendarArt() {
  return (
    <Drawing>
      <path d="M48 34h104v112H48z" fill={cream} />
      <path d="M48 34h104v24H48z" fill={red} />
      <path d="M70 24v18M130 24v18" strokeWidth="4" />
      {[70, 90, 110].flatMap((y) => [60, 82, 104, 126].map((x) => <path key={`${x} ${y}`} d={`M${x} ${y}h14v12h-14z`} fill={cream} />))}
      <path d="M82 90h14v12H82z" fill={amber} />
      <path d="M126 70h14v12h-14z" fill={blue} />
      <path d="m102 116 9 9 20-24" stroke={leaf} strokeWidth="6" pathLength="1" className="art-write" />
    </Drawing>
  )
}

export function ClockArt() {
  return (
    <Drawing>
      <path d="M72 128 60 142M136 128l12 14" strokeWidth="5" />
      <g className="art-ring">
        <path d="M58 40a18 18 0 0 1 28-14M150 40a18 18 0 0 0-28-14" fill={red} />
        <circle cx="104" cy="84" r="52" fill={amber} />
        <circle cx="104" cy="84" r="42" fill={cream} />
        {[0, 90, 180, 270].map((turn) => (
          <path key={turn} d="M104 47v7" transform={`rotate(${turn} 104 84)`} />
        ))}
      </g>
      <g className="art-spin">
        <circle cx="104" cy="84" r="32" stroke="none" />
        <path d="M104 84V56" strokeWidth="3.5" />
      </g>
      <path d="m104 84 17 11" strokeWidth="4.5" />
      <circle cx="104" cy="84" r="4" fill={ink} />
    </Drawing>
  )
}

/** Numbered tokens: people served in the order they asked. */
export function QueueArt() {
  return (
    <Drawing>
      <Ground />
      <path d="M18 138V40M18 42h40l-9 12 9 12H18" fill={red} />
      {[
        { x: 40, number: '1', paint: amber },
        { x: 86, number: '2', paint: cream },
        { x: 132, number: '3', paint: cream },
      ].map(({ x, number, paint }, index) => (
        <g key={number} className={`art-nudge ${index === 1 ? 'art-late-1' : index === 2 ? 'art-late-2' : ''}`}>
          <path d={`M${x} 88h40v50h-40z`} fill={paint} />
          <circle cx={x + 20} cy={74} r="13" fill={paint} />
          <text x={x + 20} y={122} textAnchor="middle" fontSize="24" fontWeight="600" fill={ink} stroke="none">
            {number}
          </text>
        </g>
      ))}
    </Drawing>
  )
}

export function PeopleArt() {
  return (
    <Drawing>
      {[
        { x: 58, y: 92, shirt: blue, late: 'art-late-1' },
        { x: 146, y: 92, shirt: leaf, late: 'art-late-2' },
        { x: 102, y: 80, shirt: amber, late: '' },
      ].map(({ x, y, shirt, late }) => (
        <g key={x} className={`art-float ${late}`}>
          <path d={`M${x - 30} 160v-28c0-16 12-24 30-24s30 8 30 24v28z`} fill={shirt} transform={`translate(0 ${y - 92})`} />
          <circle cx={x} cy={y} r="17" fill="#c68a5a" />
          <path d={`M${x - 20} ${y - 4}c-2-22 42-22 40 0-14-7-26-7-40 0Z`} fill={shirt === amber ? red : cream} />
          <path d={`M${x - 7} ${y + 8}c4 4 10 4 14 0M${x - 6} ${y + 1}h.1M${x + 6} ${y + 1}h.1`} />
        </g>
      ))}
    </Drawing>
  )
}

export function MapArt() {
  return (
    <Drawing>
      <path d="m20 78 46-16 46 16 48-16v78H20z" fill={cream} />
      <path d="M66 62v80M112 78v62" />
      <path d="M34 128c16-26 30 2 46-18s20-16 46-14" stroke={leaf} strokeWidth="4" pathLength="1" className="art-write" />
      <path d="M26 122h14v14H26zM24 122l9-9 9 9" fill={amber} />
      <g className="art-float">
        <path d="M130 94c-16-20-23-30-23-42a23 23 0 0 1 46 0c0 12-7 22-23 42Z" fill={red} />
        <circle cx="130" cy="52" r="9" fill={cream} />
      </g>
    </Drawing>
  )
}

export function BillArt() {
  return (
    <Drawing>
      <g className="art-rise">
        <path d="M58 22h84v124H58z" fill={cream} />
        <path d="M58 22h84v20H58z" fill={blue} />
        <path d="M70 56h38M70 70h48M70 84h30" pathLength="1" className="art-write" />
        <path d="M128 56h4M128 70h4M128 84h4M70 98h60" />
      </g>
      <g className="art-stamp" transform="rotate(-14 112 116)">
        <rect x="78" y="102" width="70" height="26" rx="3" stroke={leaf} strokeWidth="3.5" fill={cream} />
        <path d="m90 115 6 6 11-12M116 111h22M116 119h14" stroke={leaf} strokeWidth="3.5" />
      </g>
    </Drawing>
  )
}

export function FuelArt() {
  return (
    <Drawing>
      <Ground />
      <path d="M50 30h62v108H50z" fill={red} />
      <path d="M44 128h74v10H44z" fill={ink} />
      <path d="M60 42h42v30H60z" fill={cream} />
      <path d="M66 50h30M66 57h30M66 64h18" pathLength="1" className="art-write" />
      <path d="M112 60h12v44c0 14 20 14 20 0V62l-14-18" strokeWidth="4" />
      <path d="M81 86c9 12 12 17 12 22a12 12 0 0 1-24 0c0-5 3-10 12-22Z" fill={amber} className="art-float" />
      <path d="M144 56c5 7 7 10 7 13a7 7 0 0 1-14 0c0-3 2-6 7-13Z" fill={amber} opacity="0" className="art-coin" />
    </Drawing>
  )
}

export function SprayerArt() {
  return (
    <Drawing>
      <Ground />
      <path d="M92 60c-20 14-20 48 0 66" strokeWidth="5" />
      <rect x="88" y="44" width="56" height="94" rx="12" fill={amber} />
      <rect x="98" y="58" width="36" height="34" rx="4" fill={cream} />
      <path d="M98 76h36v12q0 4-4 4h-28q-4 0-4-4z" fill={blue} />
      <path d="M104 32h24v12h-24z" fill={ink} />
      <path d="M88 118c-26 6-30-14-22-30" strokeWidth="4" />
      <path d="M72 96 52 52" stroke={leaf} strokeWidth="6" />
      {['', 'art-late-1', 'art-late-2'].map((late, index) => (
        <circle key={late} cx={[38, 46, 30][index]} cy={[48, 34, 60][index]} r="4" fill={cream} className={`art-pop ${late}`} />
      ))}
    </Drawing>
  )
}

export function PumpArt() {
  return (
    <Drawing>
      <Ground />
      <path d="M62 86h84v44H62z" fill={blue} />
      <path d="M72 98v22M80 98v22M88 98v22" stroke={cream} />
      <path d="M96 86V66h34v20" fill={amber} />
      <path d="M70 130v8M138 130v8" strokeWidth="6" />
      <path d="M62 104H36V78H22" strokeWidth="9" />
      <path d="M62 104H36V78H22" stroke={cream} strokeWidth="5" />
      <g className="art-spin-back">
        <circle cx="122" cy="108" r="13" fill={cream} />
        <path d="M109 108h26M122 95v26" />
      </g>
      {['', 'art-late-1'].map((late, index) => (
        <path key={late} d={`M${14 + index * 8} 92c5 7 7 10 7 13a7 7 0 0 1-14 0c0-3 2-6 7-13Z`} fill={cream} opacity="0" className={`art-coin ${late}`} />
      ))}
    </Drawing>
  )
}

export function ChatArt() {
  return (
    <Drawing>
      <g className="art-pop">
        <path d="M18 26h92v50H48L32 92V76H18z" fill={cream} />
        <path d="M32 44h62M32 58h40" />
      </g>
      <g className="art-pop art-late-1">
        <path d="M70 84h92v42h-16v14l-16-14H70z" fill={leaf} />
        <path d="m98 106 8 8 16-18M116 112l3 2 15-18" stroke={cream} strokeWidth="3.5" />
      </g>
    </Drawing>
  )
}

export function ChartArt() {
  return (
    <Drawing>
      <Ground />
      <path d="M40 138V96h24v42z" fill={cream} className="art-grow" />
      <path d="M74 138V76h24v62z" fill={amber} className="art-grow" />
      <path d="M108 138V86h24v52z" fill={red} className="art-grow" />
      <path d="M142 138V50h24v88z" fill={blue} className="art-grow" />
      <path d="M40 76 80 50l34 14 44-38m-14 0h14v14" strokeWidth="3.5" pathLength="1" className="art-write" />
    </Drawing>
  )
}

export function TagArt() {
  return (
    <Drawing>
      <path d="M96 0v34" />
      <g className="art-ring">
        <path d="M66 58 96 28l30 30v82H66z" fill={red} />
        <circle cx="96" cy="50" r="6" fill={cream} />
        <path d="M82 80h28M82 90h28M86 80c20 0 20 20 0 20h-4l22 22" stroke={cream} strokeWidth="3.5" />
      </g>
      <Coin x={42} y={122} className="art-float" />
      <Coin x={150} y={118} className="art-float art-late-1" />
    </Drawing>
  )
}

export function BankArt() {
  return (
    <Drawing>
      <Ground />
      <path d="M38 66 100 30l62 36z" fill={blue} />
      <path d="M44 66h112v10H44z" fill={cream} />
      {[54, 82, 108, 136].map((x) => (
        <path key={x} d={`M${x} 76h12v44h-12z`} fill={cream} />
      ))}
      <path d="M38 120h124v18H38z" fill={cream} />
      <g transform="translate(100 54)">
        <Coin x={0} y={0} className="art-float" />
      </g>
      <Falling x={24} y={128} />
      <path d="M12 132h24" strokeWidth="4" />
    </Drawing>
  )
}

export function BoxArt() {
  return (
    <Drawing>
      <Ground />
      <g className="art-float">
        <path d="M84 30h16l-3 10h-10zM87 40h10v32H87z" fill={cream} />
        <path d="M87 48h10M87 55h10M87 62h10" />
        <circle cx="126" cy="54" r="15" fill={blue} />
        <circle cx="126" cy="54" r="6" fill={cream} />
      </g>
      <path d="M48 82h108v56H48z" fill={amber} />
      <path d="M48 82 34 66M156 82l14-16M88 82v20h28V82" />
      <path d="M62 122h26" />
    </Drawing>
  )
}

export function BadgeArt() {
  return (
    <Drawing>
      <path d="M78 0l22 30L122 0" stroke={blue} strokeWidth="7" />
      <g className="art-ring">
        <path d="M54 34h92v112H54z" fill={cream} />
        <path d="M88 42h24" strokeWidth="4" />
        <circle cx="100" cy="76" r="16" fill="#c68a5a" />
        <path d="M81 72c-2-20 40-20 38 0-13-6-25-6-38 0Z" fill={amber} />
        <path d="M74 110c0-10 10-16 26-16s26 6 26 16z" fill={leaf} />
        <path d="M70 122h60M78 131h44" pathLength="1" className="art-write" />
      </g>
    </Drawing>
  )
}

export function LeaveArt() {
  return (
    <Drawing>
      <circle cx="60" cy="52" r="24" fill={amber} className="art-rise" />
      <path d="M-80 112c60-12 160-14 260 0v28H-80z" fill={cream} />
      <g className="art-sway">
        <path d="M116 124c6-30 4-50-4-72" strokeWidth="7" />
        <path d="M112 52c-20-14-38-6-44 10 16-8 30-8 44-10Zm0 0c2-22 24-28 40-16-16 2-28 6-40 16Zm0 0c22-6 38 6 40 24-12-14-24-20-40-24Zm0 0c-16 6-24 20-20 36 6-16 10-26 20-36Z" fill={leaf} />
      </g>
      <path d="M22 122h44l8-16" strokeWidth="4" />
    </Drawing>
  )
}

/** A straw reaper: the reel lifts the stubble, and the pipe blows chopped straw into the net trailer behind it. */
export function StrawArt() {
  return (
    <Drawing>
      <Ground />
      <path d="M-2 138v-12M5 138v-15M12 138v-11M19 138v-14" stroke={amber} strokeWidth="3" />
      <g className="art-bob">
        <path d="M122 62h52v58h-52z" fill={cream} />
        <path d="M122 88c14-14 36-14 52-4v36h-52z" fill={amber} />
        <path d="M122 62h52v58h-52zM135 62v58M148 62v58M161 62v58M122 81h52M122 100h52" strokeWidth="1.2" />
        <path d="M84 62V40c0-12 8-18 20-18h32v12h-30c-6 0-8 3-8 8v20z" fill={blue} />
        <path d="M50 62h54l10 14v40H44V76z" fill={red} />
        <path d="M58 72h30v16H58zM58 98h44M58 104h44" />
        <path d="M46 104 28 96" strokeWidth="5" />
      </g>
      <g className="art-spin-back">
        <circle cx="24" cy="104" r="18" />
        <path d="M24 86v36M6 104h36M11.5 91.5l25 25M36.5 91.5l-25 25" stroke={red} strokeWidth="3" />
      </g>
      <path d="M140 38l4 10M148 40l7 8M138 48l2 8M152 52l4 5" stroke={amber} strokeWidth="3" className="art-float" />
      <Wheel x={84} y={118} r={20} />
      <Wheel x={150} y={124} r={14} />
    </Drawing>
  )
}

function RollingWheel({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g className="art-roll art-roll-left" style={{ animationDuration: `${r / 15}s` }}>
      <circle cx={x} cy={y} r={r} fill={ink} />
      <circle cx={x} cy={y} r={r - 4} stroke={cream} strokeWidth="3" strokeDasharray="2 7" />
      <circle cx={x} cy={y} r={r * 0.5} fill={cream} />
      <path d={`M${x - r * 0.42} ${y}h${r * 0.84}M${x} ${y - r * 0.42}v${r * 0.84}`} />
    </g>
  )
}

/** The operator at the wheel, waving. */
export function OperatorArt() {
  return (
    <Drawing>
      <Ground />
      <Smoke x={44} y={34} />
      <g className="art-bob">
        <g className="art-ring" style={{ transformOrigin: 'right bottom' }}>
          <path d="M96 68 70 38" stroke="#c68a5a" strokeWidth="8" />
        </g>
        <path d="M86 88V66c0-9 7-14 18-14s18 5 18 14v22z" fill={blue} />
        <circle cx="104" cy="36" r="15" fill="#c68a5a" />
        <path d="M86 33c-2-21 38-21 36 0-12-6-24-6-36 0Z" fill={red} />
        <path d="M95 42c4 5 10 5 14 0M97 36h.1M107 36h.1" />
        <path d="M128 84V58h12" strokeWidth="5" />
        <path d="M42 70V42h5v28" fill={ink} />
        <path d="M18 78c0-5 3-8 8-8h50l12 14h62v22H18z" fill={amber} />
        <path d="M28 80v22M35 80v22M42 80v22M52 82h22" />
        <path d="m76 72 8-14" strokeWidth="4" />
      </g>
      <RollingWheel x={132} y={106} r={32} />
      <RollingWheel x={40} y={119} r={19} />
    </Drawing>
  )
}

/** UPI on a phone, or notes and coins. */
export function PayArt() {
  return (
    <Drawing>
      <Ground />
      <rect x="22" y="16" width="70" height="116" rx="10" fill={blue} />
      <rect x="29" y="28" width="56" height="94" fill={cream} />
      <path d="M36 38h16v16H36zM62 38h16v16H62zM36 64h16v16H36zM62 64h6v6h-6zM72 74h6v6h-6zM43 45h2v2h-2zM69 45h2v2h-2zM43 71h2v2h-2z" fill={ink} strokeWidth="1" />
      <g className="art-pop">
        <circle cx="57" cy="101" r="14" fill={leaf} />
        <path d="m50 101 5 6 10-11" stroke={cream} strokeWidth="3.5" />
      </g>
      <g className="art-float">
        <path d="M98 58h76v40H98z" fill="#a9c9a0" />
        <circle cx="136" cy="78" r="12" fill={cream} />
        <path d="M131 72h10M131 76h10M133 72c7 0 7 8 0 8l7 6M105 65h6M161 91h6" />
      </g>
      <Coin x={112} y={128} />
      <Coin x={134} y={128} />
      <Coin x={134} y={110} />
      <Falling x={112} y={110} />
    </Drawing>
  )
}

export function RainArt() {
  return (
    <Drawing>
      <path d="M-80 122c50-10 170-12 260 0v24H-80z" fill={leaf} />
      {[52, 78, 104, 130].map((x, index) => (
        <path key={x} d={`M${x} 68l-3 12`} stroke={blue} strokeWidth="4" className={`art-rain ${['', 'art-late-1', 'art-late-half', 'art-late-1'][index]}`} />
      ))}
      <path d="M50 66c-26 0-26-32-2-33 6-25 44-28 54-6 22-8 42 8 36 24 12 4 8 15-4 15z" fill={cream} />
      <path d="M150 124v-24M150 112c-9 0-11-6-11-11 8 0 11 5 11 11Zm0-6c9 0 11-6 11-11-8 0-11 5-11 11Z" fill={amber} className="art-sway" />
    </Drawing>
  )
}

/** No signal, but the work is saved on the phone. */
export function OfflineArt() {
  return (
    <Drawing>
      <Ground />
      <g className="art-float">
        <path d="M112 50h8v14h-8zM126 38h8v26h-8zM140 26h8v38h-8zM154 14h8v50h-8z" fill={cream} />
        <path d="m106 12 58 56" stroke={red} strokeWidth="6" />
      </g>
      <rect x="30" y="18" width="68" height="120" rx="10" fill={ink} />
      <rect x="37" y="30" width="54" height="94" fill={cream} />
      <path d="M45 42h38M45 52h26" pathLength="1" className="art-write" />
      <g className="art-pop">
        <circle cx="64" cy="90" r="20" fill={leaf} />
        <path d="m54 90 7 8 14-16" stroke={cream} strokeWidth="4.5" />
      </g>
    </Drawing>
  )
}

/** Seeds drop from the drill into straight rows. */
export function SeedDrillArt() {
  return (
    <Drawing>
      <path d="M-80 112h260v34H-80z" fill={red} />
      <path d="M36 34h116l-12 34H48z" fill={leaf} />
      <path d="M30 26h128v10H30zM18 72h144" fill={amber} strokeWidth="4" />
      {[58, 82, 106, 130].map((x, index) => (
        <g key={x}>
          <path d={`M${x} 68v28`} strokeWidth="5" />
          <circle cx={x} cy="122" r="4" fill={amber} opacity="0" className={`art-coin ${['', 'art-late-1', 'art-late-half', 'art-late-2'][index]}`} />
        </g>
      ))}
      <RollingWheel x={24} y={100} r={20} />
      <RollingWheel x={160} y={100} r={20} />
    </Drawing>
  )
}

export function CameraArt() {
  return (
    <Drawing>
      <path d="M40 48h26l10-16h40l10 16h30v84H40z" fill={blue} />
      <path d="M40 66h116" stroke={cream} />
      <circle cx="98" cy="92" r="32" fill={cream} />
      <circle cx="98" cy="92" r="22" fill={ink} />
      <path d="M85 88c2-6 7-9 12-9" stroke={cream} strokeWidth="3" />
      <path d="M136 54h10v6h-10z" fill={amber} />
      <path d="M150 34l8-10M160 44l14-4M140 28v-14" stroke={red} strokeWidth="4" className="art-pop" />
    </Drawing>
  )
}
