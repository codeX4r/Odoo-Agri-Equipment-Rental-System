# Agri Equipment Rental Management System

Dharti Agri Rentals serves about 1,200 farmers across 40 villages near Indore. Requests get lost between phone calls, WhatsApp and paper diaries. Staff struggle to coordinate machines and operators, justify charges and collect dues after harvest.

**Our solution** is one mobile-friendly workspace where staff can follow a rental from the first call to the final payment. Farmers receive Hindi confirmations and itemized bills. Owners can see which machines earn money and which villages have unpaid balances.

**Available now** — The [authentication API](AUTH.md) supports email and password for four staff roles and a demo farmer. Farmers can create their own accounts. Staff accounts are set up in advance and controlled by the owner. The website signs people in with these accounts and opens the portal for their role.

Farmers can save their details and fields in the farmer portal, with bigha converted to acres. Managers and owners can find, add and correct farmers and their fields on the website, and connect a farmer's own account to the record. The owner sets the bigha size of each district.

Mechanics can use the mechanic portal and [workshop API](API_CONTRACT.md#mechanic-endpoints-built) to report breakdowns, track repairs, plan service by engine hours, manage spare parts and review machine history. Meter readings are entered manually.

Operators can use the operator portal and [field work API](API_CONTRACT.md#operator-endpoints-built) to record their assigned work, photos and diesel, see their hours and ask for leave. This needs a connection for now. Managers and owners answer leave requests and disputes, and note diesel, on the website.

## What we will build

1. **Book** — Save farmers and fields once, convert local bigha to acres, automatically capture missed calls through a telephony integration and agree group rates.
2. **Schedule** — Show a fair queue, reserve machines, attachments and operators together, and allow for travel, rain and breakdowns.
3. **Verify work** — Save readings, acres, downtime, photos and farmer approval on the operator phone even offline, then automatically upload when connected. Manager resolves and approves downtime disputes. Add diesel logging in P1.
4. **Collect payment** — Bill verified work, record cash or UPI, and follow up on credit balances.
5. **Manage the fleet** — Track tool returns, deposits, repairs, spare parts and straw reaper follow-ups.
6. **Review performance** — Report utilization, costs, income, wages, loans, subsidies and dues.

**First demo** — A manager books a tractor, seed drill and operator. The farmer confirms 3 acres at ₹900 per acre. A ₹2,700 bill and ₹1,000 UPI payment leave ₹1,700 due.

**Access (agreed)** — Owner manages all actions. Manager manages all operational roles except Owner-only administration. Operators access assigned jobs; mechanics access assigned tickets; farmers access their own records. See the [role permissions](PRD.md#role-permissions).

**Still to connect** — The Manager pages “Farmers & fields”, “Diesel” and “Leave & disputes” and the Owner pages “Users & roles”, “Diesel & expenses” and the bigha sizes save real records. The other Manager and Owner pages, the standard rates and the season costs show example data and lose changes on reload. The public request form does not send anything. Booking creation, dispatch, billing, offline sync and telephony capture are not built.

## Project documents

[Product requirements](PRD.md) · [High-level design](HLD.md) · [Low-level design](LLD.md) · [API contract](API_CONTRACT.md) · [Website design](DESIGN.md) · [Wireframes](wireframes/README.md)
