import { motion } from 'motion/react'
import { MovingPicture } from '../components/MovingPicture'
import { PillLink } from '../components/PillLink'
import { Card } from '../components/Card'
import { BodyText, Heading } from '../components/Words'
import { samplePhone, type Content } from '../content'
import { blurIn, cardStagger, detailIn, inView, popIn, riseIn, stagger } from '../motion'
import { PhoneArt } from '../portal/art'

const photos = [
  { name: 'egrets', size: 'mt-10 h-24 sm:h-36' },
  { name: 'sowing', size: 'mt-5 h-32 sm:h-48' },
  { name: 'harvester', size: 'h-44 sm:h-64' },
  { name: 'rotavator', size: 'mt-5 h-32 sm:h-48' },
  { name: 'grain', size: 'mt-10 h-24 sm:h-36' },
]

export function Closing({ text }: { text: Content }) {
  const { closing } = text

  return (
    <section id="contact" className="scroll-mt-4 px-4 pt-20 pb-28 text-center">
      <motion.div
        aria-hidden
        className="mx-auto mb-8 flex max-w-3xl justify-center gap-2 sm:gap-3"
        variants={stagger(cardStagger)}
        initial="hidden"
        whileInView="shown"
        viewport={{ once: true, amount: 0.3 }}
      >
        {photos.map((photo) => (
          <motion.img
            key={photo.name}
            src={`/photos/${photo.name}.webp`}
            alt=""
            loading="lazy"
            variants={riseIn}
            className={`w-1/5 min-w-0 rounded-xl object-cover ${photo.size}`}
          />
        ))}
      </motion.div>

      <Heading lines={closing.title} />
      <BodyText className="mx-auto mt-4 max-w-md">{closing.body}</BodyText>
      <Card className="mx-auto mt-8 flex w-fit items-center gap-4 bg-amber p-3 pr-6">
        <MovingPicture art={PhoneArt} className="w-24 -rotate-3 bg-sky" />
        <div>
          <motion.p variants={detailIn} className="text-sm">
            {closing.phone}
          </motion.p>
          <motion.p variants={popIn} className="mt-1 text-2xl font-semibold tabular-nums sm:text-3xl">
            {samplePhone}
          </motion.p>
        </div>
      </Card>
      <motion.div variants={blurIn} initial="hidden" whileInView="shown" viewport={inView} className="blur-in mt-7 flex flex-wrap justify-center gap-3">
        <PillLink href="/request">{text.request}</PillLink>
        <PillLink href="/#how" style="dashed">
          {text.howItWorks}
        </PillLink>
      </motion.div>
    </section>
  )
}
