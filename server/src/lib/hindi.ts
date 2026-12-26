import type { NoticeKind } from "../generated/prisma/client.js";
import type { invoiceView } from "./invoices.js";
import type { bookingView } from "./work.js";

/** The Hindi messages farmers get. The office sees the same words before they are sent. */
type Booking = ReturnType<typeof bookingView>;
type Invoice = ReturnType<typeof invoiceView>;

const words: Record<string, string> = {
  tractor: "ट्रैक्टर", rotavator: "रोटावेटर", seed_drill: "सीड ड्रिल", harvester: "हार्वेस्टर", straw_reaper: "स्ट्रॉ रीपर",
  battery_sprayer: "बैटरी स्प्रेयर", water_pump: "पानी का पंप", acre: "एकड़", hour: "घंटा", week: "हफ़्ता", month: "महीना", weeks: "हफ़्ते", months: "महीने",
};
const say = (word: string) => words[word] ?? word;
const rupees = (amount: string) => `₹${Number(amount).toLocaleString("en-IN", { minimumFractionDigits: Number(amount) % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
const day = (time: string) => new Date(time).toLocaleDateString("hi-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
/** "सुबह 6 बजे", or "सुबह 6:30 बजे" */
function clock(time: string) {
  const [hour, minute] = new Date(time).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" }).split(":").map(Number) as [number, number];
  const part = hour < 12 ? "सुबह" : hour < 16 ? "दोपहर" : hour < 20 ? "शाम" : "रात";
  return `${part} ${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, "0")}` : ""} बजे`;
}

function booking(b: Booking, place: number | null) {
  const work = say(b.service);
  if (b.start_at && b.status !== "queued") {
    const operator = b.resources.find((r) => r.kind === "operator")?.name;
    if (b.units && b.end_at) return `${work} की बुकिंग ${day(b.start_at)} से ${day(b.end_at)} तक पक्की है। ${b.units} ${say(b.units === 1 ? b.basis : `${b.basis}s`)} × ${rupees(b.rate!)} = ${rupees(String(b.units * Number(b.rate)))}।${operator ? ` ऑपरेटर: ${operator}।` : ""}`;
    return `${work} की बुकिंग ${day(b.start_at)} को ${clock(b.start_at)} के लिए पक्की है। दर ${rupees(b.rate!)} प्रति ${say(b.basis)} है।${operator ? ` ऑपरेटर: ${operator}।` : ""}`;
  }
  const waiting = `${work} के लिए कतार में आपका नंबर ${place} है।`;
  return b.wait_reason ? `आपकी बुकिंग आगे बढ़ानी पड़ी है। ${waiting} नई तारीख़ जल्द बताएँगे।` : waiting;
}

function bill(i: Invoice) {
  const jobs = i.lines.map((l) => `${say(l.service)}: ${Number(l.quantity)} ${say(l.basis)} × ${rupees(l.rate)} = ${rupees(l.amount)}`);
  const tools = i.tools.map((t) => {
    const parts = [`किराया ${rupees(t.hire)}`, t.late_days && `${t.late_days} दिन देर ${rupees(t.late_charge)}`, Number(t.extra_damage) && `जमा से ज़्यादा नुक़सान ${rupees(t.extra_damage)}`];
    return `${say(t.kind)} ${t.code}: ${parts.filter(Boolean).join(" + ")} = ${rupees(t.amount)}`;
  });
  const rest = i.status === "paid" ? "पूरा भुगतान मिल गया। धन्यवाद!" : `मिले ${rupees(i.paid)}, बाकी ${rupees(i.balance)}।`;
  return [`बिल INV-${i.id}`, ...(i.old_due ? ["पुराने खाते का बकाया"] : [...jobs, ...tools]), `कुल ${rupees(i.total)}। ${rest}`].join("\n");
}

export function noticeText(kind: NoticeKind, about: { farmer: string; booking: Booking | null; place: number | null; invoice: Invoice | null; wasAt: string | null }) {
  const { booking: b, invoice: i, wasAt } = about;
  const text =
    kind === "BILL" ? bill(i!)
    : kind === "REMINDER" ? `बिल INV-${i!.id} में ${rupees(i!.balance)} बाकी हैं। कृपया जल्द भुगतान करें।`
    : kind === "CANCELLED" ? `${wasAt ? `${day(wasAt)} की ` : ""}${say(b!.service)} की बुकिंग रद्द कर दी गई है। दोबारा चाहिए तो हमें फ़ोन करें।`
    // The booking is back in the queue, so the message names the time that no longer holds.
    : kind === "RAIN" ? `${wasAt ? `${day(wasAt)} की ` : ""}${say(b!.service)} की बुकिंग आगे बढ़ानी पड़ी है। आपका नंबर वही रहेगा। नई तारीख़ जल्द बताएँगे।`
    : kind === "BREAKDOWN" ? `मशीन ख़राब होने से ${wasAt ? `${day(wasAt)} को ` : ""}${say(b!.service)} नहीं आ पाएगा। आपका नंबर वही रहेगा। नया समय जल्द बताएँगे।`
    : booking(b!, about.place);
  return [`नमस्ते ${about.farmer} जी,`, text, "- धरती एग्री रेंटल्स"].join("\n");
}
