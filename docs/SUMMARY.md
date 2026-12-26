# Agri Equipment Rental Management System

Dharti Agri Rentals serves about 1,200 farmers across 40 villages near Indore. Requests get lost between phone calls, WhatsApp and paper diaries. Staff struggle to coordinate machines and operators, justify charges and collect dues after harvest.

**Our solution** is one mobile-friendly workspace where staff can follow a rental from the first call to the final payment. Farmers receive Hindi confirmations and itemized bills. Owners can see which machines earn money and which villages have unpaid balances.

## What we will build

1. **Book** — Save farmers and fields once, convert local bigha to acres, automatically capture missed calls through a telephony integration and agree group rates.
2. **Schedule** — Show a fair queue, reserve machines, attachments and operators together, and allow for travel, rain and breakdowns.
3. **Verify work** — Save readings, acres, downtime, photos and farmer approval on the operator phone even offline, then automatically upload when connected. Manager resolves and approves downtime disputes. Add diesel logging in P1.
4. **Collect payment** — Bill verified work, record cash or UPI, and follow up on credit balances.
5. **Manage the fleet** — Track tool returns, deposits, repairs, spare parts and straw reaper follow-ups.
6. **Review performance** — Report utilization, costs, income, wages, loans, subsidies and dues.

**First demo** — A manager books a tractor, seed drill and operator. The farmer confirms 3 acres at ₹900 per acre. A ₹2,700 bill and ₹1,000 UPI payment leave ₹1,700 due.

**Access** — Owner manages all actions. Manager manages all operational roles except Owner-only administration. Operators access assigned jobs; mechanics access assigned tickets; farmers access their own records. See the [role permissions](PRD.md#role-permissions).

**Current status** — The public landing page, request form, sign-in screen, Manager portal and Owner portal are built in `client/` as a demo. They show example data and do not check real accounts. Staff changes work in the browser but are lost on reload, and nothing is sent to a server. The mechanic, operator and farmer portals are not built. Everything else is documentation, wireframes and demo data. The requirements above, including offline sync and telephony capture, are not yet implemented.

## Project documents

[Product requirements](PRD.md) · [High-level design](HLD.md) · [Low-level design](LLD.md) · [API contract](API_CONTRACT.md) · [Website design](DESIGN.md) · [Wireframes](wireframes/README.md)
