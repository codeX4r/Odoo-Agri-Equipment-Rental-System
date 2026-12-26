import type { Role } from '../signInForm'
import type { Words } from './data'

/** `live` marks manager and owner pages that show real records. A part of such a page that still shows samples has a `SampleTag`. */
type MenuItem = { path: string; name: Words; live?: true }

/** Menu order. `path` follows /portal/ and the role. */
export const menus: Record<Role, MenuItem[]> = {
  manager: [
    { path: '', name: ['Dashboard', 'डैशबोर्ड'] },
    { path: 'requests', name: ['Requests', 'अनुरोध'] },
    { path: 'bookings', name: ['Bookings', 'बुकिंग'] },
    { path: 'queue', name: ['Queue', 'कतार'] },
    { path: 'schedule', name: ['Schedule', 'समय-सारणी'] },
    { path: 'groups', name: ['Groups', 'समूह'] },
    { path: 'farmers', name: ['Farmers & fields', 'किसान और खेत'], live: true },
    { path: 'jobs', name: ['Jobs', 'काम'] },
    { path: 'invoices', name: ['Invoices', 'बिल'] },
    { path: 'expenses', name: ['Diesel', 'डीज़ल'], live: true },
    { path: 'tools', name: ['Tool rentals', 'औज़ार किराया'] },
    { path: 'harvest', name: ['Harvest follow-up', 'कटाई के बाद संपर्क'] },
    { path: 'messages', name: ['Messages', 'संदेश'] },
    { path: 'approvals', name: ['Leave & disputes', 'छुट्टी और विवाद'], live: true },
  ],
  owner: [
    { path: '', name: ['Dashboard', 'डैशबोर्ड'] },
    { path: 'profit', name: ['Machine profit', 'मशीन से कमाई'] },
    { path: 'dues', name: ['Dues by village', 'गाँव का बकाया'] },
    { path: 'equipment', name: ['Equipment', 'मशीनें'] },
    { path: 'rates', name: ['Rates & districts', 'दर और ज़िले'], live: true },
    { path: 'pay', name: ['Operator pay', 'ऑपरेटर का वेतन'] },
    { path: 'expenses', name: ['Diesel & expenses', 'डीज़ल और ख़र्च'], live: true },
    { path: 'loans', name: ['Loans & subsidy', 'क़र्ज़ और सब्सिडी'] },
    { path: 'users', name: ['Users & roles', 'उपयोगकर्ता'], live: true },
    { path: 'reports', name: ['Reports', 'रिपोर्ट'] },
    { path: 'log', name: ['Activity log', 'गतिविधि लॉग'] },
  ],
  mechanic: [
    { path: '', name: ['Dashboard', 'डैशबोर्ड'] },
    { path: 'tickets', name: ['Repairs', 'मरम्मत'] },
    { path: 'service', name: ['Service plan', 'सर्विस योजना'] },
    { path: 'parts', name: ['Spare parts', 'पुर्ज़े'] },
    { path: 'history', name: ['Machine history', 'मशीन का इतिहास'] },
  ],
  operator: [
    { path: '', name: ['My jobs', 'मेरे काम'] },
    { path: 'diesel', name: ['Diesel', 'डीज़ल'] },
    { path: 'hours', name: ['My hours', 'मेरे घंटे'] },
    { path: 'leave', name: ['Leave', 'छुट्टी'] },
  ],
  farmer: [
    { path: '', name: ['Home', 'होम'] },
    { path: 'fields', name: ['My fields', 'मेरे खेत'] },
    { path: 'profile', name: ['My details', 'मेरी जानकारी'] },
  ],
}
