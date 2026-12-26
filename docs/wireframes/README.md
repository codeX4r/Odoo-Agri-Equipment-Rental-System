# Wireframes

Planned screens for every Dharti portal. The OTP screens in L1 and F1 show a future option. The [current API](../AUTH.md) uses email and password for all five demo roles, including the farmer. Farmers can already register through the API. Staff accounts are set up in advance, so O9 has no add button. There is no SMS service, sign-in screen or registration screen yet.

**To open** — Go to [excalidraw.com](https://excalidraw.com), choose **Open** and select [dharti-wireframes.excalidraw](dharti-wireframes.excalidraw).

![Overview of all wireframes](overview.png)

| Section | Frames | Release |
|---|---|---|
| Sitemap and workflows | 00, W1 to W4 | All |
| Public website and sign-in | P1, P2, L1 | P2 (staff sign-in P0) |
| Manager portal | M1 to M18 | P0, P1 for tools and harvest follow-up |
| Owner portal | O1 to O11 | P0 for equipment, rates and users, then P1 and P2 |
| Mechanic portal | C1 to C5 | P1 |
| Operator phone | OP1 to OP8 | P0, P1 for diesel, breakdowns and pay |
| Farmer phone in Hindi | F1 to F8 | P2 |
| Seed data | S1, S2 | Demo |

## Seed data

[seed-data.json](seed-data.json) holds the fictional records shown on the screens. Bigha factors here are old samples. The app uses the [researched sizes](../BIGHA.md). Straw reaper and late-day rates, wages, loans, part prices and season totals are sample values to confirm with Dharti.

## Rebuild after a change

Edit the seed file or [build_wireframes.py](build_wireframes.py), then run this on Windows with Pillow installed:

```text
python docs/wireframes/build_wireframes.py
```

This overwrites the `.excalidraw` file, including edits made by hand in Excalidraw. The script reports text that does not fit. Export `overview.png` again from Excalidraw afterwards.

[Requirements](../PRD.md) · [Summary](../SUMMARY.md)
