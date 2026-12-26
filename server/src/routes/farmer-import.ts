import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { Prisma } from "../generated/prisma/client.js";
import { ApiError } from "../lib/errors.js";
import { toAcres, village } from "../lib/farmers.js";
import { writeOnce } from "../lib/idempotency.js";
import { personName, phone, text } from "../lib/identity.js";
import { day, dayStart, decimal, today } from "../lib/input.js";
import { requireRole } from "../lib/session.js";
import { OFFICE } from "../lib/work.js";

/** Brings the paper lists in: farmers, their fields and what they still owe from before. */
export const farmerImportRouter = Router();

const blank = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (typeof v === "string" && !v.trim() ? undefined : v), schema.optional());
const rowBody = z
  .object({
    name: personName, phone, village, district: text(100),
    field_name: blank(text(100)), crop: blank(text(50)), size: blank(decimal(5, 2)), unit: blank(z.enum(["bigha", "acre"])),
    old_due: blank(decimal(9, 2)), due_since: blank(day),
  })
  .refine((r) => (r.crop === undefined) === (r.size === undefined), "Give both the crop and the size of a field.")
  .refine((r) => !r.due_since || r.due_since <= today(), "The date of the due cannot be in the future.");
type Row = z.infer<typeof rowBody>;

farmerImportRouter.post("/", requireRole(...OFFICE), async (req, res) => {
  const { rows } = z.strictObject({ rows: z.array(z.record(z.string(), z.unknown())).min(1).max(200) }).parse(req.body);
  const reply = await writeOnce(req, "farmers/import", { rows }, 200, async (tx) => {
    const districts = new Map((await tx.district.findMany()).map((d) => [d.name.toLowerCase(), d]));
    const problems: { row: number; message: string }[] = [];
    const good: (Row & { row: number })[] = [];
    rows.forEach((raw, index) => {
      const read = rowBody.safeParse(raw);
      if (!read.success) problems.push({ row: index + 1, message: read.error.issues.map((i) => [i.path.join("."), i.message].filter(Boolean).join(": ")).join(" ") });
      else if (!districts.has(read.data.district.toLowerCase())) problems.push({ row: index + 1, message: `The district ${read.data.district} is not in the list.` });
      else good.push({ ...read.data, row: index + 1 });
    });

    // A farmer who is already saved keeps their details and fields. Rows with the same new phone are more fields of one farmer.
    const phones = [...new Set(good.map((r) => r.phone))];
    const known = new Set((await tx.farmer.findMany({ where: { phone: { in: phones } }, select: { phone: true } })).map((f) => f.phone));
    const rowsOf = Map.groupBy(good, (r) => r.phone);
    const fresh = phones.filter((p) => !known.has(p)).map((p) => rowsOf.get(p)![0]!);
    await tx.farmer.createMany({ data: fresh.map((r) => ({ name: r.name, phone: r.phone, village: r.village, districtId: districts.get(r.district.toLowerCase())!.id })) });
    const farmers = new Map((await tx.farmer.findMany({ where: { phone: { in: phones } }, include: { district: true, invoices: { where: { oldDue: true, cancelledAt: null }, select: { id: true } } } })).map((f) => [f.phone, f]));

    const fields: Prisma.FieldCreateManyInput[] = [];
    for (const r of good) {
      const farmer = farmers.get(r.phone)!;
      if (known.has(r.phone) || !r.size) continue;
      try {
        fields.push({ farmerId: farmer.id, name: r.field_name, crop: r.crop!, ...toAcres(new Prisma.Decimal(r.size), r.unit === "acre" ? "ACRE" : "BIGHA", farmer.district) });
      } catch (err) {
        if (!(err instanceof ApiError)) throw err;
        problems.push({ row: r.row, message: err.message });
      }
    }
    await tx.field.createMany({ data: fields });

    // One old balance per farmer, so importing the same file again adds nothing.
    const dues = phones.flatMap((p) => {
      const row = rowsOf.get(p)!.find((r) => r.old_due);
      const farmer = farmers.get(p)!;
      return row && !farmer.invoices.length ? [{ farmerId: farmer.id, total: row.old_due!, oldDue: true, ...(row.due_since && { createdAt: dayStart(row.due_since) }) }] : [];
    });
    await tx.invoice.createMany({ data: dues });
    return { farmers: fresh.length, known: known.size, fields: fields.length, dues: dues.length, problems: problems.sort((a, b) => a.row - b.row) };
  });
  res.status(reply.status).json(reply.body);
});
