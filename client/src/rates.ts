/** Standard rates from docs/PRD.md. They will come from the server once Owner rates are built. */
export const rates = [
  { service: 'rotavator', rupees: 1000, photo: 'rotavator', confirmed: true },
  { service: 'seedDrill', rupees: 900, photo: 'seed-drill', confirmed: true },
  { service: 'harvester', rupees: 2000, photo: 'harvester', confirmed: true },
  { service: 'strawReaper', rupees: 800, art: 'straw-reaper', confirmed: false },
  { service: 'tool', rupees: 300, photo: 'sprayer', confirmed: true },
] as const

export const seedDrillRate = rates[1].rupees

const rupeeFormat = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
export const formatRupees = (amount: number) => rupeeFormat.format(amount)

const exactFormat = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', trailingZeroDisplay: 'stripIfInteger' })
/** Money from the server, such as "2700.00". Paise show only when there are some. */
export const formatMoney = (amount: string) => exactFormat.format(Number(amount))
