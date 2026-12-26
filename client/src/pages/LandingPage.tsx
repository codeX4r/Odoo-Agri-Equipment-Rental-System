import type { Content } from '../content'
import { Bill } from '../sections/Bill'
import { Closing } from '../sections/Closing'
import { Comparison } from '../sections/Comparison'
import { Fairness } from '../sections/Fairness'
import { Faq } from '../sections/Faq'
import { Features } from '../sections/Features'
import { Hero } from '../sections/Hero'
import { Rates } from '../sections/Rates'
import { RequestDemo } from '../sections/RequestDemo'
import { Steps } from '../sections/Steps'

export function LandingPage({ text }: { text: Content }) {
  return (
    <>
      <Hero text={text} />
      <Rates text={text.rates} />
      <RequestDemo text={text.demo} />
      <Comparison text={text.comparison} />
      <div className="relative">
        <div aria-hidden className="clouds absolute inset-x-0 bottom-0 h-[460px] -scale-y-100 mask-t-from-60% opacity-70" />
        <div className="relative">
          <Steps text={text.steps} />
          <Features text={text.features} />
        </div>
      </div>
      <Bill text={text.bill} />
      <Fairness text={text.fairness} />
      <Faq text={text.faq} request={text.request} />
      <Closing text={text} />
    </>
  )
}
