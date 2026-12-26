# API contract | v1 draft

Proposed custom Odoo REST endpoints for the [MVP](PRD.md). Paths are relative to `/api/v1`. All examples use JSON over HTTPS.

## Conventions

- Use an authenticated Odoo session cookie. Send `X-CSRF-Token` on writes. Managers and owners handle dispatch and billing. Operators access only their assigned jobs and related bookings.
- IDs are positive integers. Send ISO 8601 timestamps with offsets. Store UTC and display in Asia/Kolkata. Dates use YYYY-MM-DD. Decimal strings represent quantities and INR amounts.
- POST creates return 201. Actions and reads return 200. A record response includes `id` and the saved fields. Lists return `{"items":[],"next_cursor":null}`. Use `cursor` and `limit` for paging, default 25 and maximum 100.
- Send a unique `Idempotency-Key` for each POST. Store the result by user, route and key within the write transaction. Replay identical requests with the original response. Reject changed payloads under the same key with 409.

## MVP endpoints

Fields are required unless marked with `?`. GET fields are query parameters. Braces in paths identify record IDs.

| Method and path | Input | Result |
|---|---|---|
| GET /farmers | phone? | Matching farmers |
| POST /farmers | name, phone, village, district | Farmer |
| POST /farmers/{id}/fields | crop, input_area, unit (acre or bigha) | Field with area_acres |
| POST /requests | phone, channel, received_at, group_id? | Open callback or request |
| POST /resources | kind, equipment_id? or operator_id? | Resource linked to one existing Odoo record |
| GET /availability | service, field_id, start_at, end_at | Eligible resource IDs by kind, including travel constraints |
| POST /bookings | request_id, field_id, service, requested_date, agreed_rate? | Queued booking with rate and basis |
| GET /bookings | date?, status?, operator_id? | Bookings in queue order with assigned resources |
| POST /bookings/{id}/schedule | start_at, end_at, resource_ids | Scheduled booking and Hindi confirmation text. Replaces any prior schedule atomically. |
| POST /bookings/{id}/requeue | reason | Queued booking with released slots |
| POST /bookings/{id}/cancel | reason | Cancelled booking |
| POST /bookings/{id}/jobs | meter_start | Running job |
| POST /jobs/{id}/photos | filename, content_base64 | Private JPEG or PNG attachment ID |
| POST /jobs/{id}/finish | meter_end, idle_hours, actual_acres, photo_id | Job awaiting approval |
| POST /jobs/{id}/approve | farmer_confirmed (true) | Approved job with server timestamp |
| POST /jobs/{id}/invoice | Empty JSON object | Posted invoice with lines, total and balance |
| GET /invoices | farmer_id?, unpaid? | Invoices and balances |
| POST /invoices/{id}/payments | amount, method (cash or upi), reference? | Receipt and updated balance. UPI requires a unique reference. |

Channels are `call`, `missed_call`, `whatsapp` and `manual`. Field services are `rotavator`, `seed_drill`, `harvester` and `straw_reaper`. The server selects the billing basis and default rate. Only managers and owners can record a group rate override.

## Seed drill example

**POST /bookings/42/schedule** reserves tractor 8, drill 14 and operator resource 23.

```json
{
  "start_at": "2027-06-15T06:00:00+05:30",
  "end_at": "2027-06-15T09:00:00+05:30",
  "resource_ids": [8, 14, 23]
}
```

**200 OK**

```json
{
  "id": 42,
  "status": "scheduled",
  "start_at": "2027-06-15T06:00:00+05:30",
  "end_at": "2027-06-15T09:00:00+05:30",
  "resource_ids": [8, 14, 23],
  "confirmation_hi": "सीड ड्रिल की बुकिंग 15 जून को सुबह 6 बजे के लिए पक्की है। दर ₹900 प्रति एकड़ है।"
}
```

After approval of 3 acres at ₹900 per acre, **POST /jobs/56/invoice** with `{}` returns **201 Created**.

```json
{
  "id": 71,
  "job_id": 56,
  "lines": [{"service":"seed_drill","basis":"acre","quantity":"3.00","rate":"900.00"}],
  "total": "2700.00",
  "balance": "2700.00"
}
```

**POST /invoices/71/payments** with `{"amount":"1000.00","method":"upi","reference":"DEMO-71"}` returns **201 Created**.

```json
{"id":91,"invoice_id":71,"amount":"1000.00","balance":"1700.00","status":"partially_paid"}
```

## Errors

Use 400 for malformed JSON, 401 for missing sessions, 403 for denied actions, 404 for missing records, 409 for scheduling or state conflicts and 422 for invalid values such as overpayment.

**409 Conflict** leaves the existing schedule unchanged.

```json
{"error":{"code":"RESOURCE_BUSY","message":"Tractor 8 is already reserved.","resource_ids":[8]}}
```

Tool loans, maintenance, reporting and automated messages are later releases and have no v1 endpoints yet.

[Low-level design](LLD.md) · [Summary](SUMMARY.md)
