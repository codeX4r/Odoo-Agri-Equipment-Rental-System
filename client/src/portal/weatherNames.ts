import type { Words } from './data'

export type Sky = 'clear' | 'partly' | 'cloudy' | 'fog' | 'rain' | 'storm'
type Day = { date: string; low: number; high: number; rain: number; sky: Sky }
export type WeekWeather = { city: string; now: { temp: number; sky: Sky; night: boolean }; days: Day[] }

/** Rain is likely from this chance on, in percent. */
export const WET = 50

export const skyNames: Record<Sky, Words> = {
  clear: ['Sunny', 'धूप'],
  partly: ['Partly cloudy', 'थोड़े बादल'],
  cloudy: ['Cloudy', 'बादल'],
  fog: ['Misty', 'धुंध'],
  rain: ['Rain', 'बारिश'],
  storm: ['Thunderstorm', 'गरज के साथ बारिश'],
}
export const skyName = (sky: Sky, night: boolean): Words => (sky === 'clear' && night ? ['Clear sky', 'साफ़ आसमान'] : skyNames[sky])

export const cityNames: Record<string, Words> = { Indore: ['Indore', 'इंदौर'], Dewas: ['Dewas', 'देवास'], Ujjain: ['Ujjain', 'उज्जैन'] }

const day: Record<Sky, string> = {
  clear: 'from-[#8ccff8] to-[#e4f4fd]',
  partly: 'from-[#a5d6f4] to-[#e9f5fb]',
  cloudy: 'from-[#bcc8cf] to-[#e6e9e8]',
  fog: 'from-[#cfd2cc] to-[#f0ece1]',
  rain: 'from-[#8fb3c9] to-[#cfe0e8]',
  storm: 'from-[#33425a] to-[#5a6d85]',
}
/** The colours behind the text. White words only stand on the dark ones. */
export const sceneColors = (sky: Sky, night: boolean) => (night ? 'from-[#1c2b49] to-[#43597f] text-white' : `${day[sky]} ${sky === 'storm' ? 'text-white' : 'text-ink'}`)

export const suggestionLink = 'mt-1.5 flex min-h-10 lg:min-h-8.5 items-center justify-center rounded-full border border-ink/60 bg-white px-3 text-center font-semibold transition-colors hover:border-ink hover:bg-sand/50'

const office: [wet: Words, dry: Words] = [
  ['Rain can stop field work. Move the bookings of that day in time.', 'बारिश से खेत का काम रुक सकता है। उस दिन की बुकिंग समय पर आगे बढ़ाएँ।'],
  ['Dry days ahead. A good time to plan field work.', 'आगे सूखे दिन हैं। खेत का काम तय करने का अच्छा समय।'],
]
/** What staff can do about the week. Farmers get advice for their own crops instead. */
export const staffTips: Record<'manager' | 'owner' | 'operator' | 'mechanic', [wet: Words, dry: Words]> = {
  manager: office,
  owner: office,
  operator: [
    ['Rain is coming. Finish open fields first and keep the machine off wet soil.', 'बारिश आने वाली है। पहले चालू खेत पूरे करें और गीली मिट्टी में मशीन न ले जाएँ।'],
    ['Dry days ahead. Work can go on as planned.', 'आगे सूखे दिन हैं। काम तय समय पर हो सकता है।'],
  ],
  mechanic: [
    ['Rain is coming. Keep open machines and parts under cover.', 'बारिश आने वाली है। खुली मशीनें और पुर्ज़े ढककर रखें।'],
    ['Dry days ahead. A good time for service and repairs in the field.', 'आगे सूखे दिन हैं। सर्विस और खेत में मरम्मत का अच्छा समय।'],
  ],
}
