# High-level design

**Architecture** — One Node.js API (Express, TypeScript and Prisma) backed by PostgreSQL on Neon, with a separate web client. Redis holds only the short-lived sign-in and registration attempt counters. A single transaction can reserve a tractor, implement and operator together.

**Status** — The [accounts API](AUTH.md), [mechanic API](API_CONTRACT.md#mechanic-endpoints-built) and [field work API](API_CONTRACT.md#operator-endpoints-built) run in `server/`. Sign-in supports email and password for staff and farmers. Farmers can register themselves. Staff accounts are set up in advance and controlled by the owner. The farmers API stores districts, farmer records and fields, with [researched bigha sizes](BIGHA.md) for 12 states. Operators can see assigned bookings, record work and diesel, check their hours and ask for leave. Photos of finished fields go to Cloudflare R2. The web client and the remaining rental modules in the diagram are planned.

![Staff use one Node.js API with six modules backed by PostgreSQL and attachments, with optional farmer notifications.](diagrams/hld.svg)

[Open the full-size architecture diagram](diagrams/hld.svg)

## Module responsibilities

| Module | Owns | Uses |
|---|---|---|
| Accounts (built) | Farmer registration, staff and farmer sign-in, sessions, password changes and owner control of existing staff accounts | PostgreSQL, Redis for attempt limits |
| Intake | Farmers, fields and district conversions (built), callback queue and groups (planned) | Staff accounts |
| Dispatch | Rates, availability, queue, travel buffers and reservations | Equipment and operator calendars, approved leave |
| Field work (built) | Assigned work, measurements, downtime, photos, approval, disputes, fuel, work hours and operator leave | Confirmed booking |
| Mechanic (built) | Shared breakdown queue, service plans, spares and repair history | Account sessions and PostgreSQL. Mechanics supply machine codes and readings directly. |
| Fleet (planned) | Tool custody, deposits, equipment links, operator reports and dispatch blocks | Equipment register, jobs and maintenance tickets |
| Finance | Invoices, receipts, balances and later wages, loans and subsidies | Approved jobs |
| Reporting | Machine earnings, running expenses, idle time and village dues | Jobs, costs, availability and posted invoices |

## How a rental moves through the system

1. Staff convert a callback into a request linked to a farmer and field.
2. Dispatch reserves all required resources and saves the agreed rate. A Hindi confirmation becomes available after commit.
3. The assigned operator records work. Farmer approval, or a manager or owner settling a dispute, locks the measurements used for billing.
4. Finance posts an invoice and applies receipts. Reports use its remaining balance.

## Reliability and access

- Check the role on the server for every route. Limit operators and farmers to their own records in the query itself. Restrict attachments to authorized records.
- Sessions are stored in PostgreSQL, so blocking a person or changing their role signs them out at once.
- Keep booking and billing rules in shared server methods. Database constraints protect simultaneous writes.
- Queue outbound messages with the business change. Retry failed delivery independently and expose failures to staff.
- Back up PostgreSQL and the attachment store together. Test restoration before deployment.

**Repository layout** — The API lives in `server/`. The staff portals, and later the public website and farmer portal, will live in `client/`.

[Requirements](PRD.md) · [Implementation details](LLD.md) · [API](API_CONTRACT.md)
