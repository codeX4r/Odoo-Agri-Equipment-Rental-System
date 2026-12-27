# How Dharti sign-in works

**Why can Demo Farmer sign in and still get a 403?** Sign-in checks identity. A second check decides whether that identity can perform the requested action.

- **Authentication** answers “Who is making this request?” The farmer proves their identity with an email and password. Later requests use a session cookie.
- **Authorization** answers “May this person do this?” The farmer can read their own account. Only an owner can read the staff list.

## Who gets an account, and how

| Role | How the account is made |
|---|---|
| Farmer | Registers through the public `POST /auth/register` with mobile number, village and district, then signs in |
| Owner, manager, operator, mechanic | Added by the owner, who is the admin and can edit, block or reset them. `npm run owner:create` makes the first owner of a new site. In development the seed does. |

The registration code always writes the role `FARMER`. It does not read a role from the request. Sending `"role":"owner"` gives 422 and creates nothing. Demo staff come from the [seed script](../server/prisma/seed.ts).

## Try it in Postman

Start the API with `npm run dev` in `server/` after [setup](../server/README.md). Use `http://localhost:4000/api/v1` as the base URL for every request below. Keep Postman's cookie jar enabled. Use the same hostname throughout.

| Step | Request | What to look for |
|---|---|---|
| 1 | Clear the demo cookie, then `GET /auth/me` | **401** `NOT_SIGNED_IN`. The server has no session for this request. |
| 2 | `POST /auth/login` with the JSON below | **200**. Look for `user.role` equal to `farmer`, a `csrf_token` in the JSON and `Set-Cookie` in the headers. |
| 3 | `GET /auth/me` | **200**. Postman sends the cookie automatically. The same user and CSRF token come back without resending the password. |
| 4 | `GET /users` | **403** `NOT_ALLOWED`. The session is still valid. |
| 5 | `POST /auth/logout` without a CSRF header | **403** `BAD_CSRF_TOKEN`. The session remains active. |
| 6 | Repeat step 5 with `X-CSRF-Token` set to the value from step 2 or 3 | **204** with no body. The server deletes this session and clears the cookie. |
| 7 | `GET /auth/me` again | **401**. Even a saved copy of the old cookie no longer works. |
| 8 | Repeat steps 2–4 with `owner@dharti.example` | **200** on the staff list. A fresh demo has six staff members. The farmer is excluded. Use the owner's new token to sign out. |

For step 2, select **Body → raw → JSON**. Replace the placeholder with the value of `SEED_PASSWORD` used when the account was created. Keep the quotes even if the password contains only digits.

```json
{
  "email": "farmer@dharti.example",
  "password": "<demo password>"
}
```

## Follow one login through the code

1. [Express](../server/src/app.ts) reads the JSON. The [login route](../server/src/routes/auth.ts) checks the attempt limits, then validates the fields. The server trims the email and converts it to lowercase. Passwords must match exactly, including spaces.
2. Prisma looks for the email in the [users table](../server/prisma/schema.prisma). [Argon2id](../server/src/lib/password.ts) checks the submitted password against a stored hash. An unknown email still runs a password check against a dummy hash. A wrong password, unknown email or blocked account gets the same error.
3. On success, [startSession](../server/src/lib/session.ts) generates 32 random bytes. It sends the resulting token in an `HttpOnly` cookie and saves a SHA-256 hash of that token, the user ID and the expiry time in `sessions`. The session lasts 12 hours from login. Reading a page does not extend it.
4. The JSON response contains public account fields and a CSRF token derived from this session. It excludes the password hash and raw session token. The role comes from PostgreSQL. Adding `"role":"owner"` to a farmer's login request grants no extra access.

### Why two tokens?

| Value | How it travels | Purpose |
|---|---|---|
| Session token | The browser sends the cookie. Page JavaScript cannot read it through `document.cookie`. | The server hashes it and looks up the session and current user. |
| CSRF token | The client reads it from JSON and supplies `X-CSRF-Token` on authenticated writes. | Helps prevent another site from using the browser's automatic cookie to make unwanted changes. |

After a page refresh, call `GET /auth/me` with the cookie to recover the user and CSRF token. For a browser client on a separate origin, use `credentials: "include"` on login and subsequent requests. The API allows the configured `CLIENT_ORIGIN`. Cookies use `SameSite=Lax`. In production the cookie also uses `Secure` and the `__Host-` prefix, so use HTTPS.

## Which check fails first?

For a well-formed request to an owner-only route, [requireRole](../server/src/lib/session.ts) runs these checks in order. The first failure ends the request.

| Check | Failure | What the client should do |
|---|---|---|
| Does the cookie match an unexpired session and an active user? | **401** `NOT_SIGNED_IN` | Ask the user to sign in again. |
| For a write, is the CSRF token from this session? | **403** `BAD_CSRF_TOKEN` | Get the current token from `/auth/me` and check which account is active. |
| Has the temporary password been replaced? | **403** `PASSWORD_CHANGE_REQUIRED` | Show the change-password form. |
| Is the role allowed? | **403** `NOT_ALLOWED` | Explain the permission restriction. Signing in again as the same user will give the same result. |

`GET /auth/me`, `POST /auth/password` and `POST /auth/logout` use `requireSession`. They perform the first two checks only. This lets a staff member replace a temporary password. Login and farmer registration are public and need no previous session.

## What changes on each device?

| Event | Effect |
|---|---|
| Sign in on a phone and laptop | Each gets an independent session and CSRF token. |
| Sign out on the phone | The laptop stays signed in. |
| Sign in again in a second tab of the same browser profile | Tabs share the new cookie. A tab holding the previous CSRF token must refresh its account information. |
| Change your password | The server checks the current password, updates the hash, clears the temporary flag and removes all old sessions. The caller gets a new cookie and CSRF token. Other devices must sign in again. |
| Owner blocks a staff member, submits a role or sets a temporary password | All that staff member's sessions end. A blocked account cannot sign in. Reactivating it does not restore old sessions. |
| Owner changes only a staff member's name | Sessions remain valid. The next `/auth/me` returns the updated name. |
| Session reaches 12 hours | The next protected request fails even if the cookie is still present. Starting a new session also removes expired rows. |

## Other cases worth practising

- **Input errors.** Malformed JSON gives 400. A body over 100 KB gives 413. Missing or malformed email, a phone number in the email field, an empty password or a numeric JSON password gives 422. A correctly formatted but unknown email gives 401.
- **Too many attempts.** Within a 15-minute window, five failures for one email and IP address cause the next attempt to return 429, even with the correct password. The IP also has a 50-failure limit across email addresses. These counters live in [Redis](../server/src/lib/attempts.ts) and expire by themselves. Restarting the API does not clear them. Email addresses are hashed before they are used as Redis keys. Sessions stay in PostgreSQL.
- **Farmer registration.** Name, email and password are required. Phone is optional. A duplicate email or phone gives 409 and leaves the existing account unchanged. This response reveals that an email or phone is registered. The email is not verified yet. After 50 registration requests from one IP in 15 minutes, the next gives 429.
- **Password rules.** An owner can reset a staff member to a temporary password. New and temporary passwords require 10–128 characters. A wrong current password gives `WRONG_PASSWORD`. Reusing the current password gives `SAME_PASSWORD` if it passes the length check. These are 422 responses. The development seed accepts a shorter password and skips the first change for demo users.
- **Staff management.** Only owners can list, add or update accounts. A new member of staff gets a temporary password and must change it at the first sign-in. The update route accepts name, role, active status and temporary password. It rejects empty updates and changes to email or phone. A missing ID gives 404. The owner can also block or reset a farmer, but giving a farmer a role gives 409.
- **Owner protection.** An owner can change their password through `/auth/password`. Trying to block themselves, set their own role or issue themselves a temporary password through `/users` gives 409. Owner updates lock the owner rows in order and roll back if no active owner would remain.
- **Service failure.** If the database or Redis check fails, `GET /api/v1/health` returns 503. While Redis is down, login and registration return 503 `SERVICE_UNAVAILABLE`, because passwords could otherwise be guessed without a limit. Existing sessions keep working. Unexpected errors on account routes return 500. These are separate from wrong credentials.

## What is still planned?

The website uses this sign-in. SMS codes are future work. The public request form is the only business route that needs no sign-in. Operators already see [only their assigned work](API_CONTRACT.md#operator-endpoints-built). There is no email verification or password recovery route. An owner can issue a temporary password to another staff member or a farmer.

[Account endpoints and error codes](API_CONTRACT.md) · [Staff routes](../server/src/routes/users.ts) · [Automated tests](../server/tests/auth.test.ts)
