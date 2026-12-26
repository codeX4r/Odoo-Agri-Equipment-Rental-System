import { formatRupees } from '../rates.ts'
import type { Data, Message } from './data.ts'
import { toTime } from './data.ts'
import { bookingOf, dueOf, farmerOf, queueOf, rateOf, totalOf } from './rules.ts'
import { labels } from './labels.ts'

/** The records store names in English letters. Farmers read their first name in Hindi. */
const hindiNames: Record<string, string> = {
  'Ramesh Patel': 'रमेश',
  'Sunita Chouhan': 'सुनीता',
  'Mohan Lal Patidar': 'मोहन लाल',
  'Iqbal Khan': 'इक़बाल',
  'Geeta Bai Malviya': 'गीता',
  'Rajesh Dangi': 'राजेश',
  'Kamla Solanki': 'कमला',
  'Harish Verma': 'हरीश',
  'Lakhan Parmar': 'लखन',
  'Savitri Yadav': 'सावित्री',
  'Arjun Kushwah': 'अर्जुन',
  'Nirmala Patidar': 'निर्मला',
}

const hindiDay = (day: string) => new Date(toTime(day)).toLocaleDateString('hi-IN', { day: 'numeric', month: 'long', timeZone: 'UTC' })

function hindiHour(hour: number) {
  const part = hour < 12 ? 'सुबह' : hour < 16 ? 'दोपहर' : 'शाम'
  return `${part} ${hour % 12 || 12} बजे`
}

const hindi = (value: string) => labels[value]?.[1] ?? value

/** The Hindi message a farmer receives. `ref` is the booking, bill or tool code. */
export function messageText(data: Data, { farmer_id, kind, ref }: Pick<Message, 'farmer_id' | 'kind' | 'ref'>) {
  const { name } = farmerOf(data, farmer_id)
  const id = Number(ref.split('-')[1])
  const greeting = `नमस्ते ${hindiNames[name] ?? name} जी,`
  const signature = '- धरती एग्री रेंटल्स'

  function body() {
    if (kind === 'straw')
      return `कटाई के बाद खेत में पराली न जलाएँ। पकड़े जाने पर किसान सम्मान निधि और MSP बिक्री एक साल के लिए बंद हो सकती है। स्ट्रॉ रीपर से भूसा बनवाएँ: ${formatRupees(rateOf(data, 'straw_reaper').rate)} प्रति एकड़।`

    if (kind === 'tool') {
      const loan = data.toolLoans.findLast((item) => item.tool === ref)!
      return `${ref} लौटाने की तारीख़ ${hindiDay(loan.due)} है। कृपया समय पर लौटाएँ। देर होने पर ₹300 प्रति दिन लगेगा।`
    }

    if (kind === 'bill' || kind === 'reminder') {
      const invoice = data.invoices.find((item) => item.id === id)!
      const due = formatRupees(dueOf(invoice))
      if (kind === 'reminder') return `${hindi(invoice.service)} के बिल ${ref} में ${due} बाकी हैं। कृपया जल्द भुगतान करें।`
      return `${hindi(invoice.service)} का बिल ${ref}: ${invoice.quantity} ${hindi(rateOf(data, invoice.service).basis)} × ${formatRupees(invoice.rate)} = ${formatRupees(totalOf(invoice))}। मिले ${formatRupees(invoice.paid)}, बाकी ${due}।`
    }

    const booking = bookingOf(data, id)
    const work = hindi(booking.service)
    if (kind === 'confirmed' && booking.start !== undefined) {
      const operator = data.operators.find(({ code }) => code === booking.operator)
      return `${work} की बुकिंग ${hindiDay(booking.date)} को ${hindiHour(booking.start)} के लिए पक्की है। दर ${formatRupees(booking.rate)} प्रति ${hindi(rateOf(data, booking.service).basis)} है। ऑपरेटर: ${operator?.name}।`
    }
    if (kind === 'breakdown') return `मशीन ख़राब होने से ${hindiDay(booking.date)} को ${work} नहीं आ पाएगा। आपका नंबर वही रहेगा। नया समय जल्द बताएँगे।`
    if (kind === 'rain') return `${hindiDay(booking.date)} की ${work} की बुकिंग आगे बढ़ानी पड़ी है। आपका नंबर वही रहेगा। नई तारीख़ जल्द बताएँगे।`
    return `${work} के लिए कतार में आपका नंबर ${queueOf(data).findIndex((item) => item.id === id) + 1} है।`
  }

  return [greeting, body(), signature].join('\n')
}
