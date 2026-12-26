import type { Transition, Variants } from 'motion/react'

/* Shared motion values. docs/DESIGN.md explains when to use each one. */
export const easeOut = [0.22, 1, 0.36, 1] as const
export const spring: Transition = { type: 'spring', stiffness: 210, damping: 17 }
export const wordStagger = 0.07
export const cardStagger = 0.14
export const detailStagger = 0.09
export const bodyStagger = 0.02
export const formStagger = 0.05

/** Start scroll animations once, when part of the element is on screen. */
export const inView = { once: true, amount: 0.35 } as const

/** Start time in seconds of each step in the hero intro. */
export const heroTiming = {
  nav: 0,
  tag: 0.15,
  headline: 0.3,
  body: 0.75,
  buttons: 1,
  photos: 0.9,
  farmer: 1.25,
  floatingTags: 1.7,
}

export const stagger = (each: number, delay = 0): Variants => ({
  hidden: {},
  shown: { transition: { staggerChildren: each, delayChildren: delay } },
})

export const blurIn: Variants = {
  hidden: { opacity: 0, y: 18, filter: 'blur(12px)' },
  shown: {
    opacity: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: { duration: 0.6, ease: easeOut },
  },
}

export const popIn: Variants = {
  hidden: { opacity: 0, scale: 0.5, rotate: -14 },
  shown: { opacity: 1, scale: 1, rotate: 0, transition: spring },
}

/** One part inside a card or form: a label, a title, a line of text or a field. */
export const detailIn: Variants = {
  hidden: { opacity: 0, y: 12, filter: 'blur(6px)' },
  shown: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.45, ease: easeOut } },
}

/** A picture inside a card settles from slightly larger. Its frame must hide the overflow. */
export const pictureIn: Variants = {
  hidden: { opacity: 0, scale: 1.18 },
  shown: { opacity: 1, scale: 1, transition: { duration: 0.8, ease: easeOut } },
}

/** Rises, then reveals its parts. `custom` is the delay in seconds. */
export const cardIn: Variants = {
  hidden: { opacity: 0, y: 44 },
  shown: (delay = 0) => ({
    opacity: 1,
    y: 0,
    transition: { ...spring, delay, delayChildren: delay + 0.15, staggerChildren: detailStagger },
  }),
}

export const riseIn: Variants = {
  hidden: { opacity: 0, y: 44 },
  shown: { opacity: 1, y: 0, transition: spring },
}

/* Staff screens use the same steps with shorter times, because people open them many times a day. */
export const panelStagger = 0.04

/** A staff card. `custom` is the delay in seconds. */
export const panelIn: Variants = {
  hidden: { opacity: 0, y: 16 },
  shown: (delay = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.3, ease: easeOut, delay, delayChildren: delay + 0.08, staggerChildren: 0.03 },
  }),
}

/** One line or figure inside a staff card. */
export const rowIn: Variants = {
  hidden: { opacity: 0, y: 6, filter: 'blur(4px)' },
  shown: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.25, ease: easeOut } },
}

export const barIn: Variants = {
  hidden: { scaleX: 0 },
  shown: { scaleX: 1, transition: { duration: 0.4, ease: easeOut } },
}

export const columnIn: Variants = {
  hidden: { scaleY: 0 },
  shown: { scaleY: 1, transition: { duration: 0.4, ease: easeOut } },
}

/** A bill feeds out of its slot. `custom` is the delay in seconds. */
export const paperIn: Variants = {
  hidden: { y: '-100%' },
  shown: (delay = 0) => ({ y: 0, transition: { duration: 0.8, ease: easeOut, delay, delayChildren: delay + 0.15, staggerChildren: 0.05 } }),
}

/** Lands on a bill after the paper has stopped. */
export const stampIn: Variants = {
  hidden: { opacity: 0, scale: 1.9, rotate: -14 },
  shown: { opacity: 1, scale: 1, rotate: -8, transition: { ...spring, delay: 0.7 } },
}

/** A value that changes in place. `custom` is whether it went up: the new one then rises from below, otherwise it drops from above. */
export const rollIn: Variants = {
  entering: (rising: boolean) => ({ opacity: 0, y: rising ? '70%' : '-70%', filter: 'blur(3px)' }),
  resting: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { ...spring, filter: { duration: 0.2 } } },
  leaving: (rising: boolean) => ({ opacity: 0, y: rising ? '-70%' : '70%', filter: 'blur(3px)', transition: { duration: 0.18, ease: easeOut } }),
}
