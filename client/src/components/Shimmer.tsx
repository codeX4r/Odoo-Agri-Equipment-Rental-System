/** The shape of a page while its records load. Inside a card only the lines show. */
export function ContentShimmer() {
  return (
    <div aria-hidden className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 [.card_&]:hidden">
        {[0, 1, 2, 3].map((place) => (
          <div key={place} className="shimmer h-28 rounded-card" />
        ))}
      </div>
      <div className="space-y-4 rounded-card bg-white/55 p-5 [.card_&]:bg-transparent [.card_&]:p-0">
        <div className="shimmer h-6 w-44 max-w-full rounded-full" />
        {['w-full', 'w-11/12', 'w-full', 'w-4/5'].map((width, place) => (
          <div key={place} className={`shimmer h-9 rounded-lg ${width}`} />
        ))}
      </div>
    </div>
  )
}

/** A whole portal before its code or the sign-in check has arrived. */
export function PortalShimmer() {
  return (
    <div role="status" aria-label="Loading / लोड हो रहा है" className="min-h-screen lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
      <div className="flex min-h-16 items-center gap-3 border-b border-ink/25 px-4 sm:px-6 lg:col-span-2">
        <img src="/favicon.svg" alt="" className="size-8" />
        <span className="text-xl font-semibold tracking-tight">Dharti</span>
        <span className="shimmer ms-auto h-10 w-32 rounded-full" />
        <span className="shimmer size-10 rounded-full" />
      </div>
      <div className="space-y-3 border-e border-ink/25 bg-sand/60 p-4 max-lg:hidden">
        {[0, 1, 2, 3, 4, 5, 6].map((place) => (
          <div key={place} className="shimmer h-8 rounded-lg" />
        ))}
      </div>
      <div className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="shimmer mb-6 h-10 w-64 max-w-full rounded-lg" />
        <ContentShimmer />
      </div>
    </div>
  )
}
