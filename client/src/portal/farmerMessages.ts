import { formatMoney } from '../rates.ts'
import { labels } from './labels.ts'
import type { Invoice } from './manager/office.ts'
import type { Loan } from './manager/tools.ts'
import type { Booking } from './operator/work.ts'

const hindi = (value: string) => labels[value]?.[1] ?? value
const hindiDay = (time: string) => new Date(time).toLocaleDateString('hi-IN', { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })

/** "सुबह 6 बजे", or "सुबह 6:30 बजे" */
function hindiTime(time: string) {
  const [hour, minute] = new Date(time).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }).split(':').map(Number)
  const part = hour < 12 ? 'सुबह' : hour < 16 ? 'दोपहर' : hour < 20 ? 'शाम' : 'रात'
  return `${part} ${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, '0')}` : ''} बजे`
}
const letter = (name: string, text: string) => [`नमस्ते ${name} जी,`, text, '- धरती एग्री रेंटल्स'].join('\n')

/** The Hindi message for a booking as it stands now. `place` is its number in the queue. */
export function bookingMessage(booking: Booking, place: number | null) {
  const work = hindi(booking.service)
  const operator = booking.resources.find(({ kind }) => kind === 'operator')?.name
  if (booking.start_at && booking.end_at && booking.units && booking.status !== 'queued') {
    return letter(booking.farmer.name, `${work} की बुकिंग ${hindiDay(booking.start_at)} से ${hindiDay(booking.end_at)} तक पक्की है। ${booking.units} ${hindi(booking.units === 1 ? booking.basis : `${booking.basis}s`)} × ${formatMoney(booking.rate)} = ${formatMoney(String(booking.units * Number(booking.rate)))}।${operator ? ` ऑपरेटर: ${operator}।` : ''}`)
  }
  if (booking.start_at && booking.status !== 'queued') {
    return letter(booking.farmer.name, `${work} की बुकिंग ${hindiDay(booking.start_at)} को ${hindiTime(booking.start_at)} के लिए पक्की है। दर ${formatMoney(booking.rate)} प्रति ${hindi(booking.basis)} है।${operator ? ` ऑपरेटर: ${operator}।` : ''}`)
  }
  const waiting = `${work} के लिए कतार में आपका नंबर ${place} है।`
  return letter(booking.farmer.name, booking.wait_reason ? `आपकी बुकिंग आगे बढ़ानी पड़ी है। ${waiting} नई तारीख़ जल्द बताएँगे।` : waiting)
}

export const rainMessage = (booking: Booking) =>
  letter(booking.farmer.name, `${hindiDay(booking.start_at!)} की ${hindi(booking.service)} की बुकिंग आगे बढ़ानी पड़ी है। आपका नंबर वही रहेगा। नई तारीख़ जल्द बताएँगे।`)

export const breakdownMessage = (booking: Booking) =>
  letter(booking.farmer.name, `मशीन ख़राब होने से ${hindiDay(booking.start_at!)} को ${hindi(booking.service)} नहीं आ पाएगा। आपका नंबर वही रहेगा। नया समय जल्द बताएँगे।`)

export const cancelledMessage = (booking: Booking, wasAt: string | null) =>
  letter(booking.farmer.name, `${wasAt ? `${hindiDay(wasAt)} की ` : ''}${hindi(booking.service)} की बुकिंग रद्द कर दी गई है। दोबारा चाहिए तो हमें फ़ोन करें।`)

export const strawMessage = (farmer: { name: string }, rate: string) =>
  letter(farmer.name, `कटाई के बाद खेत में पराली न जलाएँ। पकड़े जाने पर किसान सम्मान निधि और MSP बिक्री एक साल के लिए बंद हो सकती है। स्ट्रॉ रीपर से भूसा बनवाएँ: ${formatMoney(rate)} प्रति एकड़।`)

export const toolMessage = (loan: Loan) =>
  letter(
    loan.farmer.name,
    loan.status === 'overdue'
      ? `${hindi(loan.tool.kind)} ${loan.tool.code} ${hindiDay(loan.due_on)} को लौटाना था। ${loan.late_days} दिन की देर हो गई है। देर का ${formatMoney(loan.late_rate)} प्रति दिन लग रहा है। कृपया आज लौटाएँ।`
      : `${hindi(loan.tool.kind)} ${loan.tool.code} लौटाने की तारीख़ ${hindiDay(loan.due_on)} है। देर होने पर ${formatMoney(loan.late_rate)} प्रति दिन लगेगा।`,
  )

const billLines = (invoice: Invoice) => {
  const jobs = invoice.lines.map((line) => `${hindi(line.service)}: ${Number(line.quantity)} ${hindi(line.basis)} × ${formatMoney(line.rate)} = ${formatMoney(line.amount)}`)
  const tools = invoice.tools.map((tool) => {
    const parts = [`किराया ${formatMoney(tool.hire)}`, tool.late_days && `${tool.late_days} दिन देर ${formatMoney(tool.late_charge)}`, Number(tool.extra_damage) && `जमा से ज़्यादा नुक़सान ${formatMoney(tool.extra_damage)}`]
    return `${hindi(tool.kind)} ${tool.code}: ${parts.filter(Boolean).join(' + ')} = ${formatMoney(tool.amount)}`
  })
  return invoice.old_due ? ['पुराने खाते का बकाया'] : [...jobs, ...tools]
}

/** The whole bill, one line for each job and tool. */
export function billMessage(invoice: Invoice) {
  const rest = invoice.status === 'paid' ? 'पूरा भुगतान मिल गया। धन्यवाद!' : `मिले ${formatMoney(invoice.paid)}, बाकी ${formatMoney(invoice.balance)}।`
  return letter(invoice.farmer.name, [`बिल INV-${invoice.id}`, ...billLines(invoice), `कुल ${formatMoney(invoice.total)}। ${rest}`].join('\n'))
}

/** Everything a farmer owes in one message. */
export const statementMessage = (name: string, invoices: Invoice[], owed: string) =>
  letter(name, [...invoices.flatMap((invoice) => [`बिल INV-${invoice.id} (बाकी ${formatMoney(invoice.balance)})`, ...billLines(invoice)]), `कुल देना है: ${formatMoney(owed)}।`].join('\n'))

export const reminderMessage = (invoice: Invoice) => letter(invoice.farmer.name, `बिल INV-${invoice.id} में ${formatMoney(invoice.balance)} बाकी हैं। कृपया जल्द भुगतान करें।`)
