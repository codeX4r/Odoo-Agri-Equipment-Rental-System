import { animate, motion, useAnimationFrame, useInView, useMotionValue, useReducedMotion, useTransform, type MotionValue } from 'motion/react'
import { useEffect, useRef } from 'react'
import { easeOut } from '../motion'

const photos = ['harvester', 'wheat', 'tractor', 'sowing', 'grain', 'rotavator', 'field', 'seed-drill', 'egrets', 'harvest-day', 'plough', 'soybean']
const stepDegrees = 15
const ringDegrees = photos.length * stepDegrees
const radius = 700
const driftPerSecond = 1.6

/** Keeps a photo on the visible half of the ring by moving it from one end to the other. */
function wrapAngle(angle: number) {
  const half = ringDegrees / 2
  return ((((angle + half) % ringDegrees) + ringDegrees) % ringDegrees) - half
}

type PhotoProps = { name: string; index: number; drift: MotionValue<number>; spread: MotionValue<number> }

function RingPhoto({ name, index, drift, spread }: PhotoProps) {
  const transform = useTransform(() => {
    const angle = wrapAngle(index * stepDegrees + drift.get()) * spread.get()
    const radians = (angle * Math.PI) / 180
    const x = radius * Math.sin(radians)
    const z = 320 - radius * Math.cos(radians)
    return `translate3d(${x}px, 0, ${z}px) rotateY(${-angle}deg)`
  })

  return (
    <motion.img
      src={`/photos/${name}.webp`}
      alt=""
      width={480}
      height={600}
      style={{ transform }}
      className="absolute top-0 left-1/2 -ml-[87px] h-[290px] w-[174px] max-w-none rounded-lg object-cover"
    />
  )
}

/** Photos on the inside of a cylinder. They open from the centre, then drift slowly. */
export function PhotoRing({ delay }: { delay: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const visible = useInView(ref)
  const reducedMotion = useReducedMotion()
  const drift = useMotionValue(0)
  const spread = useMotionValue(reducedMotion ? 1 : 0)

  useEffect(() => {
    if (reducedMotion) return
    const opening = animate(spread, 1, { delay, duration: 1.1, ease: easeOut })
    return () => opening.stop()
  }, [delay, reducedMotion, spread])

  useAnimationFrame((_, delta) => {
    if (!visible || reducedMotion) return
    drift.set((drift.get() - (driftPerSecond * delta) / 1000) % ringDegrees)
  })

  return (
    <motion.div
      ref={ref}
      aria-hidden
      className="fade-sides flex h-[480px] items-center overflow-hidden"
      initial={{ opacity: 0, y: 90 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.7, ease: easeOut }}
    >
      <div className="relative h-[290px] w-full max-sm:scale-75" style={{ perspective: 600 }}>
        {photos.map((name, index) => (
          <RingPhoto key={name} name={name} index={index} drift={drift} spread={spread} />
        ))}
      </div>
    </motion.div>
  )
}
