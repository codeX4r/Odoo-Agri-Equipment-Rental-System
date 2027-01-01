# Product requirements | Agri equipment rentals

**Goal** — Give Dharti staff a shared schedule and farmers a bill they can verify. Preserve the history of each request, job and payment.

## Mechanic workshop available today

Mechanics see the repairs given to them and share the service plan and spare parts. Enter a machine's service threshold and meter reading, then report a breakdown or start service. A reading 80 hours past service appears first ahead of machines due soon. A missing belt keeps the repair open until the mechanic receives stock, resumes work and records its use. Closing the ticket deducts stock once and adds its cost to machine history. The buying list shows the quantities and cost to reach minimum stock.

The P1 fleet integrations below still need operator reports and readings, attachments, dispatch blocks, reassignment and notifications. The workshop does not change rental availability.

## Users

Managers handle intake, dispatch and collections. Operators record assigned work on phones. Farmers confirm measurements and receive messages and bills. Mechanics maintain the fleet. Owners control access, pricing and financial reporting.

### Website available today

People sign in on the website with a real account, and each person can open only the portal for their role. An owner can also open the Manager portal.

| Portal | Saved through the API today | Not built |
|---|---|---|
| Public site | Request form, farmer registration, sign-in and password change | None |
| Farmer | Own details and fields, asking for a machine, place in the queue, approving work, bills and tools at home | Paying online |
| Operator | [Offline field work](OFFLINE.md), farmer status, diesel, breakdown reports, money collected in the field, hours, pay and leave | None |
| Mechanic | Repairs given to them, service plan, spare parts and machine history | None |
| Manager | Dashboard, requests, groups, bookings, queue, schedule, jobs, bills and payments, farmers and fields, diesel, diesel check, tool rentals, workshop progress, harvest follow-up, messages, farmer import, leave and disputes | Sending messages automatically needs a paid service. The connection is ready. |
| Owner | Accounts: add staff, stop, allow again and temporary password. Activity log. Dashboard, machine profit, dues, operator pay, reports, machines, tools, rates, bigha sizes, diesel, loans and subsidy claims. | None |

### Sign-in available today

The [API](AUTH.md) accepts email and password for the owner, manager, operator, mechanic and demo farmer. All five can view their own account, change their password and sign out. Only the owner can list and edit staff. The staff list excludes farmers.

The sign-in page has no demo accounts or role list. The server opens the right portal for each account. A farmer can create their own account on the website. No other role can be created this way. The owner, as admin, adds and controls staff accounts. New staff get a temporary password and must set their own.

A rental will still be possible without a farmer account. SMS codes remain planned.

### Farmer records available today

On the “Farmers & fields” page, managers and owners can save and correct farmers and fields, and find farmers by name, village or phone. Bigha is converted to acres once using the district factor. A signed-in farmer can add their own profile and fields on the website. Staff link a returning farmer's account after a phone call.

### Field work available today

In the operator portal, operators can see their assigned bookings, record meter readings, time lost, acres and photos, log diesel, see their hours and ask for leave. Finishing a job sends it to the farmer portal for approval; operators do not record the farmer's approval or disputes. After the farmer approves, they can record cash handed over in the field. A manager or owner settles disputes and decides leave on the “Leave & disputes” page. Repeating a request after a lost connection does not record the work twice. On supported devices, each submitted field action is saved locally before upload. An offline finish is pending until accepted. Cash and leave remain online.

All three offline portals show pending values after reload. Users can replace unsent values only after confirming the change. Cancelling keeps the original, and updates preserve the number and order of queued records. Entries with uncertain server outcomes remain locked until reconciled.

Farmers can read their cached profile, fields, bookings, bills and payment history. They can queue a rental request, approve completed work or raise a dispute against the version they reviewed. Confirmation, billing, payment and manager review require the server. A pending approval may generate a bill automatically on reconnection.

Mechanics can open cached assigned tickets and submit repair progress, required parts, photos and completion with notes, hours and parts used. Stock and machine availability change only after server acceptance. Stale assignments and changed tickets require review. See the [offline guide](OFFLINE.md).

### Booking, dispatch and bills available today

The website form, calls, missed calls and WhatsApp go in one inbox. Staff type missed calls in until a phone provider is connected. The signed endpoint for it is ready. A request leaves the inbox only when it is booked or closed with a reason. The booking keeps the time of the request, so the queue is fair, and serving someone early needs a reason.

The manager picks a time and sees which machines and operators are free, with the reason for the others: booked, on leave, in the workshop or out of use. Travel is included. Two people cannot book the same machine or operator for the same time. Rain sends chosen bookings back without losing their place. The Hindi confirmation is ready to share on WhatsApp and changes with the booking.

Only the farmer approves or disputes finished work from the farmer portal. Approving marks the booking completed and creates its bill straight away so the farmer can enter the amount to pay (full or part) in test mode, where no real money moves. Each payment gives a printable payment receipt (`RCP-{id}`) showing the amount paid, total paid so far and remaining balance; any remaining balance appears in both the farmer portal and the manager portal (Dashboard, Invoices, Invoice detail and Jobs → Billed). Farmers can print one receipt, one bill, only the paid ones, or all. The operator can record cash received in the field, and the manager cash and UPI on the bill page. Real online payment is not built: it needs a verified gateway account, live keys, refunds and a webhook for payments whose page was closed too early. Staff can note a promised date and share a Hindi reminder until the bill is paid.

### Tools, breakdowns, pay and owner figures available today

A tool goes out with its condition and deposit noted, and staff see who has it and who is late. Late days are charged apart, damage comes out of the deposit and the rest is returned. The charge is on a bill like any other work, and a farmer who pays later has it added to their unpaid bill. The cost so far of tools not returned in time is shown next to money owed. A manager can book all families of a group from one list.

An operator reports a breakdown from the job page. The manager sees it within 20 seconds and chooses a mechanic on the Workshop page. Only that mechanic then sees the problem, the machine, the village and district where it was working, and the operator's name and mobile number. The manager can move the repair to another mechanic until it is fixed. The machine can no longer be booked, and the manager moves the waiting farmers and shares a Hindi message with each. Staff share messages by hand.

When the operator finishes a harvest, the farmer sees a suggestion on Home and My bookings to book a straw reaper before the stubble is burnt, with the field, acres and price. The farmer books a time, asks us to arrange one, or says it is not needed. The harvest appears at the same moment under the manager's “Harvest follow-up”, which refreshes every 20 seconds and shows whether a straw reaper is booked, when it comes, and whether the farmer or the office booked it. The manager calls those who have not booked. Cancelling the straw reaper brings back the suggestion and the call. The suggestion ends after 45 days.

Farmers sign up with their mobile number, state, district and village. All districts of India can be chosen. Government schemes are shown only after the state and district are saved. In a district without a bigha size, fields are entered in acres until the owner sets it.

The owner sees income, running cost, use and money received for today, this week and the season, dues by village, and can print or export them. Operators are paid once for each approved hour on the meter.

In their own portal, farmers choose a machine, a saved field and one of three ways to book:

- **By the hour** — 1 to 12 hours from a start time. The bill follows the hour meter.
- **By days** — a first and last day, up to 92 days, paid by whole weeks or months. 8 days are 2 weeks, and one day more than a month is 2 months. After the last day each machine stays unavailable while it returns and is maintained: 1 + 1 days for a tractor, seed drill or straw reaper, and 1 + 3 days for a harvester, which has the most to clean and check. The operator is free again when the hire ends.
- **By the acre** — all or part of the field from a start time. From 3 acres in one booking the rate is 5% lower. The bill follows the acres done.

The owner can change each price, the discount and, for each kind of machine, the days after a hire. The prices the brief does not give, the 5% and these days are sample values to confirm. The office books for a farmer on the phone in the same way under “New booking”: up to 5 machines, by the hour, by days or by the acre, with the same free times, prices and discount. A new farmer or field is saved first. “Queue, no time yet” adds the work to the queue at the usual rate, without the discount, or at the rate of a group.

 A farmer can take up to 5 machines at the same time, the same or different, such as two rotavators and a harvester. Only times when all of them are free are offered, and they are booked together or not at all. Two machines of one kind share the acres. A tractor with its operator can also be booked for the farmer's own tool; its price (₹700 an hour or acre) is a sample value to confirm. Booking works like buying a cinema ticket: pick the machines from photos, a day, then a start time marked free, last one or booked, and see the price before booking. A booked farmer gets a ticket with the booking number. When a time, a day or the days of a hire are taken, the page shows the next free dates and one tap chooses them. Farmers never see the status of single machines or the names of other farmers. The time is booked at once with a machine and an operator. Times that farmers who asked earlier still need that day are kept for them, so nobody jumps the queue online. Choosing a time for work already in the queue keeps its place, and its price when that is lower for the same way of booking. For tools, acres that need more than 12 hours, or when no time suits, farmers send a request and staff call back. They can cancel a booking until the work starts.

Work is offered between 6 am and 6 pm, at least 2 hours ahead and up to 90 days ahead. The time held is estimated at 1 acre an hour, or 2 for the harvester. **Dharti must confirm these speeds.** The bill still follows the real hours and acres.

Farmers see their place in the queue and which villages are before them, approve or dispute finished work and read their bills.

### Corrections, messages and the old khata available today

A wrong payment, bill or diesel entry is cancelled with a reason and leaves the totals. Approved work can be corrected before it is billed, and a waiting booking can be changed without losing its place. The owner's activity log shows who made each change and why.

“Messages” holds what each farmer should be told now: place in the queue, confirmation, a moved or cancelled date, the bill or a payment reminder. Staff send it on WhatsApp and mark it.

Farmers, fields and old dues come in from a CSV file, or one due at a time on the farmer's page. Old dues count as money owed, not as new income.

The diesel check compares the litres filled with the hours each machine worked and points out what is far above normal.

### Field names, travel, field payments and loans available today

A field has a name or place such as “near the well”, so the operator finds it. Each village has its own drive from the yard, used to hold machines and operators. The sharing button opens WhatsApp for that farmer's number, and staff press send.

Farmers enter and pay their own bill amount (full or partial) from the farmer portal once they approve the finished work. A farmer can also give cash to the operator, who records it on the job. It stays on the operator's name until the office counts and takes it.

The owner records each loan EMI once, can take back the last one, and moves a subsidy claim from the application to the money received or rejected.

### When a day goes wrong

When rain or another short stop of an hour or two interrupts a running job, the operator pauses it, later reports the lost hours and starts again without asking the manager. The farmer does not pay for these hours, and the farmer and the manager see them with the reason. When the machine breaks down or a problem takes long, the operator tells the manager, who sends a mechanic. The job then waits until the machine is repaired or changed.

An operator who could not do any work stops the job: the farmer pays nothing and keeps the place in the queue. Unfinished work leaves the rest of the acres in the queue at the same place. Unusual readings and acres need a second look, and a manager can correct a reading until the operator is paid. The manager sees when a machine's service is late before giving it. Leave can be taken back, and an operator with planned work is only stopped after the work goes back to the queue.

All open bills of a farmer show as one bill with one payment. Voice notes are kept with their request. Reminders are prepared by themselves. A manager can turn on breakdown alerts, and a mechanic alerts for new repairs, that arrive while the website is closed.

The manager's dashboard lists planned work that nobody started, to move back to the queue. When a machine breaks down in the middle of a job, the manager moves the job to another free machine of the same kind. Both meter readings are kept, so the bill, the pay and each machine's figures stay right. The seed drill of a job cannot be changed this way.

The website and all portals can be read in English and the 22 languages of the Eighth Schedule of the Constitution: Assamese, Bengali, Bodo, Dogri, Gujarati, Hindi, Kannada, Kashmiri, Konkani, Maithili, Malayalam, Manipuri, Marathi, Nepali, Odia, Punjabi, Sanskrit, Santali, Sindhi, Tamil, Telugu and Urdu. The language someone chooses is remembered on their device. Names, notes and other typed text stay as they were written, and messages to farmers are still in Hindi. The Hindi and English texts were written by hand. The other 21 were translated by a computer and must be checked by a native speaker before real use.

## Role permissions

These are agreed requirements. In the built workshop Owner and Manager choose the mechanic but cannot change the steps of a repair yet.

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
| P0 · Offline work | Cache assigned jobs and save submitted readings, photos, notes, diesel, downtime and breakdowns on the operator phone. Upload automatically when connected. Show the latest known farmer decision. | Work survives closing and reopening the app. Reconnection syncs each action once in order. Conflicts and expired sessions retain local work for review or sign-in; billing waits for server approval. |
| P0 · Collections | Itemized GST-exempt farm hire, cash, UPI, partial payments, credit and reminders | Three seed-drilled acres cost ₹2,700. Collecting ₹1,000 leaves ₹1,700 due. A retried payment counts once. |
| P1 · Tools | Track custody, checkout and return condition, overdue days, damage and refunds | Three days late appear separately. ₹250 damage against ₹1,000 leaves ₹750 refundable. |
| P1 · Fleet | Log diesel per job and machine, service by engine hours, stock spares and report breakdowns | A breakdown alerts the manager, who chooses the mechanic, blocks new assignments and identifies affected farmers for notification. |
| P1 · Operations | Operator hours and pay, straw reaper follow-ups and owner reports | Each harvest creates a follow-up request. Owners can export daily, weekly and seasonal machine income, costs, utilization and village dues. |
| P2 · Integrations and finance | Automated Hindi SMS/WhatsApp reminders, public website, farmer self-service, loan EMIs and subsidy claims | Paid bills stop generating reminders. The owner can track the new harvester's 40% claim through receipt. |

## Business defaults from the brief

| Rental | Standard rate |
|---|---:|
| Tractor and operator with diesel, for the farmer's own tool (sample price, to confirm) | ₹700/hour or ₹700/acre |
| Tractor and rotavator including operator and diesel | ₹1,000/hour |
| Seed drill with tractor and operator | ₹900/acre |
| Combine harvester | ₹2,000/acre |
| Small tool | ₹300/day plus ₹1,000 refundable deposit |

**Decisions to confirm** — District conversion factors ([researched values](BIGHA.md) need a local check), travel times, the late-day rate (₹300), the operator wage (₹120 an hour), the 8-hour working day and normal diesel use (tractor and straw reaper 6, harvester 12 litres an hour). Hours when a machine is stuck are paid and travel is not, until Dharti decides otherwise. Keep confirmed business values configurable. The telephony provider, business number and credentials remain deployment prerequisites; automatic capture is required in P0. The office and operators record payments by hand. Farmers with an account can also try online payment in test mode, without real money.

**Screens** — The [wireframes](wireframes/README.md) show planned screens for every role, marked with the release priorities above. Offline operator work and automatic missed-call capture are required in P0.

[Summary](SUMMARY.md) · [Architecture](HLD.md)

## Crop planning (implemented)

Every portal shows a small weather card below the menu, and inside the menu on small screens: a moving picture of the sky, the temperature, and the next 7 days with highest and lowest temperature. It names the first day on which rain is likely. Farmers see the city of their own district, and staff see Indore. The card is hidden when the service does not answer. Below the week the card gives a suggestion: farmers see a possible effect on their crops that are between sowing and harvest, with a practical check, and staff see a tip for a wet or a dry week. When rain is likely, the office can go on to move bookings. The calendar estimates the season. The app does not record actual sowing dates.

The farmer card may suggest a seed drill, water pump or harvester when the business offers it and rain is less likely. A tap opens the editable request form with the matching field and machine, a blank date and a pump note for tool rentals. Only submitting creates a request. City forecasts are approximate. Check field conditions before booking.

The manager's dashboard has a pie chart of what the machines are doing now and a bar chart of the jobs starting in the next 7 days. The owner's dashboard has bars of income and running cost for the 8 machines that earned the most, a pie chart of the running cost (diesel, repairs, wages) and one of the money received (cash, UPI, online), for the chosen period.

Managers see one seasonal reminder on their dashboard when saved crops suggest work this month or next. It lists possible equipment needs and links to the workshop to check servicing. It never creates a booking, sends a message or claims a farmer requested equipment.

## Government schemes (implemented)

The farmer portal has a page of government schemes in two groups: the farmer's own state, taken from their district, and the central government.

- A scheme is shown only after someone checked that it is open. It leaves the page by itself after its last known date, until it is checked again. The page shows the date of the last check.
- A card says in the farmer's language what the scheme gives, who can get it and how to apply, and links to the official website. A drawing shows what the scheme is about. Full details, when the government portal has them, open over the page in English.
- When the portal does not answer, the cards still show without the full details.
- A state without checked schemes says so. Only Madhya Pradesh has been checked.

Applying happens on the government's side. The app does not send applications or farmer details.
