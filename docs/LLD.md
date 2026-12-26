# Low-level design

## Seed drill booking example

![A booking reserves all three resources together or stays queued. Approved work leads to an invoice and payment.](diagrams/lld.svg)

[Open the full-size booking diagram](diagrams/lld.svg)

Proposed Odoo models for the [architecture](HLD.md). Each row has an internal ID. Foreign keys below use the suffix `_id`.

## Data model

| Model | Key fields and constraints |
|---|---|
| res.partner extension | farmer flag, name, phone, village, district |
| agri.field | farmer_id, crop, input_area, unit, acres_per_unit, area_acres. Save the factor used at entry. |
| agri.request | phone, channel, received_at, group_id, status, booking_id. Allow incomplete callbacks. |
| agri.resource | kind, equipment_id or operator_id, status. One resource per physical asset or operator. |
| agri.booking | field_id, service, requested_date, received_at, group_id, rate, basis, status. Derive farmer from field. |
| agri.slot | booking_id, resource_id, busy_from, busy_until, active. Include travel and calendar blocks. |
| agri.job | unique booking_id, meter_start, meter_end, idle_hours, actual_acres, photo_id, approved_at, status |
| agri.fuel | job_id, equipment_id, litres, cost, filled_at |
| account.move extension | unique job_id on rental invoices. Use standard Odoo payment reconciliation for balances. |
| agri.tool.loan | tool_id, farmer_id, due_date, returned_at, condition_out, condition_in, deposit, damage, refund |
| maintenance.request extension | equipment_id, meter_hours, next_service_hours, mechanic_id, parts, status |

## State transitions

```text
Request   open -> converted | closed
Booking   queued -> scheduled -> in_progress -> completed
          scheduled -> queued (rain or breakdown)
          queued or scheduled -> cancelled
Job       running -> awaiting_approval -> approved -> invoiced
Invoice   posted -> partially_paid -> paid  (full payment may skip partial)
```

## Scheduling transaction

1. Order eligible requests by original receipt time, then ID. Preserve this order on reschedule. Record reasons for exceptions.
2. Resolve the service bundle. Seed drilling needs a tractor, drill and operator. Check leave, service blocks and travel to and from adjacent jobs.
3. Lock resource rows in ascending ID order. Recheck availability. Use half-open UTC intervals so adjacent slots can meet.
4. Enforce a PostgreSQL exclusion constraint on active slots using equal resource IDs and overlapping time ranges with GiST and `btree_gist`. Insert all slots, snapshot the agreed rate and queue confirmation in one transaction.
5. On conflict roll back the entire change and return HTTP 409. A failed replacement preserves the old schedule. Explicit rain requeue releases it.

## Work and billing rules

- Convert bigha using the configured district factor. Reject unknown factors. Use decimal quantities and round invoice lines to paise.
- Require nondecreasing meter readings, a photo and farmer confirmation. Mark the booking complete on approval. A second invoice for the job is blocked.
- Hourly quantity = meter end − meter start − approved idle hours. Reject idle time outside the meter difference. Acreage jobs use verified acres.
- Seed drill example — 3 × ₹900 = ₹2,700. A ₹1,000 receipt reduces the invoice balance to ₹1,700. Credit is an outstanding balance.
- Tool late days = max(0, local return date − due date). Charge separately. Refund = max(0, deposit − damage). Record excess damage separately.
- Count income once per invoice line. For bundles, assign revenue to the primary machine by default. Utilization = working hours divided by available hours. Show unavailable when the denominator is zero.

[API contract](API_CONTRACT.md) · [Summary](SUMMARY.md)
