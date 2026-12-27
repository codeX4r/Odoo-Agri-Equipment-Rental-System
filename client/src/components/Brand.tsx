/** The logo with the full business name. On phones the name takes two short lines, so the buttons beside it still fit. */
export function Brand() {
  return (
    <>
      <img src="/favicon.svg" alt="" className="size-8 shrink-0" />
      <span className="text-lg leading-none font-semibold tracking-tight sm:text-xl sm:whitespace-nowrap">
        Dharti <span className="max-sm:mt-0.5 max-sm:block max-sm:text-xs max-sm:tracking-normal max-sm:whitespace-nowrap">Agri Rentals</span>
      </span>
    </>
  )
}
