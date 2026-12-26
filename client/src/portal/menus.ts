import type { Words } from './data'

type MenuItem = { path: string; name: Words }

/** Menu order. `path` follows /portal/manager or /portal/owner. */
export const menus: Record<'manager' | 'owner', MenuItem[]> = {
  manager: [
    { path: '', name: ['Dashboard', 'डैशबोर्ड'] },
    { path: 'requests', name: ['Requests', 'अनुरोध'] },
    { path: 'bookings', name: ['Bookings', 'बुकिंग'] },
    { path: 'queue', name: ['Queue', 'कतार'] },
    { path: 'schedule', name: ['Schedule', 'समय-सारणी'] },
    { path: 'groups', name: ['Groups', 'समूह'] },
    { path: 'farmers', name: ['Farmers & fields', 'किसान और खेत'] },
    { path: 'jobs', name: ['Jobs', 'काम'] },
    { path: 'invoices', name: ['Invoices', 'बिल'] },
    { path: 'expenses', name: ['Diesel', 'डीज़ल'] },
    { path: 'tools', name: ['Tool rentals', 'औज़ार किराया'] },
    { path: 'harvest', name: ['Harvest follow-up', 'कटाई के बाद संपर्क'] },
    { path: 'messages', name: ['Messages', 'संदेश'] },
  ],
  owner: [
    { path: '', name: ['Dashboard', 'डैशबोर्ड'] },
    { path: 'profit', name: ['Machine profit', 'मशीन से कमाई'] },
    { path: 'dues', name: ['Dues by village', 'गाँव का बकाया'] },
    { path: 'equipment', name: ['Equipment', 'मशीनें'] },
    { path: 'rates', name: ['Rates & districts', 'दर और ज़िले'] },
    { path: 'pay', name: ['Operator pay', 'ऑपरेटर का वेतन'] },
    { path: 'expenses', name: ['Diesel & expenses', 'डीज़ल और ख़र्च'] },
    { path: 'loans', name: ['Loans & subsidy', 'क़र्ज़ और सब्सिडी'] },
    { path: 'users', name: ['Users & roles', 'उपयोगकर्ता'] },
    { path: 'reports', name: ['Reports', 'रिपोर्ट'] },
    { path: 'log', name: ['Activity log', 'गतिविधि लॉग'] },
  ],
}
