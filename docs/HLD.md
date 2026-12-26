# High-level design

**Proposed architecture** — One Odoo application backed by PostgreSQL. A single transaction can reserve a tractor, implement and operator together. Odoo provides user management, access rules, attachments, invoicing and scheduled tasks.

![Staff use six Odoo modules backed by PostgreSQL and attachments, with optional farmer notifications.](diagrams/hld.svg)

[Open the full-size architecture diagram](diagrams/hld.svg)

## Module responsibilities

| Module | Owns | Uses |
|---|---|---|
| Intake | Fields, district conversions, callback queue and groups | Odoo contacts |
| Dispatch | Rates, availability, queue, travel buffers and reservations | Equipment and operator calendars |
| Field work | Measurements, downtime, photos, approval and fuel | Confirmed booking |
| Fleet | Tool custody, deposits, service, breakdowns and spares | Odoo Maintenance and Inventory |
| Finance | Invoices, receipts, balances and later wages, loans and subsidies | Odoo Invoicing and Accounting |
| Reporting | Machine earnings, running expenses, idle time and village dues | Jobs, costs, availability and posted accounting entries |

## How a rental moves through the system

1. Staff convert a callback into a request linked to a farmer and field.
2. Dispatch reserves all required resources and saves the agreed rate. A Hindi confirmation becomes available after commit.
3. The assigned operator records work. Farmer approval locks the measurements used for billing.
4. Finance posts an invoice and applies receipts. Reports use its remaining balance.

## Reliability and access

- Apply Odoo access rights and record rules to both web actions and API calls. Restrict attachments to authorized records.
- Keep booking and billing rules in shared server methods. Database constraints protect simultaneous writes.
- Queue outbound messages with the business change. Retry failed delivery independently and expose failures to staff.
- Back up PostgreSQL and the attachment store together. Test restoration before deployment.

**Repository layout** — Proposed Odoo add-ons live in `server/`. Reserve `client/` for the future public website and farmer portal. The first release uses Odoo views.

[Requirements](PRD.md) · [Implementation details](LLD.md) · [API](API_CONTRACT.md)
