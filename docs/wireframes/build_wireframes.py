"""Builds dharti-wireframes.excalidraw from seed-data.json.   python docs/wireframes/build_wireframes.py   (needs pillow)

Running this overwrites the .excalidraw file, including edits made by hand in Excalidraw."""
import json
from pathlib import Path
from wire import Board, Frame, INK, GREY, MUTE, HINT, LINE, SOFT, TONES, width, wrap

HERE = Path(__file__).parent
S = json.loads((HERE / "seed-data.json").read_text(encoding="utf8"))
B = Board()

# ---- seed lookups and totals. Every number that can be derived is derived.
rs = lambda n: "₹" + (f"{n:,.0f}" if n < 100000 else f"{int(n)//100000},{int(n)%100000//1000:02d},{int(n)%1000:03d}")
num = lambda n: f"{n:g}"
FA = {f["id"]: f for f in S["farmers"]}; FI = {f["id"]: f for f in S["fields"]}; BK = {b["id"]: b for b in S["bookings"]}
JO = {j["id"]: j for j in S["jobs"]}; IN = {i["id"]: i for i in S["invoices"]}; RATE = {r["service"]: r for r in S["rates"]}
OP = {o["code"]: o for o in S["operators"]}; MA = {m["code"]: m for m in S["machines"]}
SV = {"rotavator": "Rotavator", "seed_drill": "Seed drill", "harvester": "Harvester", "straw_reaper": "Straw reaper"}
for i in S["invoices"]:
    i["total"] = i["quantity"] * i["rate"]; i["due"] = i["total"] - i["paid"]
    i["status"] = "Paid" if not i["due"] else "Partial" if i["paid"] else "Unpaid"
for m in S["machines"]:
    s = m["season"]; s["cost"] = s["diesel"] + s["repairs"] + s["wages"]; s["net"] = s["income"] - s["cost"]; s["use"] = round(100 * s["worked"] / s["available"])
for f in S["fields"]:
    k = next(d["acres_per_bigha"] for d in S["districts"] if d["name"] == FA[f["farmer_id"]]["district"])
    assert abs(f["input_area"] * (k if f["unit"] == "bigha" else 1) - f["area_acres"]) < .001, f
DUE = sum(i["due"] for i in S["invoices"]); OWING = [i for i in S["invoices"] if i["due"]]
VILL = {}
for i in OWING:
    v = FA[i["farmer_id"]]["village"]; VILL[v] = VILL.get(v, 0) + i["due"]
VILL = sorted(VILL.items(), key=lambda t: -t[1])
TOT = {k: sum(m["season"][k] for m in S["machines"]) for k in ("income", "diesel", "repairs", "wages", "cost", "net", "worked", "available", "jobs")}
QUEUE = [b for b in S["bookings"] if b["status"] == "Queued"]; TODAY = [b for b in S["bookings"] if b["date"] == "15 Jun" and b["status"] != "Queued"]
FREE_T = [m for m in S["machines"] if m["kind"] == "tractor" and m["status"] == "Available"]
WAGE = S["operator_rate_per_hour"]; GR = S["group"]
CH = {"missed_call": ("Missed call", "red"), "whatsapp": ("WhatsApp", "green"), "call": ("Call", "blue")}
hh = lambda h: f"{int(h):02d}:00"
slot = lambda b: f"{hh(b['start'])}-{hh(b['end'])}"
who = lambda b: FA[b["farmer_id"]]["name"]
vil = lambda b: FA[b["farmer_id"]]["village"]
unit = lambda s: RATE[s]["basis"]
res = lambda b: " + ".join(x for x in (b.get("tractor"), b.get("drill"), b.get("operator")) if x)
billed = lambda *d: sum(i["total"] for i in S["invoices"] if i["date"] in d)
got = lambda *d: sum(i["paid"] for i in S["invoices"] if i["date"] in d)

PORTAL = {
    "Public": ("#2b8a3e", "#ebfbee"), "Manager": ("#1971c2", "#e7f5ff"), "Owner": ("#6741d9", "#f3f0ff"),
    "Mechanic": ("#d9480f", "#fff4e6"), "Operator": ("#0b7285", "#e3fafc"), "Farmer": ("#2b8a3e", "#ebfbee"),
}
NAV = {
    "Manager": ["Dashboard", "Requests", "Bookings", "Queue", "Schedule", "Groups", "Farmers & Fields", "Jobs", "Invoices", "Tool Rentals", "Harvest Follow-up", "Messages"],
    "Owner": ["Dashboard", "Machine Profit", "Dues by Village", "Equipment", "Rates & Districts", "Operator Pay", "Diesel & Expenses", "Loans & Subsidy", "Users & Roles", "Reports", "Activity Log"],
    "Mechanic": ["Dashboard", "Breakdowns", "Service Plan", "Spare Parts", "Machine History"],
}
USER = {"Manager": "Manager", "Owner": "Owner", "Mechanic": "Mechanic"}
cur = {"x": 0, "y": 0}

def section(title, sub, y, color=INK):
    cur.update(x=0, y=y)
    for s, size, c, dy in ((title, 40, color, -160), (sub, 16, MUTE, -104)):
        B.add("text", 0, y + dy, width(s, size), size * 1.25, c, text=s, originalText=s, fontSize=size, fontFamily=2, textAlign="left",
              verticalAlign="top", containerId=None, autoResize=True, lineHeight=1.25)

def notes(f, pr, *lines):
    """Yellow implementation notes under the frame."""
    size = 13; body = "\n".join(wrap("• " + l, size, f.w - 32) for l in lines); h = 46 + size * 1.25 * (body.count("\n") + 1)
    B.add("rectangle", f.x, f.y + f.h + 24, f.w, h, "#f08c00", "#fff9db", roundness={"type": 3}, strokeStyle="dashed")
    for s, z, c, dy in ((f"{pr}  ·  Notes", 13, "#e67700", 36), (body, size, GREY, 58)):
        B.add("text", f.x + 16, f.y + f.h + dy, width(s, z), z * 1.25 * (s.count("\n") + 1), c, text=s, originalText=s, fontSize=z, fontFamily=2,
              textAlign="left", verticalAlign="top", containerId=None, autoResize=True, lineHeight=1.25)
    f.close()

def place(name, w=1280, h=800, gap=120, **k):
    f = Frame(B, name, cur["x"], cur["y"], w, h, **k); cur["x"] += w + gap
    return f

def desk(portal, code, title, sub, nav, *acts, now="Tue 15 Jun, 2:30 PM"):
    c, t = PORTAL[portal]; f = place(f"{code} · {portal} · {title}", color=c, tint=t)
    f.rect(0, 0, 1280, 56, c, c, r=False); f.text(20, 17, f"Dharti Agri Rentals  ·  {portal}", 18, "#ffffff")
    f.rect(500, 11, 320, 34, "#ffffff"); f.text(512, 20, "Search farmer, phone, booking", 13, HINT)
    f.text(950, 19, now, 13, "#ffffff"); f.dot(1140, 12, 32, "#ffffff", "#ffffff"); f.text(1180, 19, f"{USER[portal]} ▾", 13, "#ffffff")
    f.rect(0, 56, 230, 744, LINE, "#f8f9fa", r=False)
    for i, n in enumerate(NAV[portal]):
        y = 78 + 36 * i
        if n == nav: f.rect(10, y - 8, 210, 32, c, t)
        f.text(24, y, n, 14, c if n == nav else GREY)
    f.text(24, 768, "हिन्दी  |  English", 13, MUTE)
    f.text(258, 76, title, 22); f.text(258, 109, sub, 12, MUTE, fit=600)
    if acts: f.actions(*acts)
    return f

def phone(portal, code, title, head, tab=None, back=False, now="2:30"):
    c, t = PORTAL[portal]; f = place(f"{code} · {portal} · {title}", 390, 844, 90, color=c, tint=t)
    f.rect(0, 0, 390, 92, c, c, r=False); f.text(18, 12, now, 12, "#ffffff"); f.text(300, 12, "4G  82%", 12, "#ffffff", "right", 72)
    f.text(18, 48, ("‹  " if back else "") + head, 20, "#ffffff", fit=350)
    tabs = {"Operator": ["Jobs", "Diesel", "Report", "Pay"], "Farmer": ["होम", "बुकिंग", "बिल", "औज़ार"]}[portal]
    if tab is not None:
        f.rect(0, 780, 390, 64, LINE, "#ffffff", r=False)
        for i, s in enumerate(tabs):
            on = i == tab; f.dot(i * 97.5 + 41, 792, 16, c if on else HINT, t if on else "#ffffff"); f.text(i * 97.5, 814, s, 13, c if on else MUTE, "center", 97.5)
    return f

big = lambda f, y, s, kind="main": f.btn(20, y, s, kind, 350, 52, 16)

# =================================================================== cover
def label(x, y, s, size, c=INK):
    B.add("text", x, y, width(s, size), size * 1.25 * (s.count("\n") + 1), c, text=s, originalText=s, fontSize=size, fontFamily=2, textAlign="left",
          verticalAlign="top", containerId=None, autoResize=True, lineHeight=1.25)
label(0, -660, "Dharti Agri Rentals  ·  Wireframes", 52)
label(0, -580, "Public website  ·  Manager  ·  Owner  ·  Mechanic  ·  Operator phone  ·  Farmer phone", 18, MUTE)
B.add("rectangle", 0, -520, 1500, 200, "#f08c00", "#fff9db", roundness={"type": 3}, strokeStyle="dashed")
label(24, -502, "How to read this board", 16, "#e67700")
label(24, -472, "\n".join(["1.  Every screen shows the same demo moment: Tuesday 15 June 2027, 2:30 PM, during the soybean sowing rush.",
    "2.  Names, bills and totals come from docs/wireframes/seed-data.json. All people and phone numbers are fictional.",
    "3.  Follow booking BK-42 across the board: 3 acres at ₹900 is ₹2,700. Demo Farmer 1 pays ₹1,000 by UPI and owes ₹1,700.",
    "4.  P0, P1 and P2 under each screen match the release priorities in docs/PRD.md. Nothing here is built yet.",
    "5.  Bigha factors, the late-day rate, straw reaper rate, wages, loans and season totals are sample values to confirm."]), 15, GREY)
B.add("rectangle", 1540, -520, 560, 200, LINE, "#ffffff", roundness={"type": 3}); label(1564, -502, "Portal colours", 16)
for i, (n, (c, t)) in enumerate([(k, v) for k, v in PORTAL.items() if k != "Farmer"]):
    x, y = 1564 + (i % 2) * 260, -466 + (i // 2) * 42
    B.add("rectangle", x, y, 28, 24, c, c, roundness={"type": 3}); label(x + 40, y + 3, n + (" + Farmer" if n == "Public" else ""), 14, GREY)

# =================================================================== 0 overview
section("0 · Overview & Workflows", "Sitemap of every portal, then the four flows the screens support", 0)
f = place("00 · Sitemap", 1700, 800)
f.text(30, 24, "Sitemap", 24)
f.rect(620, 60, 460, 60, GREY, SOFT, strokeWidth=2); f.text(620, 71, "One web address, one sign-in page\nThe user's role decides which portal opens", 14, INK, "center", 460)
maps = [("Public", "Public Website", ["Home & rates", "Request a callback", "Sign in"]), ("Manager", "Manager Portal", NAV["Manager"]), ("Owner", "Owner Portal", NAV["Owner"]),
        ("Mechanic", "Mechanic Portal", NAV["Mechanic"]), ("Operator", "Operator Phone", ["Today's jobs", "Job details", "Start work", "Finish work", "Farmer approval", "Diesel fill", "Report breakdown", "Hours & leave"]),
        ("Farmer", "Farmer Phone (Hindi)", ["OTP sign-in", "Home", "Book a machine", "Queue position", "Approve work", "Bill", "Dues & payments", "Tools on hire"])]
f.line([(850, 120), (850, 146)], GREY, sw=2); f.line([(156, 146), (1546, 146)], GREY, sw=2)
for i, (p, t, items) in enumerate(maps):
    x = 30 + i * 278; c, ti = PORTAL[p]; f.line([(x + 126, 146), (x + 126, 176)], GREY, True, 2)
    f.rect(x, 178, 252, 44, c, c); f.text(x, 191, t, 15, "#ffffff", "center", 252)
    for j, s in enumerate(items): f.rect(x, 236 + j * 34, 252, 27, c, ti); f.text(x + 12, 242 + j * 34, s, 13)
f.rect(30, 672, 1642, 60, GREY, SOFT, strokeWidth=2); f.text(30, 693, "One Node.js API  +  PostgreSQL  +  private photo storage   (SMS and WhatsApp sending come later)", 15, INK, "center", 1642)
f.text(30, 752, "Mechanics and operators see only their own work. Farmers see only their own fields, bookings and bills.", 13, MUTE)
notes(f, "All releases", "Manager, operator and owner screens cover the P0 flow. The farmer portal and public website are P2: until then staff enter requests and farmers approve on the operator's phone.",
      "The API lives in server/. All portals and the public website live in client/, including the P0 offline operator client.")

def flow(name, title, lanes, steps, links, foot, *nt, w=2000):
    """steps: key -> (lane, column, text, kind). links: (from, to, label?)."""
    f = place(name, w, 800); f.text(30, 24, title, 22); top, lh = 80, 620 / len(lanes); cw = (w - 190) / (max(s[1] for s in steps.values()) + 1); P = {}
    for i, (n, c, t) in enumerate(lanes):
        f.rect(20, top + i * lh, w - 40, lh, c, t, r=False); f.rect(20, top + i * lh, 120, lh, c, c, r=False); f.text(20, top + i * lh + lh / 2 - 10, n, 15, "#ffffff", "center", 120)
    for k, (l, c, s, kind) in steps.items():
        bw = min(170, cw - 34); P[k] = (150 + c * cw + cw / 2, top + l * lh + lh / 2, bw / 2, 34, l, c)
    for a, b, *lab in links:
        ax, ay, aw, ah, al, ac = P[a]; bx, by, bw, bh, bl, bc = P[b]; col = GREY
        if lab and lab[0] in ("No", "Conflict", "Dispute", "Not fixed"): col = "#e03131"
        elif lab: col = "#2b8a3e"
        if al == bl: d = 1 if bx > ax else -1; pts = [(ax + d * aw, ay), (bx - d * bw, by)]
        elif ac == bc: d = 1 if by > ay else -1; pts = [(ax, ay + d * ah), (bx, by - d * bh)]
        elif (a, b) == ("e", "g") and "Join queue" in steps["e"][2]: d = 1 if by > ay else -1; pts = [(ax, ay + d * ah), (ax, by), (bx - bw, by)]
        else: d = 1 if by > ay else -1; pts = [(ax + (aw if bx > ax else -aw), ay), (bx, ay), (bx, by - d * bh)]
        for (x1, y1), (x2, y2) in zip(pts, pts[1:]):  # no arrow may run through another box
            for k, (x, y, hw, bh2, *_) in P.items():
                if k not in (a, b) and min(x1, x2) < x + hw and max(x1, x2) > x - hw and min(y1, y2) < y + bh2 and max(y1, y2) > y - bh2: B.warn.append(f"{name}: arrow {a}-{b} crosses {k}")
        f.line(pts, col, True)
        if lab: f.text(pts[0][0] + (8 if bx >= ax else -width(lab[0], 12) - 8), pts[0][1] + (-19 if len(pts) == 3 or al == bl or by < ay else 6), lab[0], 12, col)
    for k, (l, c, s, kind) in steps.items():
        x, y, hw, hh_, *_ = P[k]; st, fi = {"": (GREY, "#ffffff"), "?": ("#f08c00", "#fff3bf"), "bad": ("#e03131", "#fff5f5"), "ok": ("#2b8a3e", "#ebfbee")}[kind]
        f.rect(x - hw, y - hh_, hw * 2, hh_ * 2, st, fi, strokeWidth=2 if kind == "?" else 1); t = wrap(s, 13, hw * 2 - 12); f.text(x - hw, y - 8.1 * (t.count("\n") + 1), t, 13, INK, "center", hw * 2)
    f.text(30, 720, foot, 13, MUTE); notes(f, "Workflow", *nt)
L = lambda *ps: [(p, *{"System": (GREY, "#f8f9fa")}.get(p, PORTAL.get(p, (GREY, "#f8f9fa")))) for p in ps]
flow("W1 · Workflow · Request to payment", "Workflow 1 · From first call to last payment", L("Farmer", "Manager", "Operator", "System"), {
    "a": (0, 0, "Calls, misses a call or sends WhatsApp", ""), "b": (1, 0, "Request saved in inbox", ""), "c": (1, 1, "Match farmer and field", ""), "d": (3, 1, "Convert bigha to acres once", ""), "e": (3, 2, "Join queue by time received", ""),
    "g": (1, 3, "Pick machine, drill and operator", ""), "h": (3, 3, "All free, with travel time?", "?"), "i": (3, 4, "Reserve all together", "ok"), "j": (0, 4, "Gets Hindi confirmation", ""),
    "k": (2, 5, "Start meter, do work", ""), "l": (2, 6, "End meter, acres, idle time, photo", ""), "m": (0, 6, "Agrees with record?", "?"), "n": (3, 7, "Make bill from record", "ok"), "o": (1, 8, "Take cash or UPI", ""), "p": (0, 9, "Owes balance, gets reminders", "")},
    [("a", "b"), ("b", "c"), ("c", "d"), ("d", "e"), ("e", "g"), ("g", "h"), ("h", "i", "Yes"), ("i", "j"), ("i", "k"), ("k", "l"), ("l", "m"), ("m", "n", "Yes"), ("n", "o"), ("o", "p", "Part paid")],
    "If a resource is busy, nothing is reserved and the booking keeps its place. If the farmer disagrees, the manager reviews idle time and acres before approval.",
    "A machine cannot be promised twice. The database rejects the second reservation, even when two managers save together.", "No bill can be made until the farmer has approved the record.", w=2200)
flow("W2 · Workflow · Rain changes the plan", "Workflow 2 · Rain changes the plan", L("Manager", "System", "Farmer"), {
    "a": (0, 0, "Marks villages too wet", ""), "b": (1, 0, "Lists affected bookings", ""), "c": (0, 1, "Selects bookings to move", ""), "d": (1, 2, "Frees machines and operators", ""), "e": (1, 3, "Back to queue, original order kept", ""),
    "g": (0, 4, "Assigns new slots", ""), "h": (0, 5, "New slot free?", "?"), "i": (1, 5, "Save new slot, make message", "ok"), "j": (2, 5, "Gets new date in Hindi", "")},
    [("a", "b"), ("b", "c"), ("c", "d"), ("d", "e"), ("e", "g"), ("g", "h"), ("h", "i", "Yes"), ("i", "j")],
    "If the new slot is not free, the manager picks another slot. The booking stays in the queue.", "A rain delay never costs a farmer their place in the queue.", w=1700)
flow("W3 · Workflow · Tool on hire", "Workflow 3 · Tool out and back", L("Farmer", "Manager", "System"), {
    "a": (0, 0, "Asks for sprayer or pump", ""), "b": (1, 0, "Checks tool out, notes condition", ""), "c": (2, 0, "Holds ₹1,000 deposit", ""), "d": (2, 1, "Back by due date?", "?"), "e": (1, 1, "Sees who is late, calls", "bad"),
    "g": (0, 2, "Brings tool back", ""), "h": (1, 3, "Notes condition and damage", ""), "i": (2, 3, "Late days charged on their own", ""), "j": (2, 4, "Refund = deposit less damage", "ok"), "k": (0, 4, "Gets refund and receipt", "")},
    [("a", "b"), ("b", "c"), ("c", "d"), ("d", "e", "No"), ("d", "g", "Yes"), ("e", "g"), ("g", "h"), ("h", "i"), ("i", "j"), ("j", "k")],
    "Example: 3 late days are billed separately. ₹250 damage leaves ₹750 to refund.", "Damage above the deposit is recorded as a separate amount due.", w=1500)
flow("W4 · Workflow · Breakdown", "Workflow 4 · Machine breaks down", L("Operator", "Mechanic", "System", "Manager"), {
    "a": (0, 0, "Reports breakdown with photo", ""), "b": (2, 0, "Blocks machine, alerts mechanic", ""), "c": (1, 1, "Opens ticket, checks part", ""), "d": (1, 2, "Part in stock?", "?"), "e": (1, 3, "Fits part, closes ticket", "ok"),
    "g": (3, 0, "Sees waiting farmers", ""), "h": (3, 1, "Moves bookings, shares message", ""), "i": (3, 2, "Buys part", "bad"), "j": (2, 4, "Machine available again", "ok")},
    [("a", "b"), ("b", "c"), ("b", "g"), ("g", "h"), ("c", "d"), ("d", "e", "Yes"), ("d", "i", "No"), ("i", "e"), ("e", "j")],
    "Demo: T-05 burst a hydraulic hose at 07:40. BK-51 and BK-52 went back to the queue.", "Affected farmers are listed at once, so nobody waits in a field without news.", w=1500)

# =================================================================== 1 public
G, GT = PORTAL["Public"]
section("1 · Public Website & Sign-in", "What a farmer or staff member sees before signing in", 1300, G)
def site(code, title):
    f = place(f"{code} · Public · {title}", color=G, tint=GT)
    f.rect(0, 0, 1280, 64, LINE, "#ffffff", r=False); f.rect(28, 14, 36, 36, G, GT); f.text(28, 25, "Logo", 11, G, "center", 36); f.text(76, 22, "Dharti Agri Rentals", 18)
    for x, s in ((560, "Machines & rates"), (700, "How it works"), (820, "Contact"), (910, "हिन्दी  |  English")): f.text(x, 24, s, 13, GREY)
    f.btn(1052, 15, "Sign in"); f.btn(1140, 15, "Request a call", "main")
    f.rect(0, 744, 1280, 56, "#343a40", "#343a40", r=False); f.text(28, 763, "Dharti Agri Rentals  ·  Near Indore, Madhya Pradesh  ·  Phone 90000 00100  ·  WhatsApp 90000 00100", 13, "#ffffff")
    return f
f = site("P1", "Home")
f.rect(0, 64, 1280, 300, GT, GT, r=False); f.text(60, 108, "खेती की मशीनें, सही समय पर", 34, fit=600); f.para(60, 168, "Tractors, seed drills and harvesters with an operator. Serving 40 villages near Indore. You approve the acres and hours before you get a bill.", 540, 16)
f.btn(60, 264, "Request a call", "main", 180, 48, 16); f.btn(256, 264, "WhatsApp us", "plain", 170, 48, 16); f.photo(720, 92, 500, 244, "Photo: tractor and seed drill at work")
f.text(60, 388, "Machines & rates", 22)
desc = {"rotavator": "With operator and diesel", "seed_drill": "With tractor and operator", "harvester": "Cut, thresh and clean", "straw_reaper": "After harvest, no burning", "tool": "Plus ₹1,000 refundable deposit"}
for i, r in enumerate(S["rates"]):
    x = 60 + i * 236; f.card(x, 428, 216, 190); f.photo(x + 12, 440, 192, 72, "Photo"); f.text(x + 14, 522, r["label"], 15); f.text(x + 14, 546, f"{rs(r['rate'])} / {r['basis']}", 18, G); f.text(x + 14, 578, desc[r["service"]], 12, MUTE, fit=196)
for i, s in enumerate(["1  Tell us your village and field", "2  Get a date in Hindi", "3  Approve the work on the phone", "4  Pay by cash or UPI"]): f.rect(60 + i * 295, 646, 275, 52, LINE, "#f8f9fa"); f.text(60 + i * 295, 664, s, 14, GREY, "center", 275)
notes(f, "P2", "The headline reads: Farm machines, at the right time. Hindi is the default language and English is one tap away.", "Rates come from Owner > Rates & Districts, so the site never shows an old price. The straw reaper rate is a sample.", "Farm machine hire carries no GST, so prices show no tax line.")
f = site("P2", "Request a call")
f.text(60, 96, "Request a machine", 26); f.text(60, 134, "We call you back to fix the date. This is a request, not a confirmed booking.", 14, MUTE)
f.card(60, 176, 700, 530); ff = FA[8]
f.field(84, 196, "Your name", ff["name"], 310); f.field(420, 196, "Mobile number", ff["phone"], 310); f.field(84, 266, "Village", ff["village"], 310, select=True); f.field(420, 266, "District", ff["district"], 310, select=True)
f.field(84, 336, "Machine", "Seed Drill", 310, select=True); f.field(420, 336, "Crop", "Soybean", 310, select=True); f.field(84, 406, "Field size", "5", 200); f.field(300, 406, "Unit", "Acre", 94, select=True); f.field(420, 406, "Date needed", "16 June 2027", 310, select=True)
f.field(84, 476, "Anything else? (optional)", "Road to the field is narrow after the temple.", 646, 70); f.check(84, 584, "Booking for a group of farmers", False); f.btn(84, 626, "Send request", "main", 310, 46, 15)
f.card(800, 176, 420, 220, "Rather talk?"); f.text(816, 214, "Call or give a missed call", 13, MUTE); f.text(816, 236, "90000 00100", 24); f.btn(816, 284, "Call now", "main", 180, 42); f.btn(1010, 284, "WhatsApp voice note", "plain", 190, 42); f.text(816, 346, "Every missed call is saved and called back.", 13, MUTE)
f.card(800, 420, 420, 286, "After you send it"); yy = 460
for a, b in (("Request RQ-62 received", "You get a number straight away"), ("We call to confirm the field", "Returning farmers do not repeat details"), ("You get a date in Hindi", "With the agreed rate and time")): f.dot(818, yy + 3, 12, G, GT); f.text(842, yy, a, 14); f.text(842, yy + 20, b, 12, MUTE); yy += 64
notes(f, "P2", "The form creates an open request in the manager inbox. It never reserves a machine.", "The time of submission sets the queue order.", "Limit repeat submissions from one number to stop spam.")
f = place("L1 · Sign in", color="#6741d9", tint="#f3f0ff")
f.rect(0, 0, 1280, 64, LINE, "#ffffff", r=False); f.rect(28, 14, 36, 36, G, GT); f.text(28, 25, "Logo", 11, G, "center", 36); f.text(76, 22, "Dharti Agri Rentals", 18)
f.rect(60, 110, 540, 560, "#f3f0ff", "#f3f0ff"); f.text(100, 150, "One sign-in page for\neveryone at Dharti", 28); f.para(100, 236, "• Owner sees money, machines and staff\n• Manager sees bookings, jobs and dues\n• Mechanic sees repairs and spare parts\n• Operator sees only assigned jobs\n• Farmer sees only their own bookings", 460, 15); f.photo(100, 380, 460, 250, "Illustration")
f.card(680, 110, 520, 560); f.text(710, 136, "Sign in", 22); f.tabs(["Staff", "Farmer (OTP)"], 0, 710, 176, 460)
f.field(710, 228, "Email", "manager@dharti.example", 460, 42); f.field(710, 306, "Password", "••••••••", 460, 42); f.check(710, 386, "Remember me", False); f.text(710, 386, "Forgot password?", 13, "#6741d9", "right", 460); f.btn(710, 424, "Sign in", "main", 460, 46, 15)
f.line([(710, 500), (1170, 500)]); f.text(710, 516, "Demo accounts (seed data)", 12, MUTE)
for i, s in enumerate(["Owner", "Manager", "Mechanic", "Operator", "Farmer"]): f.rect(710 + i * 93, 540, 86, 30, "#6741d9", "#f3f0ff"); f.text(710 + i * 93, 548, s, 12, "#6741d9", "center", 86)
f.text(710, 596, "Only farmers can create an account. Staff use the one given to them.", 13, MUTE); f.rect(0, 744, 1280, 56, "#343a40", "#343a40", r=False); f.text(28, 763, "Dharti Agri Rentals  ·  Phone 90000 00100", 13, "#ffffff")
notes(f, "P0 staff  ·  P2 farmer", "Staff get a secure session cookie. The role opens the right portal after sign-in.", "Show the demo account buttons only in the hackathon build.", "Farmers sign in with a one-time code sent to their saved number.")

# =================================================================== manager
C = PORTAL["Manager"][0]
section("2 · Manager Portal · Part 1", "Take requests, keep the queue fair, plan machines", 2600, C)
f = desk("Manager", "M1", "Dashboard", "Everything that needs you today", "Dashboard", ("+ New Booking", "main"), ("Rain: move bookings", "plain"))
late = [l for l in S["tool_loans"] if l["status"] == "Overdue"]
f.kpis([("Open requests", len(S["requests"]), f"{sum(r['channel']=='missed_call' for r in S['requests'])} missed calls", None), ("Waiting in queue", len(QUEUE), "oldest from 12 Jun", "amber"), ("Jobs today", len(TODAY), f"{sum(b['status']=='Completed' for b in TODAY)} completed", "green"), ("Tractors free now", len(FREE_T), f"of {sum(m['kind']=='tractor' for m in S['machines'])}", None), ("Money owed", rs(DUE), f"{len(OWING)} farmers", "red")])
f.alert(258, 246, 994, "T-05 is broken down. BK-51 and BK-52 went back to the queue and need a new machine."); f.btn(1128, 249, "Reassign", "bad", 110)
f.card(258, 302, 640, 262, "Today's jobs", "Open schedule"); f.table(274, 340, [("Time", 100), ("Farmer", 150), ("Work", 100), ("Machines", 160), ("Status", 98)], [[slot(b), who(b), SV[b["service"]], res(b).replace(" + ", ", "), ("b", b["status"])] for b in TODAY], 36)
f.card(914, 302, 338, 262, "Newest requests", "Open inbox"); yy = 342
for r in S["requests"][:4]: f.text(930, yy, r["who"], 13, fit=300); f.text(930, yy + 18, f"{CH[r['channel']][0]} · {r['received_at'][7:]} · {r['need']}", 12, MUTE, fit=310); yy += 52
f.card(258, 580, 480, 196, "Needs a decision"); yy = 616
for a, b in (("J-57 Demo Farmer 2: 1 hour stuck in mud", "Review"), ("WP-02 Demo Farmer 8: 7 days late", "Call"), ("RQ-60 asks to skip the queue", "Open"), ("T-01: 40 litres diesel with no job", "Check")): f.text(274, yy, a, 13); f.text(274, yy, b, 13, C, "right", 448); yy += 36
f.card(754, 580, 498, 196, "Money owed by village", "All dues"); f.bars(770, 612, 466, 154, VILL, rs)
notes(f, "P0", "Each card opens a filtered list. Red items block a farmer or a bill, so they come first.", "Drill counts and operator leave show on the Schedule screen.", "The overdue tool and diesel items need the P1 tool and fuel features.")

f = desk("Manager", "M2", "Requests", "Calls, missed calls and WhatsApp in one inbox. A request stays here until it is booked or closed.", "Requests", ("+ Add Request", "main"))
f.tabs([f"Open ({len(S['requests'])})", "Converted", "Closed"])
f.table(258, 188, [("No.", 60), ("Received", 110), ("Channel", 105), ("Who", 175), ("Need", 200)], [[f"RQ-{r['id']}", r["received_at"], ("b", *CH[r["channel"]]), r["who"], r["need"]] for r in S["requests"]], 44, ([1], "#e7f5ff"))
f.text(258, 468, "Oldest open request: RQ-57, waiting 6 hours", 13, MUTE)
f.card(928, 188, 324, 440, "RQ-60 · WhatsApp"); f.badge(1170, 200, "New"); f.text(944, 226, "Demo Caller, Palia", 15); f.text(944, 248, "90000 00160 · new number", 12, MUTE)
f.rect(944, 276, 292, 48, LINE, SOFT); f.text(958, 292, "Play voice note  (0:24)", 13); f.field(944, 338, "What they said", wrap("Needs seed drill, 4 bigha. Says he is the sarpanch's cousin and wants to go first.", 13, 270), 292, 76)
f.alert(944, 446, 292, "Queue order follows time received. He joins after earlier requests.", "amber", 54); f.btn(944, 516, "Make Booking", "main", 292, 38); f.btn(944, 566, "Call back", "plain", 140, 36); f.btn(1096, 566, "Close", "bad", 140, 36)
notes(f, "P0", "Telephony webhooks capture missed calls automatically; retries create no duplicate. Manual entry remains available during outages.", "If the phone number is already saved, the farmer and village fill in by themselves (see RQ-59).", "Closing a request needs a reason, so no request disappears.")

f = desk("Manager", "M3", "New Booking", "From request RQ-57", "Bookings", ("Add to Queue", "main"), ("Cancel", "plain")); a, fi = FA[9], FI[9]
f.card(258, 142, 610, 190, "1  Farmer"); f.field(274, 172, "Phone", a["phone"], 270); f.badge(560, 194, "Returning farmer", "green"); f.field(274, 240, "Name", a["name"], 270); f.field(560, 240, "Village", f"{a['village']}, {a['district']}", 290, select=True)
f.card(258, 348, 610, 210, "2  Field"); f.rect(274, 384, 280, 60, C, "#e7f5ff"); f.text(288, 394, f"Field {fi['id']} · {fi['crop']}", 14); f.text(288, 416, f"{num(fi['input_area'])} bigha = {fi['area_acres']:.2f} acres", 13, GREY); f.rect(570, 384, 280, 60, HINT, "#ffffff", strokeStyle="dashed"); f.text(570, 405, "+ Add another field", 13, GREY, "center", 280)
f.field(274, 458, "Area", "3.2", 90); f.field(376, 458, "Unit", "Bigha", 100, select=True); f.field(488, 458, "Indore: 1 bigha", "0.625 acre", 130); f.field(630, 458, "Saved as", "2.00 acres", 220); f.text(274, 526, "The factor is saved with the field. The farmer never has to repeat it.", 12, MUTE)
f.card(258, 574, 610, 200, "3  Work"); f.field(274, 606, "Machine", "Seed Drill", 270, select=True); f.field(560, 606, "Date wanted", "18 June 2027", 290, select=True); f.field(274, 676, "Group", "None", 270, select=True); f.field(560, 676, "Rate", "₹900 per acre (standard)", 290)
f.card(884, 142, 368, 300, "Summary"); yy = f.kv(900, 180, [("Farmer", a["name"]), ("Field", "Soybean, 2.00 acres"), ("Work", "Seed Drill"), ("Needs", "Tractor, drill, operator"), ("Rate", "₹900 / acre"), ("Estimate", rs(1800))], 336, 32); f.text(900, yy + 8, "Final bill uses the acres recorded on the day.", 12, MUTE)
f.card(884, 458, 368, 316, "Place in queue"); f.text(900, 492, "RQ-57 came in 15 Jun, 08:30", 13, GREY); yy = 522
for i, b in enumerate(QUEUE + [None]): f.rect(900, yy, 336, 38, C if b is None else LINE, "#e7f5ff" if b is None else "#ffffff"); f.text(912, yy + 11, f"{i+1}.  " + (f"BK-{b['id']} {who(b)}" if b else "This booking, " + a["name"]), 13, fit=310); yy += 44
notes(f, "P0", "Typing the phone number finds the farmer and saved fields first.", "Unknown bigha factors are rejected. The owner sets one factor per district.", "Only a manager or owner can change the rate, and only for a group.")

f = desk("Manager", "M4", "Queue", "Served by the time each request came in. Farmers can ask for their place at any time.", "Queue", ("Assign Next", "main"), ("Print Queue", "plain"))
f.filters("Search farmer or village", "Work", "Date", "Village"); f.table(258, 192, [("Place", 60), ("Booking", 75), ("Received", 115), ("Farmer", 160), ("Village", 110), ("Work", 95), ("Acres", 65), ("Wants", 75), ("Reason waiting", 145), ("Action", 94)], [[str(i + 1), f"BK-{b['id']}", b["received_at"], who(b), vil(b), SV[b["service"]], ("r", f"{FI[b['field_id']]['area_acres']:.2f}"), b["date"], b.get("requeued", "Not assigned yet"), ("l", "Assign")] for i, b in enumerate(QUEUE)], 44, ([2, 3], "#fff9db"))
f.card(258, 440, 490, 230, "How the order works"); f.para(274, 474, "1. Earliest request goes first.\n2. A booking moved by rain or breakdown keeps its original time.\n3. Group members share the time of the group request.\n4. Serving someone early needs a written reason.", 460, 14)
f.card(764, 440, 488, 230, "Serve out of order"); f.field(780, 474, "Booking", "Choose booking", 456, select=True, hint=True); f.field(780, 542, "Reason (saved in the activity log)", "e.g. machine already in this village", 456, hint=True); f.btn(780, 618, "Save exception", "bad", 160)
notes(f, "P0", "Yellow rows returned to the queue after the T-05 breakdown.", "The manager can assign any booking that fits a free machine, but the system records why the order changed.")

f = desk("Manager", "M5", "Schedule", "Tuesday 15 June. Grey blocks are travel time between villages.", "Schedule", ("Assign Booking", "main"), ("Rain: move bookings", "plain"))
f.btn(258, 142, "‹", w=34); f.btn(300, 142, "Tue 15 Jun", w=110); f.btn(418, 142, "›", w=34); f.btn(470, 142, "Day", "main", 60); f.btn(536, 142, "Week", w=66)
for i, (s, c) in enumerate((("Completed", "green"), ("In progress", "blue"), ("Scheduled", "violet"), ("Breakdown", "red"), ("Travel", "grey"))): f.rect(700 + i * 112, 152, 14, 14, *TONES[c], r=False); f.text(720 + i * 112, 151, s, 12, GREY)
X = lambda h: 338 + (h - 6) * 76
f.rect(258, 192, 994, 32, LINE, SOFT, r=False); f.text(268, 201, "Tractor", 12, GREY)
for h in range(6, 18): f.text(X(h) + 4, 201, hh(h), 11, GREY)
for i, m in enumerate(m for m in S["machines"] if m["kind"] == "tractor"):
    y = 224 + i * 45; f.rect(258, y, 994, 45, LINE, r=False); f.text(268, y + 14, m["code"], 13)
    for b in TODAY:
        if b.get("tractor") == m["code"]:
            if b["start"] > 6: f.rect(X(b["start"]) - 38, y + 6, 38, 33, *TONES["grey"], r=False)
            st, fi_ = TONES[{"Completed": "green", "In progress": "blue", "Scheduled": "violet"}[b["status"]]]; w = (b["end"] - b["start"]) * 76; f.rect(X(b["start"]), y + 6, w, 33, st, fi_)
            f.text(X(b["start"]) + 8, y + 8, f"BK-{b['id']} {who(b).split()[0]}", 12, st, fit=w - 12); f.text(X(b["start"]) + 8, y + 23, f"{vil(b)} · {b['operator']}", 11, st, fit=w - 12)
    if m["code"] == "T-05": f.rect(X(7.67), y + 6, X(18) - X(7.67), 33, *TONES["red"]); f.text(X(7.67) + 8, y + 15, "Broken down since 07:40 · hydraulic hose · repair in progress", 12, TONES["red"][0])
f.line([(X(14.5), 192), (X(14.5), 584)], "#e03131", sw=2)
f.card(258, 600, 610, 176, "Operators today")
for i, o in enumerate(S["operators"]): cx, cy = 274 + (i % 5) * 118, 634 + (i // 5) * 66; f.rect(cx, cy, 110, 58, LINE); f.text(cx + 8, cy + 7, o["name"].split()[0], 13); f.badge(cx + 7, cy + 28, o["status"])
f.card(884, 600, 368, 176, "Seed drills"); use = {b["drill"]: b for b in TODAY if b.get("drill") and b["status"] == "In progress"}
for i, d in enumerate(S["seed_drills"]): yy = 632 + i * 27; b = use.get(d["code"]); f.text(900, yy + 3, d["code"], 13); f.text(960, yy + 3, f"BK-{b['id']} until {hh(b['end'])}" if b else "In store", 13, MUTE); f.badge(1150, yy, "In progress" if b else "Free")
notes(f, "P0", "The red line is the time now. Drag an unassigned booking from the queue onto a free slot, or use Assign Booking.", "Travel time is added before each job that starts away from the yard. Values are set per village.", "Operators on leave cannot be selected.")

f = desk("Manager", "M6", "Assign Booking", "BK-50 · Demo Farmer 11 · Depalpur · Seed drill · 5.00 acres", "Schedule")
f.card(258, 142, 480, 330, "Slot"); f.field(274, 176, "Date", "16 June 2027", 210, select=True); f.field(500, 176, "Start", "06:00", 104, select=True); f.field(616, 176, "End", "10:00", 104, select=True); f.field(274, 246, "Tractor", "T-08", 446, select=True); f.field(274, 316, "Seed drill", "SD-4", 446, select=True); f.field(274, 386, "Operator", "OP-6 Demo Operator 6", 446, select=True)
mx, my, mw = f.modal(620, 440, "T-08 is already reserved", "Nothing was saved. BK-50 keeps its place in the queue.", "#e03131")
f.table(mx, my, [("Busy with", 150), ("Farmer", 170), ("Time on 16 Jun", 140), ("Uses", 112)], [["BK-48 Seed drill", "Demo Farmer 6", "06:00-10:00", "T-08, SD-4"]]); f.text(mx, my + 96, "Free at the same time", 15)
f.table(mx, my + 122, [("Option", 70), ("Tractor", 80), ("Drill", 80), ("Operator", 180), ("Travel", 80), ("", 82)], [["1", "T-02", "SD-2", "OP-2 Demo Operator 2", "35 min", ("l", "Use this")], ["2", "T-07", "SD-5", "OP-5 Demo Operator 5", "50 min", ("l", "Use this")]]); f.btn(mx + mw - 210, my + 296, "Pick another time", w=210, h=38)
notes(f, "P0", "This is the 409 RESOURCE_BUSY response in the API contract. The server decides, so two managers cannot reserve the same tractor.", "Tractor, drill and operator are saved together or not at all.", "Choosing an option checks availability again before saving. Travel times are samples.")

f = desk("Manager", "M7", "Booking Confirmed", "BK-42 · Demo Farmer 1 · Sanwer", "Bookings", ("Print", "plain"), ("Move", "plain"), ("Cancel Booking", "bad"), now="Sun 13 Jun, 6:05 PM"); b = BK[42]
f.card(258, 142, 480, 330, "Booking"); f.badge(640, 154, "Scheduled"); f.kv(274, 184, [("Farmer", who(b)), ("Field", "Soybean, 3.00 acres"), ("Work", "Seed drill"), ("Date", "15 June 2027"), ("Time", slot(b)), ("Tractor", b["tractor"]), ("Seed drill", b["drill"]), ("Operator", "OP-6 Demo Operator 6"), ("Agreed rate", "₹900 / acre")], 446, 30)
f.card(754, 142, 498, 330, "Hindi message for the farmer"); f.rect(770, 180, 466, 170, "#2b8a3e", "#ebfbee"); f.para(786, 194, "नमस्ते डेमो किसान 1 जी,\nसीड ड्रिल की बुकिंग 15 जून को सुबह 6 बजे के लिए पक्की है। दर ₹900 प्रति एकड़ है।\nऑपरेटर: डेमो ऑपरेटर 6\n- धरती एग्री रेंटल्स", 436, 16, INK); f.btn(770, 366, "Share on WhatsApp", "ok", 180, 40); f.btn(962, 366, "Copy", "plain", 90, 40); f.btn(1064, 366, "Edit", "plain", 90, 40); f.text(770, 424, "Moving the booking makes a new message to share.", 12, MUTE)
f.card(258, 490, 994, 210, "Progress"); steps = [("Requested", "10 Jun 09:05"), ("Queued", "10 Jun 09:20"), ("Scheduled", "13 Jun 18:00"), ("In progress", "planned 15 Jun"), ("Completed", ""), ("Paid", "")]
f.line([(330, 560), (1180, 560)], HINT, sw=2)
for i, (s, t) in enumerate(steps): cx = 330 + i * 170; on = i < 3; f.dot(cx - 11, 549, 22, C if on else HINT, C if on else "#ffffff"); f.text(cx - 70, 584, s, 13, INK if on else MUTE, "center", 140); f.text(cx - 70, 604, t, 12, MUTE, "center", 140)
notes(f, "P0", "Shown as it looked on 13 June, just after the booking was scheduled.", "The manager shares the message by hand in P0. Automatic sending is P2.", "Cancelling or moving asks for a reason and frees all three resources.")

section("3 · Manager Portal · Part 2", "Rain, groups, farmers, jobs and bills", 3900, C)
f = desk("Manager", "M8", "Rain: Move Bookings", "Send affected bookings back to the queue without losing their place", "Schedule", ("Move 2 Bookings", "main"), ("Cancel", "plain"))
f.card(258, 142, 994, 96); f.field(274, 154, "Date", "16 June 2027", 200, select=True); f.field(490, 154, "Villages too wet", "Gautampura, Palia", 360, select=True); f.field(866, 154, "Reason", "Rain, field too wet for drill", 370)
tm = [b for b in S["bookings"] if b["date"] == "16 Jun" and b["status"] == "Scheduled"]; f.text(258, 256, f"{len(tm)} scheduled bookings affected", 15)
f.table(258, 284, [("", 40), ("Booking", 80), ("Farmer", 170), ("Village", 120), ("Time", 120), ("Frees", 190), ("Received", 130), ("New place", 144)], [["", f"BK-{b['id']}", who(b), vil(b), slot(b), res(b).replace(" + ", ", "), b["received_at"], str(i + 1)] for i, b in enumerate(tm)], 42)
for i in range(len(tm)): f.check(270, 339 + i * 42, "")
f.card(258, 440, 490, 250, "Message to share"); f.para(274, 476, "नमस्ते डेमो किसान 6 जी, बारिश के कारण 16 जून की बुकिंग आगे बढ़ानी पड़ी है। आपका नंबर वही रहेगा। नई तारीख जल्द बताएंगे।", 456, 16, INK); f.check(274, 600, "Prepare a message for each farmer")
f.card(764, 440, 488, 250, "What happens next"); f.para(780, 476, "• T-08, T-03 and their drills and operators become free.\n• BK-46 moves to place 1 and BK-48 to place 2, because they asked first.\n• The old slots stay in the booking history.", 456, 14)
notes(f, "P0", "Selecting villages finds the bookings. The manager can untick any farmer whose field is still dry.", "Original received time never changes, so moved bookings go back ahead of later requests.")

f = desk("Manager", "M9", "Groups", "One request for many families, with one agreed rate", "Groups", ("+ New Group", "main")); mem = [b for b in S["bookings"] if b.get("group") == 7]
f.card(258, 142, 300, 560, "Groups"); f.rect(270, 180, 276, 70, C, "#e7f5ff"); f.text(282, 192, GR["name"], 14); f.text(282, 214, f"{GR['code']} · {GR['families']} families", 12, MUTE)
f.card(574, 142, 678, 220, GR["name"]); f.badge(1160, 154, "Active"); f.kv(590, 182, [("Contact", "Demo Farmer 3 (sarpanch)"), ("Phone", FA[3]["phone"]), ("Work", "Seed drill"), ("Received", "11 Jun 07:30"), ("Agreed rate", f"{rs(GR['agreed_rate'])} / acre (standard ₹900)")], 646, 30)
f.text(574, 378, f"Farmers added: {len(mem)} of {GR['families']}", 15); f.btn(1112, 372, "+ Add farmer", "main", 140)
f.table(574, 416, [("Booking", 80), ("Farmer", 160), ("Acres", 70), ("Slot", 160), ("Estimate", 98), ("Status", 110)], [[f"BK-{b['id']}", who(b), ("r", f"{FI[b['field_id']]['area_acres']:.2f}"), f"{b['date']} {slot(b)}", ("r", rs(FI[b["field_id"]]["area_acres"] * 850)), ("b", b["status"])] for b in mem], 42)
f.alert(574, 560, 678, f"{GR['families'] - len(mem)} families still need a name, phone and field before they can be booked.", "amber"); f.btn(574, 616, "Upload list (CSV)"); f.btn(724, 616, "Share form with sarpanch")
notes(f, "P0", "Every family gets its own booking, job and bill. The group only shares the rate and the queue time.", "Bulk upload and the shared form are later additions. P0 adds farmers one at a time.")

f = desk("Manager", "M10", "Farmers & Fields", f"{len(S['farmers'])} demo farmers", "Farmers & Fields", ("+ Add Farmer", "main"), ("Export", "plain")); f.filters("Search name or phone", "Village", "Crop", "Dues")
def owes(i): return sum(v["due"] for v in S["invoices"] if v["farmer_id"] == i)
f.table(258, 190, [("Farmer", 180), ("Phone", 120), ("Village", 120), ("District", 90), ("Fields", 60), ("Acres", 70), ("Bookings", 80), ("Owes", 100), ("Actions", 174)], [[a["name"], a["phone"], a["village"], a["district"], ("r", str(sum(x["farmer_id"] == a["id"] for x in S["fields"]))), ("r", f"{sum(x['area_acres'] for x in S['fields'] if x['farmer_id'] == a['id']):.2f}"), ("r", str(sum(x["farmer_id"] == a["id"] for x in S["bookings"]))), ("r", rs(owes(a["id"])), "#e03131" if owes(a["id"]) else MUTE), ("l", "View    Book    Bill")] for a in S["farmers"]], 41)
f.text(258, 740, f"Showing {len(S['farmers'])} of {len(S['farmers'])}", 13, MUTE)
notes(f, "P0", "Phone number identifies a farmer, so the same person is not added twice.", "The live business has about 1,200 farmers, so the list needs search and paging.")

f = desk("Manager", "M11", "Farmer Profile", "Demo Farmer 1 · Sanwer, Indore · 90000 00101", "Farmers & Fields", ("+ New Booking", "main"), ("Edit", "plain")); mine = [x for x in S["fields"] if x["farmer_id"] == 1]
f.kpis([("Fields", len(mine), f"{sum(x['area_acres'] for x in mine):.2f} acres in total", None), ("Bookings", 1, "BK-42", None), ("Billed", rs(IN[71]["total"]), "INV-71", "green"), ("Owes", rs(IN[71]["due"]), "promised by 30 Jun", "red")])
f.text(258, 250, "Fields", 16); f.btn(1130, 244, "+ Add field", w=122); f.table(258, 284, [("Field", 110), ("Crop", 160), ("As told by farmer", 200), ("Factor saved", 200), ("Saved in acres", 160), ("Action", 164)], [[f"Field {x['id']}", x["crop"], f"{num(x['input_area'])} {x['unit']}", "1 bigha = 0.625 acre", ("r", f"{x['area_acres']:.2f}"), ("l", "Book    Edit")] for x in mine], 42)
f.text(258, 434, "History", 16); f.table(258, 462, [("Date", 100), ("What", 330), ("Reference", 150), ("Amount", 130), ("Result", 284)], [["15 Jun", "UPI payment received", "DEMO-71", ("r", rs(1000)), "Balance ₹1,700"], ["15 Jun", "Bill for 3.00 acres, seed drill", "INV-71", ("r", rs(2700)), ("b", "Partial")], ["15 Jun", "Work approved on phone", "J-56", ("r", "-"), ("b", "Approved")], ["10 Jun", "Requested seed drill by phone", "BK-42", ("r", "-"), ("b", "Completed")]], 42)
notes(f, "P0", "The farmer's own words (4.8 bigha) and the acre value sit side by side, so there is no argument later.", "Changing a district factor does not change fields already saved.")

f = desk("Manager", "M12", "Jobs", "Check what the operator recorded before it is billed", "Jobs"); f.tabs(["Awaiting approval (1)", "Running (2)", "Invoiced (2)"]); j = JO[57]; b = BK[43]
f.card(258, 188, 610, 430, "J-57 · Demo Farmer 2 · Rotavator"); f.badge(720, 200, "Awaiting approval")
f.table(274, 236, [("Recorded", 210), ("Value", 170), ("Check", 198)], [["Start meter", "1,842.0", "Photo saved"], ["End meter", "1,846.0", "4.0 hours on meter"], ["Idle time", "1.0 hour", "Stuck in wet black soil"], ["Area covered", "3.10 acres", ("t", "Field is 7.50 acres", "#e67700")], ["Diesel", "38 litres", "Fill 34"]], 40)
f.field(274, 490, "Idle hours to take off", "1.0", 180); f.field(470, 490, "Reason", "Tractor stuck, farmer agrees not to pay", 382); f.text(274, 562, "4.0 meter hours - 1.0 idle = 3.0 hours  ×  ₹1,000  =  ₹3,000", 16, C)
f.card(884, 188, 368, 430, "Finished field"); f.photo(900, 224, 336, 200, "Photo from operator, 10:04"); f.kv(900, 440, [("Operator", "OP-1 Demo Operator 1"), ("Tractor", "T-01"), ("Location", "Depalpur, Field 2"), ("Farmer approval", "Pending")], 336, 28); f.btn(900, 562, "Ask farmer to approve", "main", 336, 40)
f.text(258, 636, "Running now", 15); f.table(258, 660, [("Job", 80), ("Farmer", 190), ("Work", 130), ("Machines", 220), ("Started", 130), ("Planned end", 130), ("Status", 114)], [[f"J-{x['id']}", who(BK[x["booking_id"]]), SV[BK[x["booking_id"]]["service"]], res(BK[x["booking_id"]]).replace(" + ", ", "), hh(BK[x["booking_id"]]["start"]), hh(BK[x["booking_id"]]["end"]), ("b", "Running")] for x in S["jobs"] if x["status"] == "Running"], 38)
notes(f, "P0", "Rotavator work is billed by the hour, so the acre gap is a warning and does not change the bill.", "Manager decides and approves disputed idle time with a reason; Owner may also resolve it. Record resolution separately from farmer consent.", "Farmer approval or authorized dispute resolution locks the record before billing.")

f = desk("Manager", "M13", "Invoices", "Farm machine hire is GST-exempt", "Invoices", ("Export", "plain")); wk = ("14 Jun", "15 Jun")
f.kpis([("Billed today", rs(billed("15 Jun")), "1 bill", None), ("Received today", rs(got("15 Jun")), "UPI", "green"), ("Billed this week", rs(billed(*wk)), "since Mon 14 Jun", None), ("Total owed", rs(DUE), f"{len(OWING)} open bills", "red")]); f.filters("Search bill or farmer", "Status", "Village", "Date", y=246)
f.table(258, 294, [("Bill", 75), ("Date", 75), ("Farmer", 165), ("Work", 110), ("Quantity", 90), ("Total", 90), ("Paid", 90), ("Owes", 90), ("Status", 85), ("Promise", 124)], [[("l", f"INV-{i['id']}"), i["date"], FA[i["farmer_id"]]["name"], SV[i["service"]], ("r", f"{num(i['quantity'])} {unit(i['service'])}{'s' if i['quantity'] != 1 else ''}"), ("r", rs(i["total"])), ("r", rs(i["paid"])), ("r", rs(i["due"])), ("b", i["status"]), i["promise"]] for i in reversed(S["invoices"])], 40)
f.text(258, 672, f"Totals: billed {rs(sum(i['total'] for i in S['invoices']))}, received {rs(sum(i['paid'] for i in S['invoices']))}, owed {rs(DUE)}", 14); f.btn(258, 704, f"Share reminder with {len(OWING)} farmers", "main")
notes(f, "P0", "A farmer who pays after the mandi sale shows as Partial or Unpaid with a promise note. There is no separate credit account.", "Paid bills are left out of reminders.")

f = desk("Manager", "M14", "Bill & Payment", "INV-71 · Demo Farmer 1 · 15 June 2027", "Invoices", ("Share Bill", "main"), ("Download PDF", "plain"))
f.card(258, 142, 560, 560); f.text(282, 164, "Dharti Agri Rentals", 18); f.text(282, 190, "Near Indore, Madhya Pradesh", 12, MUTE); f.text(282, 164, "INV-71", 18, INK, "right", 512); f.badge(728, 192, "Partial"); f.line([(282, 224), (794, 224)]); f.text(282, 238, "Demo Farmer 1, Sanwer", 14); f.text(282, 258, "90000 00101", 12, MUTE)
f.table(282, 288, [("Work", 200), ("Quantity", 110), ("Rate", 90), ("Amount", 112)], [["Seed drill, 15 June", ("r", "3.00 acres"), ("r", rs(900)), ("r", rs(2700))]], 40); f.kv(560, 386, [("Subtotal", rs(2700)), ("GST", "Exempt"), ("Total", rs(2700)), ("Paid 15 Jun, UPI", rs(1000))], 234, 28); f.line([(560, 500), (794, 500)]); f.text(560, 512, "Balance", 18); f.text(560, 512, rs(1700), 18, "#e03131", "right", 234)
f.line([(282, 556), (794, 556)]); f.text(282, 570, "Based on job J-56", 13, GREY); f.text(282, 592, "Meter 3,105.0 to 3,107.8  ·  Approved by farmer 15 June, 09:12", 12, MUTE); f.photo(282, 616, 150, 70, "Field photo")
f.card(834, 142, 418, 350, "Record payment"); f.field(850, 176, "Amount", "1,700", 386, 40); f.text(850, 248, "Method", 12, GREY); f.btn(850, 268, "Cash", "main", 186, 40); f.btn(1050, 268, "UPI", "plain", 186, 40); f.field(850, 324, "UPI reference (needed for UPI)", "Not needed for cash", 386, hint=True); f.btn(850, 402, "Save Payment", "ok", 386, 44, 15); f.text(850, 458, "Cannot be more than the balance of ₹1,700.", 12, MUTE)
f.card(834, 508, 418, 194, "Pay later"); f.field(850, 540, "Promised date", "30 June 2027", 386, select=True); f.check(850, 612, "Prepare a reminder on this date"); f.btn(850, 646, "Save Promise", "plain", 386, 38)
notes(f, "P0", "Example matches the API contract: 3 × ₹900 = ₹2,700, less ₹1,000 paid, leaves ₹1,700.", "If the network drops and the payment is sent again, it counts once.", "One job can have only one bill.")

section("4 · Manager Portal · Part 3", "Tools on hire, harvest follow-up and messages", 5200, C)
f = desk("Manager", "M15", "Tool Rentals", "₹300 a day, ₹1,000 refundable deposit", "Tool Rentals", ("+ Give Out Tool", "main")); out = [l for l in S["tool_loans"] if not l["returned"]]; nt = sum(map(len, S["tools"].values()))
f.kpis([("With farmers", len(out), f"of {nt} tools", None), ("Due today", 1, "BS-05", "amber"), ("Late", len(late), "WP-02, 7 days", "red"), ("Deposits held", rs(1000 * len(out)), f"{len(out)} tools", "green")])
f.tabs([f"With farmers ({len(out)})", f"In store ({nt - len(out)})", "Returned (1)"], y=248); TN = lambda t: "Battery sprayer" if t[0] == "B" else "Water pump"
f.table(258, 294, [("Tool", 75), ("Type", 130), ("Farmer", 160), ("Phone", 115), ("Out", 75), ("Due", 75), ("Late", 75), ("Status", 105), ("Actions", 184)], [[l["tool"], TN(l["tool"]), FA[l["farmer_id"]]["name"], FA[l["farmer_id"]]["phone"], l["out"], l["due"], f"{l['late_days']} days" if l["late_days"] else "-", ("b", l["status"]), ("l", "Take back    Call")] for l in sorted(out, key=lambda l: -l["late_days"])], 44, ([0], "#fff5f5"))
f.card(258, 536, 490, 190, "Demo Farmer 8 has WP-02"); f.para(274, 570, "Due back 8 June. Called 10 June and 13 June, no answer. He also owes ₹4,000 on INV-69.", 456, 14); f.btn(274, 640, "Log a call"); f.btn(374, 640, "Share reminder"); f.btn(516, 640, "Plan a visit")
f.card(764, 536, 488, 190, "In store now"); yy = 572; ot = {l["tool"] for l in out}
for n, ts in (("Battery sprayers", S["tools"]["battery_sprayers"]), ("Water pumps", S["tools"]["water_pumps"])): fr = [t for t in ts if t not in ot and t != "BS-03"]; f.text(780, yy, f"{n}: {len(fr)} free", 14); f.text(780, yy + 22, ", ".join(fr) + ("   (BS-03 is being repaired)" if n[0] == "B" else ""), 13, MUTE); yy += 60
notes(f, "P1", "The latest tool is always at the top. Every tool has its own code, so staff know which one is where.", "BS-03 is in store but cannot be given out until the cracked tank is replaced.")

f = desk("Manager", "M16", "Take Back Tool", "BS-03 · Battery sprayer · Demo Farmer 7 · returned 13 June", "Tool Rentals"); l = S["tool_loans"][0]
f.card(258, 142, 560, 560, "Condition"); f.text(274, 176, "When given out, 9 June", 13, MUTE); f.photo(274, 198, 256, 150, "Photo: good"); f.text(546, 176, "When returned, 13 June", 13, MUTE); f.photo(546, 198, 256, 150, "Photo: cracked tank")
f.text(274, 366, "Check each part", 14)
for i, (s, on) in enumerate((("Battery charges", 1), ("Nozzle and hose complete", 1), ("Tank has no cracks", 0), ("Straps and charger returned", 1))): f.check(274, 394 + i * 30, s, bool(on))
f.field(274, 526, "What is damaged", "Tank cracked near the base", 528); f.field(274, 596, "Repair cost", "₹250", 256); f.field(546, 596, "Tool status", "Needs repair", 256, select=True)
f.card(834, 142, 418, 560, "Settlement"); f.text(850, 178, "Hire charge", 14); f.kv(850, 202, [("Hire, 9 to 10 June (1 day)", rs(300)), ("Late, 11 to 13 June (3 days × ₹300)", rs(900)), ("To collect", rs(1200))], 386, 28); f.line([(850, 296), (1236, 296)])
f.text(850, 312, "Deposit", 14); f.kv(850, 336, [("Deposit held", rs(1000)), ("Damage", "- " + rs(250)), ("Refund to farmer", rs(l["refund"]))], 386, 28); f.rect(850, 430, 386, 84, "#2b8a3e", "#ebfbee"); f.text(850, 442, "Give back to Demo Farmer 7", 13, GREY, "center", 386); f.text(850, 464, rs(750), 28, "#2b8a3e", "center", 386)
f.check(850, 534, "Farmer has seen both photos"); f.btn(850, 570, "Collect ₹1,200 and Refund ₹750", "main", 386, 44, 14); f.btn(850, 626, "Share receipt", "plain", 386, 40)
notes(f, "P1", "Late days and damage are separate lines. Late charges never come out of the deposit.", "The late-day rate is assumed equal to the ₹300 daily rate until Dharti confirms it.", "Repair cost above ₹1,000 becomes a separate amount due.")

f = desk("Manager", "M17", "Harvest Follow-up", "Rabi 2026-27, viewed on 6 April 2027. Offer a straw reaper after every harvest.", "Harvest Follow-up", ("+ Add Harvest", "plain"), now="Tue 6 Apr, 11:00 AM")
f.kpis([("Harvests to follow up", 6, "5 Dharti, 1 other crew", None), ("Straw reaper done", 1, "Demo Farmer 8", "green"), ("Booked", 1, "for 7 April", None), ("Still to call", 3, "stubble at risk", "red")])
f.table(258, 250, [("Farmer", 170), ("Village", 125), ("Harvested", 95), ("Acres", 65), ("Days since", 85), ("Straw reaper", 145), ("Next step", 180), ("Action", 129)], [
    ["Demo Farmer 6", "Gautampura", "22 Mar", ("r", "6.00"), ("r", "15"), ("b", "Not contacted", "red"), "Call today", ("l", "Book reaper")], ["Demo Farmer 2", "Depalpur", "25 Mar", ("r", "7.50"), ("r", "12"), ("b", "Callback"), "Call after 5 PM", ("l", "Book reaper")], ["Demo Farmer 10", "Tonk Khurd", "02 Apr", ("r", "5.00"), ("r", "4"), ("b", "Not contacted", "red"), "Call today", ("l", "Book reaper")],
    ["Demo Farmer 11", "Depalpur", "28 Mar", ("r", "5.00"), ("r", "9"), ("b", "Booked", "blue"), "7 Apr, SR-01", ("l", "View")], ["Demo Farmer 5", "Hatod", "20 Mar", ("r", "4.00"), ("r", "17"), ("b", "Declined", "grey"), "Clearing by hand", ("l", "View")], ["Demo Farmer 8", "Kampel", "03 Apr", ("r", "5.00"), ("r", "3"), ("b", "Completed"), "INV-69", ("l", "View")]], 42)
f.card(258, 564, 994, 170, "Message to share"); f.para(274, 598, "नमस्ते डेमो किसान 6 जी, कटाई के बाद खेत में पराली न जलाएं। पकड़े जाने पर किसान सम्मान निधि और MSP बिक्री एक साल के लिए बंद हो सकती है। स्ट्रॉ रीपर से भूसा बनवाएं: ₹800 प्रति एकड़।", 700, 16, INK); f.btn(1010, 640, "Share on WhatsApp", "ok", 226, 42)
notes(f, "P1", "A finished harvester job adds a row here by itself.", "The message warns that burning stubble can cost a year of Kisan Samman Nidhi and MSP sales, as described in the brief.", "The ₹800 rate is a sample. The brief gives no straw reaper rate.")

f = desk("Manager", "M18", "Messages", "Simple Hindi messages, ready to share", "Messages", ("+ New Template", "plain")); f.tabs(["To share (4)", "Shared", "Templates"])
f.table(258, 188, [("Farmer", 170), ("About", 170), ("Reference", 100), ("Status", 100), ("Action", 100)], [["Demo Farmer 5", "Machine broke down", "BK-52", ("b", "Not sent"), ("l", "Share")], ["Demo Farmer 10", "Machine broke down", "BK-51", ("b", "Not sent"), ("l", "Share")], ["Demo Farmer 12", "Tool due today", "BS-05", ("b", "Not sent"), ("l", "Share")], ["Demo Farmer 2", "Payment reminder", "INV-66", ("b", "Not sent"), ("l", "Share")], ["Demo Farmer 1", "Bill", "INV-71", ("b", "Sent"), ("l", "View")]], 44, ([0], "#e7f5ff"))
f.card(914, 188, 338, 400, "Preview · Demo Farmer 5"); f.rect(930, 226, 306, 190, "#2b8a3e", "#ebfbee"); f.para(944, 240, "नमस्ते डेमो किसान 5 जी, मशीन खराब होने से आज का रोटावेटर नहीं आ पाएगा। आपका नंबर वही रहेगा। नया समय आज शाम तक बताएंगे।", 278, 16, INK); f.btn(930, 432, "Share on WhatsApp", "ok", 306, 42); f.btn(930, 486, "Mark as told by phone", "plain", 306, 40)
f.card(258, 476, 640, 230, "Templates"); 
for i, s in enumerate(["Booking confirmed", "New date after rain", "Machine broke down", "Bill and balance", "Payment reminder", "Tool due or late", "Straw reaper offer", "Queue position"]): f.rect(274 + (i % 2) * 306, 512 + (i // 2) * 46, 296, 38, LINE); f.text(288 + (i % 2) * 306, 523 + (i // 2) * 46, s, 13)
notes(f, "P0 confirmations  ·  P2 automatic sending", "Templates fill in the farmer's name, date and amount.", "A failed automatic message stays in this list, so staff can call instead.")

# =================================================================== owner
C, CT = PORTAL["Owner"]
section("5 · Owner Portal · Part 1", "Which machines made money, which sat idle, and who still owes us?", 6500, C)
f = desk("Owner", "O1", "Dashboard", "Today, this week and this season", "Dashboard", ("Share", "main"), ("Export", "plain")); f.tabs(["Season (Rabi 2026-27)", "This week", "Today"])
f.kpis([("Income", rs(TOT["income"]), f"{TOT['jobs']} jobs", "green"), ("Running cost", rs(TOT["cost"]), "diesel, repairs, wages", "amber"), ("Left after running cost", rs(TOT["net"]), "before loan EMIs", None), ("Machines busy", f"{round(100 * TOT['worked'] / TOT['available'])}%", "of available hours", None), ("Money owed now", rs(DUE), f"{len(OWING)} farmers", "red")], y=186)
f.card(258, 290, 610, 250, "Left after running cost, by machine (₹ thousand)", "Details"); f.bars(272, 326, 582, 204, [(m["code"], m["season"]["net"]) for m in S["machines"]], lambda v: f"{v/1000:.0f}")
f.card(884, 290, 368, 250, "Money owed by village", "Details"); f.bars(898, 326, 340, 204, VILL, rs, "#e03131")
f.card(258, 556, 320, 220, "This week, since 14 June"); f.kv(274, 592, [("Billed", rs(billed(*wk))), ("Received", rs(got(*wk))), ("Diesel bought", rs(sum(x["cost"] for x in S["fuel"]))), ("Jobs billed", "2")], 288, 32)
f.card(594, 556, 320, 220, "Sat idle most"); yy = 592
for m in sorted(S["machines"], key=lambda m: m["season"]["use"])[:4]: f.text(610, yy, m["code"], 13); f.rect(665, yy + 3, 170, 10, SOFT, SOFT, r=False); f.rect(665, yy + 3, 170 * m["season"]["use"] / 100, 10, C, C, r=False); f.text(840, yy, f"{m['season']['use']}% busy", 12, MUTE, fit=72); yy += 38
f.card(930, 556, 322, 220, "Coming up"); yy = 592
for a, b_ in (("EMI T-08, 20 June", rs(16200)), ("EMI HV-02, 25 June", rs(41000)), ("HV-02 service, 80 h late", "Due"), ("Subsidy claim HV-02", "Pending")): f.text(946, yy, a, 13); f.text(946, yy, b_, 13, C, "right", 290); yy += 38
notes(f, "P1", "Answers the owner's three questions on one screen. Season totals are sample data and exclude loan EMIs.", "Money owed is as of today, whichever period is selected.", "Share makes a PDF without farmer phone numbers.")

f = desk("Owner", "O2", "Machine Profit", "Rabi 2026-27 season", "Machine Profit", ("Export", "plain")); 
f.table(258, 142, [("Machine", 85), ("Type", 105), ("Jobs", 60), ("Hours", 70), ("Busy", 70), ("Income", 105), ("Diesel", 100), ("Repairs", 90), ("Wages", 90), ("Left over", 110), ("", 109)], [[m["code"], m["kind"].capitalize(), ("r", str(m["season"]["jobs"])), ("r", str(m["season"]["worked"])), ("r", f"{m['season']['use']}%"), *[("r", rs(m["season"][k])) for k in ("income", "diesel", "repairs", "wages", "net")], ("l", "Open")] for m in sorted(S["machines"], key=lambda m: -m["season"]["net"])], 38, ([11], "#fff5f5"))
f.text(258, 652, f"Total   Income {rs(TOT['income'])}   ·   Running cost {rs(TOT['cost'])}   ·   Left over {rs(TOT['net'])}", 15); lo = min(S["machines"], key=lambda m: m["season"]["net"]); f.alert(258, 690, 994, f"{lo['code']} left the least over. It was busy only {lo['season']['use']}% of its available hours. T-05 had the highest repair bill, {rs(MA['T-05']['season']['repairs'])}.", "amber")
notes(f, "P1", "Left over = income less diesel, repairs and operator wages. Loan EMIs are on their own screen.", "Seed drill income counts once, against the tractor that pulled the drill.", "Busy = hours worked divided by hours available. Repair days are not counted as available.")

f = desk("Owner", "O3", "Dues by Village", f"{rs(DUE)} owed by {len(OWING)} farmers", "Dues by Village", ("Share Reminders", "main"), ("Export", "plain"))
f.card(258, 142, 400, 330, "Owed by village"); f.bars(274, 180, 368, 280, VILL, rs, "#e03131"); f.card(674, 142, 578, 330, "How old are the dues?"); old = [i for i in OWING if i["date"][3:] == "Mar"]; ap = [i for i in OWING if i["date"][3:] == "Apr"]; ju = [i for i in OWING if i["date"][3:] == "Jun"]
f.table(690, 182, [("Billed in", 180), ("Bills", 90), ("Owed", 140), ("Share", 132)], [[n, ("r", str(len(g))), ("r", rs(sum(i["due"] for i in g))), ("r", f"{100 * sum(i['due'] for i in g) / DUE:.0f}%")] for n, g in (("March (wheat harvest)", old), ("April", ap), ("June", ju))], 42); f.para(690, 372, "Most dues are from the wheat harvest. Many farmers pay after selling at the mandi.", 540, 14)
f.table(258, 490, [("Village", 130), ("Farmer", 180), ("Bill", 80), ("Bill date", 90), ("Total", 100), ("Paid", 100), ("Owes", 100), ("Promise", 214)], [[FA[i["farmer_id"]]["village"], FA[i["farmer_id"]]["name"], ("l", f"INV-{i['id']}"), i["date"], ("r", rs(i["total"])), ("r", rs(i["paid"])), ("r", rs(i["due"]), "#e03131"), i["promise"]] for i in sorted(OWING, key=lambda i: -i["due"])], 38)
notes(f, "P1", "Village totals add up to the money owed figure on the dashboard and on Manager > Invoices.", "Tap a village to filter the list below.")

f = desk("Owner", "O4", "Equipment", "8 tractors, 5 seed drills, 2 harvesters, 2 straw reapers and small tools", "Equipment", ("+ Add Machine", "main")); f.tabs(["Machines (12)", "Seed drills (5)", "Tools (10)"])
f.table(258, 186, [("Code", 80), ("Type", 130), ("Engine hours", 110), ("Next service", 110), ("Hours left", 100), ("Status", 130), ("Loan", 100), ("Actions", 234)], [[m["code"], m["kind"].capitalize(), ("r", f"{m['meter']:,.1f}"), ("r", f"{m['next_service']:,}"), ("r", f"{m['next_service'] - m['meter']:,.1f}", "#e03131" if m["next_service"] < m["meter"] else INK), ("b", m["status"]), "Yes" if any(x["machine"] == m["code"] for x in S["loans"]) else "-", ("l", "View    Edit    Take out of use")] for m in S["machines"]], 40)
f.text(258, 722, "Status now: " + ", ".join(f"{sum(m['status'] == s for m in S['machines'])} {s.lower()}" for s in ("Available", "Working", "Booked", "Breakdown", "Service due")), 13, MUTE)
notes(f, "P0", "Taking a machine out of use blocks new bookings and lists the bookings it already has.", "Negative hours left means the service is overdue.")

f = desk("Owner", "O5", "Rates & Districts", "Changes apply to new bookings only", "Rates & Districts", ("Save Changes", "main"))
f.text(258, 144, "Standard rates", 16); f.table(258, 172, [("Work", 190), ("Rate", 100), ("Per", 80), ("Includes", 220), ("Source", 124)], [[r["label"], ("r", rs(r["rate"])), r["basis"].capitalize(), {"rotavator": "Operator and diesel", "seed_drill": "Tractor and operator", "harvester": "Operator", "straw_reaper": "Operator", "tool": "₹1,000 deposit extra"}[r["service"]], ("b", "To confirm" if r["source"] != "brief" else "OK", "amber" if r["source"] != "brief" else "green")] for r in S["rates"]], 42)
f.card(988, 144, 264, 280, "Other charges"); f.field(1004, 178, "Late day, tools", "₹300 / day", 232); f.field(1004, 246, "Operator pay", "₹120 / hour", 232); f.badge(1004, 322, "To confirm", "amber"); f.text(1004, 352, "Sample values, not in the brief", 12, MUTE)
f.text(258, 448, "Bigha to acres", 16); f.table(258, 476, [("District", 190), ("1 bigha equals", 150), ("12 bigha becomes", 160), ("Status", 120), ("Action", 94)], [[d["name"], ("r", f"{d['acres_per_bigha']:.3f} acre"), ("r", f"{12 * d['acres_per_bigha']:.2f} acres"), ("b", "To confirm", "amber"), ("l", "Edit")] for d in S["districts"]], 42); f.btn(258, 660, "+ Add district")
f.card(988, 448, 264, 260, "Group rate"); f.para(1004, 484, "Palia village group\nSeed drill ₹850 / acre\nAgreed 11 June\n\nThe manager can set a group rate. It appears in the activity log.", 232, 14)
notes(f, "P0", "Each booking keeps the rate agreed at the time, even if the standard rate changes later.", "Bigha size changes by district, so there is one factor for each. The numbers shown are placeholders.")

f = desk("Owner", "O6", "Operator Pay", "1 to 15 June, ₹120 per hour (sample rate)", "Operator Pay", ("Mark as Paid", "main"), ("Export", "plain")); hrs = sum(o["hours_june"] for o in S["operators"])
f.kpis([("Operators", 10, "2 on leave today", None), ("Hours worked", hrs, "from job records", None), ("To pay", rs(hrs * WAGE), "1 to 15 June", "amber")])
f.table(258, 250, [("Code", 80), ("Operator", 200), ("Phone", 140), ("Hours", 100), ("Pay", 120), ("Today", 130), ("Action", 224)], [[o["code"], o["name"], o["phone"], ("r", str(o["hours_june"])), ("r", rs(o["hours_june"] * WAGE)), ("b", o["status"]), ("l", "See hours    Set leave")] for o in S["operators"]], 40)
notes(f, "P1", "Hours come from finished jobs, so operators and the owner see the same number.", "Whether waiting and travel time is paid still needs a decision.")

section("6 · Owner Portal · Part 2", "Costs, loans, access and reports", 7800, C)
f = desk("Owner", "O7", "Diesel & Expenses", "Every fill is noted against a machine and a job", "Diesel & Expenses", ("+ Add Expense", "main"), ("Export", "plain")); fl = sum(x["litres"] for x in S["fuel"]); fc = sum(x["cost"] for x in S["fuel"]); nj = [x for x in S["fuel"] if not x["job"]]
f.kpis([("Diesel this week", f"{fl} litres", rs(fc), None), ("Fills with a job", len(S["fuel"]) - len(nj), f"of {len(S['fuel'])}", "green"), ("No job noted", f"{sum(x['litres'] for x in nj)} litres", "T-01, 14 June", "red")])
f.table(258, 250, [("Date", 90), ("Machine", 90), ("Job", 110), ("Litres", 90), ("Cost", 100), ("Check", 130)], [[x["date"], x["machine"], x["job"] or "-", ("r", str(x["litres"])), ("r", rs(x["cost"])), ("b", "OK" if x["job"] else "No job")] for x in reversed(S["fuel"])], 42, ([3], "#fff5f5"))
f.card(888, 250, 364, 252, "T-01 was filled twice"); f.para(904, 286, "40 litres on 14 June has no job.\n38 litres on 15 June is for J-57.\n\nAsk OP-1 Demo Operator 1 which job used the first fill, then link it here.", 332, 14); f.btn(904, 446, "Link to a job", "main", 332, 38)
f.card(258, 526, 994, 210, "Season cost by type"); f.table(274, 562, [("Type", 260), ("Amount", 200), ("Share of running cost", 220)], [[n, ("r", rs(TOT[k])), ("r", f"{100 * TOT[k] / TOT['cost']:.0f}%")] for n, k in (("Diesel", "diesel"), ("Repairs and parts", "repairs"), ("Operator wages", "wages"))], 38)
notes(f, "P1", "A fill without a job turns red here and on the manager dashboard.", "Diesel price in the demo is ₹92 per litre.")

f = desk("Owner", "O8", "Loans & Subsidy", "Machine loans and the 40% claim for the new harvester", "Loans & Subsidy", ("+ Add Loan", "plain")); su = S["subsidy"]
f.kpis([("EMIs each month", rs(sum(l["emi"] for l in S["loans"])), f"{len(S['loans'])} loans", None), ("Still to pay in June", rs(57200), "T-08 and HV-02", "amber"), ("Subsidy expected", rs(su["claim"]), "40% of " + rs(su["price"]), "green")])
f.table(258, 250, [("Machine", 100), ("Lender", 180), ("EMI", 120), ("Next due", 120), ("EMIs left", 110), ("Status", 160), ("Action", 204)], [[l["machine"], l["bank"], ("r", rs(l["emi"])), l["due"], ("r", str(l["left"])), ("b", l["status"]), ("l", "Mark paid    View")] for l in S["loans"]], 42)
f.card(258, 440, 994, 280, "Subsidy claim · HV-02 combine harvester"); f.line([(340, 530), (1170, 530)], HINT, sw=2)
for i, (s, t) in enumerate((("Applied", "10 Jan"), ("Papers checked", "02 Feb"), ("Inspection done", "20 May"), ("Approved", "Waiting"), ("Money received", "-"))): cx = 340 + i * 207; on = i < 3; f.dot(cx - 11, 519, 22, C if on else HINT, C if on else "#ffffff"); f.text(cx - 80, 552, s, 13, INK if on else MUTE, "center", 160); f.text(cx - 80, 572, t, 12, MUTE, "center", 160)
f.text(274, 612, f"Price {rs(su['price'])}  ×  40%  =  {rs(su['claim'])}", 16, C); f.btn(274, 656, "Upload letter"); f.btn(396, 656, "Update step", "main")
notes(f, "P2", "The claim stays open until the money is received. Dates, prices and lenders are sample data.", "This screen records loan payments. It does not pay the bank.")

f = desk("Owner", "O9", "Users & Roles", "Who can sign in and what they can do", "Users & Roles")
f.table(258, 142, [("Name", 170), ("Role", 100), ("Sign-in", 200), ("Status", 100), ("Action", 130)], [["Demo Owner", "Owner", "owner@dharti.example", ("b", "Active"), ("l", "Edit")], ["Demo Manager", "Manager", "manager@dharti.example", ("b", "Active"), ("l", "Edit    Stop")], ["Demo Mechanic", "Mechanic", "mechanic@dharti.example", ("b", "Active"), ("l", "Edit    Stop")], ["Demo Operator 6", "Operator", "operator@dharti.example", ("b", "Active"), ("l", "Edit    Stop")], ["Demo Operator 1", "Operator", "operator1@dharti.example", ("b", "Active"), ("l", "Edit    Stop")]], 40)
f.card(974, 142, 278, 240, "Edit user"); f.field(990, 176, "Name", "Demo Operator 6", 246); f.field(990, 242, "Role", "Operator", 246, select=True); f.btn(990, 320, "Save changes", "main", 246, 40)
f.text(258, 404, "What each role can do", 16); Y, N, O = ("t", "Yes", "#2b8a3e"), ("t", "No", MUTE), ("t", "Own only", "#e67700")
f.table(258, 432, [("Action", 294), ("Owner", 140), ("Manager", 140), ("Mechanic", 140), ("Operator", 140), ("Farmer", 140)], [["Book and schedule", Y, Y, N, N, ("t", "Request only", "#e67700")], ["Record work", Y, Y, N, O, N], ["Approve / resolve disputes", Y, Y, N, N, O], ["Make bills and take payment", Y, Y, N, N, N], ["See bills", Y, Y, N, N, O], ["Repairs and spare parts", Y, Y, ("t", "Assigned only", "#e67700"), ("t", "Report only", "#e67700"), N], ["Rates, profit, loans and users", Y, N, N, N, N]], 40)
notes(f, "P0", "Staff accounts are already in the system. The owner edits or stops them here.", "Owner has every action. Manager has all operational actions, including farmer actions, except Owner-only administration. See PRD for scope.", "Farmer approval is own work only; disputes are resolved by Manager or Owner. Group rates are the one price a manager can change.")

f = desk("Owner", "O10", "Reports", "Choose, preview, then share", "Reports")
rp = [("Machine profit", "Income, costs and busy hours"), ("Dues by village", "Who owes and since when"), ("Daily summary", "Jobs, bills and money received"), ("Operator hours and pay", "By operator and period"), ("Diesel use", "By machine and job"), ("Tool rentals", "Late, damaged and returned")]
for i, (a, b_) in enumerate(rp): x, y = 258, 142 + i * 82; f.card(x, y, 330, 70, stroke=C if i == 2 else LINE, fill=CT if i == 2 else "#ffffff"); f.text(x + 16, y + 14, a, 15); f.text(x + 16, y + 38, b_, 12, MUTE)
f.card(604, 142, 648, 600); f.field(624, 158, "Period", "Today, 15 June", 200, select=True); f.field(840, 158, "Village", "All", 150, select=True); f.btn(1016, 177, "PDF", w=60); f.btn(1086, 177, "Excel", w=66); f.btn(1162, 177, "Share", "main", 74)
f.text(624, 236, "Daily summary · 15 June 2027", 18); f.table(624, 272, [("Measure", 390), ("Value", 218)], [["Jobs planned", ("r", str(len(TODAY)))], ["Jobs completed", ("r", "1")], ["Jobs running", ("r", "2")], ["Waiting for farmer approval", ("r", "1")], ["Billed", ("r", rs(billed("15 Jun")))], ["Received", ("r", rs(got("15 Jun")))], ["Diesel bought", ("r", rs(sum(x["cost"] for x in S["fuel"] if x["date"] == "15 Jun")))], ["Machines broken down", ("r", "1")], ["Bookings waiting in queue", ("r", str(len(QUEUE)))]], 40); f.text(624, 696, "Shared reports leave out farmer phone numbers.", 13, MUTE)
notes(f, "P1", "Each report works for a day, a week or a season.", "The preview shows the same figures as the exported file.")

f = desk("Owner", "O11", "Activity Log", "Who changed what, and why", "Activity Log", ("Export", "plain")); f.filters("Search booking or bill", "User", "Action", "Date")
f.table(258, 192, [("Time", 130), ("User", 140), ("Action", 180), ("Record", 100), ("Details", 444)], [["15 Jun 10:06", "Demo Operator 1", "Finished job", "J-57", "Meter 1,846.0, idle 1.0 hour, 3.10 acres"], ["15 Jun 09:31", "Demo Manager", "Recorded payment", "INV-71", "₹1,000 by UPI, reference DEMO-71"], ["15 Jun 09:15", "Demo Manager", "Made bill", "INV-71", "3.00 acres × ₹900 = ₹2,700"], ["15 Jun 09:12", "Demo Farmer 1", "Approved work", "J-56", "3.00 acres, approved on operator phone"], ["15 Jun 07:52", "Demo Manager", "Returned to queue", "BK-52", "Reason: T-05 breakdown"], ["15 Jun 07:40", "Operator", "Reported breakdown", "T-05", "Hydraulic hose burst"], ["13 Jun 16:20", "Demo Manager", "Refunded deposit", "BS-03", "₹1,000 less ₹250 damage = ₹750"], ["11 Jun 07:45", "Demo Manager", "Set group rate", "GR-07", "Seed drill ₹900 to ₹850"]], 44)
notes(f, "P1", "Entries cannot be edited or deleted.", "Queue exceptions, rate changes, cancellations and refunds always include a reason.")

# =================================================================== mechanic
C, CT = PORTAL["Mechanic"]
section("7 · Mechanic Portal", "Fix breakdowns fast, service on time, keep spares in stock", 9100, C)
f = desk("Mechanic", "C1", "Dashboard", "What to fix first", "Dashboard", ("+ Report Problem", "main")); od = [m for m in S["machines"] if m["meter"] > m["next_service"]]; low = [p for p in S["parts"] if p["stock"] < p["minimum"]]; PS = lambda p: "Out of stock" if not p["stock"] else "Low" if p["stock"] < p["minimum"] else "OK"
f.kpis([("Broken down", 1, "T-05, 2 farmers waiting", "red"), ("Service overdue", len(od), ", ".join(m["code"] for m in od), "red"), ("Due within 50 hours", sum(0 <= m["next_service"] - m["meter"] <= 50 for m in S["machines"]), "plan this week", "amber"), ("Parts to buy", len(low), "1 out of stock", "amber")])
f.alert(258, 246, 994, "T-05 stopped at 07:40 in Hatod. Hydraulic hose burst. One hose is in stock."); f.btn(1130, 249, "Open", "bad", 108)
f.card(258, 302, 994, 210, "Open tickets", "See all"); f.table(274, 340, [("Ticket", 80), ("Machine", 90), ("Type", 110), ("Problem", 250), ("Reported", 140), ("Status", 150), ("Action", 142)], [[f"MT-{t['id']}", t["machine"], t["type"], t["issue"], t["reported"], ("b", t["status"]), ("l", "Open")] for t in S["tickets"]], 38)
f.card(258, 528, 490, 230, "Service due soonest"); yy = 564
for m in sorted(S["machines"], key=lambda m: m["next_service"] - m["meter"])[:5]: d = m["next_service"] - m["meter"]; f.text(274, yy, m["code"], 14); f.text(274, yy, f"{-d:g} hours late" if d < 0 else f"in {d:.1f} hours", 14, "#e03131" if d < 0 else GREY, "right", 458); yy += 36
f.card(764, 528, 488, 230, "Parts to buy"); yy = 564
for p in low: f.text(780, yy, p["name"], 14); f.text(960, yy, f"{p['stock']} left, need {p['minimum']}", 13, MUTE); f.badge(1132, yy - 3, PS(p)); yy += 40
notes(f, "P1", "Only assigned tickets and their supporting machine/parts records are visible. Owner or Manager assigns tickets; alerts reach the assigned mechanic.", "Works on a phone too. Ticket rows stack as cards on small screens.")

f = desk("Mechanic", "C2", "Breakdown Ticket", "MT-21 · T-05 · reported 15 June, 07:40", "Breakdowns", ("Mark as Fixed", "ok"), ("Waiting for Part", "plain"))
f.card(258, 142, 560, 270, "Problem"); f.badge(730, 154, "In repair"); f.photo(274, 180, 220, 150, "Photo from field"); f.kv(514, 184, [("Machine", "T-05"), ("Engine hours", "2,764.0"), ("Place", "Hatod, Field 5"), ("Problem", "Hydraulic hose burst"), ("Service", "14 hours late")], 288, 30); f.text(274, 350, "“Oil leaking fast. Tractor stopped at the edge of the field.”", 14, GREY)
f.card(258, 428, 560, 300, "Repair"); f.table(274, 464, [("Part", 210), ("Used", 80), ("In stock", 100), ("Cost", 138)], [["Hydraulic hose", ("r", "1"), ("r", "1"), ("r", rs(1150))]], 38); f.text(274, 552, "+ Add part", 13, C); f.field(274, 578, "Work done", "Replaced hose, topped up oil, tested lift", 528); f.field(274, 648, "Hours spent", "3", 256); f.field(546, 648, "Ready at", "15 June, 17:00", 256, select=True)
f.card(834, 142, 418, 270, "Farmers waiting"); yy = 180
for b in QUEUE[2:]: f.rect(850, yy, 386, 74, LINE); f.text(864, yy + 10, f"BK-{b['id']} · {who(b)}", 14); f.text(864, yy + 32, f"{vil(b)} · {SV[b['service']]} · {b['date']}", 12, MUTE); f.text(864, yy + 50, "Back in queue. Manager to assign.", 12, "#e67700"); yy += 86
f.text(850, 374, "The manager calls the farmers. You focus on the repair.", 12, MUTE)
f.card(834, 428, 418, 300, "What happened"); yy = 466
for t, s in (("07:40", "Operator reported breakdown"), ("07:40", "T-05 blocked for new bookings"), ("07:52", "2 bookings returned to queue"), ("08:30", "Mechanic started repair")): f.dot(852, yy + 3, 10, C, CT); f.text(874, yy, t, 13, MUTE); f.text(926, yy, s, 13); yy += 40
notes(f, "P1", "Marking as fixed takes the part out of stock, adds the cost to T-05 and makes the tractor available.", "Waiting for Part keeps the machine blocked and tells the owner which part to buy.")

f = desk("Mechanic", "C3", "Service Plan", "Planned by engine hours", "Service Plan", ("Start Service", "main")); f.filters("Search machine", "Type", "Due"); f.table(258, 190, [("Machine", 90), ("Type", 130), ("Engine hours", 120), ("Service at", 110), ("Hours left", 110), ("Status", 130), ("Before season", 160), ("Action", 144)], [[m["code"], m["kind"].capitalize(), ("r", f"{m['meter']:,.1f}"), ("r", f"{m['next_service']:,}"), ("r", f"{m['next_service'] - m['meter']:,.1f}", "#e03131" if m["meter"] > m["next_service"] else INK), ("b", "Overdue" if m["meter"] > m["next_service"] else "Due soon" if m["next_service"] - m["meter"] <= 50 else "OK"), {"tractor": "Sowing, June", "harvester": "Wheat, March", "straw reaper": "Wheat, March"}[m["kind"]], ("l", "Plan")] for m in sorted(S["machines"], key=lambda m: m["next_service"] - m["meter"])], 40, ([0, 1], "#fff5f5"))
notes(f, "P1", "HV-02 is 80 hours past its service, the situation from the brief. Fix it before the next harvest.", "Hours come from the meter readings operators record on each job.", "Planning a service blocks the machine on the schedule.")

f = desk("Mechanic", "C4", "Spare Parts", "Stock up before the season", "Spare Parts", ("+ Add Stock", "main"), ("Make Buying List", "plain"))
f.table(258, 142, [("Part", 200), ("Fits", 160), ("In stock", 90), ("Minimum", 90), ("Price each", 110), ("Status", 130), ("Action", 214)], [[p["name"], p["fits"], ("r", str(p["stock"])), ("r", str(p["minimum"])), ("r", rs(p["cost"])), ("b", PS(p)), ("l", "Use    Add    Buy")] for p in S["parts"]], 44, ([0], "#fff5f5"))
buy = [(p, p["minimum"] - p["stock"]) for p in low]; f.card(258, 476, 560, 250, "Buying list"); f.table(274, 512, [("Part", 220), ("Buy", 80), ("Price each", 110), ("Cost", 118)], [[p["name"], ("r", str(n)), ("r", rs(p["cost"])), ("r", rs(n * p["cost"]))] for p, n in buy], 38); f.text(274, 682, f"Total {rs(sum(n * p['cost'] for p, n in buy))}", 16, C)
f.card(834, 476, 418, 250, "HV-02 is waiting for a belt"); f.para(850, 512, "The harvester drive belt is out of stock. MT-20 cannot be finished without it.\n\nTo stop a repeat of March, keep 2 belts in the store before wheat harvest.", 386, 14); f.btn(850, 670, "Send list to owner", "main", 386, 40)
notes(f, "P1", "The buying list tops each part up to its minimum.", "Part prices are sample data.")

f = desk("Mechanic", "C5", "Machine History", "T-05 · Tractor · 2,764.0 engine hours", "Machine History", ("Export", "plain")); s5 = MA["T-05"]["season"]
f.kpis([("Repairs this season", rs(s5["repairs"]), "highest of all tractors", "red"), ("Hours worked", s5["worked"], f"{s5['use']}% of available", None), ("Last service", "2,500 h", "on 12 Dec", None), ("Next service", "2,750 h", "14 hours late", "amber")])
f.table(258, 250, [("Date", 110), ("Hours", 100), ("Type", 120), ("Work done", 330), ("Parts", 200), ("Cost", 134)], [["15 Jun", ("r", "2,764"), ("b", "Breakdown"), "Hydraulic hose, repair in progress", "Hydraulic hose", ("r", rs(1150))], ["18 Feb", ("r", "2,702"), ("b", "Breakdown"), "Gearbox repair", "Gear set, seals", ("r", rs(46000))], ["22 Jan", ("r", "2,640"), ("b", "Breakdown"), "Clutch plate replaced", "Clutch plate", ("r", rs(18000))], ["12 Dec", ("r", "2,500"), ("b", "Service", "blue"), "2,500 hour service", "Oil and diesel filters", ("r", rs(7000))]], 44)
f.alert(258, 500, 994, f"Three breakdowns since January. Repairs took {100 * s5['repairs'] / s5['income']:.0f}% of this tractor's season income of {rs(s5['income'])}.", "amber")
notes(f, "P1", "The three season repairs (₹46,000 + ₹18,000 + ₹7,000) add up to the ₹71,000 on the owner's Machine Profit screen. Today's repair falls in the next season.", "Helps the owner decide whether to repair or replace.")

# =================================================================== operator
C, CT = PORTAL["Operator"]
section("8 · Operator Phone", "Large buttons, few words. Works in the field with a weak signal.", 10400, C)
f = phone("Operator", "OP1", "Today's jobs", "My jobs · Demo Operator 6", 0, now="5:30"); f.text(20, 108, "Tuesday 15 June", 16); f.text(20, 130, "Shown at 05:30, before work starts", 12, MUTE)
f.card(20, 156, 350, 210, stroke=C, fill=CT); f.badge(36, 170, "Scheduled"); f.text(36, 200, "06:00 - 09:00", 24); f.text(36, 234, "Demo Farmer 1, Sanwer", 16); f.text(36, 258, "Seed drill · 3.00 acres", 14, GREY); f.text(36, 280, "Take T-08 and SD-4", 14, GREY); f.btn(36, 308, "Open job", "main", 318, 44, 16)
f.text(20, 386, "Tomorrow", 16); f.card(20, 412, 350, 112); f.text(36, 426, "06:00 - 10:00", 18); f.text(36, 452, "Demo Farmer 6, Gautampura", 15); f.text(36, 476, "Seed drill · 6.00 acres · T-08, SD-4", 13, GREY); f.rect(20, 544, 350, 46, LINE, SOFT); f.text(36, 558, "✓  Saved on this phone. Works offline.", 13, GREY)
notes(f, "P0", "Operators see only their assigned jobs. Owner and Manager may also perform operator actions.", "Save work and photos on the phone; auto-upload on reconnection or app resume. Keep conflicts for review and show pending sync.")
f = phone("Operator", "OP2", "Job details", "Job for Demo Farmer 1", back=True, now="5:32"); f.photo(20, 108, 350, 150, "Map to field"); f.btn(20, 270, "Directions", "plain", 169, 48, 15); f.btn(201, 270, "Call farmer", "plain", 169, 48, 15)
f.card(20, 334, 350, 260, "Work"); f.kv(36, 372, [("Farmer", "Demo Farmer 1"), ("Village", "Sanwer"), ("Field", "Soybean, 3.00 acres"), ("Tractor", "T-08"), ("Seed drill", "SD-4"), ("Leave yard by", "05:30"), ("Start", "06:00")], 318, 31); big(f, 616, "I have reached the field"); big(f, 682, "Report a problem", "bad"); f.text(20, 750, "Rate and payment are handled by the manager.", 12, MUTE, "center", 350)
notes(f, "P0", "Tap once to call or get directions.", "Leaving time allows for travel. 30 minutes is a sample.")
f = phone("Operator", "OP3", "Start work", "Start meter", back=True, now="5:58"); f.text(20, 112, "Read the hour meter", 18); f.photo(20, 144, 350, 190, "Take photo of meter"); f.text(20, 352, "Hours on meter", 14, GREY); f.rect(20, 374, 350, 70, C); f.text(20, 390, "3105.0", 32, INK, "center", 350); f.text(20, 456, "Last reading for T-08: 3,105.0", 13, MUTE)
for i, k in enumerate("1 2 3 4 5 6 7 8 9 . 0 Del".split()): f.rect(20 + (i % 3) * 119, 486 + (i // 3) * 52, 112, 46, LINE, SOFT); f.text(20 + (i % 3) * 119, 497 + (i // 3) * 52, k, 18, INK, "center", 112)
big(f, 706, "Start work"); notes(f, "P0", "A reading lower than the last one is refused.", "The meter photo is optional.")
f = phone("Operator", "OP4", "Finish work", "Finish work", back=True, now="9:05"); f.field(20, 104, "End meter", "3107.8", 169, 48, size=18); f.field(201, 104, "Acres done", "3.00", 169, 48, size=18); f.text(20, 184, "On meter: 2.8 hours   ·   Field: 3.00 acres", 13, C)
f.text(20, 214, "Time lost (stuck, waiting)", 14, GREY)
for i, s in enumerate(("None", "½ hour", "1 hour", "Other")): f.btn(20 + i * 89, 236, s, "main" if i == 0 else "plain", 82, 44, 14)
f.text(20, 298, "Photo of finished field (needed)", 14, GREY); f.photo(20, 322, 350, 200, "Finished field"); f.btn(20, 534, "Take again", "plain", 350, 44, 15); f.field(20, 592, "Note (optional)", "Two rows near the well left out", 350, 44); big(f, 686, "Show to farmer"); notes(f, "P0", "Time lost needs a reason when it is not None.", "The photo and all readings are needed before the farmer can approve.")
f = phone("Operator", "OP5", "Farmer approval", "किसान की मंज़ूरी", back=True, now="9:10"); f.text(20, 112, "डेमो किसान 1 जी, कृपया काम देख लें", 18); f.photo(20, 146, 350, 160, "Finished field"); f.card(20, 322, 350, 200); f.kv(36, 340, [("काम", "सीड ड्रिल"), ("रकबा", "3.00 एकड़"), ("दर", "₹900 / एकड़"), ("खाली समय", "नहीं")], 318, 32); f.line([(36, 472), (354, 472)]); f.text(36, 484, "कुल", 20); f.text(36, 484, rs(2700), 20, C, "right", 318)
f.text(20, 536, "एकड़ और रकम सही होने पर ही मंज़ूर करें", 13, MUTE); f.btn(20, 566, "हाँ, सही है", "ok", 350, 60, 20); f.btn(20, 640, "नहीं, गलत है", "bad", 350, 52, 17); f.text(20, 710, "Hand the phone to the farmer", 13, MUTE, "center", 350); notes(f, "P0", "In English: please check the work. Yes, it is correct. No, it is wrong.", "No sends the job to the manager. It cannot be billed until settled.")
f = phone("Operator", "OP6", "Diesel fill", "Diesel fill", 1, now="9:40"); f.field(20, 108, "Machine", "T-08", 350, 46, select=True, size=16); f.field(20, 188, "Job", "J-56 Demo Farmer 1", 350, 46, select=True, size=16); f.field(20, 268, "Litres", "15", 169, 50, size=18); f.field(201, 268, "Cost", "₹1,380", 169, 50, size=18); f.photo(20, 356, 350, 130, "Photo of pump slip"); big(f, 504, "Save fill"); f.text(20, 576, "This week", 15)
for i, x in enumerate([x for x in S["fuel"] if x["machine"] == "T-08"]): f.rect(20, 602, 350, 50, LINE); f.text(34, 618, f"{x['date']} · {x['litres']} litres · {x['job']}", 14); f.text(34, 618, rs(x["cost"]), 14, INK, "right", 322)
notes(f, "P1", "The current job is chosen already.", "Leaving the job empty is allowed but flagged to the owner.")
f = phone("Operator", "OP7", "Report breakdown", "Report a problem", 2, now="7:40"); f.field(20, 108, "Machine", "T-05", 350, 46, select=True, size=16); f.text(20, 188, "What is wrong?", 14, GREY)
for i, s in enumerate(("Engine", "Hydraulic", "Tyre", "Belt", "Drill", "Stuck in mud")): f.btn(20 + (i % 2) * 181, 212 + (i // 2) * 60, s, "main" if i == 1 else "plain", 169, 50, 15)
f.photo(20, 402, 350, 130, "Take photo"); f.rect(20, 544, 350, 50, LINE, SOFT); f.text(34, 560, "●  Hold to record voice note", 14, GREY); f.check(20, 612, "Machine cannot work", True, 15); big(f, 648, "Send to mechanic", "badfill"); f.text(20, 716, "The mechanic and manager are told at once.", 13, MUTE, "center", 350); notes(f, "P1", "Machine cannot work blocks new bookings for it straight away.", "Demo ticket MT-21.")
f = phone("Operator", "OP8", "Hours & leave", "My pay", 3); o6 = OP["OP-6"]; f.card(20, 108, 350, 120, stroke=C, fill=CT); f.text(36, 124, "1 to 15 June", 13, GREY); f.text(36, 146, rs(o6["hours_june"] * WAGE), 30); f.text(36, 194, f"{o6['hours_june']} hours × ₹{WAGE}", 14, GREY); f.text(20, 248, "Latest work", 16)
f.rect(20, 276, 350, 60, LINE); f.text(34, 286, "15 June · Demo Farmer 1", 14); f.text(34, 308, "Seed drill, T-08", 12, MUTE); f.text(34, 297, "2.8 h", 15, INK, "right", 322); f.btn(20, 350, "See all hours", "plain", 350, 44, 15); f.text(20, 424, "Ask for leave", 16); f.field(20, 452, "From", "25 June", 169, 44, select=True); f.field(201, 452, "To", "27 June", 169, 44, select=True); f.field(20, 528, "Reason", "Sowing my own field", 350, 44); big(f, 612, "Send request"); f.text(20, 680, "Your manager will confirm.", 13, MUTE, "center", 350); notes(f, "P0 leave  ·  P1 pay", "Approved leave removes the operator from the schedule for those days.", "₹120 an hour is a sample rate.")

# =================================================================== farmer
C, CT = PORTAL["Farmer"]
section("9 · Farmer Phone (Hindi)", "Planned for P2. Until then, farmers call, get messages, and approve work on the operator's phone.", 11750, C)
f = phone("Farmer", "F1", "Sign in", "धरती एग्री रेंटल्स"); f.text(20, 140, "मोबाइल नंबर से साइन इन करें", 20); f.field(20, 190, "मोबाइल नंबर", "90000 00101", 350, 54, size=18); big(f, 280, "कोड भेजें"); f.text(20, 360, "SMS में आया कोड लिखें", 15, GREY)
for i, d in enumerate("4 2 7 1".split()): f.rect(45 + i * 78, 390, 64, 64, C); f.text(45 + i * 78, 405, d, 26, INK, "center", 64)
big(f, 480, "आगे बढ़ें"); f.text(20, 552, "कोड नहीं आया? 0:28 में दोबारा भेजें", 13, MUTE, "center", 350); f.btn(20, 640, "कॉल करें: 90000 00100", "plain", 350, 52, 16); notes(f, "P2", "In English: sign in with your mobile number, then type the code from the SMS.", "No password to remember.")
f = phone("Farmer", "F2", "Home", "नमस्ते, डेमो किसान 1 जी", 0); f.card(20, 108, 350, 150, stroke="#e03131", fill="#fff5f5"); f.text(36, 122, "बाकी रकम", 14, GREY); f.text(36, 142, rs(1700), 30, "#e03131"); f.text(36, 184, "30 जून तक", 13, GREY); f.btn(36, 206, "बिल देखें", "main", 318, 42, 15)
f.text(20, 276, "मशीन बुक करें", 17)
for i, (n, r) in enumerate((("रोटावेटर", "₹1,000 / घंटा"), ("सीड ड्रिल", "₹900 / एकड़"), ("हार्वेस्टर", "₹2,000 / एकड़"), ("छोटे औज़ार", "₹300 / दिन"))): x, y = 20 + (i % 2) * 181, 306 + (i // 2) * 122; f.card(x, y, 169, 112); f.photo(x + 10, y + 10, 149, 44, "Photo"); f.text(x + 12, y + 60, n, 15); f.text(x + 12, y + 84, r, 13, C)
f.text(20, 566, "पिछला काम", 17); f.card(20, 594, 350, 76); f.text(36, 606, "सीड ड्रिल · 3.00 एकड़", 15); f.text(36, 632, "15 जून", 13, MUTE); f.badge(290, 620, "पूरा", "green"); f.btn(20, 690, "मदद चाहिए? कॉल करें", "plain", 350, 52, 16); notes(f, "P2", "In English: ₹1,700 due by 30 June, book a machine, last job.", "Shown after BK-42 was billed.")
f = phone("Farmer", "F3", "Book a machine", "सीड ड्रिल बुक करें", 1, True); f.text(20, 108, "कौन सा खेत?", 15, GREY); f.rect(20, 132, 350, 58, C, CT, strokeWidth=2); f.text(36, 142, "खेत 1 · सोयाबीन", 15); f.text(36, 165, "4.8 बीघा = 3.00 एकड़", 13, GREY); f.rect(20, 200, 350, 58, LINE); f.text(36, 210, "खेत 13 · गेहूं", 15); f.text(36, 233, "3.2 बीघा = 2.00 एकड़", 13, GREY); f.text(20, 274, "+ नया खेत जोड़ें", 14, C)
f.text(20, 308, "कब चाहिए?", 15, GREY)
for i, d in enumerate(("18 जून", "19 जून", "20 जून", "और")): f.btn(20 + i * 89, 332, d, "main" if i == 0 else "plain", 82, 48, 14)
f.card(20, 400, 350, 130); f.kv(36, 418, [("दर", "₹900 / एकड़"), ("अनुमान", rs(2700)), ("आपसे पहले", f"{len(QUEUE)} किसान")], 318, 34); f.alert(20, 546, 350, "यह अनुरोध है। तारीख पक्की होने पर संदेश मिलेगा।", "amber", 60); big(f, 624, "अनुरोध भेजें"); notes(f, "P2", "In English: which field, which day, estimated cost, 4 farmers ahead of you.", "This sends a request. Staff confirm the date.")
f = phone("Farmer", "F4", "Queue position", "मेरी बुकिंग", 1); f.text(20, 108, "डेमो किसान 8 · BK-49", 14, GREY); f.card(20, 134, 350, 190, stroke=C, fill=CT); f.text(20, 152, "आपका नंबर", 16, GREY, "center", 350); f.text(20, 180, "1", 60, C, "center", 350); f.text(20, 278, "सीड ड्रिल · 5.00 एकड़ · 16 जून चाहिए", 14, INK, "center", 350)
f.text(20, 344, "पूरी सूची", 17)
for i, b in enumerate(QUEUE): y = 374 + i * 58; f.rect(20, y, 350, 50, C if i == 0 else LINE, CT if i == 0 else "#ffffff"); f.text(34, y + 8, f"{i + 1}.  " + ("आप" if i == 0 else f"किसान, {vil(b)}"), 14); f.text(34, y + 28, f"      {b['received_at']}", 12, MUTE)
f.para(20, 616, "जिसने पहले बुलाया, उसकी बारी पहले। बारिश से तारीख बदले तो भी नंबर वही रहता है।", 350, 14); big(f, 690, "बुकिंग रद्द करें", "bad"); notes(f, "P2", "In English: your place is 1. Whoever asked first goes first. Rain does not change your place.", "Other farmers appear by village only, to protect their privacy. Shown for Demo Farmer 8.")
f = phone("Farmer", "F5", "Approve work", "काम की मंज़ूरी", 1, True); f.text(20, 108, "डेमो किसान 2 · J-57", 14, GREY); f.photo(20, 132, 350, 150, "Finished field"); f.card(20, 296, 350, 240); f.kv(36, 312, [("मीटर शुरू", "1,842.0"), ("मीटर अंत", "1,846.0"), ("कुल घंटे", "4.0"), ("फंसा रहा", "- 1.0"), ("बिल के घंटे", "3.0")], 318, 32); f.line([(36, 476), (354, 476)]); f.text(36, 490, "कुल", 20); f.text(36, 490, rs(3000), 20, C, "right", 318)
f.text(20, 550, "ट्रैक्टर कीचड़ में फंसा: 1 घंटा नहीं जुड़ेगा", 13, "#2b8a3e"); f.btn(20, 580, "हाँ, सही है", "ok", 350, 60, 20); f.btn(20, 652, "नहीं, बात करनी है", "bad", 350, 52, 17); f.text(20, 722, "मंज़ूरी के बाद ही बिल बनेगा", 13, MUTE, "center", 350); notes(f, "P2", "In English: 4 hours on the meter, 1 hour stuck is not charged, so you pay for 3 hours.", "P0 uses the operator's phone for this step. Shown for Demo Farmer 2.")
f = phone("Farmer", "F6", "Bill", "बिल INV-71", 2, True); f.card(20, 108, 350, 330); f.text(36, 124, "सीड ड्रिल, 15 जून", 17); f.badge(278, 124, "कुछ बाकी", "amber"); f.kv(36, 166, [("काम", "3.00 एकड़"), ("दर", "₹900 / एकड़"), ("GST", "नहीं लगता"), ("कुल", rs(2700)), ("जमा, UPI 15 जून", rs(1000))], 318, 34); f.line([(36, 342), (354, 342)]); f.text(36, 358, "बाकी", 24); f.text(36, 358, rs(1700), 24, "#e03131", "right", 318); f.text(36, 402, "मंज़ूरी: 15 जून, 09:12", 13, MUTE)
f.photo(20, 454, 350, 110, "Photo of work"); f.btn(20, 580, "UPI से भुगतान करें", "main", 350, 52, 17); f.btn(20, 644, "बिल भेजें", "plain", 169, 46, 15); f.btn(201, 644, "गलती बताएं", "plain", 169, 46, 15); f.text(20, 710, "नकद दें तो रसीद ज़रूर लें", 13, MUTE, "center", 350); notes(f, "P2", "In English: total ₹2,700, paid ₹1,000, balance ₹1,700. No GST.", "The pay button opens the farmer's UPI app. Staff still record the payment, because there is no gateway.")
f = phone("Farmer", "F7", "Dues & payments", "मेरा खाता", 2); f.text(20, 108, "डेमो किसान 2", 14, GREY); f.card(20, 134, 350, 110, stroke="#e03131", fill="#fff5f5"); f.text(36, 148, "कुल बाकी", 14, GREY); f.text(36, 170, rs(owes(2)), 30, "#e03131"); f.text(36, 214, "वादा: 20 जून", 13, GREY)
f.text(20, 264, "बिल", 17); f.card(20, 292, 350, 96); i = IN[66]; f.text(36, 304, "हार्वेस्टर · 7.5 एकड़", 15); f.text(36, 328, f"25 मार्च · INV-66", 13, MUTE); f.text(36, 354, f"कुल {rs(i['total'])}   जमा {rs(i['paid'])}", 14)
f.card(20, 400, 350, 80); f.text(36, 412, "रोटावेटर · 3 घंटे", 15); f.text(36, 438, "15 जून · मंज़ूरी के बाद बिल बनेगा", 13, "#e67700"); f.text(20, 500, "मंडी में फसल बिकने पर देंगे?", 16); f.field(20, 528, "कब तक देंगे", "20 जून", 350, 46, select=True, size=15); big(f, 616, "तारीख बताएं"); f.text(20, 688, "पूरा भुगतान होने पर याद दिलाना बंद हो जाएगा", 13, MUTE, "center", 350); notes(f, "P2", "In English: ₹10,000 due. Tell us when you will pay after selling at the mandi.", "Reminders stop once the bill is paid. Shown for Demo Farmer 2.")
f = phone("Farmer", "F8", "Tools on hire", "मेरे औज़ार", 3); f.text(20, 108, "डेमो किसान 12", 14, GREY); f.card(20, 134, 350, 220, stroke="#e67700", fill="#fff9db"); f.text(36, 148, "बैटरी स्प्रेयर BS-05", 17); f.badge(36, 178, "आज लौटाना है", "amber"); f.kv(36, 216, [("लिया", "13 जून"), ("लौटाना", "15 जून"), ("किराया", "₹300 / दिन"), ("जमा राशि", rs(1000))], 318, 32)
f.card(20, 372, 350, 190, "लौटाते समय"); f.para(36, 408, "• साफ करके, चार्जर के साथ लाएं\n• देर होने पर हर दिन का किराया लगेगा\n• टूट-फूट का खर्च जमा राशि से कटेगा\n• बाकी जमा राशि तुरंत वापस मिलेगी", 318, 14); big(f, 584, "2 दिन और चाहिए"); f.btn(20, 650, "कॉल करें", "plain", 350, 50, 16); notes(f, "P2", "In English: sprayer due back today, ₹1,000 deposit held. Late days are charged, damage comes from the deposit, the rest is returned.", "Asking for more days sends a request to the manager.")

# =================================================================== seed data
section("10 · Seed Data", "The demo records behind every screen. Source: docs/wireframes/seed-data.json", 13120)
f = place("S1 · Seed · Farmers and bookings", 1600, 800); f.text(30, 24, "Farmers and fields", 20)
f.table(30, 60, [("ID", 40), ("Farmer", 160), ("Phone", 110), ("Village", 110), ("District", 75), ("Fields (as told = acres)", 255)], [[str(a["id"]), a["name"], a["phone"], a["village"], a["district"], ", ".join(f"{num(x['input_area'])} {x['unit']} = {x['area_acres']:.2f}" for x in S["fields"] if x["farmer_id"] == a["id"])] for a in S["farmers"]], 38)
f.text(800, 24, "Bookings", 20); f.table(800, 60, [("ID", 60), ("Farmer", 150), ("Work", 95), ("Received", 110), ("Date", 65), ("Machines", 160), ("Status", 130)], [[f"BK-{b['id']}", who(b), SV[b["service"]], b["received_at"], b["date"], res(b).replace(" + ", ", ") or "-", ("b", b["status"])] for b in S["bookings"]], 38)
f.text(30, 580, "Jobs", 20); f.table(30, 612, [("ID", 60), ("Booking", 80), ("Start", 90), ("End", 90), ("Idle", 60), ("Acres", 70), ("Status", 160)], [[f"J-{j['id']}", f"BK-{j['booking_id']}", f"{j['meter_start']:,.1f}", f"{j['meter_end']:,.1f}" if "meter_end" in j else "-", str(j.get("idle_hours", "-")), str(j.get("actual_acres", "-")), ("b", j["status"])] for j in S["jobs"]], 30)
notes(f, "Seed", "12 farmers, 13 fields, 12 bookings and 5 jobs. Rows match the screens above.")
f = place("S2 · Seed · Machines, bills and tools", 1600, 800); f.text(30, 24, "Machines", 20)
f.table(30, 60, [("ID", 45), ("Code", 70), ("Type", 110), ("Meter", 85), ("Service", 80), ("Status", 120)], [[str(m["resource_id"]), m["code"], m["kind"].capitalize(), ("r", f"{m['meter']:,.1f}"), ("r", f"{m['next_service']:,}"), ("b", m["status"])] for m in S["machines"]], 34)
f.text(30, 516, "Operators", 20); f.table(30, 548, [("ID", 45), ("Code", 70), ("Name", 150), ("Status", 100), ("Hours in June", 145)], [[str(o["resource_id"]), o["code"], o["name"], ("b", o["status"]), ("r", str(o["hours_june"]))] for o in S["operators"][:7]], 28); f.text(30, 776, "First 7 of 10. Seed drills SD-1 to SD-5 use IDs 11 to 15.", 12, MUTE)
f.text(590, 24, "Bills", 20); f.table(590, 60, [("Bill", 75), ("Farmer", 160), ("Date", 75), ("Work", 110), ("Total", 90), ("Paid", 90), ("Owes", 90), ("Status", 90)], [[f"INV-{i['id']}", FA[i["farmer_id"]]["name"], i["date"], SV[i["service"]], ("r", rs(i["total"])), ("r", rs(i["paid"])), ("r", rs(i["due"])), ("b", i["status"])] for i in S["invoices"]], 34); f.text(590, 376, f"Owed in total: {rs(DUE)}", 14)
f.text(590, 420, "Tools on hire", 20); f.table(590, 452, [("Tool", 75), ("Farmer", 160), ("Out", 75), ("Due", 75), ("Returned", 85), ("Late", 75), ("Status", 105)], [[l["tool"], FA[l["farmer_id"]]["name"], l["out"], l["due"], l["returned"] or "-", str(l["late_days"]), ("b", l["status"])] for l in S["tool_loans"]], 34)
f.text(590, 680, "Diesel fills", 20); f.para(590, 710, "   ·   ".join(f"{x['date']} {x['machine']} {x['litres']} L" + (f" {x['job']}" if x["job"] else " (no job)") for x in S["fuel"]), 960, 13); f.text(590, 750, "Also in the file: rates, districts, requests, spare parts, tickets, loans, subsidy and season totals.", 12, MUTE)
notes(f, "Seed", "The .json file can seed the real database later. IDs 8, 14 and 23 match the resource IDs in the API contract example.")

out_file = HERE / "dharti-wireframes.excalidraw"
out_file.write_text(json.dumps({"type": "excalidraw", "version": 2, "source": "https://excalidraw.com", "elements": B.els, "appState": {"viewBackgroundColor": "#f8f9fa", "gridSize": None}, "files": {}}, ensure_ascii=False), encoding="utf8")
print(len(B.frames), "frames,", len(B.els), "elements,", len(B.warn), "layout warnings"); print("\n".join(B.warn))
