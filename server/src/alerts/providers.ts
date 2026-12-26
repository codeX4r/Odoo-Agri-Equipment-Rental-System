import { z } from "zod";
import { env } from "../env.js";
import type { centres } from "./calendar.js";

const minute = 60_000;
// Only configured centres and fixed explanation categories can become cache keys.
function cached<T>(perMinute: number, ttl: number) {
  const entries = new Map<string, { until: number; value: Promise<T | null> }>();
  let calls: number[] = [];
  return (key: string, load: () => Promise<T>) => {
    const now = Date.now();
    const hit = entries.get(key);
    if (hit && hit.until > now) return hit.value;
    calls = calls.filter(time => time > now - minute);
    if (calls.length >= perMinute) return Promise.resolve(null);
    calls.push(now);
    const entry = { until: now + ttl, value: load().catch(() => {
      entry.until = now + 5 * minute;
      return null;
    }) };
    entries.set(key, entry);
    return entry.value;
  };
}

const forecastSchema = z.object({
  city: z.object({ country: z.literal("IN") }),
  list: z.array(z.object({
    dt: z.int().positive(), pop: z.number().min(0).max(1),
    main: z.object({ temp: z.number().min(-90).max(65) }),
  })).min(1),
});
type Centre = typeof centres[number];
const weatherCache = cached<{ fetched: string; slots: { time: string; temp: number; pop: number }[] }>(3, 30 * minute);

export async function forecast(place: Centre) {
  const appid = env.OPENWEATHER_API_KEY;
  if (!appid) return null;
  const data = await weatherCache(place.name, async () => {
    const params = new URLSearchParams({ lat: String(place.lat), lon: String(place.lon), units: "metric", cnt: "9", appid });
    const res = await fetch("https://api.openweathermap.org/data/2.5/forecast?" + params, {
      signal: AbortSignal.timeout(3500), redirect: "error",
    });
    if (!res.ok) throw new Error("Forecast unavailable");
    const { list } = forecastSchema.parse(await res.json());
    const slots = list.map(({ dt, pop, main }) => ({
      time: new Date(dt * 1000).toISOString(), temp: Math.round(main.temp), pop: Math.round(pop * 100),
    }));
    return { fetched: new Date().toISOString(), slots };
  });
  if (!data) return null;
  const now = Date.now();
  const slots = data.slots.filter(s => Date.parse(s.time) > now && Date.parse(s.time) <= now + 24 * 60 * minute);
  if (!slots.length) return null;
  const peak = slots.reduce((a, b) => b.pop > a.pop ? b : a);
  return { fetched: data.fetched, ...peak };
}

const explainCache = cached<string>(2, 12 * 60 * minute);
export async function explain(wet: boolean, lang: "hi" | "en") {
  // Only exact, reviewed sentences can reach the page. Never send raw field data.
  const choices = lang === "hi"
    ? wet ? ["बारिश की संभावना है। काम तय करने से पहले खेत की मिट्टी जाँचें।", "मशीन बुलाने से पहले देखें कि बारिश से रास्ता गीला तो नहीं है।"]
          : ["मौसम बदल सकता है। बुवाई या कटाई से पहले खेत की स्थिति जाँचें।", "मौसम का अनुमान पूरे इलाके के लिए है। खेत पर फिर से जाँचें।"]
    : wet ? ["Rain is possible. Check the soil before arranging field work.", "Check whether rain has made the approach muddy before calling a machine."]
          : ["Weather can change. Check the field before sowing or harvesting.", "The forecast covers the area. Check conditions at the field too."];
  const key = env.GEMINI_API_KEY;
  const model = env.GEMINI_MODEL ?? "gemini-3.1-flash-lite";
  if (!key || !/^gemini-[a-z0-9.-]+$/.test(model)) return choices[0]!;
  const result = await explainCache(lang + wet, async () => {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(3000),
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text:
        "Explain a regional forecast for seasonal machinery planning. Peak precipitation probability is " +
        (wet ? "at least 50%" : "below 50%") + ". Return the clearest one of these lines verbatim, no extras.\n" + choices.join("\n"),
      }] }] }),
    });
    if (!res.ok) throw new Error("Explanation unavailable");
    const line = (await res.json()).candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!choices.includes(line)) throw new Error("Unapproved text");
    return line;
  });
  return result ?? choices[0]!;
}

