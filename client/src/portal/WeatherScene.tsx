import { Cloud, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSun, Moon, Sun } from 'lucide-react'
import type { Sky } from './weatherNames'

const icons = { clear: Sun, partly: CloudSun, cloudy: Cloud, fog: CloudFog, rain: CloudRain, storm: CloudLightning }
const colors: Record<Sky, string> = { clear: 'fill-amber text-orange', partly: 'text-orange', cloudy: 'text-muted', fog: 'text-muted', rain: 'text-accent', storm: 'text-accent' }

export function SkyIcon({ sky, night = false, className = 'size-5' }: { sky: Sky; night?: boolean; className?: string }) {
  const Icon = night && sky === 'clear' ? Moon : night && sky === 'partly' ? CloudMoon : icons[sky]
  return <Icon aria-hidden strokeWidth={1.9} className={`shrink-0 ${night && (sky === 'clear' || sky === 'partly') ? 'text-accent' : colors[sky]} ${className}`} />
}

const CLOUD = 'M20 44c-26 0-26-30-3-31 6-24 42-26 52-6 20-8 40 8 34 23 14 3 9 14-4 14z'
const drops = [[232, 0], [252, 2], [274, 1], [296, 3], [318, 0], [340, 2], [358, 1]]
const stars = [[196, 22], [236, 44], [268, 16], [352, 58], [180, 62], [366, 20]]
const late = ['', 'art-late-half', 'art-late-1', 'art-late-2']

/** The sky over a field: a turning sun or the moon, moving clouds, falling rain and lightning. */
export function WeatherScene({ sky, night }: { sky: Sky; night: boolean }) {
  const wet = sky === 'rain' || sky === 'storm'
  const cloud = night || sky === 'storm' ? '#8d9cb3' : wet || sky === 'cloudy' ? '#eef1f1' : '#ffffff'
  const hasLight = sky === 'clear' || sky === 'partly'

  return (
    <svg aria-hidden viewBox="0 0 400 200" preserveAspectRatio="xMaxYMax meet" fill="none" stroke="#2a2410" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" className="absolute inset-0 size-full overflow-visible rtl:-scale-x-100">
      {night && hasLight && stars.map(([x, y], index) => <circle key={x} cx={x} cy={y} r="1.8" fill="#fff" stroke="none" className={`art-twinkle ${late[index % 4]}`} />)}
      {hasLight &&
        (night ? (
          <path d="M322 34a34 34 0 1 0 30 50 28 28 0 0 1-30-50Z" fill="#fcc06a" />
        ) : (
          <>
            <circle cx="318" cy="70" r="52" fill="#fff1cc" opacity=".7" stroke="none" className="art-glow" />
            <g className="art-sun">
              {Array.from({ length: 12 }, (_, index) => (
                <path key={index} d="M318 26v-11" stroke="#fb6a07" strokeWidth="4" transform={`rotate(${index * 30} 318 70)`} />
              ))}
            </g>
            <circle cx="318" cy="70" r="31" fill="#fcc06a" />
          </>
        ))}
      {sky !== 'clear' && (
        <g className="art-drift">
          <path d={CLOUD} fill={cloud} transform={hasLight ? 'translate(246 76)' : 'translate(262 28) scale(1.05)'} />
        </g>
      )}
      {!hasLight && (
        <g className="art-drift art-late-2">
          <path d={CLOUD} fill={cloud} transform="translate(214 50) scale(.95)" />
        </g>
      )}
      {wet && drops.map(([x, delay]) => <path key={x} d={`M${x} 98l-4 13`} stroke={sky === 'storm' || night ? '#c4e6fb' : '#155a9c'} strokeWidth="3.6" className={`art-rain ${late[delay]}`} />)}
      {sky === 'storm' && <path d="m300 86-16 28h15l-9 26 28-34h-15l11-20z" fill="#fcc06a" className="art-flash" />}
      {sky === 'fog' &&
        [96, 114, 132].map((y, index) => <path key={y} d={`M${214 + index * 14} ${y}h${132 - index * 16}`} stroke={night ? '#c6cedb' : '#8a8f8a'} strokeWidth="6" className={`art-drift ${late[index]}`} />)}
      <path d="M-900 176H-10c80-26 160-8 230-14s130-20 190-6v60H-900z" fill={night ? '#2c5a44' : '#7fb08e'} stroke="none" />
      <path d="M-900 190H-10c100-20 210-2 420-14v40H-900z" fill={night ? '#234a37' : '#3f7d5a'} stroke="none" />
      {[236, 262, 288, 314, 340, 366].map((x, index) => (
        <g key={x} className={`art-sway ${late[index % 3]}`}>
          <path d={`M${x} 184v-17M${x} 176c-7 0-8-5-8-8 6 0 8 4 8 8Zm0-5c7 0 8-5 8-8-6 0-8 4-8 8Z`} fill="#fcc06a" strokeWidth="1.4" />
        </g>
      ))}
    </svg>
  )
}
