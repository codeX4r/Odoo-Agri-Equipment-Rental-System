# High-level design

**Proposed architecture** — One Odoo application backed by PostgreSQL. A single transaction can reserve a tractor, implement and operator together. Odoo provides user management, access rules, attachments, invoicing and scheduled tasks.

![Staff use six Odoo modules backed by PostgreSQL and attachments, with optional farmer notifications.](diagrams/hld.svg)

[Open the full-size architecture diagram](diagrams/hld.svg)

## Module responsibilities

| Module | Owns | Uses |
|---|---|---|
| Intake | Fields, district conversions, callback queue, groups and automatic missed-call ingestion | Odoo contacts and telephony webhooks |
| Dispatch | Rates, availability, queue, travel buffers and reservations | Equipment and operator calendars |
| Field work | Measurements, downtime, photos, approval, Manager dispute resolution, offline synchronization and fuel | Confirmed booking and operator phone storage |
| Fleet | Tool custody, deposits, service, breakdowns and spares | Odoo Maintenance and Inventory |
| Finance | Invoices, receipts, balances and later wages, loans and subsidies | Odoo Invoicing and Accounting |
| Reporting | Machine earnings, running expenses, idle time and village dues | Jobs, costs, availability and posted accounting entries |

## How a rental moves through the system

1. A verified telephony event creates a missed-call request, or staff enter a request manually. Staff link it to a farmer and field.
2. Dispatch reserves all required resources and saves the agreed rate. A Hindi confirmation becomes available after commit.
3. The assigned operator records work, saving locally when offline and automatically uploading when connected. Farmer approval, or an audited Manager/Owner resolution of a dispute, locks the measurements used for billing after server validation.
4. Finance posts an invoice and applies receipts. Reports use its remaining balance.

## Reliability and access

- Apply Odoo access rights and record rules to both web actions and API calls. Restrict attachments to authorized records.
- Enforce the [role hierarchy](PRD.md#role-permissions) on the server. Owner has all actions; Manager has all operational actions but no Owner-only administration. Operators see assigned jobs and mechanics see assigned tickets and necessary supporting records. Farmer access is restricted to their own records. Log privileged actions under the actual actor.
- Keep booking and billing rules in shared server methods. Database constraints protect simultaneous writes.
- Queue outbound messages with the business change. Retry failed delivery independently and expose failures to staff.
- Back up PostgreSQL and the attachment store together. Test restoration before deployment.

## Required P0 integrations

**Offline operator client** — Use a service worker for the app shell and IndexedDB for assigned jobs, queued actions and photo blobs. Save locally before showing success. Retry automatically on reconnection and app resume; background sync is an enhancement where supported, not the only retry mechanism. Browser-closed uploads wait until the platform permits execution or the app reopens. Show pending, synced and needs-review states. Revalidate session, assignment and job state on the server; never silently overwrite a conflict or discard unsynced work. Local storage is scoped to the signed-in user and must not be exposed to a different account.

**Telephony** — A business-number provider sends signed missed-call webhooks to Odoo. Verify signatures and freshness using the provider's supported mechanism, deduplicate by provider/event ID and commit the open request before acknowledging success. Provider retries and reconciliation recover failed events; staff can see capture failures and add a callback manually. Select and configure the provider, number and credentials before deployment; no provider is implemented yet.

**Repository layout** — Proposed Odoo add-ons live in `server/`. Staff administration uses Odoo views. `client/` also contains the required P0 operator offline web client, with the public website and farmer portal added in P2. Both directories currently contain placeholders only.

[Requirements](PRD.md) · [Implementation details](LLD.md) · [API](API_CONTRACT.md)
