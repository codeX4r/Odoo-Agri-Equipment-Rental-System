// Reviewed 2026-12-27. NCERT, Contemporary India II, Agriculture (Cropping Pattern)
// https://ncert.nic.in/textbook/pdf/jess104.pdf — national seasons, not district maturity dates.
// NCERT Science, Crop Production and Management, §1.1 (general rainy season)
// https://ncert.nic.in/textbook/pdf/hesc101.pdf
import { fromDate, toDate, today } from "../lib/input.js";

// Approximate city points for the three service districts. Never farm coordinates.
export const centres = [
  { name: "Indore", hindi: "इंदौर", lat: 22.72, lon: 75.86 },
  { name: "Dewas", hindi: "देवास", lat: 22.97, lon: 76.05 },
  { name: "Ujjain", hindi: "उज्जैन", lat: 23.18, lon: 75.79 },
];

const normalize = (s: string) => s.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
export function centreFor(district: { name: string; state: string }) {
  if (!["madhya pradesh", "मध्य प्रदेश"].includes(normalize(district.state))) return;
  const name = normalize(district.name);
  return centres.find(c => c.name.toLowerCase() === name || c.hindi === name);
}

const crops = [
  { season: "Rabi", aliases: ["wheat", "gehu", "gehun", "गेहूँ", "गेहूं", "गेहू", "barley", "जौ", "chickpea", "bengal gram", "gram", "चना", "chana", "mustard", "सरसों"] },
  { season: "Kharif", aliases: ["soybean", "soyabean", "soy bean", "सोयाबीन", "सोयाबिन", "maize", "मक्का", "makka", "bajra", "बाजरा"] },
  { season: "Zaid", aliases: ["watermelon", "तरबूज", "muskmelon", "खरबूजा", "cucumber", "खीरा"] },
] as const;

export function nextWindow(date: string, first: number, last: number) {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const startYear = year + (first > last ? (month <= last ? -1 : 0) : Number(month > last));
  const stamp = (y: number, m: number) => y + "-" + String(m).padStart(2, "0");
  return { from: stamp(startYear, first), to: stamp(startYear + Number(first > last), last) };
}

export function calendar(crop: string, date = today()) {
  const key = normalize(crop);
  const season = crops.find(c => c.aliases.some(alias => normalize(alias) === key))?.season;
  if (!season) return null;
  if (season === "Zaid") return { season, windows: [] };
  const rabi = season === "Rabi";
  // The Kharif range describes the rains. Sowing depends on local monsoon onset.
  const windows = [
    { task: "sow", ...nextWindow(date, rabi ? 10 : 6, rabi ? 12 : 9) },
    { task: "harvest", ...nextWindow(date, rabi ? 4 : 9, rabi ? 6 : 10) },
  ].sort((a, b) => a.from.localeCompare(b.from));
  return { season, windows };
}

// Allow a calendar month for servicing. Harvest takes priority over the tail of the monsoon.
export function readiness(crops: Iterable<string>, date = today()) {
  const next = toDate(date.slice(0, 7) + "-01");
  next.setUTCMonth(next.getUTCMonth() + 1);
  const through = fromDate(next).slice(0, 7);
  const items = new Map<string, string>();
  for (const crop of crops) {
    const plan = calendar(crop, date);
    if (!plan || items.has(plan.season)) continue;
    const harvest = plan.windows.find(w => w.task === "harvest");
    const sow = plan.windows.find(w => w.task === "sow");
    if (!harvest || !sow) continue;
    if (harvest.from <= through) items.set(plan.season, "harvest");
    else if (sow.from <= through) items.set(plan.season, "sow");
    else if (harvest.from < sow.from) items.set(plan.season, "grow");
  }
  return Array.from(items, ([season, task]) => ({ season, task }));
}

