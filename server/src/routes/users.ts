import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import type { Role } from "../generated/prisma/client.js";
import { logActivity } from "../lib/activity.js";
import { ApiError } from "../lib/errors.js";
import { email, personName, phone, text } from "../lib/identity.js";
import { hashPassword, newPassword } from "../lib/password.js";
import { id as idParam, page, paged, pageQuery } from "../lib/input.js";
import { currentAuth, publicUser, requireRole } from "../lib/session.js";
import { requeue } from "./dispatch.js";

/** Accounts. Owner only. Nothing here moves an account between staff and farmer, or creates a farmer. */
export const usersRouter = Router();
usersRouter.use(requireRole("OWNER"));

const staffRole = z.enum(["owner", "manager", "operator", "mechanic"]).transform((r) => r.toUpperCase() as Role);
const updateBody = z
  .strictObject({
    name: personName,
    role: staffRole,
    active: z.boolean(),
    temporary_password: newPassword,
    move_bookings: z.literal(true), // returns the work of an operator who is stopped to the queue
  })
  .partial()
  .refine((b) => Object.keys(b).length > 0, "Send at least one change.");

const listQuery = pageQuery.extend({ type: z.enum(["staff", "farmer"]).default("staff"), search: text(100).optional() });

usersRouter.get("/", async (req, res) => {
  const { type, search, ...paging } = listQuery.parse(req.query);
  if (type === "farmer") {
    const users = await db.user.findMany({
      where: {
        role: "FARMER",
        ...(search && { OR: [{ name: { contains: search, mode: "insensitive" } }, { email: { contains: search, mode: "insensitive" } }] }),
      },
      ...page(paging),
    });
    return void res.json(paged(users, paging.limit, publicUser));
  }
  const users = await db.user.findMany({ where: { role: { not: "FARMER" } }, orderBy: { id: "asc" } });
  res.json({ items: users.map(publicUser) });
});

const createBody = z.strictObject({ name: personName, email, phone: phone.optional(), role: staffRole, temporary_password: newPassword });
/** A new member of staff. They set their own password at the first sign-in. The unique email stops a second copy. */
usersRouter.post("/", async (req, res) => {
  const { temporary_password, ...body } = createBody.parse(req.body);
  const passwordHash = await hashPassword(temporary_password);
  const user = await db.$transaction(async (tx) => {
    const made = await tx.user.create({ data: { ...body, passwordHash, mustChangePassword: true } });
    await logActivity(tx, currentAuth(req).user.id, "users/add", made.id, `${made.name}, ${made.role.toLowerCase()}`);
    return made;
  });
  res.status(201).json(publicUser(user));
});

usersRouter.patch("/:id", async (req, res) => {
  const id = idParam.parse(req.params.id);
  const { temporary_password, move_bookings, ...changes } = updateBody.parse(req.body);
  if (id === currentAuth(req).user.id && (changes.active === false || changes.role || temporary_password)) {
    // Also guarantees that one working owner always remains.
    throw new ApiError(409, "OWN_ACCOUNT", "Ask another owner to change your role, access or password.");
  }
  const passwordHash = temporary_password ? await hashPassword(temporary_password) : undefined;
  const user = await db.$transaction(async (tx) => {
    // Lock owners in a fixed order, so two owners cannot remove each other at the same moment.
    await tx.$queryRaw`SELECT id FROM users WHERE role = 'OWNER' ORDER BY id FOR UPDATE`;
    const found = await tx.user.findUnique({ where: { id } });
    if (!found) throw new ApiError(404, "NOT_FOUND", "User not found.");
    if (found.role === "FARMER" && changes.role) {
      throw new ApiError(409, "FARMER_ACCOUNT", "A farmer account cannot become a staff account.");
    }
    if (found.role === "OPERATOR" && (changes.active === false || (changes.role && changes.role !== "OPERATOR"))) {
      const booked = await tx.booking.findMany({ where: { status: { in: ["SCHEDULED", "IN_PROGRESS"] }, slots: { some: { active: true, resource: { operatorId: id } } }, job: { is: null } }, select: { id: true }, orderBy: { id: "asc" } });
      if (booked.length && !move_bookings) throw new ApiError(409, "OPERATOR_BOOKED", `${found.name} has ${booked.length} booked ${booked.length === 1 ? "job" : "jobs"}.`, { booking_ids: booked.map((b) => b.id) });
      if (booked.length) await requeue(tx, currentAuth(req).user, booked.map((b) => b.id), `${found.name} is not available`);
    }
    const updated = await tx.user.update({
      where: { id },
      data: { ...changes, ...(passwordHash && { passwordHash, mustChangePassword: true }) },
    });
    if (!(await tx.user.count({ where: { role: "OWNER", active: true } }))) {
      throw new ApiError(409, "LAST_OWNER", "At least one active owner is needed.");
    }
    const what = [changes.name && "name", changes.role && `role ${changes.role.toLowerCase()}`, changes.active === true && "allowed again", changes.active === false && "stopped", passwordHash && "temporary password"].filter(Boolean);
    await logActivity(tx, currentAuth(req).user.id, "users/change", id, `${updated.name}: ${what.join(", ")}`);
    if (changes.active === false || changes.role || passwordHash) await tx.session.deleteMany({ where: { userId: id } });
    return updated;
  }, { timeout: 15_000 });
  res.json(publicUser(user));
});
