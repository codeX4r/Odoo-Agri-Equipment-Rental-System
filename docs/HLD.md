# High-level design

**Architecture** — One Node.js API (Express, TypeScript and Prisma) backed by PostgreSQL on Neon, with a separate web client. Redis holds only the short-lived sign-in and registration attempt counters. A single transaction can reserve a tractor, implement and operator together.

**Status** — The [accounts API](AUTH.md), [mechanic API](API_CONTRACT.md#mechanic-endpoints-built) and [field work API](API_CONTRACT.md#operator-endpoints-built) run in `server/`. Sign-in supports email and password for staff and farmers. Farmers can register themselves. The owner adds and controls staff accounts. The farmers API stores districts, farmer records and fields, with [researched bigha sizes](BIGHA.md) for 12 states. Operators can see assigned bookings, record work and diesel, check their hours and ask for leave. Photos of finished fields go to Cloudflare R2. The website in `client/` uses the API for sign-in, account control, the mechanic, operator and farmer portals, and for the rental itself: requests, groups, queue, schedule, bookings, jobs, bills, payments, machines and rates. The public form saves a request. It also covers tools, breakdown reports, operator pay, harvest follow-up, the owner's figures and the farmer's own rentals. Every page uses the API.

![Staff use one Node.js API with six modules backed by PostgreSQL and attachments, with optional farmer notifications.](diagrams/hld.svg)

[Open the full-size architecture diagram](diagrams/hld.svg)

## Module responsibilities

| Module | Owns | Uses |
|---|---|---|
| Accounts (built) | Farmer registration, staff and farmer sign-in, sessions, password changes and owner control of existing staff accounts | PostgreSQL, Redis for attempt limits |
| Intake (built, except automatic missed calls) | Farmers, fields, district conversions, request inbox, public form, groups, and planned missed-call ingestion | Staff accounts, telephony webhooks |
| Dispatch (built) | Rates, availability, queue, travel buffers and reservations | Equipment and operator calendars, approved leave |
| Field work (built) | Assigned work, measurements, downtime, photos, approval, Manager dispute resolution, offline synchronization, fuel, work hours and operator leave | Confirmed booking and operator phone storage |
| Mechanic (built) | Repairs given out by the manager, service plans, spares and repair history | Equipment by machine code. An open ticket blocks booking. |
| Fleet (built) | Equipment register, tool custody, deposits and operator breakdown reports | Jobs and maintenance tickets |
| Finance | Bills, payments, online payment in test mode, balances, wages, loans and subsidies (built) | Approved jobs, Razorpay test page (optional) |
| Reporting (built) | Machine earnings, running expenses, idle time and village dues | Jobs, costs, availability and posted invoices |

## How a rental moves through the system

1. The website form creates a request, or staff enter a call, missed call or WhatsApp message. A signed endpoint can add missed calls by itself once a provider is connected. Staff link it to a farmer and field.
2. Dispatch reserves all required resources and saves the agreed rate. A Hindi confirmation becomes available after commit. A signed-in farmer can start this step by choosing hours, acres or whole days, under the same rules. After a hire of whole days each machine stays reserved for the days its kind needs to return and be maintained.
3. The assigned operator records work, saving locally when offline and automatically uploading when connected. Farmer approval, or an audited Manager/Owner resolution of a dispute, locks the measurements used for billing after server validation.
4. Finance posts an invoice and applies receipts. Reports use its remaining balance.

## Reliability and access

- Check the role on the server for every route. Limit operators and farmers to their own records in the query itself. Restrict attachments to authorized records.
- Sessions are stored in PostgreSQL, so blocking a person or changing their role signs them out at once.
- Enforce the [role hierarchy](PRD.md#role-permissions) on the server. Owner has all actions; Manager has all operational actions but no Owner-only administration. Operators see assigned jobs and mechanics see assigned tickets and necessary supporting records. Farmer access is restricted to their own records. Log privileged actions under the actual actor.
- Keep booking and billing rules in shared server methods. Database constraints protect simultaneous writes.
- Queue outbound messages with the business change. Retry failed delivery independently and expose failures to staff.
- Back up PostgreSQL and the attachment store together. Test restoration before deployment.

## Required P0 integrations

The [operator client](OFFLINE.md) supports offline field work. Missed calls have a signed endpoint that waits for a provider. The API already supports safe retries and job versions for offline work.

**Farmer and Mechanic offline clients (built)** — The [shared synchronization engine](LLD.md#offline-work-and-replay) partitions IndexedDB by role and user. The push worker serves the public shell on all three portal paths. Farmer decisions use job versions. Repair submissions use assignment and event history. Only an active page can upload. The server owns scheduling, billing, inventory and dispute handling.

**Offline operator client (built)** — Use a service worker for the app shell and IndexedDB for assigned jobs, queued actions and photo blobs. Save locally before showing success. Retry automatically on reconnection and app resume; background sync is an enhancement where supported, not the only retry mechanism. Browser-closed uploads wait until the platform permits execution or the app reopens. Show pending, synced and needs-review states. Revalidate session, assignment and job state on the server; never silently overwrite a conflict or discard unsynced work. Local storage is scoped to the signed-in user and must not be exposed to a different account.

**Telephony** — A business-number provider sends signed missed-call webhooks to the API. Verify signatures and freshness using the provider's supported mechanism, deduplicate by provider/event ID and commit the open request before acknowledging success. Provider retries and reconciliation recover failed events; staff can see capture failures and add a callback manually. Select and configure the provider, number and credentials before deployment; no provider is implemented yet.

**Repository layout** — The API lives in `server/`. The website lives in `client/`, a static React, Vite, Tailwind and Motion app. It has the public pages, sign-in and one portal per role. The browser calls `/api/v1` on its own address, so the session cookie stays on one site. In development Vite forwards `/api` to the server. A host must do the same. Queue order, conflicts and billing run on the server. Each language is one file that the browser fetches when it is chosen, so nobody downloads the others. See the [design decisions](DESIGN.md). The operator portal uses Dexie, browser Web Locks and the existing push service worker. The worker caches public assets and signals open pages to sync. Only the portal sends mutations.

[Requirements](PRD.md) · [Implementation details](LLD.md) · [API](API_CONTRACT.md)

## In-app planning (implemented)

The read-only alerts route uses existing sessions and field relationships. [Calendar configuration](../server/src/alerts/calendar.ts) covers Indore, Dewas and Ujjain in Madhya Pradesh. No GPS or new storage. [OpenWeather 5-day forecast](https://openweathermap.org/forecast5) uses fixed city points and metric units. Free access uses the standard API key, without One Call. Per server process, concurrent calls share results for 30 minutes, capped at 3 calls/minute with a 3.5 second timeout. Failed calls cache unavailability for 5 minutes.

Optional [Gemini](https://ai.google.dev/gemini-api/docs/pricing) generateContent receives only a precipitation category and reviewed language choices. Only exact approved text is displayed. The first choice is the fallback. The cache lasts 12 hours per language/category, with 2 calls/minute and a 3 second timeout. Use free-tier projects and check account quotas. Limits reset on restart and multiply across replicas. Configure only on the server as described in [the example](../server/.env.example).

The weather card in the menu uses [Open-Meteo](https://open-meteo.com/en/docs), because it gives 7 days without a key. Only the fixed position of the city is sent. An answer is kept for 15 minutes per city and an outage for 2. The free service is for non-commercial use, up to 10,000 calls a day, so a real business needs its paid plan.

The manager's dashboard reads a separate seasonal summary when it opens. It uses the same district and crop calendar without weather or AI calls. Only season and work categories reach the page.

## Government schemes (implemented)

There is no open government API for schemes without an approval. [myScheme](https://www.myscheme.gov.in/) refuses requests without its own key, and [API Setu](https://docs.apisetu.gov.in/document-central/explore-apisetu/Overview.html) gives access after registration and the publisher's approval. So the server reads the public pages of [Vikaspedia](https://schemes.vikaspedia.in/), which need no key and carry their record as JSON ([vikaspedia.ts](../server/src/schemes/vikaspedia.ts)). This is page data, not a documented API, so its shape can change. A page we cannot read counts as unavailable.

Vikaspedia does not mark finished schemes, so [checked.ts](../server/src/schemes/checked.ts) lists the ones that were checked as open. Answers are kept for 12 hours per server process. After a failure the last answer stays and the next try is 5 minutes later, with an 8 second timeout. Only the address of the scheme page is sent, nothing about the farmer. To use API Setu later, replace `schemePage`.
