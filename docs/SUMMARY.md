# Agri Equipment Rental Management System

Dharti Agri Rentals serves about 1,200 farmers across 40 villages near Indore. Requests get lost between phone calls, WhatsApp and paper diaries. Staff struggle to coordinate machines and operators, justify charges and collect dues after harvest.

**Our solution** is one mobile-friendly workspace where staff can follow a rental from the first call to the final payment. Farmers receive Hindi confirmations and itemized bills. Owners can see which machines earn money and which villages have unpaid balances.

**Available now** — The [authentication API](AUTH.md) supports email and password for four staff roles and a demo farmer. Farmers can create their own accounts. The owner adds and controls staff accounts. The website signs people in with these accounts and opens the portal for their role.

Farmers can save their details and fields in the farmer portal, with bigha converted to acres. Managers and owners can find, add and correct farmers and their fields on the website, and connect a farmer's own account to the record. The owner sets the bigha size of each district.

Mechanics can use the mechanic portal and [workshop API](API_CONTRACT.md#mechanic-endpoints-built) to report breakdowns, track repairs, plan service by engine hours, manage spare parts and review machine history. Meter readings are entered manually.

Operators can use the operator portal and [field work API](API_CONTRACT.md#operator-endpoints-built) to record their assigned work, photos and diesel, see their hours and ask for leave. The [offline operator portal](OFFLINE.md) saves assigned field work, diesel and breakdowns on the device and sends them when connected. Hours, leave and cash need a connection. Farmers can review cached fields, bookings, bills and payments and queue requests, approvals and disputes. Mechanics can review assigned open tickets and queue repair steps, photos, notes and parts used. Both portals use the [offline guide](OFFLINE.md). Managers and owners answer leave requests and disputes, and note diesel, on the website.

## What we will build

1. **Book** — Save farmers and fields once, convert local bigha to acres, automatically capture missed calls through a telephony integration and agree group rates.
2. **Schedule** — Show a fair queue, reserve machines, attachments and operators together, and allow for travel, rain and breakdowns.
3. **Verify work** — Save readings, acres, downtime, notes and photos offline. After synchronization, the farmer approves or disputes the work in their own portal. Managers resolve disputes.
4. **Collect payment** — Bill verified work, record cash or UPI, and follow up on credit balances.
5. **Manage the fleet** — Track tool returns, deposits, repairs, spare parts and straw reaper follow-ups. Farmers are asked to book a straw reaper as soon as their harvest is finished.
6. **Review performance** — Report utilization, costs, income, wages, loans, subsidies and dues.

**First demo** — A manager books a tractor, seed drill and operator. The farmer confirms 3 acres at ₹900 per acre. A ₹2,700 bill and ₹1,000 UPI payment leave ₹1,700 due.

**Access (agreed)** — Owner manages all actions. Manager manages all operational roles except Owner-only administration. Operators access assigned jobs; mechanics access assigned tickets; farmers access their own records. See the [role permissions](PRD.md#role-permissions).

The whole rental works from the first request to the last payment. Requests arrive from the website form or are typed in. Managers book, assign machines and operators without double booking, move work for rain, share Hindi messages, bill approved work and record cash or UPI. Owners add machines and set the rates.

Tools go out against a deposit and come back with late days and damage settled on the farmer's bill. Operators pause work for rain and go on by themselves after reporting the lost hours. They report breakdowns from the field, the manager gives each one to a mechanic, and the schedule and the waiting farmers follow. Owners see what each machine earned and cost, what is owed by village, and pay operators for their hours. Farmers book by the hour, by the acre with a discount for many acres, or for days paid by the week or month. They see which machines are free, or ask for a call, follow the queue, approve finished work in their own portal, enter how much to pay (full or partial), and get printable receipts while the remaining balance appears for both the farmer and the manager.

Mistakes are cancelled with a reason instead of deleted, and the owner can read who changed what. The old khata comes in from a spreadsheet. Each farmer's next Hindi message waits in one list until staff send it on WhatsApp.

The owner records loan EMIs and follows the 40% subsidy claim step by step. A job can move to another machine after a breakdown, and cash an operator receives is followed until it reaches the office. Every page works with real records, in English and the 22 official languages of India.

**Still to do** — Native speakers must check the 21 languages that were translated by a computer. Verify offline work on the target Android devices before rollout. Automatic missed calls and messages are ready on our side and need a paid provider.

## Project documents

[Product requirements](PRD.md) · [High-level design](HLD.md) · [Low-level design](LLD.md) · [API contract](API_CONTRACT.md) · [Website design](DESIGN.md) · [Wireframes](wireframes/README.md)

## Crop and weather alerts

The manager and owner dashboards show machines, planned jobs, income, costs and payments as pie and bar charts.

Everyone sees the weather now and for the next 7 days in a small card below the menu. It also gives a suggestion: farmers with a crop in season see possible crop effects, and staff a tip for the week. The farmer's advice suggests relevant services from the business when rain is less likely. Managers see a seasonal equipment and servicing reminder on their dashboard. Optional city forecasts and explanations are available while the site is open. There is no delivery or alert history.

## Government schemes

Farmers see the government help they can apply for now: central schemes and those of their own state. Each card says what it gives, who can get it and how to apply, with the official website. The details are read live from [Vikaspedia](https://schemes.vikaspedia.in/), the central government's public portal. Only schemes that someone checked as open are shown, and so far Madhya Pradesh is the only state with checked schemes.
