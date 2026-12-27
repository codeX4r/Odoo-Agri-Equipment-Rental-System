import { motion } from 'motion/react'
import { Link } from 'react-router'
import type { Content } from '../content'
import { easeOut, stagger, wordStagger } from '../motion'

export function Footer({ text }: { text: Content }) {
  const { closing } = text

  return (
    <footer className="overflow-hidden px-4 sm:px-8">
      <div className="flex flex-wrap justify-between gap-x-6 text-sm font-medium">
        {text.nav.links.map((link) => (
          <Link key={link.href} to={link.href} className="inline-flex min-h-11 items-center hover:underline">
            {link.label}
          </Link>
        ))}
        <a href="/photo-credits.html" className="inline-flex min-h-11 items-center hover:underline">
          {closing.credits}
        </a>
      </div>
      <p className="mt-2 text-sm text-muted">
        {closing.place}
      </p>

      <motion.p
        aria-hidden
        className="mt-6 flex justify-between text-[7.2vw] leading-[0.78] font-semibold"
        variants={stagger(wordStagger)}
        initial="hidden"
        whileInView="shown"
        viewport={{ once: true, amount: 0.2 }}
      >
        {[...'DHARTI AGRI RENTALS'].map((letter, index) => (
          <motion.span
            key={index}
            className="bg-linear-to-b from-peach/30 via-orange to-peach/30 bg-clip-text text-transparent"
            variants={{ hidden: { opacity: 0, y: '60%' }, shown: { opacity: 1, y: 0, transition: { duration: 0.8, ease: easeOut } } }}
          >
            {letter === ' ' ? '\u00a0' : letter}
          </motion.span>
        ))}
      </motion.p>
    </footer>
  )
}
