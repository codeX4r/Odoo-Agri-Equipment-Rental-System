import { motion } from 'motion/react'
import { Art } from '../components/Art'
import { Card } from '../components/Card'
import { BodyText, Heading } from '../components/Words'
import type { Content } from '../content'
import { detailIn, pictureIn } from '../motion'
import { formatRupees, rates } from '../rates'

export function Rates({ text }: { text: Content['rates'] }) {
  return (
    <section id="rates" className="mx-auto max-w-7xl scroll-mt-4 px-4 py-20 sm:px-8 sm:py-28">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <Heading lines={text.title} />
        <BodyText className="max-w-xs">{text.body}</BodyText>
      </div>

      <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {rates.map((rate, index) => {
          const machine = text.machines[rate.service]
          return (
            <Card key={rate.service} as="li" index={index} className="flex gap-4 bg-sand p-3 sm:block">
              <div className="w-28 shrink-0 overflow-hidden rounded-lg bg-peach/60 sm:aspect-[4/3] sm:w-full">
                <motion.div variants={pictureIn} className="size-full">
                  {'photo' in rate ? (
                    <img src={`/photos/${rate.photo}.webp`} alt="" className="size-full object-cover" />
                  ) : (
                    <Art name={rate.art} />
                  )}
                </motion.div>
              </div>
              <div className="py-1 sm:px-2 sm:pt-4 sm:pb-2">
                <motion.h3 variants={detailIn} className="text-lg leading-snug font-semibold">
                  {machine.name}
                </motion.h3>
                <motion.p variants={detailIn} className="mt-2 text-sm">
                  <span className="text-2xl font-semibold">{formatRupees(rate.rupees)}</span> / {machine.unit}
                </motion.p>
                <motion.p variants={detailIn} className="mt-2 text-sm leading-relaxed text-muted">
                  {machine.note}
                </motion.p>
                {!rate.confirmed && (
                  <motion.p variants={detailIn} className="mt-2 text-xs font-semibold">
                    {text.unconfirmed}
                  </motion.p>
                )}
              </div>
            </Card>
          )
        })}
      </ul>

      <BodyText className="mt-6 text-sm">{text.tax}</BodyText>
    </section>
  )
}
