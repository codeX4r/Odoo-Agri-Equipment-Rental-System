import { motion } from 'motion/react'
import { Farmer } from '../components/Farmer'
import { MovingPicture } from '../components/MovingPicture'
import { PhotoRing } from '../components/PhotoRing'
import { PillLink } from '../components/PillLink'
import { BodyText, HeroTitle } from '../components/Words'
import type { Content } from '../content'
import { blurIn, heroTiming, popIn, spring, stagger } from '../motion'
import { BillArt, OperatorArt, PayArt } from '../portal/art'

/** A slow hop. The shadow shrinks while the farmer is in the air. */
const hop = { duration: 2.6, repeat: Infinity, ease: 'easeInOut', delay: heroTiming.floatingTags } as const

const tagStyle = 'card w-28 bg-cream p-1.5 text-center text-xs font-medium sm:w-44 sm:p-2 sm:text-sm'

export function Hero({ text }: { text: Content }) {
  const { hero } = text

  return (
    <section className="relative">
      <div className="relative z-10 mx-auto max-w-6xl px-4 pt-8 text-center sm:pt-12">
        <motion.div className="mb-5" variants={stagger(0, heroTiming.tag)} initial="hidden" animate="shown">
          <motion.div variants={popIn} className="inline-block">
            <p className="-rotate-3 rounded-full border border-ink bg-cream px-4 py-1.5 text-xs font-medium shadow-hard sm:text-sm">{hero.tag}</p>
          </motion.div>
        </motion.div>

        <HeroTitle lines={hero.title} delay={heroTiming.headline} />

        <BodyText className="mx-auto mt-6 max-w-xl" delay={heroTiming.body}>
          {hero.body}
        </BodyText>
        <motion.div variants={stagger(0, heroTiming.buttons)} initial="hidden" animate="shown">
          <motion.div variants={blurIn} className="blur-in mt-7 flex flex-wrap justify-center gap-3">
            <PillLink href="/request">{text.request}</PillLink>
            <PillLink href="/#contact" style="dashed">
              {text.whatsapp}
            </PillLink>
          </motion.div>
        </motion.div>
      </div>

      <div className="relative mx-auto mt-6 h-[560px] max-w-[1700px] overflow-x-clip sm:mt-2 sm:h-[640px]">
        <div className="absolute inset-x-0 top-14 sm:top-20">
          <PhotoRing delay={heroTiming.photos} />
        </div>

        <motion.div
          className="absolute top-6 left-1/2 z-10 -ml-[165px] h-[450px] w-[330px] sm:top-0 sm:-ml-[202px] sm:h-[550px] sm:w-[404px]"
          initial={{ opacity: 0, y: 170, scale: 0.85 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ ...spring, delay: heroTiming.farmer }}
        >
          <motion.div className="size-full" animate={{ y: [0, -14, 0] }} transition={hop}>
            <Farmer />
          </motion.div>
        </motion.div>
        <motion.div
          aria-hidden
          className="absolute bottom-3 left-1/2 -ml-26 h-5 w-52 rounded-[50%] bg-ink/25 blur-md sm:bottom-9"
          animate={{ scale: [1, 0.86, 1] }}
          transition={hop}
        />

        <motion.div variants={stagger(0.15, heroTiming.floatingTags)} initial="hidden" animate="shown">
          <motion.div variants={popIn} className="absolute top-0 left-3 z-20 sm:top-12 sm:left-[14%]">
            <div className={`${tagStyle} rotate-6`}>
              <MovingPicture art={OperatorArt} className="w-full bg-sky" />
              <p className="pt-1.5">{hero.leftTag}</p>
            </div>
          </motion.div>
          <motion.div variants={popIn} className="absolute top-0 right-3 z-20 sm:top-10 sm:right-[14%]">
            <div className={`${tagStyle} -rotate-6`}>
              <MovingPicture art={PayArt} className="w-full bg-peach" />
              <p className="pt-1.5">{hero.rightTag}</p>
            </div>
          </motion.div>
          <motion.div variants={popIn} className="absolute bottom-36 left-1/2 z-20 -ml-36 w-72 sm:bottom-40">
            <div className="card flex -rotate-2 items-center gap-3 bg-cream p-3">
              <MovingPicture art={BillArt} className="-mt-9 w-24 -rotate-6 bg-orange" />
              <div>
                <p className="font-semibold">{hero.noteTitle}</p>
                <p className="text-xs text-muted">{hero.noteBody}</p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}
