import { motion } from 'motion/react'
import { Navigate, useParams } from 'react-router'
import { PillLink } from '../components/PillLink'
import { Card } from '../components/Card'
import { BodyText, Heading } from '../components/Words'
import type { Content } from '../content'
import { blurIn, detailIn, popIn, stagger } from '../motion'
import { roles } from '../signInForm'

/** Holds the place of a portal until its real pages are built. */
export function PortalComingPage({ text }: { text: Content }) {
  const params = useParams()
  const role = roles.find((name) => name === params.role)
  if (!role) return <Navigate to="/sign-in" replace />

  const page = text.portalPage

  return (
    <div className="mx-auto max-w-3xl px-4 pt-16 pb-32 text-center sm:pt-24">
      <motion.div variants={popIn} initial="hidden" animate="shown" className="mx-auto w-fit">
        <p className="-rotate-2 rounded-full bg-amber px-3 py-1 text-xs font-semibold">{page.tag}</p>
      </motion.div>
      <Heading as="h1" lines={[page.titles[role]]} className="mt-5" />
      <BodyText className="mx-auto mt-5 max-w-md">{page.body}</BodyText>
      <Card className="mx-auto mt-8 w-fit bg-cream px-6 py-4">
        <motion.p variants={detailIn} className="font-medium">
          {text.signInPage.roles[role].sees}
        </motion.p>
      </Card>
      <motion.div variants={stagger(0.12, 0.5)} initial="hidden" animate="shown" className="mt-9 flex flex-wrap justify-center gap-3">
        <motion.div variants={blurIn} className="blur-in">
          <PillLink href="/sign-in">{page.otherRole}</PillLink>
        </motion.div>
        <motion.div variants={blurIn} className="blur-in">
          <PillLink href="/" style="dashed">
            {page.home}
          </PillLink>
        </motion.div>
      </motion.div>
    </div>
  )
}
