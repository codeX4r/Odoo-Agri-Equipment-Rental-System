# Operator field work

Open **My jobs** online before leaving the yard. Wait for the assigned bookings and the green sync indicator. On a new phone, check that the page reloads offline before relying on it. Use the same website address, browser profile and operator account when returning.

## In the field

- Submit each step. The device saves submitted actions, not unsubmitted form edits. A pending entry only exists on this device until the API accepts it.
- Start work, pause and resume, record diesel, attach field photos, and finish with meter readings, acreage, idle time, notes and any request to finish the rest later. Use **Stop this work** only under the existing no-work rule.
- Report a breakdown and call the manager if the report is pending. Stop using the machine. The manager receives the report only after the server accepts it.
- The last known farmer decision is visible. Approval and disputes belong to the farmer. Collections, approvals, billing, scheduling, leave and manager decisions require an online session and their existing permissions.
- Tap the indicator to inspect each entry. Orange means waiting, blue means uploading, red indicates a failure and yellow asks for review. Correct rejected values or replace a rejected photo there. For a conflict, compare the recorded values with the available server data and contact the manager. A dash can mean that a booking is no longer visible. A manager cannot read this queue remotely.

## Recovery and safety

The portal checks the session on startup, foregrounding and reconnection. Background Sync can wake open pages. Reopen the operator page to resume if the browser was closed. Temporary failures retry after roughly 5, 15, 30, 60 and 300 seconds plus jitter. Rate limits can extend the delay. **Retry now** rechecks connectivity and retries eligible records using their original keys. A correction after a definitive rejection uses a fresh key. Never enter the same job or fill on another device to fix a missing response.

One blocked booking does not block independent work. A changed assignment, version or meter must be reconciled with the office. A permanent conflict stays on the device if the original preconditions cannot be restored. The portal cannot send an arbitrary conflicting draft to a manager or overwrite server values. Use the established server correction and dispute procedures for work already received. Server timestamps determine the job lifecycle. Diesel retains the device fill time. Keep the phone clock accurate.

IndexedDB is scoped by account. The browser stores the operator ID and session expiry for offline reopening. Server credentials and CSRF tokens are never saved in the queue. Cached assignments omit farmer phone numbers and bills. Work still contains names, locations, measurements, photos and any contact supplied in a report. An offline browser cannot detect remote sign-out or reassignment until it reconnects. Local storage is not an encrypted vault. Use a locked device and a separate browser or OS profile for each operator. Sign out online before handing over the phone. Sign back in with the same account after expiry.

Persistent storage is a browser request. Eviction, clearing site data, losing the phone, or removing the browser profile can permanently lose unsent work. Never clear site data to fix a sync problem. If a save fails, keep the form and original photo, free space elsewhere and retry. Close older tabs if an IndexedDB upgrade is blocked.

## Deployment and rollback

1. Release the [compatible API](API_CONTRACT.md#optional-offline-replay-built) to every instance first. Preserve the custom request and response headers through the same-origin proxy. Keep the existing PostgreSQL, Redis and R2 setup. No migration or new server secret is needed.
2. In `client`, run `npm ci` and `npm run build`. Serve the entire `dist` over HTTPS, or localhost for testing. Route operator deep links to the SPA and serve `/sw.js` directly as JavaScript with revalidation. Keep hashed files available while older tabs are open. The development server does not build the offline shell.
3. Use a current browser with IndexedDB, Web Locks, secure-context UUIDs, request timeouts, Cache Storage and service workers. Background Sync is optional. The existing push worker shares the registration. Only public shell files are precached. The worker never writes to the API. The [storage and replay design](LLD.md#offline-work-and-replay) describes the transaction boundaries.
4. To disable, drain pending records first where possible. Set `VITE_OPERATOR_OFFLINE=false` at client build time, rebuild, release and reopen all tabs online. The online forms remain available. Pending IndexedDB entries are retained but will not sync while disabled. Re-enable on the same origin and sign back in to resume. Avoid repeating unsent actions in the online forms. Keep the compatible API until all clients and pending work have been accounted for.

## Isolated checks

Run `npm test`, `npm run lint`, `npm run build` then `npm run test:offline` in `client`. The Playwright test uses installed Chrome by default, an ephemeral local HTTP server and synthetic fixtures. Set `CHROME_CHANNEL=msedge` to select installed Edge. The separate server suite uses isolated test data and needs Redis on PATH.

For a manual check, use a test account and two disposable assigned bookings in staging. Wait for the worker to activate. Set the browser Network panel to **Offline**, open a cached booking, start work, save diesel, attach a photo and submit completion. Reload offline. Check pending counts, the local preview, keyboard navigation and Hindi text. Change the second assignment from a separate manager session after recording work offline. Reconnect and verify one accepted job, one fill, one photo, an awaiting-approval status and a retained conflict for the other booking. Check the farmer portal before and after approval. Verify the manager receives a test breakdown once and that the existing push notification opens the workshop. Do not use production records.
