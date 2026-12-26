import { useState } from 'react'

/** A photo from public/photos. Its frame shimmers until the photo has arrived. */
export function Photo({ name, className }: { name: string; className: string }) {
  const [isLoaded, setIsLoaded] = useState(false)
  return <img src={`/photos/${name}.webp`} alt="" loading="lazy" onLoad={() => setIsLoaded(true)} className={`object-cover ${isLoaded ? '' : 'shimmer'} ${className}`} />
}
