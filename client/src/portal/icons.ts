import {
  Banknote, CalendarDays, ChartColumn, ClipboardList, Clock, FileText, Fuel, History, House, Inbox, IndianRupee, Landmark, LayoutGrid, ListOrdered,
  MapPin, MessageSquare, Package, Palmtree, Percent, Receipt, Scissors, ShieldCheck, Shovel, Sprout, Tractor, TrendingUp, UserRound, Users, Wheat, Wrench, type LucideIcon,
} from 'lucide-react'
import type { Role } from '../signInForm'

/** Menu icons by the paths in menus.ts. */
export const menuIcons: Record<Role, Record<string, LucideIcon>> = {
  manager: {
    '': LayoutGrid, requests: Inbox, bookings: ClipboardList, queue: ListOrdered, schedule: CalendarDays, groups: Users, farmers: Sprout, villages: MapPin,
    jobs: Tractor, invoices: Receipt, expenses: Fuel, tools: Shovel, workshop: Wrench, harvest: Wheat, messages: MessageSquare, approvals: ShieldCheck,
  },
  owner: {
    '': LayoutGrid, profit: TrendingUp, dues: IndianRupee, equipment: Tractor, rates: Percent, pay: Banknote, expenses: Fuel, loans: Landmark, users: Users, reports: ChartColumn, log: History,
  },
  mechanic: { '': LayoutGrid, tickets: Wrench, service: Clock, parts: Package, history: History },
  operator: { '': ClipboardList, diesel: Fuel, hours: Clock, leave: Palmtree },
  farmer: { '': House, request: Tractor, bookings: CalendarDays, bills: FileText, fields: Sprout, schemes: Landmark, profile: UserRound },
}

/** Icons for the kinds of work and machines. */
export const workIcons: Record<string, LucideIcon> = { tractor: Tractor, rotavator: Tractor, seed_drill: Sprout, harvester: Wheat, straw_reaper: Scissors }
