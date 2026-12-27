# Website and staff screen design decisions

These rules keep the pages in `client/` consistent. Staff screens follow them too, with the changes listed under [Staff screens](#staff-screens). Colours, fonts and shadows are defined in [index.css](../client/src/index.css). Shared animation values are in [motion.ts](../client/src/motion.ts). Change a value there first, then update this file.

## Direction

The page follows the layout and motion of a reference landing page chosen by the team: warm cream paper, soft blue clouds, large rounded headings, orange pills with a hard shadow, and real photos beside a friendly character. All text, pictures and the character are our own or freely licensed. Do not add the reference's logo, text or artwork.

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
| `accent` | `#155a9c` | Text links, the calendar icon and parts of the drawings. There is no purple |
| `leaf` | `#3f7d5a` | Connecting line, money paid and focus outline |

- **Font:** Poppins for English, Hindi and the other languages in Devanagari, in 400, 500 and 600. Other Indian scripts use Noto Sans, and Urdu and Kashmiri use Noto Naskh Arabic. Only the font of the chosen language is downloaded. Use the `display` class once per page and `heading` for sections.
- **Indian languages:** use taller lines and no letter spacing, so marks above and below the letters stay clear. The CSS does this from the `lang` attribute.
- **Right to left:** Urdu and Kashmiri mirror the page. In the portals use sides that follow the text, such as `ms-2`, `pe-4` and `text-end`, never `ml-2`, `pr-4` or `text-right`.
- **Cards:** `card` gives a 1px ink border, 14px corners and a 2px by 3px hard shadow. Do not add soft shadows to cards.
- **Buttons:** solid orange for the main action, white with an ink line for the second. No dotted or dashed lines. Text on orange is always ink, never white.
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
- The amber tab on the sign-in page slides between Sign in and New farmer.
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

- The page opens in Hindi, with a list of 23 languages. Add new text in Hindi and English in [content.ts](../client/src/content.ts); the build fails if one is missing. The other languages are found by the English text in [languages](../client/src/languages), and show English until a text is added there.
- Use short sentences and words a farmer would use.
- Prices and promises must match the [product requirements](PRD.md).

- Rates shown on the page come from [rates.ts](../client/src/rates.ts). A rate that Dharti has not confirmed must say so on its card.
- Show the sample phone number as text only. Turn it into a call and WhatsApp link when Dharti provides the real number.
- Write the full name, "Dharti Agri Rentals", with [Brand.tsx](../client/src/components/Brand.tsx) for the logo. Never translate it. Browser translation is off, because the site has its own languages.
- The header stays on one line in every language. [Header.tsx](../client/src/sections/Header.tsx) measures the links and shows a menu button where they do not fit.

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

- **Look:** the colours, headings, 14px corners and pill buttons of the public site, with lighter card lines, no clouds, tilt or character, and nothing dotted or dashed. Cards are nearly white on the cream page and stand 20px apart. Deep blue is only for links and drawings. The open menu item is `sky`.
- **Frame:** [StaffLayout.tsx](../client/src/portal/StaffLayout.tsx) has the logo and role, the farmer search, today's date, the language and the account menu at the top, and the menu with icons on the left. Both stay in view on large screens.
- **Dashboards:** the manager, owner and mechanic start with a `PageHead` and a row of `Figures` that open their page. Below, two thirds hold the day's work and one third what needs attention, in `Panel`s. `Timeline`, `Progress` and `SideLink` are in [dashboard.tsx](../client/src/portal/dashboard.tsx), drawings in [art.tsx](../client/src/portal/art.tsx) and icons in [icons.ts](../client/src/portal/icons.ts).
- **Charts:** `PieChart` for parts of a whole (at most 4), `PairBars` for two amounts for each name and `DayColumns` for a count for each day, in [Charts.tsx](../client/src/portal/Charts.tsx), and `Bars` in ui.tsx for one amount for each name. Colours come only from [chartColors.ts](../client/src/portal/chartColors.ts), which stay apart for colour-blind people. Every value is also written out.
- **Buttons:** `Button` and `ButtonLink`. Orange with a hard shadow for the main action, white with a plain line for the second.
- **Language:** staff screens open in English, with the list of languages at the top. The public site keeps its own choice, and the farmer portal follows it. Farmer names, villages and typed notes stay as they were saved.
- **Dropdowns:** a normal `select` everywhere, styled once in [index.css](../client/src/index.css) with `appearance: base-select`: a white rounded list, `sky` and a tick on the chosen line. Browsers without it show their own list under the same field. The language list shows each name in its own letters with the English name beside it.
- **Field box:** the tractor and box around a word in the public hero (`{ boxed }` in the title in content.ts, drawn by [FieldBox.tsx](../client/src/components/FieldBox.tsx)). The box folds down behind the tractor every 9 seconds. Use it nowhere else. With reduced motion both stand still.
- **Moving drawings:** pages inside a menu item have a small one beside the title, not on phones. `PageHead` picks it from the address through [pageArt.ts](../client/src/portal/pageArt.ts), so a new menu item needs a line there. The movement is in [art.css](../client/src/portal/art.css): a tractor drives in, coins fall into sacks, gears turn. It stops for people who prefer reduced motion and on paper. Drawings in table rows stand still.
- **Machine pictures:** use `MachineName` in tables and `PhotoCard` for highlights, from [MachinePhoto.tsx](../client/src/portal/MachinePhoto.tsx). There is one photo for each type, not for each machine. The straw reaper has a drawing until Dharti has its own photo.
- **Motion:** the same steps, but faster. The heading sharpens, cards rise 16px in 0.3s and their lines follow. Use `Panel`, `rowIn`, `barIn` and `panelStagger` (0.04s). Everything is readable in under a second. Figures do not count up from zero; money on the bill pages rolls instead.
- **Colour has a meaning:** `amber` is waiting or in progress, `peach` is money owed, `leaf` is done, deep blue (a dot) or `sky` (a block) is scheduled and `error` is a breakdown. `Status` and `Chip` show it as a dot beside the words.
- **Figures:** work them out from the records. Never type a total into the page.
- **Booking a machine:** [booking.tsx](../client/src/portal/farmer/booking.tsx) has the parts of the farmer's ticket booking: `Posters`, `NextDates`, `BookBar` (the price as a bill with one line for each kind of machine; its dark total bar with the button stays at the bottom of the screen) and `Ticket`. Start times are green outlined when free, amber for the last one, sand with the time struck through when booked, and solid green when chosen. Each also says it in words.
- **Tables:** use `DataTable`. It numbers the rows (S.No.) in the order shown, and adds search, filters and CSV export when asked. Below 1024px each row becomes a block with a label above each value.
- **Forms:** use `StaffForm` and `Input`. They open inside the page, and the browser checks required values and limits. Changes that need a reason always ask for it.
- **Real records:** load with `useLoad` and save with `useSend` from [live.ts](../client/src/portal/live.ts). Show `Waiting` while loading, which shimmers in the shape of the page (`ContentShimmer`; `PortalShimmer` stands in for a whole portal, and `Photo` for a picture), and `Problem` for errors. Load again after saving.
- **Bills:** a bill is white paper from [InvoiceSheet.tsx](../client/src/portal/InvoiceSheet.tsx), the same for staff and farmers. It feeds out of a dark slot in 0.8s (`paperIn`) and ends in a torn edge. A paid or cancelled bill gets a tilted stamp (`stampIn`), also at the moment the last payment is saved. The line under "Paid so far" fills with `leaf`. On paper only the bill prints, on white. Use the slot and stamp for bills only.
- **Rolling money:** [RollingMoney.tsx](../client/src/portal/RollingMoney.tsx) rolls only the digits that changed: up from below when the amount grows, down from above when it shrinks. Use it for amounts that change on screen, not in tables.
- **Payments:** every form that takes a farmer's money uses [PaymentFields.tsx](../client/src/portal/PaymentFields.tsx): minus and plus move to the next full ₹100, Half and Full fill the amount, and the line below shows what is left. The amount can still be typed.
- **Dates:** `Input type="date"` and the public request form open the calendar in [DatePicker.tsx](../client/src/components/DatePicker.tsx), built on react-day-picker. It unfolds under the field, its weeks drop in one after another, and the chosen date rolls. Months and years are pickers, Today and Tomorrow are one press, and days outside `min` and `max` cannot be chosen. Do not use the browser's own date field. Times still use it.
- **Tabs:** the amber fill slides to the chosen tab with a light bounce.
- **Scroll bars:** hidden everywhere ([index.css](../client/src/index.css)). Pages, menus and wide tables still scroll by wheel, touch and keys.
- **Phones:** the menu opens from a button. Only the schedule scrolls sideways.
- **Messages to farmers:** show the full Hindi text before sharing. WhatsApp opens the chat of that farmer's number, and staff press send. Demo numbers are not real.

## Pictures

The farmer in [Farmer.tsx](../client/src/components/Farmer.tsx) is a placeholder illustration. A transparent 3D render can replace it without changing the layout.

Government schemes use our own drawings ([schemeArt.tsx](../client/src/portal/farmer/schemeArt.tsx)), never photos or official logos.

The straw reaper uses our own drawing of the machine, because no free photo was found. Do not show a baler in its place. Replace the pictures with Dharti's own photos when available.

A photo in a wide frame uses its `-wide` file (4:3, at least 960px), so the whole machine shows. The tall files are for the photo rings. Never stretch a photo beyond its real size.

Photos come from Wikimedia Commons and must keep their entry in [photo-credits.html](../client/public/photo-credits.html).

[Summary](SUMMARY.md) · [Requirements](PRD.md) · [Wireframes](wireframes/README.md)
