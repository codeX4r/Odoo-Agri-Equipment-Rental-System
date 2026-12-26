import { AnimatePresence, motion, useInView, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Art } from '../components/Art'
import { MovingPicture } from '../components/MovingPicture'
import { BodyText, Heading } from '../components/Words'
import type { Content } from '../content'
import { cardStagger, inView, riseIn, spring, stagger } from '../motion'
import { PhoneArt } from '../portal/art'

const typingDelay = 45
const cursorTravel = 900

export function RequestDemo({ text }: { text: Content['demo'] }) {
  const ref = useRef<HTMLDivElement>(null)
  const visible = useInView(ref, inView)
  const reducedMotion = useReducedMotion()
  const [typedLength, setTypedLength] = useState(0)
  const [pressedSend, setPressedSend] = useState(false)
  const sent = pressedSend || reducedMotion
  const typed = text.message.slice(0, reducedMotion ? undefined : typedLength)
  const typingDone = typed === text.message

  useEffect(() => {
    if (!visible || sent) return
    const timer = typingDone
      ? setTimeout(() => setPressedSend(true), cursorTravel)
      : setTimeout(() => setTypedLength(typedLength + 1), typingDelay)
    return () => clearTimeout(timer)
  }, [visible, sent, typingDone, typedLength])

  function replay() {
    setTypedLength(0)
    setPressedSend(false)
  }

  return (
    <section id="request" className="relative scroll-mt-4 px-4 py-24 sm:py-32">
      <div aria-hidden className="haze absolute inset-x-0 top-1/4 h-3/4" style={{ backgroundImage: 'url(/photos/field-wide.webp)' }} />
      <Heading lines={[text.title]} className="relative mx-auto max-w-3xl text-center" />

      <div ref={ref} className="relative mx-auto mt-12 max-w-2xl">
        <motion.div
          aria-hidden
          className="flex items-end justify-center"
          variants={stagger(cardStagger)}
          initial="hidden"
          whileInView="shown"
          viewport={inView}
        >
          <motion.div variants={riseIn} className="-mr-3 -mb-4 w-[27%]">
            <img src="/photos/sowing.webp" alt="" className="aspect-square -rotate-6 rounded-xl object-cover" />
          </motion.div>
          <motion.div variants={riseIn} className="card z-10 -mb-3 w-[42%] bg-amber px-3 pt-4 pb-8 text-center">
            <span className="mx-auto block h-14 w-20">
              <Art name="tractor" />
            </span>
            <p className="mt-2 text-lg font-semibold">{text.machine}</p>
            <p className="text-sm">{text.rate}</p>
          </motion.div>
          <motion.div variants={riseIn} className="-mb-4 -ml-3 w-[27%]">
            <img src="/photos/seed-drill-wide.webp" alt="" className="aspect-square rotate-6 rounded-xl object-cover" />
          </motion.div>
        </motion.div>

        <motion.div
          variants={riseIn}
          initial="hidden"
          whileInView="shown"
          viewport={inView}
          className="card relative z-10 flex min-h-40 flex-col justify-between bg-linear-to-b from-orange to-[#ff9a4d] p-5"
        >
          <p className="sr-only">{text.message}</p>
          <p aria-hidden className="text-lg font-medium">
            {typed || text.placeholder}
            {!sent && <span className="ml-0.5 inline-block h-5 w-0.5 animate-pulse bg-ink align-middle" />}
          </p>
          <span aria-hidden className="relative self-end">
            <motion.span
              className="grid size-11 place-items-center rounded-full bg-cream text-xl"
              animate={{ scale: sent ? [1, 0.82, 1] : 1 }}
              transition={{ duration: 0.3 }}
            >
              ↑
            </motion.span>
            <motion.svg
              viewBox="0 0 24 24"
              className="absolute top-6 left-6 w-7 drop-shadow"
              initial={false}
              animate={typingDone ? { x: 0, y: 0, opacity: 1 } : { x: -190, y: 90, opacity: 0 }}
              transition={{ duration: typingDone ? 0.75 : 0.2, ease: 'easeInOut' }}
            >
              <path d="M4 2l15 11-7 1-4 7z" fill="#2a2410" stroke="#fff" strokeWidth="1.5" />
            </motion.svg>
          </span>
        </motion.div>

        <div className="mt-4 min-h-24">
          <AnimatePresence>
            {sent && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={spring}
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <div className="card flex items-center gap-3 bg-cream p-2 pr-4">
                  <MovingPicture art={PhoneArt} className="w-20 bg-sky" />
                  <p className="text-sm font-medium">{text.reply}</p>
                </div>
                {!reducedMotion && (
                  <button type="button" onClick={replay} className="min-h-11 cursor-pointer text-sm font-semibold underline underline-offset-4">
                    {text.replay}
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <BodyText className="text-center text-sm">{text.label}</BodyText>
      </div>
    </section>
  )
}
