# API contract | v1 draft

REST endpoints for the [MVP](PRD.md). **Accounts and mechanic endpoints are built.** Paths are relative to `/api/v1`. All examples use JSON over HTTPS.

## Conventions

- Sign in to get a session cookie. Send it on protected requests. For authenticated writes, including logout, also send the current `csrf_token` as `X-CSRF-Token`. Login and farmer registration need neither. Planned dispatch and billing are for managers and owners. Operators will access only their assigned jobs and related bookings.
- IDs are positive integers. Send ISO 8601 timestamps with offsets. Store UTC and display in Asia/Kolkata. Dates use YYYY-MM-DD. Decimal strings represent quantities and INR amounts.
- POST creates return 201. Actions and reads return 200. A record response includes `id` and the saved fields. Lists return `{"items":[],"next_cursor":null}`. Use `cursor` and `limit` for paging, default 25 and maximum 100.
- Send a unique `Idempotency-Key` for each business POST (implemented for mechanics, unused by accounts). Store the result by user, route and key within the write transaction. Replay identical requests with the original response. Reject changed payloads under the same key with 409.

## Account endpoints (built)

| Method and path | Who | Input | Result |
|---|---|---|---|
| POST /auth/register | Public, farmers only | name, email, password, phone? | Farmer account (201). Does not sign in. |
| POST /auth/login | Public | email, password (strings) | user, csrf_token and 12-hour session cookie |
| GET /auth/me | Signed in | None | user, csrf_token |
| POST /auth/logout | Signed in | None | 204, current session ends |
| POST /auth/password | Signed in | current_password, new_password | user, new csrf_token. Signs out other devices. |
| GET /users | Owner | None | `{"items":[]}` with all staff, no paging |
| PATCH /users/{id} | Owner | name?, role?, active?, temporary_password? | Updated user |

All five roles can use login, `/auth/me`, logout and password change. The server reads the role from the account. The `/users` routes only manage staff (`owner`, `manager`, `operator`, `mechanic`). A `farmer` is omitted from the list. There is no endpoint that creates staff. `POST /users` returns 404 for an owner. Assigning the `farmer` role through `PATCH /users/{id}` returns 422, and updating an existing farmer by ID returns 404 for an otherwise valid staff update.

The [demo accounts](../server/README.md) include `farmer@dharti.example`. There is no phone login, SMS verification or email verification. Email is trimmed and lowercased. Login accepts a password string of 1–128 characters. New and temporary passwords require 10–128 characters. A temporary password allows only the `/auth` routes until changed.

### Farmer registration

Send `POST /auth/register` with:

```json
{"name":"Demo Farmer Two","email":"farmer2@dharti.example","password":"demo-pass-123"}
```

The server always saves the role as `farmer`. Any extra field, including `role`, returns 422, even when an owner is signed in. The response is **201 Created** with the account, no cookie and no `csrf_token`. The farmer then signs in through `/auth/login`. The ID is illustrative.

```json
{"id":18,"name":"Demo Farmer Two","phone":null,"email":"farmer2@dharti.example","role":"farmer","active":true,"must_change_password":false}
```

### Login

For example, send `POST /auth/login` with `{"email":"farmer@dharti.example","password":"..."}`. Replace the password with the demo password as a string. A successful response returns **200 OK** and sets the cookie. The ID and abbreviated token below are illustrative.

```json
{
  "user": {"id":17,"name":"Demo Farmer","phone":null,"email":"farmer@dharti.example","role":"farmer","active":true,"must_change_password":false},
  "csrf_token": "3f0c..."
}
```

| Code | Status | Meaning |
|---|---|---|
| BAD_JSON | 400 | Malformed JSON |
| WRONG_LOGIN | 401 | Unknown email, wrong password and blocked account receive the same response |
| NOT_SIGNED_IN | 401 | No session, or it has ended |
| BAD_CSRF_TOKEN | 403 | Missing or wrong `X-CSRF-Token` |
| PASSWORD_CHANGE_REQUIRED | 403 | Temporary password still in use |
| NOT_ALLOWED | 403 | The role cannot do this |
| NOT_FOUND | 404 | No matching staff account or route |
| ALREADY_EXISTS | 409 | Phone or email already in use |
| OWN_ACCOUNT, LAST_OWNER | 409 | The change could leave no working owner |
| TOO_LARGE | 413 | JSON body exceeds 100 KB |
| INVALID_INPUT | 422 | See `fields` in the error |
| WRONG_PASSWORD, SAME_PASSWORD | 422 | Password change refused |
| TOO_MANY_ATTEMPTS | 429 | A 15-minute window allows five failures per email and IP pair, or 50 per IP across emails. Registration allows 50 requests per IP, including successful ones. |
| SERVER_ERROR | 500 | Unexpected server error |
| SERVICE_UNAVAILABLE | 503 | Login and registration are paused because Redis is not reachable |

See [how authentication works](AUTH.md) for a request walkthrough, check order and session changes.

## Mechanic endpoints (built)

Prefix all paths below with `/api/v1/mechanic`. Only signed-in mechanics with a permanent password can access the shared workshop. POST requires both `X-CSRF-Token` and `Idempotency-Key` (1–120 characters). Retry with the same JSON field order. Use decimal strings for hours and INR, integers for stock counts. Lists other than tickets return the full set.

| Method and path | Input or result |
|---|---|
| GET /dashboard | Open tickets with breakdowns first, broken_down, overdue, due_soon, next five service readings, to_buy and purchase_total |
| POST /service-plans | 201 · `{"machine_code":"HV-02","machine_type":"Harvester","meter_hours":"1080","next_service_hours":"1000","before_season":"Wheat, March"}`. Season is optional. |
| POST /service-plans/{code}/meter | `{"meter_hours":"1090.5"}` |
| GET /service-plans | Ascending hours_left with due values `overdue`, `due_soon` or `ok` |
| POST /parts | 201 · `{"name":"Belt","fits":"HV-02","stock":0,"minimum":2,"unit_price":"1250.50"}` |
| POST /parts/{id}/receive | `{"quantity":2}` with optional new `unit_price` |
| GET /parts | Inventory with status, to_buy and purchase_cost |
| POST /tickets | 201 · `{"machine_code":"HV-02","kind":"breakdown","issue":"Belt snapped","location":"Field 5"}`. Location is optional. Use `service` to start service immediately. |
| GET /tickets | Newest first. Optional machine_code, status, cursor and limit. |
| GET /tickets/{id} | Ticket with current service plan, parts and chronological events |
| POST /tickets/{id}/status | Submit one transition below. Returns the updated ticket. |
| GET /history/{code} | Completed work, parts, total parts_cost, current plan and latest completed service. Optional ISO timestamps `from` inclusive and `until` exclusive filter completed work and its total. |

Start or resume with `{"status":"in_repair"}`. Pause with `{"status":"waiting_for_part","needed_part_id":1}`. Both accept an optional ISO timestamp `ready_at`. Resume before closing. Include every requested part once. A service requires `next_service_hours`, which is optional for breakdowns.

```json
{"status":"fixed","work_done":"Replaced belt","hours_spent":"2.5","parts":[{"part_id":1,"quantity":1}],"next_service_hours":"1300"}
```

Missing session returns 401, role or CSRF denial 403, missing records 404 and invalid bodies or missing keys 422. Duplicate plans, duplicate parts, a second open ticket, a lower meter, invalid transitions and unavailable parts return 409. A failed close leaves the ticket, stock and service plan unchanged.

## Planned MVP endpoints

Fields are required unless marked with `?`. GET fields are query parameters. Braces in paths identify record IDs.

| Method and path | Input | Result |
|---|---|---|
| GET /farmers | phone? | Matching farmers |
| POST /farmers | name, phone, village, district | Farmer |
| POST /farmers/{id}/fields | crop, input_area, unit (acre or bigha) | Field with area_acres |
| POST /requests | phone, channel, received_at, group_id? | Open callback or request |
| POST /resources | kind, equipment_id? or operator_id? | Resource linked to one existing equipment or operator record |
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

Tool loans, dispatch integration with maintenance, owner reporting and automated messages remain planned.

[Low-level design](LLD.md) · [Summary](SUMMARY.md)
