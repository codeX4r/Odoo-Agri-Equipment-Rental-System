import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { rollIn } from '../motion'
import { formatMoney } from '../rates'

/** Money whose digits roll when it changes. Digits that stay the same stand still. */
export function RollingMoney({ amount }: { amount: string }) {
  const [previous, setPrevious] = useState(amount)
  const [rising, setRising] = useState(true)
  if (amount !== previous) {
    setPrevious(amount)
    setRising(Number(amount) > Number(previous))
  }

  const text = formatMoney(amount)

  return (
    <span className="whitespace-nowrap tabular-nums">
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {[...text].map((character, index) => (
          // Counted from the right, so the units stay the units when the amount gets longer.
          <span key={text.length - index} className="inline-grid">
            <AnimatePresence custom={rising}>
              <motion.span key={character} custom={rising} variants={rollIn} initial="entering" animate="resting" exit="leaving" className="[grid-area:1/1]">
                {character}
              </motion.span>
            </AnimatePresence>
          </span>
        ))}
      </span>
    </span>
  )
}
