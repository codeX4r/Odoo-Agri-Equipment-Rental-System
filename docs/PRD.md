# Product requirements | Agri equipment rentals

**Goal** — Give Dharti staff a shared schedule and farmers a bill they can verify. Preserve the history of each request, job and payment.

## Mechanic workshop available today

Mechanics share a workshop queue in the mechanic portal. Enter a machine's service threshold and meter reading, then report a breakdown or start service. A reading 80 hours past service appears first ahead of machines due soon. A missing belt keeps the repair open until the mechanic receives stock, resumes work and records its use. Closing the ticket deducts stock once and adds its cost to machine history. The buying list shows the quantities and cost to reach minimum stock.

The P1 fleet integrations below still need operator reports and readings, attachments, dispatch blocks, reassignment and notifications. The workshop does not change rental availability.

## Users

Managers handle intake, dispatch and collections. Operators record assigned work on phones. Farmers confirm measurements and receive messages and bills. Mechanics maintain the fleet. Owners control access, pricing and financial reporting.

### Website available today

People sign in on the website with a real account, and each person can open only the portal for their role. An owner can also open the Manager portal.

| Portal | Saved through the API today | Still example data or not built |
|---|---|---|
| Public site | Farmer registration, sign-in and password change | The request form checks answers but does not send them |
| Farmer | Own details and fields | Requests, bookings, bills and tool hire |
| Operator | Assigned work, photo, farmer's answer, diesel, hours and leave | Offline work, breakdown reports and pay |
| Mechanic | Repairs, service plan, spare parts and machine history | Assigned tickets |
| Manager | Farmers and fields, diesel, leave requests and disputed work | All other pages. Their changes are lost on reload. |
| Owner | Accounts: stop, allow again and temporary password. Bigha sizes by district and diesel. | All other pages, the standard rates and the season costs. Their changes are lost on reload. |

### Sign-in available today

The [API](AUTH.md) accepts email and password for the owner, manager, operator, mechanic and demo farmer. All five can view their own account, change their password and sign out. Only the owner can list and edit staff. The staff list excludes farmers.

A farmer can create their own account on the website. No other role can be created this way. Staff accounts are already in the system and the owner, as admin, controls them.

A rental will still be possible without a farmer account. SMS codes remain planned.

### Farmer records available today

On the “Farmers & fields” page, managers and owners can save and correct farmers and fields, and find farmers by name, village or phone. Bigha is converted to acres once using the district factor. A signed-in farmer can add their own profile and fields on the website. Staff link a returning farmer's account after a phone call. Requests, booking creation, bills and tool hire are not built yet.

### Field work available today

In the operator portal, operators can see their assigned bookings, record meter readings, time lost, acres and photos, capture the farmer's answer, log diesel, see their hours and ask for leave. A manager or owner settles disputes and decides leave on the “Leave & disputes” page. Repeating a request after a lost connection does not record the work twice. Breakdown reports, operator pay, offline work, dispatch and billing are planned, so bookings come from demo data for now.

## Role permissions

These are agreed requirements. The built workshop does not follow this yet: every mechanic sees the whole shared queue, tickets have no assigned mechanic, and Owner and Manager get 403.

- Owner can perform every role's actions across all records, including Owner-only administration.
- Manager can perform all operational actions across records, including operator, mechanic and farmer actions. Owner-only administration remains unavailable: staff accounts and roles, standard rates and district factors, business-wide financial reports, payroll administration, loans and subsidies. Managers may set group rates and handle operational invoices, payments and expenses.
- Operator can perform only operator actions on assigned jobs and access the related booking, field and farmer details needed for that work.
- Mechanic can see and update only tickets assigned to them, with the machine history and parts information needed for those tickets. Unassigned and other mechanics' tickets are hidden; Owner or Manager assigns and reassigns tickets.
- Farmer can perform only farmer actions on their own fields, requests, bookings, approvals, bills and tool rentals when self-service launches in P2.
- Owner and Manager act under their own identities; delegated actions retain the acting user, reason and any actual farmer confirmation in the audit history. The same permissions apply to screens, APIs, attachments, exports and offline synchronization.

Manager decides and approves disputed downtime, recording the final idle hours and a reason. Owner can also perform this action. A disputed job cannot be billed until this decision is saved; an authorized resolution can replace farmer confirmation, but must never be recorded as farmer consent.

## Delivery priorities

| Release | Required capability | Acceptance check |
|---|---|---|
| P0 · Intake | Staff sign-in, role permissions, farmer and field records, phone, automatic missed-call capture through a telephony integration, WhatsApp and group requests | An authenticated missed-call event creates one open request; delivery retries do not duplicate it. Failed capture is visible to staff and can be retried. A returning farmer can reuse a saved field. |
| P0 · Dispatch | Equipment register, availability, queue order, group pricing, travel, operator leave and rain rescheduling | Two simultaneous requests for one tractor yield one reservation. Staff see the conflict and retain the other request in the queue. |
| P0 · Confirmation | Prepare a simple Hindi message with service, date, time and agreed rate | Staff can share the message manually and regenerate it after a schedule change. |
| P0 · Field work | Record meter start/end, excluded downtime, actual acres, completion photo, farmer approval and Manager dispute resolution | Work cannot be billed before farmer approval or an audited Manager/Owner dispute resolution. A 4-hour meter difference with 1 approved idle hour bills 3 hours. |
| P0 · Offline work | Cache assigned jobs and automatically save readings, photos, notes and approval evidence on the operator phone; automatically upload when connected | Work survives closing and reopening the app. Reconnection syncs each action once in order. Conflicts and expired sessions retain local work for review or sign-in; billing waits for server approval. |
| P0 · Collections | Itemized GST-exempt farm hire, cash, UPI, partial payments, credit and reminders | Three seed-drilled acres cost ₹2,700. Collecting ₹1,000 leaves ₹1,700 due. A retried payment counts once. |
| P1 · Tools | Track custody, checkout and return condition, overdue days, damage and refunds | Three days late appear separately. ₹250 damage against ₹1,000 leaves ₹750 refundable. |
| P1 · Fleet | Log diesel per job and machine, service by engine hours, stock spares and report breakdowns | A breakdown alerts the mechanic, blocks new assignments and identifies affected farmers for notification. |
| P1 · Operations | Operator hours and pay, straw reaper follow-ups and owner reports | Each harvest creates a follow-up request. Owners can export daily, weekly and seasonal machine income, costs, utilization and village dues. |
| P2 · Integrations and finance | Automated Hindi SMS/WhatsApp reminders, public website, farmer self-service, loan EMIs and subsidy claims | Paid bills stop generating reminders. The owner can track the new harvester's 40% claim through receipt. |

## Business defaults from the brief

| Rental | Standard rate |
|---|---:|
| Tractor and rotavator including operator and diesel | ₹1,000/hour |
| Seed drill with tractor and operator | ₹900/acre |
| Combine harvester | ₹2,000/acre |
| Small tool | ₹300/day plus ₹1,000 refundable deposit |

**Decisions to confirm** — District conversion factors ([researched values](BIGHA.md) need a local check), travel times, late-day rates and whether operator travel/waiting time is paid. Keep confirmed business values configurable. The telephony provider, business number and credentials remain deployment prerequisites; automatic capture is required in P0. The MVP records payments manually and requires no payment gateway or farmer account.

**Screens** — The [wireframes](wireframes/README.md) show planned screens for every role, marked with the release priorities above. Offline operator work and automatic missed-call capture are required in P0.

[Summary](SUMMARY.md) · [Architecture](HLD.md)
