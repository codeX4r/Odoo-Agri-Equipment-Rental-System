import type { ComponentType } from 'react'
import type { Role } from '../signInForm'
import {
  BadgeArt, BankArt, BillArt, BoxArt, CalendarArt, ChartArt, ChatArt, ClockArt, FieldArt, FuelArt, HarvesterArt, KhataArt, LeaveArt, MapArt, MeterArt, PartsArt, PeopleArt,
  PhoneArt, QueueArt, SackArt, SprayerArt, StrawArt, TagArt, TractorArt, VioletTractorArt,
} from './art'

type Picture = [art: ComponentType, tile: 'bg-amber' | 'bg-accent' | 'bg-sky']
const [amber, violet, sky] = ['bg-amber', 'bg-accent', 'bg-sky'] as const

/** The drawing at the top of each page, by the paths in menus.ts. Pages inside a section share its drawing. */
export const pageArt: Record<Role, Record<string, Picture>> = {
  manager: {
    requests: [PhoneArt, sky], bookings: [CalendarArt, amber], queue: [QueueArt, violet], schedule: [ClockArt, sky], groups: [PeopleArt, amber], farmers: [FieldArt, sky],
    villages: [MapArt, violet], jobs: [TractorArt, violet], invoices: [BillArt, amber], expenses: [FuelArt, sky], tools: [SprayerArt, violet], workshop: [PartsArt, violet],
    harvest: [StrawArt, sky], messages: [ChatArt, violet], approvals: [LeaveArt, sky],
  },
  owner: {
    profit: [SackArt, sky], dues: [KhataArt, violet], equipment: [HarvesterArt, amber], rates: [TagArt, sky], pay: [SackArt, sky], expenses: [FuelArt, amber], loans: [BankArt, amber],
    users: [BadgeArt, amber], reports: [ChartArt, sky], log: [ClockArt, violet],
  },
  mechanic: { tickets: [PartsArt, violet], service: [MeterArt, amber], parts: [BoxArt, sky], history: [ClockArt, sky] },
  operator: { '': [VioletTractorArt, amber], jobs: [TractorArt, violet], diesel: [FuelArt, sky], hours: [ClockArt, sky], leave: [LeaveArt, sky] },
  farmer: { '': [FieldArt, sky], request: [TractorArt, violet], bookings: [CalendarArt, amber], bills: [BillArt, amber], fields: [FieldArt, sky], profile: [BadgeArt, amber] },
}

/** `/portal/owner/profit` gives the drawing of Machine profit. */
export function artOf(path: string) {
  const [, , role, page = ''] = path.split('/')
  return pageArt[role as Role]?.[page]
}
