import type { ComponentType, ReactNode } from 'react'
import { Coin, Tractor } from '../art'

/* One drawing for each government scheme, in the style of art.tsx. Each scene is 320 wide and stands on the ground at y 128. */

const ink = 'var(--color-ink)'
const cream = 'var(--color-cream)'
const amber = 'var(--color-amber)'
const blue = 'var(--color-accent)'
const leaf = 'var(--color-leaf)'
const orange = 'var(--color-orange)'
const red = '#e2543b'
const skin = '#c68a5a'
const soil = '#b98a5c'

function Scene({ ground = leaf, children }: { ground?: string; children: ReactNode }) {
  return (
    <svg aria-hidden viewBox="0 0 320 140" fill="none" stroke={ink} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" className="absolute inset-0 size-full overflow-visible" preserveAspectRatio="xMidYMax meet">
      <path d="M-400 128h1120v20H-400z" fill={ground} />
      {children}
    </svg>
  )
}

const at = (x: number, y: number, size = 1) => `translate(${x} ${y})${size === 1 ? '' : ` scale(${size})`}`

/** Stands with the feet at 0, 0. */
function Farmer({ x, shirt = cream, turban = orange, hair = ink, old }: { x: number; shirt?: string; turban?: string; hair?: string; old?: boolean }) {
  return (
    <g transform={at(x, 130)}>
      <path d="M-13-40h26l3 38H3L0-26-3-2h-13z" fill={cream} />
      <path d="M-16-2h13v4h-16zM3-2h13l3 4H3z" fill={ink} />
      <path d="M-15-68 -26-40l6 3 8-16v18h24v-18l8 16 6-3-11-28c-6-6-24-6-30 0z" fill={shirt} />
      <path d="M0-72v20" />
      <circle cx="-23" cy="-37" r="3.6" fill={skin} />
      <circle cx="23" cy="-37" r="3.6" fill={skin} />
      <path d="M-5-78h10v8c-3 4-7 4-10 0z" fill={skin} />
      <circle cy="-88" r="12.5" fill={skin} />
      {old && <path d="M-11-84c0 20 22 20 22 0-6 3-16 3-22 0Z" fill={cream} />}
      <path d="M-7-82c3-4 6-2 7 0 1-2 4-4 7 0" stroke={hair} strokeWidth="2.6" />
      <path d="M-4.500-89.500v.1M4.500-89.500v.1" strokeWidth="2.8" />
      <path d="M-15-92c-4-20 34-20 30 0-9-5-21-5-30 0Z" fill={turban} />
      <path d="M-12-98c8-4 18-3 24 2M-4-105c5 1 10 4 13 8" />
    </g>
  )
}

function Woman({ x }: { x: number }) {
  return (
    <g transform={at(x, 130)}>
      <path d="M-12-46h24l9 48h-42z" fill={red} />
      <path d="M-20-6h40M-10-40 4 0" stroke={amber} strokeWidth="3" />
      <path d="M-14-66-23-40l6 3 6-13v14h22v-14l6 13 6-3-9-26c-6-6-22-6-28 0z" fill={leaf} />
      <path d="M-12-66C-8-52 6-44 12-36l-1 8C-2-38-12-50-15-62Z" fill={red} />
      <path d="M-5-76h10v8c-3 4-7 4-10 0z" fill={skin} />
      <path d="M-15-64c-6-44 36-44 30 0-3-6-5-10-5-16H-10c0 6-2 10-5 16Z" fill={red} />
      <circle cy="-85" r="11" fill={skin} />
      <path d="M-11-86c1-14 21-14 22 0-5-6-17-6-22 0Z" fill={ink} />
      <path d="M-4-85v.1M4-85v.1" strokeWidth="2.8" />
      <path d="M-3-79c2 2 4 2 6 0" />
      <circle cy="-92" r="1" fill={red} stroke={red} />
    </g>
  )
}

/** An ear of wheat with its root at x, y. */
function Wheat({ x, y = 128, late = '' }: { x: number; y?: number; late?: string }) {
  return (
    <g transform={at(x, y)}>
      <g className={`art-wave ${late}`} style={{ transformBox: 'fill-box', transformOrigin: 'bottom' }}>
        <path d="M0 0v-30M0-10c-7 0-9-5-9-10 6 0 9 4 9 10Z" stroke={leaf} strokeWidth="2.6" fill={leaf} />
        {[-28, -35, -42].map((up) => (
          <path key={up} d={`M0 ${up}c-7-1-8-6-6-9 5 1 6 5 6 9Zm0 0c7-1 8-6 6-9-5 1-6 5-6 9Z`} fill={amber} strokeWidth="1.2" />
        ))}
        <path d="M0-44c-4-4-3-9 0-12 3 3 4 8 0 12Z" fill={amber} strokeWidth="1.2" />
      </g>
    </g>
  )
}

function Plant({ x, y = 128, size = 1 }: { x: number; y?: number; size?: number }) {
  return (
    <g transform={at(x, y, size)}>
      <g className="art-sway">
        <path d="M0 0v-26" strokeWidth="2.4" />
        <path d="M0-10c-13 1-17-7-17-14 10 0 17 5 17 14Zm0-4c13 1 17-7 17-14-10 0-17 5-17 14Zm0-10c-8-4-7-13 0-18 7 5 8 14 0 18Z" fill={leaf} />
      </g>
    </g>
  )
}

const Cloud = ({ x, y, fill = cream }: { x: number; y: number; fill?: string }) => (
  <g transform={at(x, y)}>
    <path d="M-26 12c-12 0-12-16 0-16 2-14 22-16 28-5 10-5 20 3 17 11 8 1 7 10-1 10z" fill={fill} className="art-drift" />
  </g>
)

const Sun = ({ x, y }: { x: number; y: number }) => <circle cx={x} cy={y} r="17" fill={amber} className="art-rise" />

function Note({ x, y, late = '' }: { x: number; y: number; late?: string }) {
  return (
    <g transform={at(x, y)}>
      <g className={`art-float ${late}`}>
        <path d="M-25-14h50v28h-50z" fill="#cfe3c4" />
        <path d="M-20-9h40v18h-40z" strokeWidth="1" />
        <Coin x={0} y={0} />
      </g>
    </g>
  )
}

function Sack({ x, y = 128, fill = amber }: { x: number; y?: number; fill?: string }) {
  return <path transform={at(x, y)} d="M-15 0c-6-10-5-26 3-31l-4-7c8 3 10-1 16-1s9 4 16 1l-4 7c8 5 9 21 3 31zM-12-31h24" fill={fill} />
}

/** A round sticker with large words. Digits and % read the same in every language. */
function Sticker({ x, y, children }: { x: number; y: number; children: string }) {
  return (
    <g transform={at(x, y)}>
      <g className="art-ring">
        <circle r="27" fill={red} />
        <circle r="22.500" stroke={cream} strokeDasharray="3 4" />
        <text textAnchor="middle" y="6" fill={cream} stroke="none" fontSize="17" fontWeight="600">
          {children}
        </text>
      </g>
    </g>
  )
}

/** Looks to the left. `buffalo` is dark with the curled horns of a Murrah. */
function Cow({ x, size = 1, buffalo }: { x: number; size?: number; buffalo?: boolean }) {
  const coat = buffalo ? '#5a5350' : cream
  return (
    <g transform={at(x, 129, size)}>
      <path d="M44-58c12 4 10 20 8 34" />
      <path d="M50-26c-3 5-2 10 1 13 4-3 5-8 3-13z" fill={ink} />
      <path d="M-22-30h9l-1 30h-9zM-10-28h8l1 28h-9zM24-28h9l1 28h-9zM36-32h9L43 0h-8z" fill={coat} />
      <path d="M8-26c0 10 16 10 17 0z" fill="#e9a99a" />
      <path d="M-28-52c2-10 14-13 24-11 14 3 32 0 44 1 10 2 10 24 4 34-6 6-54 7-62 1-7-5-12-15-10-25Z" fill={coat} />
      {!buffalo && <path d="M4-63c10 2 22 1 27 0 2 12-6 18-14 16-8-1-13-8-13-16Zm28 27c2-6 10-8 14-5-1 6-3 11-6 14-4 0-8-4-8-9Z" fill={soil} />}
      <g className="art-nudge">
        {buffalo ? (
          <path d="M-30-69c-14-12-26-2-19 8 5 4 9 0 6-4M-26-69c8-13 20-5 14 5-4 4-8 1-6-3" strokeWidth="5" />
        ) : (
          <path d="M-37-68c-7-5-7-12-4-16M-27-69c3-6 2-12-1-15" strokeWidth="4" />
        )}
        <path d="M-24-64c8-4 14-2 17 3-6 5-12 5-17 2zM-40-63c-8-3-12 0-14 5 6 3 11 2 15-1z" fill={coat} />
        <path d="M-42-66c6-6 16-6 21-1 1 10-3 20-6 28-2 6-14 6-17 0-3-8-1-18 2-27Z" fill={coat} />
        <path d="M-45-43c5-4 14-4 18 0 1 9-19 9-18 0Z" fill={buffalo ? '#8b817c' : '#e9a99a'} />
        <path d="M-37-56v.1M-28-56v.1" strokeWidth="3.4" stroke={buffalo ? cream : ink} />
      </g>
    </g>
  )
}

function BankCard({ children }: { children: ReactNode }) {
  return (
    <>
      <rect x="-54" y="-33" width="108" height="66" rx="8" fill={blue} />
      <path d="M-42-19h17v13h-17zM-42-12.500h17M-33.500-19v13" fill={amber} />
      <path d="M-42 7h36M0 7h20M-42 20h50" stroke={cream} strokeWidth="3.4" />
      {children}
    </>
  )
}

function PmKisan() {
  return (
    <Scene>
      <Sun x={52} y={40} />
      {[24, 48, 72, 262, 286].map((x, i) => (
        <Wheat key={x} x={x} late={i % 2 ? 'art-late-half' : ''} />
      ))}
      <Farmer x={116} />
      <Note x={182} y={84} />
      <Note x={214} y={56} late="art-late-half" />
      <Note x={246} y={28} late="art-late-1" />
    </Scene>
  )
}

function CropInsurance() {
  return (
    <Scene>
      <Cloud x={92} y={26} fill="#aab8bf" />
      <Cloud x={228} y={22} fill="#aab8bf" />
      {[70, 88, 106, 214, 234, 254].map((x, i) => (
        <path key={x} d={`M${x} ${46 + (i % 3) * 5}l-4 13`} stroke={blue} strokeWidth="2.6" className={`art-rain ${i % 2 ? 'art-late-half' : ''}`} />
      ))}
      {[118, 140, 162, 184, 206].map((x, i) => (
        <Wheat key={x} x={x} late={i % 2 ? 'art-late-half' : ''} />
      ))}
      <path d="M162 34v88c0 10 14 10 14 0" strokeWidth="4" />
      <path d="M92 72c6-56 134-56 140 0-9-9-20-9-28 0-9-9-20-9-28 0-9-9-19-9-28 0-9-9-20-9-28 0-9-9-20-9-28 0Z" fill={orange} />
      <path d="M120 72c4-20 18-36 42-42 24 6 38 22 42 42M148 72c1-18 6-32 14-42 8 10 13 24 14 42" />
    </Scene>
  )
}

function KisanCard() {
  return (
    <Scene>
      {[34, 58, 82, 246, 270, 294].map((x, i) => (
        <Wheat key={x} x={x} late={i % 2 ? 'art-late-half' : ''} />
      ))}
      <g transform="translate(162 72) rotate(-7)">
        <BankCard>
          <g transform="translate(36 24) scale(.8)">
            <Wheat x={0} y={0} />
          </g>
        </BankCard>
      </g>
      <Coin x={104} y={34} className="art-float" />
      <Coin x={226} y={28} className="art-float art-late-half" />
    </Scene>
  )
}

function AnimalCard() {
  return (
    <Scene>
      <path d="M186 128c4-14 100-14 108 0 0 12-108 12-108 0Z" fill="var(--color-sky)" />
      <path d="M202 126h20M256 130h22" stroke={cream} strokeWidth="2.4" />
      <g className="art-float">
        <path d="M222 100c8-13 28-13 36 0l12-9v18l-12-9c-8 13-28 13-36 0Z" fill={orange} />
        <path d="M231 98v.1M241 92c4 5 4 11 0 16" strokeWidth="2.4" />
      </g>
      <Cow x={106} size={1.2} />
      <g transform="translate(228 44) scale(.62) rotate(6)">
        <BankCard>{null}</BankCard>
      </g>
    </Scene>
  )
}

function Drip() {
  return (
    <Scene ground={soil}>
      <Sun x={276} y={34} />
      <path d="M22 128V52h22v76z" fill={blue} />
      <path d="M18 52h30v-8H18zM26 66h14M26 76h14" fill={cream} />
      <path d="M44 88h252" stroke={ink} strokeWidth="7" />
      <path d="M44 88h252" stroke={blue} strokeWidth="3.500" />
      {[86, 136, 186, 236, 286].map((x, i) => (
        <g key={x}>
          <path d={`M${x - 16} 88v8`} strokeWidth="5" />
          <path d={`M${x - 16} 100c-5 7-4 11 0 11s5-4 0-11Z`} fill="var(--color-sky)" className={`art-float ${i % 2 ? 'art-late-half' : ''}`} />
          <Plant x={x} size={0.9} />
        </g>
      ))}
    </Scene>
  )
}

function Pension() {
  return (
    <Scene>
      <path d="M206 128V74l42-28 42 28v54z" fill={cream} />
      <path d="M198 78l50-34 50 34" strokeWidth="6" />
      <path d="M236 128V94h24v34z" fill={blue} />
      <Farmer x={104} old turban={cream} shirt={amber} hair={cream} />
      <path d="M131 92c-1-7 9-7 8 0l-4 37" strokeWidth="4" />
      <g transform="translate(170 52)">
        <g className="art-float">
          <path d="M-22-18h44v40h-44z" fill={cream} />
          <path d="M-22-18h44v11h-44z" fill={red} />
          <path d="M-12-23v8M12-23v8" strokeWidth="3" />
          <text textAnchor="middle" y="15" fill={ink} stroke="none" fontSize="17" fontWeight="600">
            60
          </text>
        </g>
      </g>
      <Coin x={48} y={62} className="art-float" />
      <Coin x={62} y={36} className="art-float art-late-half" />
    </Scene>
  )
}

function NaturalFarming() {
  return (
    <Scene ground={soil}>
      <Sun x={64} y={38} />
      <path d="M96 128c8-44 34-52 64-52s56 8 64 52z" fill="#8a6442" />
      <path d="M118 112h8M140 96h9M182 108h10M170 122h8M202 118h7" stroke={cream} strokeWidth="2.6" />
      <Plant x={160} y={78} size={1.25} />
      <path d="M126 122c6-10 12 6 18-3s11 4 15-2" stroke="#e58f83" strokeWidth="6" />
      <Plant x={50} size={0.9} />
      <Plant x={268} />
      <g transform="translate(236 50)">
        <g className="art-float">
          <path d="M-20 12c-4-26 14-36 40-34 2 26-10 40-34 38z" fill={leaf} />
          <path d="M-26 22C-14 4-4-6 10-14" />
        </g>
      </g>
    </Scene>
  )
}

function Storage() {
  return (
    <Scene>
      <Cloud x={52} y={36} />
      <path d="M70 128V66l64-32 64 32v62z" fill={cream} />
      <path d="M62 70l72-36 72 36" strokeWidth="6" />
      <path d="M102 128V82h64v46z" fill={blue} />
      <path d="M102 92h64M102 102h64" stroke={cream} />
      <circle cx="134" cy="60" r="8" fill={amber} />
      <Sack x={118} />
      <Sack x={150} fill={orange} />
      <Sack x={228} />
      <Sack x={262} fill={cream} />
      <Sack x={245} y={90} fill={orange} />
    </Scene>
  )
}

function KisanKalyan() {
  return (
    <Scene>
      <Sun x={266} y={36} />
      {[24, 48, 232, 256, 280, 304].map((x, i) => (
        <Wheat key={x} x={x} late={i % 2 ? 'art-late-half' : ''} />
      ))}
      <Farmer x={102} shirt={blue} turban={amber} />
      <Woman x={188} />
      <Note x={145} y={34} />
    </Scene>
  )
}

function ZeroInterest() {
  return (
    <Scene>
      {[36, 60, 84, 286].map((x, i) => (
        <Wheat key={x} x={x} late={i % 2 ? 'art-late-half' : ''} />
      ))}
      <path d="M112 128c-18-24-10-56 14-68h34c24 12 32 44 14 68z" fill={amber} />
      <path d="M126 60 116 42c10 4 14-3 27-3s18 7 28 3l-11 18zM122 60h42" fill={amber} />
      <path d="M131 80h25M131 89h25M135 80c18 0 18 18 0 18h-4l18 18" strokeWidth="3" />
      <Sticker x={222} y={62}>
        0%
      </Sticker>
      <Coin x={204} y={119} />
      <Coin x={224} y={119} />
      <Coin x={214} y={104} />
    </Scene>
  )
}

function MachineSubsidy() {
  return (
    <Scene ground={soil}>
      <Cloud x={62} y={34} />
      <g transform="translate(74 -10)">
        <Tractor paint={orange} />
      </g>
      <path d="M244 100h26l8 18h-34z" fill={blue} />
      <path d="M250 118l-5 11M262 118l-5 11M274 118l-5 11M230 104h16" strokeWidth="4" />
      <Sticker x={280} y={48}>
        50%
      </Sticker>
    </Scene>
  )
}

function DairyPlus() {
  return (
    <Scene>
      <Cloud x={272} y={32} />
      <Cow x={96} size={1.15} buffalo />
      <Cow x={208} size={1.15} buffalo />
      <path d="M272 128V98l6-10v-8h20v8l6 10v30z" fill={cream} />
      <path d="M275 80h26M272 104h32M272 120h32" strokeWidth="3" />
    </Scene>
  )
}

const tiles = { sky: 'bg-sky', peach: 'bg-peach', sand: 'bg-sand' }
const art: Record<string, [ComponentType, keyof typeof tiles]> = {
  pm_kisan: [PmKisan, 'sky'],
  crop_insurance: [CropInsurance, 'sand'],
  kisan_credit_card: [KisanCard, 'peach'],
  animal_credit_card: [AnimalCard, 'sand'],
  drip_irrigation: [Drip, 'sky'],
  farmer_pension: [Pension, 'sky'],
  natural_farming: [NaturalFarming, 'sand'],
  storage_loan: [Storage, 'peach'],
  mp_kisan_kalyan: [KisanKalyan, 'sky'],
  mp_zero_interest: [ZeroInterest, 'peach'],
  mp_machine_subsidy: [MachineSubsidy, 'sky'],
  mp_dairy_plus: [DairyPlus, 'peach'],
}

/** The picture at the top of a scheme's card. */
export function SchemePicture({ scheme }: { scheme: string }) {
  const [Art, tile] = art[scheme] ?? [KisanKalyan, 'sky' as const]
  return (
    <div className={`relative h-40 shrink-0 overflow-hidden border-b border-ink/20 ${tiles[tile]}`}>
      <Art />
    </div>
  )
}
