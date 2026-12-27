import { beforeEach, describe, expect, test } from "vitest";
import { db } from "../src/db.js";
import { Client, signedIn, startServer } from "./helpers.js";

startServer();

const F = "/api/v1/farmers";
const ME = "/api/v1/me/farmer";
let indore: number;
let dewas: number;
beforeEach(async () => {
  indore = (await db.district.create({ data: { state: "Madhya Pradesh", name: "Indore", acresPerBigha: "0.625" } })).id;
  dewas = (await db.district.create({ data: { state: "Madhya Pradesh", name: "Dewas", acresPerBigha: "0.5" } })).id;
});
const form = (extra = {}) => ({ name: "Demo Farmer", phone: "+91 90000 00101", village: "Sanwer", district_id: indore, ...extra });
const soy = { crop: "Soybean", input_area: "4.8", unit: "bigha" };

describe("office", () => {
  test("only owner and manager can use farmer records", async () => {
    for (const role of ["OPERATOR", "MECHANIC", "FARMER"] as const) {
      const c = await signedIn(role, `${role.toLowerCase()}@x.example`);
      for (const [method, path] of [["GET", F], ["POST", F], ["GET", `${F}/1`], ["PATCH", `${F}/1`], ["POST", `${F}/1/fields`], ["POST", `${F}/1/account`]] as const) {
        expect((await c.call(method, path, method === "GET" ? undefined : {})).code).toBe("NOT_ALLOWED");
      }
    }
    expect((await new Client().call("GET", F)).status).toBe(401);
  });

  test("saves a farmer once by phone and converts bigha with the district factor", async () => {
    const m = await signedIn("MANAGER", "m@x.example");
    const made = await m.call("POST", F, form());
    expect(made).toMatchObject({ status: 201, body: { phone: "9000000101", has_account: false, fields: [], total_acres: "0.00" } });
    expect((await m.call("POST", F, form({ phone: "9000000101" }))).code).toBe("ALREADY_EXISTS");
    const path = `${F}/${made.body.id}`;
    expect(await m.call("POST", `${path}/fields`, soy)).toMatchObject({
      status: 201, body: { input_area: "4.8", unit: "bigha", acres_per_unit: "0.625", area_acres: "3.00" },
    });
    expect((await m.call("POST", `${path}/fields`, { crop: "Wheat", input_area: 2.5, unit: "acre" })).body).toMatchObject({ acres_per_unit: "1", area_acres: "2.50" });
    expect((await m.call("GET", path)).body).toMatchObject({ field_count: 2, total_acres: "5.50" });
  });

  test("a new district factor or a move leaves saved fields alone until the area changes", async () => {
    const o = await signedIn("OWNER", "o@x.example");
    const { id } = (await o.call("POST", F, form())).body;
    const field = (await o.call("POST", `${F}/${id}/fields`, soy)).body;
    expect((await o.call("PATCH", `/api/v1/districts/${indore}`, { acres_per_bigha: "0.7" })).status).toBe(200);
    expect((await o.call("PATCH", `${F}/${id}`, { district_id: dewas, village: "Tonk Khurd" })).body.fields[0].area_acres).toBe("3.00");
    const path = `${F}/${id}/fields/${field.id}`;
    expect((await o.call("PATCH", path, { crop: "Wheat", input_area: "4.80" })).body).toMatchObject({ crop: "Wheat", acres_per_unit: "0.625", area_acres: "3.00" });
    expect((await o.call("PATCH", path, { input_area: "10" })).body).toMatchObject({ acres_per_unit: "0.5", area_acres: "5.00" });
  });

  test("finds farmers by name, village or phone, in pages", async () => {
    const m = await signedIn("MANAGER", "m@x.example");
    for (const n of [1, 2, 3]) await m.call("POST", F, form({ name: `Demo ${n}`, phone: `900000010${n}`, village: n === 3 ? "Palia" : "Sanwer" }));
    const names = async (q: string) => (await m.call("GET", `${F}?${q}`)).body.items.map((f: { name: string }) => f.name);
    expect(await names("search=demo%202")).toEqual(["Demo 2"]);
    expect(await names("search=PALIA")).toEqual(["Demo 3"]);
    expect(await names(`search=${encodeURIComponent("+91 90000 00101")}`)).toEqual(["Demo 1"]);
    const first = (await m.call("GET", `${F}?limit=2`)).body;
    expect(first.items).toHaveLength(2);
    expect(await names(`limit=2&cursor=${first.next_cursor}`)).toEqual(["Demo 3"]);
    expect((await m.call("GET", `${F}?limit=2&cursor=${first.next_cursor}`)).body.next_cursor).toBeNull();
    expect((await m.call("GET", `${F}?limit=101`)).status).toBe(422);
  });

  test("rejects bad input", async () => {
    const m = await signedIn("MANAGER", "m@x.example");
    for (const bad of [{ phone: "123" }, { name: "" }, { village: "a\u0000" }, { user_id: 1 }]) {
      expect((await m.call("POST", F, form(bad))).code).toBe("INVALID_INPUT");
    }
    expect((await m.call("POST", F, form({ district_id: 9999 }))).code).toBe("UNKNOWN_DISTRICT");
    const { id } = (await m.call("POST", F, form())).body;
    for (const bad of [{ input_area: "0" }, { input_area: "-1" }, { input_area: "1e3" }, { input_area: "1.234" }, { input_area: "123456" }, { unit: "hectare" }, { area_acres: "9" }]) {
      expect((await m.call("POST", `${F}/${id}/fields`, { ...soy, ...bad })).code).toBe("INVALID_INPUT");
    }
    expect((await m.call("POST", `${F}/${id}/fields`, { ...soy, input_area: "0.001" })).status).toBe(422);
    const tiny = await db.district.create({ data: { state: "Madhya Pradesh", name: "Tiny", acresPerBigha: "0.4" } });
    await m.call("PATCH", `${F}/${id}`, { district_id: tiny.id });
    expect((await m.call("POST", `${F}/${id}/fields`, { ...soy, input_area: "0.01" })).code).toBe("AREA_TOO_SMALL");
    expect((await m.call("PATCH", `${F}/${id}`, {})).status).toBe(422);
    expect((await m.call("GET", `${F}/9999`)).status).toBe(404);
  });

  test("only the owner sets bigha factors, and everyone signed in can read them", async () => {
    const o = await signedIn("OWNER", "o@x.example");
    const f = await signedIn("FARMER", "f@x.example");
    expect((await f.call("GET", "/api/v1/districts")).body.items.map((d: { name: string }) => d.name)).toEqual(["Dewas", "Indore"]);
    for (const c of [f, await signedIn("MANAGER", "m@x.example")]) {
      expect((await c.call("POST", "/api/v1/districts", { state: "Madhya Pradesh", name: "Ujjain", acres_per_bigha: "0.55" })).code).toBe("NOT_ALLOWED");
      expect((await c.call("PATCH", `/api/v1/districts/${indore}`, { acres_per_bigha: "1" })).code).toBe("NOT_ALLOWED");
    }
    expect((await o.call("POST", "/api/v1/districts", { state: "Madhya Pradesh", name: "Ujjain", acres_per_bigha: "0.55" })).status).toBe(201);
    expect((await o.call("POST", "/api/v1/districts", { state: "Madhya Pradesh", name: "Ujjain", acres_per_bigha: "0.6" })).status).toBe(409);
    // A district of India without a size: open to every sign-up, hidden from staff, and measured in acres until the owner sets it.
    const pune = await db.district.create({ data: { state: "Maharashtra", name: "Pune" } });
    const places = (await new Client().call("GET", "/api/v1/places")).body.items;
    expect(places.map((p: { state: string }) => p.state)).toEqual(["Madhya Pradesh", "Maharashtra"]);
    expect(places[1].districts).toEqual([{ id: pune.id, name: "Pune" }]);
    const names = async () => (await o.call("GET", "/api/v1/districts")).body.items.map((d: { name: string }) => d.name);
    expect(await names()).not.toContain("Pune");
    const far = await signedIn("FARMER", "far@x.example");
    expect((await far.call("POST", "/api/v1/me/farmer", { phone: "9000000777", village: "V", district_id: pune.id })).status).toBe(201);
    expect(await names()).toContain("Pune");
    expect((await far.call("POST", "/api/v1/me/farmer/fields", { crop: "Wheat", input_area: "2", unit: "bigha" })).code).toBe("BIGHA_NOT_SET");
    expect((await far.call("POST", "/api/v1/me/farmer/fields", { crop: "Wheat", input_area: "2", unit: "acre" })).status).toBe(201);
    expect((await o.call("POST", "/api/v1/districts", { state: "maharashtra", name: "pune", acres_per_bigha: "0.6" })).body).toMatchObject({ id: pune.id, name: "Pune", acres_per_bigha: "0.6" });
    expect((await o.call("PATCH", `/api/v1/districts/${indore}`, { acres_per_bigha: "0" })).status).toBe(422);
    expect((await o.call("PATCH", "/api/v1/districts/9999", { acres_per_bigha: "1" })).status).toBe(404);
  });
});

describe("farmer's own record", () => {
  const profile = () => ({ phone: "9000000150", village: "Palia", district_id: indore });

  test("adds a profile and fields, and sees them again", async () => {
    const f = await signedIn("FARMER", "f@x.example");
    expect((await f.call("GET", ME)).code).toBe("PROFILE_MISSING");
    expect((await f.call("POST", `${ME}/fields`, soy)).code).toBe("PROFILE_MISSING");
    expect(await f.call("POST", ME, profile())).toMatchObject({ status: 201, body: { name: "FARMER", has_account: true } });
    expect((await f.call("POST", ME, { ...profile(), phone: "9000000151" })).code).toBe("PROFILE_EXISTS");
    const field = (await f.call("POST", `${ME}/fields`, soy)).body;
    expect((await f.call("PATCH", `${ME}/fields/${field.id}`, { crop: "Wheat" })).body.crop).toBe("Wheat");
    expect((await f.call("PATCH", ME, { village: "Betma" })).body).toMatchObject({ village: "Betma", total_acres: "3.00" });
    expect((await f.call("PATCH", ME, { phone: "9000000159" })).code).toBe("INVALID_INPUT");
  });

  test("a farmer never reaches another farmer's record", async () => {
    const a = await signedIn("FARMER", "a@x.example");
    const b = await signedIn("FARMER", "b@x.example");
    await a.call("POST", ME, profile());
    const field = (await a.call("POST", `${ME}/fields`, soy)).body;
    expect((await b.call("POST", ME, profile())).code).toBe("PHONE_KNOWN");
    await b.call("POST", ME, { ...profile(), phone: "9000000152" });
    expect((await b.call("GET", ME)).body.fields).toEqual([]);
    expect((await b.call("PATCH", `${ME}/fields/${field.id}`, { crop: "Taken" })).status).toBe(404);
    expect((await a.call("GET", ME)).body.fields[0].crop).toBe("Soybean");
    const m = await signedIn("MANAGER", "m@x.example");
    expect((await m.call("GET", ME)).code).toBe("NOT_ALLOWED");
  });

  test("staff connect a returning farmer's account once", async () => {
    const m = await signedIn("MANAGER", "m@x.example");
    const { id } = (await m.call("POST", F, form())).body;
    await m.call("POST", `${F}/${id}/fields`, soy);
    const f = await signedIn("FARMER", "f@x.example");
    expect((await f.call("POST", ME, { ...profile(), phone: "9000000101" })).code).toBe("PHONE_KNOWN");
    for (const email of ["m@x.example", "nobody@x.example"]) {
      expect((await m.call("POST", `${F}/${id}/account`, { email })).status).toBe(404);
    }
    expect((await m.call("POST", `${F}/${id}/account`, { email: "F@x.example" })).body.has_account).toBe(true);
    expect((await f.call("GET", ME)).body).toMatchObject({ id, total_acres: "3.00" });
    await signedIn("FARMER", "g@x.example");
    expect((await m.call("POST", `${F}/${id}/account`, { email: "g@x.example" })).code).toBe("ALREADY_LINKED");
    const other = (await m.call("POST", F, form({ phone: "9000000102" }))).body.id;
    expect((await m.call("POST", `${F}/${other}/account`, { email: "f@x.example" })).code).toBe("ALREADY_LINKED");
  });

  test("the same profile sent twice at once creates one record", async () => {
    const f = await signedIn("FARMER", "f@x.example");
    const both = await Promise.all([f.call("POST", ME, profile()), f.call("POST", ME, profile())]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await db.farmer.count()).toBe(1);
  });
});

describe("researched bigha sizes", () => {
  const B = "/api/v1/bigha-sizes";
  test("converts the same bigha for every state and area", async () => {
    const f = await signedIn("FARMER", "f@x.example");
    const all = (await f.call("GET", `${B}?bigha=12`)).body.items as { square_feet: string; acres: string; source_url: string }[];
    expect(all.length).toBe(23);
    for (const s of all) {
      expect(Math.abs(Number(s.acres) - (12 * Number(s.square_feet)) / 43560)).toBeLessThan(0.0051);
      expect(s.source_url).toMatch(/^https:/);
    }
    expect((await f.call("GET", `${B}?bigha=12&state=west%20bengal`)).body.items).toEqual([
      expect.objectContaining({ acres_per_bigha: "0.330579", acres: "3.97", reliability: "common" }),
    ]);
    expect((await f.call("GET", `${B}?bigha=-1`)).status).toBe(422);
    expect((await new Client().call("GET", B)).status).toBe(401);
  });

  test("the owner makes a district from a researched size or a local factor, and fields use it", async () => {
    const o = await signedIn("OWNER", "o@x.example");
    const up = (await o.call("GET", `${B}?state=Uttar%20Pradesh`)).body.items.find((s: { area: string }) => s.area.startsWith("Western"));
    const D = "/api/v1/districts";
    const made = await o.call("POST", D, { state: "Uttar Pradesh", name: "Meerut", bigha_size_id: up.id });
    expect(made).toMatchObject({ status: 201, body: { acres_per_bigha: "0.15625", bigha_size_id: up.id } });
    const farmer = (await o.call("POST", F, form({ district_id: made.body.id }))).body;
    expect((await o.call("POST", `${F}/${farmer.id}/fields`, { ...soy, input_area: "12" })).body.area_acres).toBe("1.88");
    expect((await o.call("PATCH", `${D}/${made.body.id}`, { acres_per_bigha: "0.2" })).body).toMatchObject({ acres_per_bigha: "0.2", bigha_size_id: null });
    for (const bad of [{}, { bigha_size_id: up.id, acres_per_bigha: "0.2" }]) {
      expect((await o.call("POST", D, { state: "Uttar Pradesh", name: "Agra", ...bad })).code).toBe("INVALID_INPUT");
    }
    expect((await o.call("POST", D, { state: "Uttar Pradesh", name: "Agra", bigha_size_id: 9999 })).code).toBe("UNKNOWN_BIGHA_SIZE");
    // The same district name may exist in two states.
    expect((await o.call("POST", D, { state: "Test State", name: "Meerut", acres_per_bigha: "1" })).status).toBe(201);
  });
});
