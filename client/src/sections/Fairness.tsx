import { motion } from 'motion/react'
import { Card } from '../components/Card'
import { MovingPicture } from '../components/MovingPicture'
import { Heading } from '../components/Words'
import type { Content } from '../content'
import { detailIn, pictureIn } from '../motion'
import { CameraArt, ChatArt, MapArt, TagArt } from '../portal/art'

const pictures = [TagArt, MapArt, CameraArt, ChatArt]

export function Fairness({ text }: { text: Content['fairness'] }) {
  return (
    <section className="px-4 py-24 sm:py-32">
      <Heading lines={text.title} className="text-center" />

      <ul className="mx-auto mt-14 grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {text.items.map((item, index) => (
          <Card key={item.title} as="li" index={index} className={`flex flex-col p-3 ${index === 2 ? 'bg-orange' : 'bg-sand'}`}>
            <div className="grow px-2 pt-2 pb-5">
              <motion.h3 variants={detailIn} className="text-lg font-semibold">
                {item.title}
              </motion.h3>
              <motion.p variants={detailIn} className="mt-2 text-sm leading-relaxed">
                {item.body}
              </motion.p>
            </div>
            <div className="relative">
              <div className="overflow-hidden rounded-lg">
                <motion.img variants={pictureIn} src={`/photos/${item.photo}-wide.webp`} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
              </div>
              <div className="absolute right-2 bottom-2">
                <MovingPicture art={pictures[index]} className="w-24 -rotate-3 bg-sky" />
              </div>
            </div>
          </Card>
        ))}
      </ul>
    </section>
  )
}
