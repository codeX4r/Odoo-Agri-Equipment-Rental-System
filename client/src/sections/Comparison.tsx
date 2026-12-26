import { motion } from 'motion/react'
import { Card } from '../components/Card'
import { MovingPicture } from '../components/MovingPicture'
import { Heading } from '../components/Words'
import type { Content } from '../content'
import { cardStagger, detailIn, easeOut, inView, popIn, stagger } from '../motion'
import { CalendarArt, KhataArt } from '../portal/art'

const stickerStyles = [
  '-top-7 left-0 -rotate-6 bg-amber',
  '-right-12 -bottom-8 rotate-6 bg-sky sm:top-1/2 sm:right-auto sm:bottom-auto sm:left-full',
  '-bottom-8 -left-12 -rotate-3 bg-orange sm:left-0',
]

export function Comparison({ text }: { text: Content['comparison'] }) {
  return (
    <section className="px-4 py-24 sm:py-32">
      <div className="relative mx-auto w-fit text-center">
        <Heading lines={text.title} />
        <motion.div variants={stagger(cardStagger, 0.5)} initial="hidden" whileInView="shown" viewport={inView}>
          {text.stickers.map((sticker, index) => (
            <motion.p key={sticker} variants={popIn} className={`absolute rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap ${stickerStyles[index]}`}>
              {sticker}
            </motion.p>
          ))}
        </motion.div>
      </div>

      <div className="relative mx-auto mt-20 max-w-4xl px-2 py-10 sm:px-14 sm:py-16">
        <motion.div
          aria-hidden
          className="blur-in absolute inset-0 rounded-3xl bg-cover bg-center"
          style={{ backgroundImage: 'url(/photos/field-wide.webp)' }}
          initial={{ opacity: 0, filter: 'blur(14px)' }}
          whileInView={{ opacity: 0.55, filter: 'blur(0px)' }}
          viewport={inView}
          transition={{ duration: 0.9, ease: easeOut }}
        />
        <div className="relative grid gap-16 sm:grid-cols-2 sm:gap-5">
          {[text.today, text.dharti].map((side, index) => (
            <Card key={side.title} index={index} className={`p-6 ${index === 0 ? 'bg-sand' : 'bg-cream'}`}>
              <MovingPicture art={index === 0 ? KhataArt : CalendarArt} className={`-mt-14 mb-4 w-28 ${index === 0 ? '-rotate-3 bg-peach' : 'rotate-3 bg-amber'}`} />
              <motion.h3 variants={detailIn} className="text-xl font-semibold">
                {side.title}
              </motion.h3>
              <motion.p variants={detailIn} className="mt-3 leading-relaxed text-muted">
                {side.body}
              </motion.p>
            </Card>
          ))}
        </div>
      </div>
    </section>
  )
}
