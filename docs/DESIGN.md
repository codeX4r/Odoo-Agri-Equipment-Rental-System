# Website and staff screen design decisions

These rules keep the pages in `client/` consistent. Staff screens follow them too, with the changes listed under [Staff screens](#staff-screens). Colours, fonts and shadows are defined in [index.css](../client/src/index.css). Shared animation values are in [motion.ts](../client/src/motion.ts). Change a value there first, then update this file.

## Direction

The page follows the layout and motion of a reference landing page chosen by the team: warm cream paper, soft lavender clouds, large condensed serif headings, orange pills with a hard shadow, and real photos beside a friendly character. All text, pictures and the character are our own or freely licensed. Do not add the reference's logo, text or artwork.

## Style

| Token | Value | Use |
|---|---|---|
| `cream` | `#fdf0dc` | Page background and light cards |
| `sand` | `#ecdfcb` | Quiet cards and closed FAQ rows |
| `ink` | `#2a2410` | Text, borders and hard shadows |
| `muted` | `#665d45` | Supporting text |
| `orange` | `#fb6a07` | Main action and one highlighted card per group |
| `peach`, `amber`, `sky` | `#fdbb8b`, `#fcc06a`, `#c4e6fb` | Steps and small stickers |
| `error` | `#a3210f` | Form error text and borders |
| `accent` | `#7c58b5` | Text links, bars, icons and one card per group in the portals |
| `leaf` | `#3f7d5a` | Connecting line, money paid and focus outline |

- **Headings:** Instrument Serif for English and condensed Noto Serif Devanagari for Hindi. Use the `display` class once per page and `heading` for sections.
- **Body and controls:** Instrument Sans and Noto Sans Devanagari.
- **Hindi:** use taller lines and no letter spacing, so marks above and below the letters stay clear. The CSS does this from the `lang` attribute.
- **Cards:** `card` gives a 1px ink border, 14px corners and a 2px by 3px hard shadow. Do not add soft shadows to cards.
- **Buttons:** solid orange for the main action, dashed cream for the second. Text on orange is always ink, never white.
- **Tilt:** only tags, stickers and photo cards tilt, by 2 to 10 degrees. Text blocks stay straight.

## Motion

| Name | Effect | Use |
|---|---|---|
| `blurIn` | Blur 12px to 0, opacity 0 to 1, rise 18px, 0.6s | Heading and supporting text words, groups of buttons |
| `popIn` | Scale from 0.5 with a small turn, spring | Heading pictures, tags and stickers |
| `riseIn` | Rise 44px with opacity, spring | Photos and simple rows |
| `cardIn` | `riseIn`, then the parts inside follow | Cards |
| `detailIn` | Blur 6px to 0, rise 12px, 0.45s | Titles, text and fields inside a card |
| `pictureIn` | Scale 1.18 to 1 with opacity, 0.8s | Pictures inside a card |
| `wordStagger` | 0.07s | Between heading words |
| `cardStagger` | 0.14s | Between cards in a row |
| `detailStagger` | 0.09s | Between parts of one card |
| `formStagger` | 0.05s | Between form fields and short rows |
| `bodyStagger` | 0.02s | Between words of supporting text |

**Hero order** — Navigation 0s, tag 0.15s, headline 0.3s, text 0.75s, buttons 1s, photos 0.9s, farmer 1.25s, floating tags 1.7s. Buttons work from the start.

**Every section builds in the same steps**

1. The heading sharpens word by word. Use `Heading`.
2. The supporting text follows word by word. Use `BodyText`.
3. Each card rises when it reaches the screen. Use `Card` with its `index`. Cards in a row follow each other; on phones each card starts on its own.
4. Inside the card, the picture settles, then the title and text appear. Give each part `pictureIn`, `popIn` or `detailIn`.
5. Buttons come last.

Forms use the same idea: the card, then each field, then the button. Errors and notices slide in when they appear.

**Special moments** — Each belongs to one section and should not be reused:

- A small tractor marks out a box around the first word of the hero headline. It is the same field box as in the portals.
- The headline pictures move: the tractor's wheels turn, the clock in the sun ticks once a second, and the wheat waves and drops leaves.
- The farmer hops slowly in the hero and jumps up from behind the card on the sign-in page.
- The amber tab on the sign-in page slides between Staff and Farmer.
- The photo ring opens from the centre, then drifts by 1.6 degrees a second. It pauses when off screen.
- The request demo types, moves a cursor and presses send once. "Play again" repeats it.
- The feature cards rise as a stack, then fan out. Below 1280px they are a plain list.
- The bill counts up and fills its bars.
- The footer letters rise one by one.

**Rules**

- Scroll animations play once. On the public site only the hero farmer, the headline pictures and field box, the photo ring, the typing cursor and the moving drawings keep moving.
- **Moving drawings on the public site:** every section has some, framed by [MovingPicture.tsx](../client/src/components/MovingPicture.tsx) and drawn in [art.tsx](../client/src/portal/art.tsx), the same file the portals use. Each one shows what its card says, such as a waving operator, a stamped bill, or a phone and cash for payment. They pause off screen.
- Animate opacity, transform and blur. The FAQ's height and the size of the field box are the only exceptions.
- Reveal Hindi by word, not by letter. Splitting letters breaks joined characters.
- For people who prefer reduced motion, movement, blur, typing, drifting and counting are off. Content appears with a simple fade.

## Content

- The page opens in Hindi, with an English switch. Add new text in both languages in [content.ts](../client/src/content.ts); the build fails if one is missing.
- Use short sentences and words a farmer would use.
- Prices and promises must match the [product requirements](PRD.md).

- Rates shown on the page come from [rates.ts](../client/src/rates.ts). A rate that Dharti has not confirmed must say so on its card.
- Show the sample phone number as text only. Turn it into a call and WhatsApp link when Dharti provides the real number.

**Section order** — Hero, machines and rates, request demo, today and with Dharti, four steps, features, example bill, fairness, FAQ, contact. The first two, the four steps and contact follow wireframe P1.

## Forms

The request page at `/request` follows wireframe P2 and the sign-in page at `/sign-in` follows wireframe L1. Reuse their parts for later forms:

- Use [Field.tsx](../client/src/components/Field.tsx) for the label, hint and error. Inputs are white, at least 48px high and use 16px text, so phones do not zoom in.
- Check answers on submit, then update messages as the person types. Move focus to the first problem.
- Accept Hindi digits and the usual ways to write a mobile number.
- Switching language must keep the answers.
- When something is not connected yet, say so in a `sky` notice. Never pretend it worked.

## Staff screens

The Manager portal follows wireframes M1 to M18, the Owner portal O1 to O11, the mechanic portal C1 to C5, the operator portal OP1 to OP8 and the farmer portal F1 to F8, as far as the API supports them. Build later screens the same way, from the parts in [ui.tsx](../client/src/portal/ui.tsx):

- **Look:** flat and square, after a dashboard reference chosen by the team: ivory paper, sand blocks, thin lines, yellow and violet, and large sans headings. No hard shadows, rounded corners, clouds or character. Only a sticker on a photo tilts. The `[data-role]` block in [index.css](../client/src/index.css) replaces the public colours and corners, so the same class names work in both places. All portals share one accent. Do not add the reference's logo, text or artwork.
- **Frame:** [StaffLayout.tsx](../client/src/portal/StaffLayout.tsx) has the menu with icons, the search, today's date, the language and the account menu. The yellow card under the menu holds the action each role needs most. It hides on short screens.
- **Dashboards:** the manager, owner and mechanic start with a `Hero`: one sentence worked out from the records and three picture cards that open their page. A `Board` follows, with the day's work on the left and what needs attention on the right. Parts are in [dashboard.tsx](../client/src/portal/dashboard.tsx), drawings in [art.tsx](../client/src/portal/art.tsx) and icons in [icons.ts](../client/src/portal/icons.ts).
- **Buttons:** `Button` and `ButtonLink`. Ink for the main action, white for the second.
- **Language:** staff screens open in English with a Hindi switch. The public site keeps its own choice, and the farmer portal follows it. Farmer names, villages and typed notes stay as they were saved.
- **Field box:** a small tractor marks out a box around the main figure of a dashboard headline (`boxed` on `Hero`, drawn by [FieldBox.tsx](../client/src/components/FieldBox.tsx)). It drives along the top, the box folds down behind it, and this repeats every 9 seconds. Ink line, amber corners and a light amber fill. Use it once per page, here and in the public hero (`{ boxed }` in the title in content.ts), and nowhere else. With reduced motion the box and tractor stand still; on paper they are left out.
- **Moving drawings:** every page has one in its banner, and the dashboard cards have one each. `PageHead` picks it from the address through [pageArt.ts](../client/src/portal/pageArt.ts), so a new menu item needs a line there. The movement is in [art.css](../client/src/portal/art.css): a tractor drives in, coins fall into sacks, gears turn. It stops for people who prefer reduced motion and on paper. Drawings in table rows stand still.
- **Machine pictures:** use `MachineName` in tables and `PhotoCard` for highlights, from [MachinePhoto.tsx](../client/src/portal/MachinePhoto.tsx). There is one photo for each type, not for each machine. The straw reaper, sprayer and pump have drawings until Dharti has its own photos.
- **Motion:** the same steps, but faster. The heading sharpens, cards rise 16px in 0.3s and their lines follow. Use `Panel`, `rowIn`, `barIn` and `panelStagger` (0.04s). Everything is readable in under a second. Figures do not count up from zero; money on the bill pages rolls instead.
- **Colour has a meaning:** `amber` is waiting or in progress, `peach` is money owed, `leaf` is done, violet is scheduled and `error` is a breakdown. `Status` and `Chip` show it as a dot beside the words.
- **Figures:** work them out from the records. Never type a total into the page.
- **Tables:** use `DataTable`. It adds search, filters and CSV export when asked. Below 1024px each row becomes a block with a label above each value.
- **Forms:** use `StaffForm` and `Input`. They open inside the page, and the browser checks required values and limits. Changes that need a reason always ask for it.
- **Real records:** load with `useLoad` and save with `useSend` from [live.ts](../client/src/portal/live.ts). Show `Waiting` while loading and `Problem` for errors. Load again after saving.
- **Bills:** a bill is white paper from [InvoiceSheet.tsx](../client/src/portal/InvoiceSheet.tsx), the same for staff and farmers. It feeds out of a dark slot in 0.8s (`paperIn`) and ends in a torn edge. A paid or cancelled bill gets a tilted stamp (`stampIn`), also at the moment the last payment is saved. The line under "Paid so far" fills with `leaf`. On paper only the bill prints, on white. Use the slot and stamp for bills only.
- **Rolling money:** [RollingMoney.tsx](../client/src/portal/RollingMoney.tsx) rolls only the digits that changed: up from below when the amount grows, down from above when it shrinks. Use it for amounts that change on screen, not in tables.
- **Payments:** every form that takes a farmer's money uses [PaymentFields.tsx](../client/src/portal/PaymentFields.tsx): minus and plus move to the next full ₹100, Half and Full fill the amount, and the line below shows what is left. The amount can still be typed.
- **Dates:** `Input type="date"` and the public request form open the calendar in [DatePicker.tsx](../client/src/components/DatePicker.tsx), built on react-day-picker. It unfolds under the field, its weeks drop in one after another, and the chosen date rolls. Months and years are pickers, Today and Tomorrow are one press, and days outside `min` and `max` cannot be chosen. Do not use the browser's own date field. Times still use it.
- **Tabs:** the amber fill slides to the chosen tab with a light bounce.
- **Phones:** the menu opens from a button. Only the schedule scrolls sideways.
- **Messages to farmers:** show the full Hindi text before sharing. WhatsApp opens the chat of that farmer's number, and staff press send. Demo numbers are not real.

## Pictures

The farmer in [Farmer.tsx](../client/src/components/Farmer.tsx) is a placeholder illustration. A transparent 3D render can replace it without changing the layout.

The straw reaper and small tools cards use drawings because no suitable free photo was found. Replace them with Dharti's own photos when available.

Photos come from Wikimedia Commons and must keep their entry in [photo-credits.html](../client/public/photo-credits.html).

[Summary](SUMMARY.md) · [Requirements](PRD.md) · [Wireframes](wireframes/README.md)
