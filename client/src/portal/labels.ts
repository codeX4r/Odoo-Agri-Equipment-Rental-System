import type { Words } from './data'

/** Names of saved values. A value without an entry is shown as it was saved. */
export const labels: Record<string, Words> = {
  rotavator: ['Rotavator', 'रोटावेटर'],
  seed_drill: ['Seed drill', 'सीड ड्रिल'],
  harvester: ['Harvester', 'हार्वेस्टर'],
  straw_reaper: ['Straw reaper', 'स्ट्रॉ रीपर'],
  'straw reaper': ['Straw reaper', 'स्ट्रॉ रीपर'],
  tool: ['Small tool', 'छोटा औज़ार'],
  tractor: ['Tractor', 'ट्रैक्टर'],
  battery_sprayer: ['Battery sprayer', 'बैटरी स्प्रेयर'],
  water_pump: ['Water pump', 'पानी का पंप'],

  missed_call: ['Missed call', 'मिस्ड कॉल'],
  whatsapp: ['WhatsApp', 'WhatsApp'],
  call: ['Call', 'कॉल'],

  hour: ['hour', 'घंटा'],
  acre: ['acre', 'एकड़'],
  day: ['day', 'दिन'],
  bigha: ['bigha', 'बीघा'],
  Soybean: ['Soybean', 'सोयाबीन'],
  Wheat: ['Wheat', 'गेहूँ'],
  Other: ['Other', 'अन्य'],

  New: ['New', 'नया'],
  Callback: ['Call back', 'दोबारा कॉल'],
  Converted: ['Booked', 'बुक हुआ'],
  Closed: ['Closed', 'बंद'],
  Queued: ['In queue', 'कतार में'],
  Scheduled: ['Scheduled', 'तय'],
  'In progress': ['In progress', 'चल रहा है'],
  Completed: ['Completed', 'पूरा'],
  Cancelled: ['Cancelled', 'रद्द'],
  Running: ['Running', 'चल रहा है'],
  'Awaiting approval': ['Awaiting approval', 'मंज़ूरी बाकी'],
  Invoiced: ['Billed', 'बिल बना'],
  Paid: ['Paid', 'चुकता'],
  Partial: ['Part paid', 'कुछ बाकी'],
  Unpaid: ['Unpaid', 'बाकी'],

  Available: ['Available', 'उपलब्ध'],
  Working: ['Working', 'काम पर'],
  Booked: ['Booked', 'बुक'],
  Breakdown: ['Broken down', 'ख़राब'],
  'Service due': ['Service due', 'सर्विस बाकी'],
  'Out of use': ['Out of use', 'उपयोग में नहीं'],
  Free: ['Free', 'खाली'],
  'On job': ['On a job', 'काम पर'],
  'On leave': ['On leave', 'छुट्टी पर'],

  Out: ['With farmer', 'किसान के पास'],
  Overdue: ['Late', 'देर'],
  'Due today': ['Due today', 'आज लौटाना है'],
  Returned: ['Returned', 'लौटाया'],
  'In store': ['In store', 'स्टोर में'],
  'In repair': ['Being repaired', 'मरम्मत में'],

  'Not contacted': ['Not contacted', 'संपर्क नहीं हुआ'],
  Declined: ['Declined', 'मना किया'],
  'Call today': ['Call today', 'आज कॉल करें'],
  'Call after 5 PM': ['Call after 5 PM', 'शाम 5 बजे के बाद कॉल करें'],
  'Clearing by hand': ['Clearing by hand', 'हाथ से सफ़ाई'],

  'Not sent': ['Not shared', 'भेजा नहीं'],
  Sent: ['Shared', 'भेजा गया'],
  Active: ['Active', 'चालू'],
  Stopped: ['Stopped', 'बंद'],
  OK: ['OK', 'ठीक'],
  'To confirm': ['To confirm', 'पक्का करना है'],
  'No job': ['No job', 'काम दर्ज नहीं'],
  Due: ['Due', 'बाकी'],

  Owner: ['Owner', 'मालिक'],
  Manager: ['Manager', 'मैनेजर'],
  Mechanic: ['Mechanic', 'मैकेनिक'],
  Operator: ['Operator', 'ऑपरेटर'],
  Cash: ['Cash', 'नकद'],

  confirmed: ['Booking confirmed', 'बुकिंग पक्की'],
  rain: ['Date moved', 'तारीख़ आगे बढ़ी'],
  breakdown: ['Machine broke down', 'मशीन ख़राब हुई'],
  bill: ['Bill and balance', 'बिल और बकाया'],
  reminder: ['Payment reminder', 'भुगतान की याद'],
  straw: ['Straw reaper offer', 'स्ट्रॉ रीपर का प्रस्ताव'],
  queue: ['Place in queue', 'कतार में नंबर'],
}

/** Badge colours. Values without an entry are plain. */
export const statusColors: Record<string, string> = Object.fromEntries(
  Object.entries({
    'bg-leaf text-white': ['Completed', 'Paid', 'Available', 'Free', 'Returned', 'Sent', 'Active', 'OK', 'Invoiced', 'Converted', 'In store'],
    'bg-amber': ['In progress', 'Running', 'Working', 'On job', 'Queued', 'Partial', 'Due today', 'Awaiting approval', 'Callback', 'To confirm', 'Due', 'In repair'],
    'bg-sky': ['Scheduled', 'Booked', 'New', 'Out'],
    'bg-error text-white': ['Breakdown', 'Overdue', 'Unpaid', 'No job', 'Not contacted', 'Service due'],
  }).flatMap(([color, values]) => values.map((value) => [value, color])),
)
