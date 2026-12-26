# Dharti Agri Rentals

One platform for a farm machinery rental business near Indore, from a farmer's first call to the last payment after harvest. Built for the Odoo hackathon problem [Agri Equipment Rental Management System](docs/Agri_Equipment_Rental_Management_System.pdf).

| Role | What they do here |
|---|---|
| Farmer | Asks for a machine, follows the queue, approves the work, reads bills |
| Manager | Requests, groups, fair queue, schedule, bills, payments, tools, Hindi messages |
| Operator | Meter readings, acres, photo, farmer's approval, diesel, breakdowns, cash |
| Mechanic | Breakdowns, service by engine hours, spare parts |
| Owner | Profit and use of each machine, dues by village, pay, loans, subsidy, reports |

One machine is never promised to two farmers at the same time: the database itself refuses it.

## Run it

You need Node 24.11 or newer, PostgreSQL and Redis.

```text
cd server
cp .env.example .env     # fill in the database, Redis and SEED_PASSWORD
npm install
npm run db:generate
npm run db:deploy
npm run db:seed          # demo accounts and machines
npm run db:seed:season   # optional: a finished season
npm run dev
```

In a second terminal:

```text
cd client
npm install
npm run dev
```

Open http://localhost:5173/sign-in and use an account from the [demo accounts](server/README.md#demo-accounts). Photos and voice notes need the Cloudflare R2 settings in `.env`.

## Not connected yet

- Automatic missed calls and automatic SMS or WhatsApp need a paid provider. Until then staff type missed calls in and share messages with one tap.
- Operators need an internet connection in the field.

## Documents

[Summary](docs/SUMMARY.md) · [Requirements](docs/PRD.md) · [Architecture](docs/HLD.md) · [Data and rules](docs/LLD.md) · [API](docs/API_CONTRACT.md) · [Design](docs/DESIGN.md) · [Server](server/README.md) · [Website](client/README.md)
