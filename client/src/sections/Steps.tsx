import { motion } from 'motion/react'
import { MovingPicture } from '../components/MovingPicture'
import { BodyText, Heading } from '../components/Words'
import type { Content } from '../content'
import { cardIn, detailIn, detailStagger, easeOut, inView, pictureIn, popIn, stagger } from '../motion'
import { BillArt, CalendarArt, PayArt, PhoneArt } from '../portal/art'

const colors = ['bg-peach', 'bg-amber', 'bg-sky', 'bg-cream']
const pictures = [PhoneArt, CalendarArt, BillArt, PayArt]

export function Steps({ text }: { text: Content['steps'] }) {
  return (
    <section id="how" className="mx-auto grid max-w-7xl scroll-mt-4 items-center gap-10 px-4 py-24 sm:px-8 sm:py-32 lg:grid-cols-[1.15fr_1fr_1fr]">
      <div>
        <Heading lines={text.title} />
        <BodyText className="mt-6 max-w-sm">{text.body}</BodyText>
      </div>

      <motion.div className="overflow-hidden rounded-2xl" variants={cardIn} initial="hidden" whileInView="shown" viewport={inView}>
        <motion.img
          src="/photos/harvester.webp"
          alt=""
          loading="lazy"
          width={960}
          height={1200}
          className="aspect-[4/3] w-full object-cover lg:aspect-[4/5]"
          variants={pictureIn}
        />
      </motion.div>

      <motion.ol className="relative space-y-6" variants={stagger(0.3, 0.3)} initial="hidden" whileInView="shown" viewport={inView}>
        <motion.span
          aria-hidden
          className="absolute top-8 bottom-8 left-1/2 w-1.5 origin-top rounded-full bg-leaf"
          variants={{ hidden: { scaleY: 0 }, shown: { scaleY: 1, transition: { duration: 1.1, delay: 0.4, ease: easeOut } } }}
        />
        {text.items.map((step, index) => (
          <motion.li key={step.title} variants={stagger(detailStagger)} className="relative flex gap-3">
            <motion.span variants={popIn} className={`grid size-9 shrink-0 place-items-center rounded-full border border-ink text-sm font-semibold shadow-hard ${colors[index]}`}>
              {index + 1}
            </motion.span>
            <motion.div variants={cardIn} className={`card flex flex-1 items-center gap-3 p-4 ${colors[index]}`}>
              <div className="flex-1">
                <motion.h3 variants={detailIn} className="text-lg leading-snug font-semibold">
                  {step.title}
                </motion.h3>
                <motion.p variants={detailIn} className="mt-1 text-sm leading-relaxed">
                  {step.body}
                </motion.p>
              </div>
              <MovingPicture art={pictures[index]} className="-mr-1 w-20 bg-sand" />
            </motion.div>
          </motion.li>
        ))}
      </motion.ol>
    </section>
  )
}
