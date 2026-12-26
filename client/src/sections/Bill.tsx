import { animate, motion, useInView, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { MovingPicture } from '../components/MovingPicture'
import { BodyText, Heading } from '../components/Words'
import type { Content } from '../content'
import { cardIn, cardStagger, detailIn, easeOut, inView, pictureIn, popIn, stagger } from '../motion'
import { BillArt, PayArt } from '../portal/art'
import { formatRupees, seedDrillRate } from '../rates'

const acres = 3
const total = acres * seedDrillRate
const paid = 1000

function CountUp({ amount }: { amount: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const visible = useInView(ref, inView)
  const reducedMotion = useReducedMotion()
  const [shown, setShown] = useState(0)

  useEffect(() => {
    if (!visible || reducedMotion) return
    const counting = animate(0, amount, { duration: 1.2, ease: easeOut, onUpdate: (value) => setShown(Math.round(value)) })
    return () => counting.stop()
  }, [amount, reducedMotion, visible])

  return (
    <span ref={ref} className="tabular-nums">
      <span aria-hidden>{formatRupees(reducedMotion ? amount : shown)}</span>
      <span className="sr-only">{formatRupees(amount)}</span>
    </span>
  )
}

export function Bill({ text }: { text: Content['bill'] }) {
  return (
    <section id="bill" className="mx-auto max-w-7xl scroll-mt-4 px-4 py-24 sm:px-8 sm:py-32">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <Heading lines={text.title} />
        <BodyText className="max-w-xs">{text.body}</BodyText>
      </div>

      <motion.div
        className="card relative mt-10 grid overflow-hidden bg-sand lg:grid-cols-[1.2fr_1fr]"
        variants={cardIn}
        initial="hidden"
        whileInView="shown"
        viewport={{ once: true, amount: 0.15 }}
      >
        <motion.img variants={pictureIn} src="/photos/plough-wide.webp" alt="" loading="lazy" className="h-60 w-full object-cover lg:absolute lg:inset-0 lg:h-full" />

        <motion.div variants={cardIn} className="card relative m-3 bg-cream p-5 sm:m-5 sm:p-7 lg:col-start-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <motion.p variants={detailIn} className="text-sm text-muted">
                {text.label}
              </motion.p>
              <motion.p variants={detailIn} className="mt-1 text-4xl font-semibold">
                <CountUp amount={total} />
              </motion.p>
              <motion.p variants={detailIn} className="mt-1 text-sm">
                {text.work}
              </motion.p>
            </div>
            <MovingPicture art={BillArt} className="w-28 rotate-3 bg-amber" />
          </div>

          <motion.h3 variants={detailIn} className="mt-7 text-sm font-semibold">
            {text.progress}
          </motion.h3>
          <motion.ol
            className="mt-3 grid grid-cols-4 gap-2"
            variants={stagger(cardStagger, 0.3)}
            initial="hidden"
            whileInView="shown"
            viewport={inView}
          >
            {text.stages.map((stage, index) => (
              <li key={stage} className="text-xs leading-snug">
                <span className="mb-2 flex h-16 items-end">
                  <motion.span
                    className={`block w-full origin-bottom rounded-t-md ${index === text.stages.length - 1 ? 'bg-orange' : 'bg-peach'}`}
                    style={{ height: `${(index + 1) * 25}%` }}
                    variants={{ hidden: { scaleY: 0 }, shown: { scaleY: 1, transition: { duration: 0.6, ease: easeOut } } }}
                  />
                </span>
                {stage}
              </li>
            ))}
          </motion.ol>

          <motion.div className="mt-7 flex items-center gap-4" initial="hidden" whileInView="shown" viewport={inView}>
            <MovingPicture art={PayArt} className="w-28 bg-peach" />
            <dl className="flex-1 space-y-4 text-sm">
            {[
              { label: text.paid, amount: paid, color: 'bg-leaf' },
              { label: text.due, amount: total - paid, color: 'bg-orange' },
            ].map((row) => (
              <div key={row.label}>
                <div className="flex justify-between">
                  <dt>{row.label}</dt>
                  <dd className="font-semibold">
                    <CountUp amount={row.amount} />
                  </dd>
                </div>
                <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-sand">
                  <motion.div
                    className={`h-full origin-left rounded-full ${row.color}`}
                    style={{ width: `${(row.amount / total) * 100}%` }}
                    variants={{ hidden: { scaleX: 0 }, shown: { scaleX: 1, transition: { duration: 1, ease: easeOut } } }}
                  />
                </div>
              </div>
            ))}
            </dl>
          </motion.div>

          <motion.p variants={popIn} initial="hidden" whileInView="shown" viewport={inView} className="card mt-7 bg-orange p-4 text-sm font-medium">
            {text.note}
          </motion.p>
        </motion.div>
      </motion.div>
    </section>
  )
}
