import { motion } from 'motion/react'
import { useState } from 'react'
import { MovingPicture } from '../components/MovingPicture'
import { Heading } from '../components/Words'
import type { Content } from '../content'
import { detailIn, detailStagger, spring } from '../motion'
import { BillArt, OfflineArt, OperatorArt, QueueArt, RainArt } from '../portal/art'

/** In the order of the features in content.ts. */
const pictures = [RainArt, QueueArt, OperatorArt, OfflineArt, BillArt]
const paints = ['bg-sky', 'bg-peach', 'bg-cream', 'bg-amber', 'bg-sky']

/** Card width plus gap, matching the xl classes below. */
const cardStep = 230 + 14

/** Cards rise as one stack, then fan out. Phones show a plain list so every card stays readable. */
export function Features({ text }: { text: Content['features'] }) {
  const [wideScreen] = useState(() => window.matchMedia('(min-width: 80rem)').matches)
  const middle = (text.items.length - 1) / 2

  return (
    <section id="features" className="scroll-mt-4 overflow-x-clip px-4 py-24 sm:py-32">
      <Heading lines={text.title} className="text-center" />

      <motion.ul
        className="mx-auto mt-16 flex max-w-7xl flex-col gap-4 xl:flex-row xl:justify-center xl:gap-[14px] xl:pb-16"
        initial="hidden"
        whileInView="shown"
        viewport={{ once: true, amount: 0.2 }}
      >
        {text.items.map((feature, index) => {
          const offset = index - middle
          return (
            <motion.li
              key={feature.title}
              className="xl:w-[230px]"
              style={{ zIndex: 5 - Math.abs(offset) }}
              variants={{
                hidden: { opacity: 0, y: 120 },
                shown: { opacity: 1, y: 0, transition: { ...spring, delay: Math.abs(offset) * 0.08, delayChildren: (wideScreen ? 0.6 : 0.15) + index * 0.07, staggerChildren: detailStagger } },
              }}
            >
              <motion.div
                variants={wideScreen ? { hidden: { x: -offset * cardStep }, shown: { x: 0, y: offset ** 2 * 12, rotate: offset * 5, transition: { ...spring, delay: 0.45 } } } : {}}
                className={`card flex h-full flex-col gap-4 p-5 xl:min-h-72 xl:justify-between ${offset === 0 ? 'bg-orange' : 'bg-cream'}`}
              >
                <MovingPicture art={pictures[index]} className={`w-36 xl:w-full ${paints[index]}`} />
                <div>
                  <motion.h3 variants={detailIn} className="text-xl font-semibold">
                    {feature.title}
                  </motion.h3>
                  <motion.p variants={detailIn} className="mt-2 text-sm leading-relaxed">
                    {feature.body}
                  </motion.p>
                </div>
              </motion.div>
            </motion.li>
          )
        })}
      </motion.ul>
    </section>
  )
}
