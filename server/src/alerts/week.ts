import { z } from "zod";
import type { centres } from "./calendar.js";

export type Sky = "clear" | "partly" | "cloudy" | "fog" | "rain" | "storm";
/** World Meteorological Organization codes, listed at https://open-meteo.com/en/docs */
function skyOf(code: number): Sky {
  if (code >= 95) return "storm";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  if (code === 45 || code === 48) return "fog";
  return code <= 1 ? "clear" : code === 2 ? "partly" : "cloudy";
}

const DAYS = 7;
const daily = <T extends z.ZodType>(value: T) => z.array(value).length(DAYS);
const temp = z.number().min(-90).max(65).transform(Math.round);
const answer = z.object({
  current: z.object({ temperature_2m: temp, weather_code: z.int(), is_day: z.int() }),
  daily: z.object({
    time: daily(z.iso.date()), weather_code: daily(z.int()), temperature_2m_max: daily(temp), temperature_2m_min: daily(temp),
    precipitation_probability_max: daily(z.number().min(0).max(100)),
  }),
});

/** A light shower somewhere in the day is not a rainy day. */
const SMALL_CHANCE = 30;

/** Open-Meteo is free without a key for up to 10,000 calls a day, for non-commercial use. It only gets the position of the city. */
async function load({ name, lat, lon }: (typeof centres)[number]) {
  const params = new URLSearchParams({
    latitude: String(lat), longitude: String(lon), timezone: "Asia/Kolkata", forecast_days: String(DAYS),
    current: "temperature_2m,weather_code,is_day", daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal: AbortSignal.timeout(3500), redirect: "error" });
  if (!res.ok) throw new Error("Weather unavailable");
  const { current, daily: d } = answer.parse(await res.json());
  return {
    city: name,
    now: { temp: current.temperature_2m, sky: skyOf(current.weather_code), night: current.is_day === 0 },
    days: d.time.map((date, i) => {
      const [sky, rain] = [skyOf(d.weather_code[i]!), d.precipitation_probability_max[i]!];
      return { date, high: d.temperature_2m_max[i]!, low: d.temperature_2m_min[i]!, rain, sky: (sky === "rain" || sky === "storm") && rain < SMALL_CHANCE ? ("cloudy" as const) : sky };
    }),
  };
}

const MINUTE = 60_000;
type Kept = { until: number; week: Promise<Awaited<ReturnType<typeof load>> | null> };
const kept = new Map<string, Kept>();
/** The weather now and for 7 days. Kept for 15 minutes, and null when the service does not answer. */
export function week(place: (typeof centres)[number]) {
  const hit = kept.get(place.name);
  if (hit && hit.until > Date.now()) return hit.week;
  const entry: Kept = {
    until: Date.now() + 15 * MINUTE,
    week: load(place).catch(() => {
      entry.until = Date.now() + 2 * MINUTE;
      return null;
    }),
  };
  kept.set(place.name, entry);
  return entry.week;
}
