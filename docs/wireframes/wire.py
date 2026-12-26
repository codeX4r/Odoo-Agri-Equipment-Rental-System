"""Small drawing helpers that emit Excalidraw elements. Screens live in build_wireframes.py."""
import random
from PIL import ImageFont

INK, GREY, MUTE, HINT, LINE, SOFT = "#1e1e1e", "#495057", "#868e96", "#adb5bd", "#dee2e6", "#f1f3f5"
TONES = {  # stroke, fill
    "green": ("#2b8a3e", "#d3f9d8"), "amber": ("#e67700", "#fff3bf"), "red": ("#e03131", "#ffe3e3"),
    "blue": ("#1971c2", "#d0ebff"), "grey": ("#495057", "#f1f3f5"), "violet": ("#6741d9", "#e5dbff"),
}
STATUS = {
    "green": "Completed Paid Approved Available Free Returned Active Invoiced OK Converted Sent|Paid for June",
    "amber": "Queued Partial Callback Booked Low Planned|Awaiting approval|Due today|Waiting for part|Service due|Due soon|Due in 5 days|Due in 10 days|In repair|Not sent",
    "red": "Unpaid Overdue Breakdown Out-of-stock Declined Conflict|On leave|No job",
    "blue": "New Scheduled Running Working Out|In progress|On job|Requested",
}
TONE_OF = {}
for tone, s in STATUS.items():
    head, *rest = s.split("|")
    for w in head.split() + rest:
        TONE_OF[w.replace("-", " ") if w.startswith("Out-") else w] = tone

_fonts = {}
def width(s, size):
    if size not in _fonts:
        _fonts[size] = (ImageFont.truetype("arial.ttf", size), ImageFont.truetype("Nirmala.ttc", size))
    latin, hindi = _fonts[size]
    return max((hindi if any("\u0900" <= c <= "\u097f" for c in l) else latin).getlength(l) for l in s.split("\n"))

def wrap(s, size, w):
    out = []
    for para in s.split("\n"):
        line = ""
        for word in para.split(" "):
            t = f"{line} {word}".strip()
            if line and width(t, size) > w:
                out.append(line); line = word
            else:
                line = t
        out.append(line)
    return "\n".join(out)

class Board:
    def __init__(self):
        self.els, self.rng, self.warn, self.n, self.frames = [], random.Random(7), [], 0, []

    def add(self, type_, x, y, w, h, stroke=INK, fill="transparent", frame=None, **kw):
        self.n += 1
        e = dict(id=f"el{self.n:05d}", type=type_, x=round(x, 1), y=round(y, 1), width=round(w, 1), height=round(h, 1), angle=0,
                 strokeColor=stroke, backgroundColor=fill, fillStyle="solid", strokeWidth=1, strokeStyle="solid", roughness=0,
                 opacity=100, groupIds=[], frameId=frame, roundness=None, seed=self.rng.randrange(1, 2**31), version=1,
                 versionNonce=self.rng.randrange(1, 2**31), isDeleted=False, boundElements=[], updated=1, link=None, locked=False)
        e.update(kw); self.els.append(e)
        return e

class Frame:
    """Coordinates are relative to the frame's top-left corner."""
    def __init__(self, board, name, x, y, w=1280, h=800, color="#1971c2", tint="#e7f5ff"):
        self.b, self.name, self.x, self.y, self.w, self.h, self.c, self.tint = board, name, x, y, w, h, color, tint
        self.id = f"frame-{name.split(' ')[0]}"
        board.frames.append(self)
        self.rect(0, 0, w, h, "#ced4da", "#ffffff", r=False)

    def close(self):
        self.b.els.append({**self.b.add("frame", self.x, self.y, self.w, self.h, "#bbbbbb"), "id": self.id, "name": self.name})
        self.b.els.pop(-2)

    def _in(self, x, y, w, h, what):
        if x < -1 or y < -1 or x + w > self.w + 1 or y + h > self.h + 1:
            self.b.warn.append(f"{self.name}: outside frame: {what}")

    def rect(self, x, y, w, h, stroke=LINE, fill="#ffffff", r=True, **kw):
        self._in(x, y, w, h, "rect")
        return self.b.add("rectangle", self.x + x, self.y + y, w, h, stroke, fill, self.id, roundness={"type": 3} if r else None, **kw)

    def dot(self, x, y, d, stroke, fill):
        self.b.add("ellipse", self.x + x, self.y + y, d, d, stroke, fill, self.id, roundness={"type": 2})

    def text(self, x, y, s, size=13, color=INK, align="left", w=None, fit=None):
        """align=center/right positions inside width w. fit = most width allowed before a warning."""
        s = str(s)
        if not s: return 0
        lh = 1.5 if "\n" in s and any("\u0900" <= c <= "\u097f" for c in s) else 1.25  # Hindi vowel signs need more room
        tw, h = width(s, size), size * lh * (s.count("\n") + 1)
        room = fit or w or self.w - x
        if tw > room + 1:
            self.b.warn.append(f"{self.name}: '{s[:45]}' is {tw:.0f}px wide, room {room:.0f}")
        px = x if align == "left" else x + (w - tw) / 2 if align == "center" else x + w - tw
        self._in(px, y, tw, h, s[:40])
        self.b.add("text", self.x + px, self.y + y, tw, h, color, "transparent", self.id, text=s, originalText=s, fontSize=size,
                   fontFamily=2, textAlign=align, verticalAlign="top", containerId=None, autoResize=True, lineHeight=lh)
        return tw

    def para(self, x, y, s, w, size=13, color=GREY):
        s = wrap(s, size, w); self.text(x, y, s, size, color, fit=w)
        return y + size * 1.25 * (s.count("\n") + 1)

    def line(self, pts, color=LINE, arrow=False, sw=1, dash=False):
        x0, y0 = pts[0]; rel = [[px - x0, py - y0] for px, py in pts]
        xs, ys = [p[0] for p in rel], [p[1] for p in rel]
        self.b.add("arrow" if arrow else "line", self.x + x0, self.y + y0, max(xs) - min(xs), max(ys) - min(ys), color, "transparent", self.id,
                   points=rel, lastCommittedPoint=None, startBinding=None, endBinding=None, startArrowhead=None,
                   endArrowhead="arrow" if arrow else None, strokeWidth=sw, strokeStyle="dashed" if dash else "solid",
                   **({"elbowed": False} if arrow else {}))

    # ---- controls
    def btn(self, x, y, s, kind="plain", w=None, h=34, size=13):
        w = w or round(width(s, size) + 30)
        st, fi, tx = {"plain": (HINT, "#ffffff", "#343a40"), "main": (self.c, self.c, "#ffffff"), "ok": ("#2f9e44", "#2f9e44", "#ffffff"),
                      "bad": ("#e03131", "#ffffff", "#e03131"), "badfill": ("#e03131", "#e03131", "#ffffff")}[kind]
        self.rect(x, y, w, h, st, fi); self.text(x, y + (h - size * 1.25) / 2, s, size, tx, "center", w)
        return w

    def actions(self, *items, y=80, right=None):
        """Buttons laid out from the right edge. First item is rightmost."""
        x = right or self.w - 28
        for s, kind in items:
            x -= round(width(s, 13) + 30); self.btn(x, y, s, kind); x -= 10

    def field(self, x, y, label, value, w, h=34, select=False, hint=False, size=13):
        self.text(x, y, label, 12, GREY, fit=w); self.rect(x, y + 19, w, h, "#ced4da")
        self.text(x + 10, y + 19 + (h - size * 1.25) / 2 if h < 60 else y + 29, value, size, HINT if hint else INK, fit=w - (30 if select else 16))
        if select: self.text(x + w - 22, y + 19 + (h - 16) / 2, "▾", 13, GREY)

    def filters(self, search, *opts, x=258, y=142):
        self.rect(x, y, 240, 34, "#ced4da"); self.text(x + 10, y + 9, search, 13, HINT, fit=225); x += 250
        for o in opts:
            w = round(width(o, 13) + 42); self.rect(x, y, w, 34, "#ced4da"); self.text(x + 10, y + 9, o, 13, GREY); self.text(x + w - 21, y + 9, "▾", 13, GREY); x += w + 10

    def tabs(self, items, active=0, x=258, y=142, w=994, gap=28):
        self.line([(x, y + 28), (x + w, y + 28)])
        for i, s in enumerate(items):
            on = i == active; tw = self.text(x + 6, y + 4, s, 13, self.c if on else GREY)
            if on: self.rect(x, y + 26, tw + 12, 3, self.c, self.c, r=False)
            x += tw + gap

    def badge(self, x, y, s, tone=None, size=12):
        st, fi = TONES[tone or TONE_OF.get(s, "grey")]; w = round(width(s, size) + 18)
        self.rect(x, y, w, 22, st, fi); self.text(x, y + 3.5, s, size, st, "center", w)
        return w

    def check(self, x, y, s, on=True, size=13):
        self.rect(x, y, 16, 16, self.c if on else HINT, self.c if on else "#ffffff", r=False)
        if on: self.line([(x + 3, y + 8), (x + 7, y + 12), (x + 13, y + 4)], "#ffffff", sw=2)
        self.text(x + 24, y, s, size)

    def card(self, x, y, w, h, title=None, link=None, stroke=LINE, fill="#ffffff"):
        self.rect(x, y, w, h, stroke, fill)
        if title: self.text(x + 16, y + 8, title, 15, fit=w - 30)
        if link: self.text(x + 16, y + 10, link, 12, self.c, "right", w - 32)

    def kpis(self, items, x=258, y=142, w=994, h=88):
        cw = (w - 16 * (len(items) - 1)) / len(items)
        for i, (label, val, sub, tone) in enumerate(items):
            cx = x + i * (cw + 16); st = self.c if tone is None else TONES[tone][0]
            self.rect(cx, y, cw, h); self.rect(cx, y + 14, 4, h - 28, st, st, r=False)
            self.text(cx + 18, y + 12, label, 12, GREY, fit=cw - 24); self.text(cx + 18, y + 29, val, 24, fit=cw - 24); self.text(cx + 18, y + 64, sub, 12, MUTE, fit=cw - 24)

    def table(self, x, y, cols, rows, rh=38, hl=None):
        """cols: (title, width). Cells: text, ('b', status[, tone]) badge, ('l', text[, 'red']) link, ('r', text) right aligned."""
        W = sum(c[1] for c in cols)
        self.rect(x, y, W, rh, LINE, SOFT, r=False); cx = x
        right = {i for r in rows for i, c in enumerate(r) if isinstance(c, tuple) and c[0] == "r"}
        for i, (t, w) in enumerate(cols):
            self.text(cx + 10, y + (rh - 15) / 2, t, 12, GREY, "right" if i in right else "left", w - 20 if i in right else None, fit=w - 12); cx += w
        for j, r in enumerate(rows):
            ry, cx = y + rh * (j + 1), x
            self.rect(x, ry, W, rh, LINE, hl[1] if hl and j in hl[0] else "#ffffff", r=False)
            assert len(r) == len(cols), (self.name, r)
            for c, (t, w) in zip(r, cols):
                k, v, *o = c if isinstance(c, tuple) else ("t", c)
                if k == "b": self.badge(cx + 8, ry + (rh - 22) / 2, v, *o)
                else:
                    col = {"l": "#e03131" if o else self.c}.get(k, o[0] if o else INK)
                    self.text(cx + 10, ry + (rh - 16) / 2, v, 13, col, "right" if k == "r" else "left", w - 20 if k == "r" else None, fit=w - 12)
                cx += w
        return y + rh * (len(rows) + 1)

    def photo(self, x, y, w, h, label):
        self.rect(x, y, w, h, "#ced4da", SOFT, r=False); self.line([(x, y), (x + w, y + h)], "#ced4da"); self.line([(x + w, y), (x, y + h)], "#ced4da")
        tw = width(label, 12); self.rect(x + (w - tw) / 2 - 6, y + h / 2 - 11, tw + 12, 22, SOFT, SOFT, r=False); self.text(x, y + h / 2 - 8, label, 12, MUTE, "center", w)

    def bars(self, x, y, w, h, data, fmt=str, color=None):
        top = max(v for _, v in data); step = w / len(data); bw = min(44, step * .6)
        for i, (n, v) in enumerate(data):
            bh = v / top * (h - 40); bx = x + i * step + (step - bw) / 2; by = y + h - 20 - bh
            self.rect(bx, by, bw, bh, color or self.c, color or self.c, r=False)
            self.text(bx - 20, by - 17, fmt(v), 11, GREY, "center", bw + 40); self.text(bx - 20, y + h - 15, n, 11, MUTE, "center", bw + 40)
        self.line([(x, y + h - 20), (x + w, y + h - 20)], HINT)

    def alert(self, x, y, w, s, tone="red", h=40):
        st, fi = TONES[tone]; self.rect(x, y, w, h, st, fi); self.para(x + 14, y + 12, s, w - 28, 13, st)

    def kv(self, x, y, rows, w, gap=28):
        for k, v in rows:
            self.text(x, y, k, 13, MUTE); self.text(x, y, v, 13, INK, "right", w); y += gap
        return y

    def modal(self, w, h, title, sub, color=INK, y=None):
        self.b.add("rectangle", self.x + 230, self.y + 56, 1050, 744, "#000000", "#000000", self.id, opacity=30)
        x, y = 230 + (1050 - w) / 2, y or 56 + (744 - h) / 2
        self.rect(x, y, w, h); self.text(x + 24, y + 20, title, 20, color); self.text(x + 24, y + 48, sub, 13, MUTE, fit=w - 48)
        return x + 24, y + 78, w - 48
