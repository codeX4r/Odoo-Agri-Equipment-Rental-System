import { afterEach, expect, it, vi } from "vitest";
import { calendar, centreFor, centres, nextWindow, readiness } from "../src/alerts/calendar.js";
import { explain, forecast } from "../src/alerts/providers.js";
import { db } from "../src/db.js";
import { env } from "../src/env.js";
import { Client, signedIn, startServer } from "./helpers.js";

startServer();
const original = { ...env };
afterEach(() => {
  Object.assign(env, original);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("matches only reviewed crops and locations and rolls windows over in India", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-31T18:29:00Z"));
  expect(calendar(" गेहूँ ")?.windows[0]?.from).toBe("2026-10");
  vi.advanceTimersByTime(60000);
  expect(calendar("WHEAT")?.windows[0]).toEqual({ task: "harvest", from: "2027-04", to: "2027-06" });
  expect(nextWindow("2027-01-01", 11, 2)).toEqual({ from: "2026-11", to: "2027-02" });
  expect(nextWindow("2027-03-01", 11, 2).to).toBe("2028-02");
  expect(calendar("सोयाबीन")?.season).toBe("Kharif");
  expect(calendar("Watermelon")).toEqual({ season: "Zaid", windows: [] });
  expect(calendar("wheat + maize")).toBeNull();
  expect(centreFor({ name: "Indore", state: "Unknown" })).toBeUndefined();
});

it("prepares once per season a month ahead and skips unscheduled work", () => {
  const fields = ["Wheat", "गेहूँ", "Soybean", "Watermelon", "Unknown"];
  expect(readiness(fields, "2026-12-31")).toEqual([{ season: "Rabi", task: "sow" }]);
  expect(readiness(fields, "2027-01-01")).toEqual([{ season: "Rabi", task: "grow" }]);
  expect(readiness(fields, "2027-03-01")).toEqual([{ season: "Rabi", task: "harvest" }]);
  expect(readiness(fields, "2027-09-30")).toEqual([
    { season: "Rabi", task: "sow" }, { season: "Kharif", task: "harvest" },
  ]);
  expect(readiness(["Unknown", "Watermelon", "Soybean"], "2027-02-01")).toEqual([]);
});

it("coalesces forecasts, rejects outages, expires old slots and restricts explanation text and calls", async () => {
  vi.useFakeTimers();
  const call = vi.fn();
  vi.stubGlobal("fetch", call);
  env.OPENWEATHER_API_KEY = env.GEMINI_API_KEY = undefined;
  const city = centres[0]!;
  expect(await forecast(city)).toBeNull();
  const fallback = await explain(true, "hi");
  expect(call).not.toHaveBeenCalled();
  env.OPENWEATHER_API_KEY = env.GEMINI_API_KEY = "test";
  env.GEMINI_MODEL = undefined;
  const slot = { dt: Math.floor(Date.now()/1000) + 600, pop: 0.76, main: { temp: 24 } };
  call.mockResolvedValueOnce(Response.json({ city: { country: "IN" }, list: [slot] }));
  const [first, again] = await Promise.all([forecast(city), forecast(city)]);
  expect(first?.pop).toBe(76);
  expect(first).toEqual(again);
  expect(call).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(601000);
  expect(await forecast(city)).toBeNull();
  call.mockResolvedValueOnce(new Response(null, { status: 401 })).mockRejectedValueOnce(new Error("timeout"));
  expect(await forecast(centres[1]!)).toBeNull();
  expect(await forecast(centres[1]!)).toBeNull();
  expect(await forecast(centres[2]!)).toBeNull();
  call.mockClear();
  const approved = "Check whether rain has made the approach muddy before calling a machine.";
  const reply = (text: string) => Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
  call.mockResolvedValueOnce(reply("Harvest tomorrow!")).mockResolvedValueOnce(reply(approved));
  expect(await explain(true, "hi")).toBe(fallback);
  expect(await explain(true, "en")).toBe(approved);
  expect(await explain(false, "en")).toContain("change");
  expect(call).toHaveBeenCalledTimes(2);
  expect(call.mock.calls[1]![1].body).not.toMatch(/Indore|22\.72|75\.86/);
});

it("uses session ownership, allows office access, and never submits on read", async () => {
  env.OPENWEATHER_API_KEY = undefined;
  const path = "/api/v1/alerts";
  const a = await signedIn("FARMER", "a@test.example");
  const b = await signedIn("FARMER", "b@test.example");
  const m = await signedIn("MANAGER", "m@test.example");
  const op = await signedIn("OPERATOR", "o@test.example");
  const d = await db.district.create({ data: { name: "Indore", state: "Madhya Pradesh", acresPerBigha: 0.625 } });
  for (const user of [a, b]) {
    await db.farmer.create({ data: {
      userId: user.id, name: "Test", village: "V" + user.id, phone: String(9000000000 + user.id), districtId: d.id,
      fields: { create: { crop: user === a ? "Wheat" : "Unknown", unit: "ACRE", inputArea: 1, areaAcres: 1, acresPerUnit: 1 } },
    } });
  }
  expect((await new Client().call("GET", path)).status).toBe(401);
  expect((await op.call("GET", path)).status).toBe(403);
  expect((await a.call("GET", path + "?farmer_id=" + b.id)).status).toBe(422);
  const mine = await a.call("GET", path);
  expect(mine.body.items).toMatchObject([{ crop: "Wheat", open: 0, scheduled: 0, past: 0 }]);
  expect(mine.body.services).toEqual([]);
  await db.equipment.create({ data: { code: "SD1", resource: { create: { kind: "SEED_DRILL" } } } });
  await db.equipment.create({ data: { code: "H1", inUse: false, resource: { create: { kind: "HARVESTER" } } } });
  await db.tool.create({ data: { code: "P1", kind: "WATER_PUMP", inRepair: true } });
  expect((await a.call("GET", path)).body.services).toEqual([]);
  await db.equipment.create({ data: { code: "T1", resource: { create: { kind: "TRACTOR" } } } });
  await db.tool.update({ where: { code: "P1" }, data: { inRepair: false } });
  expect((await a.call("GET", path)).body.services).toEqual(["seed_drill", "water_pump"]);
  expect((await b.call("GET", path)).body.items).toMatchObject([{ crop: "Unknown", calendar: null }]);
  expect((await m.call("GET", path)).body.items).toHaveLength(2);
  const summary = path + "/readiness";
  expect((await a.call("GET", summary)).status).toBe(403);
  expect((await op.call("GET", summary)).status).toBe(403);
  const result = await m.call("GET", summary);
  expect(result.status).toBe(200);
  expect(result.body).toEqual({ items: readiness(["Wheat"]) });
  expect(await db.request.count()).toBe(0);
  expect(await db.booking.count()).toBe(0);
});

it("shows the weather now and for 7 days, and a farmer only their own city", async () => {
  const farmer = await signedIn("FARMER", "wf@test.example");
  const operator = await signedIn("OPERATOR", "wo@test.example");
  const path = "/api/v1/alerts/weather";
  const days = [0, 1, 2, 3, 4, 5, 6];
  const reply = {
    current: { temperature_2m: 20.4, weather_code: 0, is_day: 0 },
    daily: {
      time: days.map((d) => `2027-07-0${d + 1}`), weather_code: [51, 63, 95, 3, 2, 45, 0], precipitation_probability_max: [10, 60, 80, 0, 0, 0, 0],
      temperature_2m_max: days.map((d) => 28.6 + d), temperature_2m_min: days.map(() => 16.2),
    },
  };
  const real = fetch;
  const asked: string[] = [];
  let works = true;
  vi.stubGlobal("fetch", async (url: string | URL, init?: RequestInit) => {
    if (!String(url).startsWith("https://api.open-meteo.com/")) return real(url, init);
    asked.push(String(url));
    return works ? Response.json(reply) : new Response(null, { status: 500 });
  });
  expect((await new Client().call("GET", path)).status).toBe(401);
  const { weather } = (await operator.call("GET", path)).body;
  expect(weather).toMatchObject({ city: "Indore", now: { temp: 20, sky: "clear", night: true } });
  expect(weather.days.map((d: { sky: string }) => d.sky)).toEqual(["cloudy", "rain", "storm", "cloudy", "partly", "fog", "clear"]);
  expect(weather.days[1]).toEqual({ date: "2027-07-02", high: 30, low: 16, rain: 60, sky: "rain" });
  await operator.call("GET", path);
  expect(asked).toHaveLength(1); // kept for 15 minutes

  expect((await farmer.call("GET", path)).body).toEqual({ weather: null }); // no saved details yet
  const { id } = await db.district.create({ data: { name: "Ujjain", state: "Madhya Pradesh", acresPerBigha: 0.625 } });
  await db.farmer.create({ data: { userId: farmer.id, name: "Test", village: "V", phone: "9000009999", districtId: id } });
  works = false;
  expect((await farmer.call("GET", path)).body).toEqual({ weather: null }); // the service is down
  expect(asked[1]).toContain("latitude=23.18");
  expect(asked.join()).not.toMatch(/Test|9000009999/);
});

it("shows farmers only open schemes of the centre and their own state, with details from the government portal", async () => {
  const path = "/api/v1/me/schemes";
  const farmer = await signedIn("FARMER", "sf@test.example");
  const real = fetch;
  const asked: string[] = [];
  let works = true;
  const html = `<p>Old</p><h3>Aim</h3><p>History</p><h3>Benefits&nbsp;</h3><ul><li>&#8377;6,000 &amp; <b>more</b></li><li></li></ul><script>alert(1)</script><h2>How to apply</h2><p>At a CSC<br/>With Aadhaar</p>`;
  const record = { props: { pageProps: { ssrPageContent: { title: "A scheme ", content: html, updated_at: null, created_at: "2026-05-12T04:06:33.000+00:00" } } } };
  vi.stubGlobal("fetch", async (url: string | URL, init?: RequestInit) => {
    if (!String(url).startsWith("https://schemes.vikaspedia.in/")) return real(url, init);
    asked.push(String(url));
    return works ? new Response(`<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(record).replaceAll("<", "\\u003c")}</script></html>`) : new Response(null, { status: 503 });
  });

  expect((await new Client().call("GET", path)).status).toBe(401);
  expect((await (await signedIn("OPERATOR", "so@test.example")).call("GET", path)).status).toBe(403);
  expect((await farmer.call("GET", path)).body.error.code).toBe("PROFILE_MISSING");
  const { id } = await db.district.create({ data: { name: "Sehore", state: "Madhya Pradesh", acresPerBigha: 0.625 } });
  await db.farmer.create({ data: { userId: farmer.id, name: "Test", village: "V", phone: "9000009998", districtId: id } });

  await db.session.updateMany({ data: { expiresAt: new Date("2030-01-01") } }); // the test moves to later days
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-28T06:00:00Z"));
  type Item = { key: string; level: string; details: unknown };
  const items: Item[] = (await farmer.call("GET", path)).body.items;
  const find = (key: string) => items.find((s) => s.key === key);
  expect(find("pm_kisan")).toMatchObject({
    level: "central", site: "https://pmkisan.gov.in/",
    details: { title: "A scheme", updated_on: "2026-05-12", sections: [{ title: "Benefits", lines: ["₹6,000 & more"] }, { title: "How to apply", lines: ["At a CSC", "With Aadhaar"] }] },
  });
  expect(find("mp_kisan_kalyan")).toMatchObject({ level: "state", details: null });
  const calls = asked.length;
  await farmer.call("GET", path);
  expect(asked).toHaveLength(calls); // kept for 12 hours
  expect(asked.join()).not.toMatch(/Test|9000009998|Sehore/);

  works = false;
  vi.setSystemTime(new Date("2026-12-29T06:00:00Z"));
  expect((await farmer.call("GET", path)).body.items).toEqual(items); // the portal is down: the last answer stays

  await db.district.update({ where: { id }, data: { state: "Gujarat" } });
  expect((await farmer.call("GET", path)).body.items.some((s: Item) => s.level === "state")).toBe(false);
  vi.setSystemTime(new Date("2027-04-01T06:00:00Z"));
  expect((await farmer.call("GET", path)).body.items.map((s: Item) => s.key)).toEqual(["pm_kisan"]); // the others need a new check
});
