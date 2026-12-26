import { motion } from 'motion/react'
import { useState } from 'react'
import { MovingPicture } from '../components/MovingPicture'
import { PillLink } from '../components/PillLink'
import { BodyText, Heading } from '../components/Words'
import type { Content } from '../content'
import { easeOut, riseIn, stagger, wordStagger } from '../motion'
import { HarvesterArt } from '../portal/art'

export function Faq({ text, request }: { text: Content['faq']; request: string }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0)

  return (
    <section id="faq" className="scroll-mt-4 px-4 py-24 sm:py-32">
      <Heading lines={text.title} className="text-center" />
      <BodyText className="mt-4 text-center">{text.body}</BodyText>

      <motion.div
        className="mx-auto mt-10 max-w-2xl space-y-3"
        variants={stagger(wordStagger)}
        initial="hidden"
        whileInView="shown"
        viewport={{ once: true, amount: 0.2 }}
      >
        {text.items.map((item, index) => {
          const open = index === openIndex
          return (
            <motion.div
              key={item.question}
              variants={riseIn}
              className={`rounded-card border transition-colors ${open ? 'border-ink bg-orange shadow-hard' : 'border-transparent bg-sand'}`}
            >
              <h3>
                <button
                  type="button"
                  id={`question-${index}`}
                  aria-expanded={open}
                  aria-controls={`answer-${index}`}
                  onClick={() => setOpenIndex(open ? null : index)}
                  className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-4 px-5 py-3 text-left font-semibold"
                >
                  {item.question}
                  <span aria-hidden className={`text-xl transition-transform ${open ? 'rotate-45' : ''}`}>
                    +
                  </span>
                </button>
              </h3>
              <motion.div
                id={`answer-${index}`}
                role="region"
                aria-labelledby={`question-${index}`}
                inert={!open}
                className="overflow-hidden"
                initial={false}
                animate={{ height: open ? 'auto' : 0, opacity: open ? 1 : 0 }}
                transition={{ duration: 0.3, ease: easeOut }}
              >
                <p className="px-5 pb-5 leading-relaxed">{item.answer}</p>
              </motion.div>
            </motion.div>
          )
        })}

        <motion.div variants={riseIn} className="flex flex-wrap items-center justify-between gap-4 rounded-card bg-peach/60 px-5 py-4">
          <div className="flex items-center gap-4">
            <MovingPicture art={HarvesterArt} className="w-24 bg-amber" />
            <div>
              <p className="font-semibold">{text.more}</p>
              <p className="text-sm">{text.moreBody}</p>
            </div>
          </div>
          <PillLink href="/request">{request}</PillLink>
        </motion.div>
      </motion.div>
    </section>
  )
}
