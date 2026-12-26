import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import type { Role } from "../generated/prisma/client.js";
import { ApiError } from "../lib/errors.js";
import { personName } from "../lib/identity.js";
import { hashPassword, newPassword } from "../lib/password.js";
import { currentAuth, publicUser, requireRole } from "../lib/session.js";

/** Staff accounts. Owner only. */
export const usersRouter = Router();
usersRouter.use(requireRole("OWNER"));

const staffRole = z.enum(["owner", "manager", "operator", "mechanic"]).transform((r) => r.toUpperCase() as Role);
const updateBody = z
  .strictObject({
    name: personName,
    role: staffRole,
    active: z.boolean(),
    temporary_password: newPassword,
  })
  .partial()
  .refine((b) => Object.keys(b).length > 0, "Send at least one change.");

usersRouter.get("/", async (_req, res) => {
  const users = await db.user.findMany({ where: { role: { not: "FARMER" } }, orderBy: { id: "asc" } });
  res.json({ items: users.map(publicUser) });
});

usersRouter.patch("/:id", async (req, res) => {
  const id = z.coerce.number().int().positive().max(2147483647).parse(req.params.id);
  const { temporary_password, ...changes } = updateBody.parse(req.body);
  if (id === currentAuth(req).user.id && (changes.active === false || changes.role || temporary_password)) {
    // Also guarantees that one working owner always remains.
    throw new ApiError(409, "OWN_ACCOUNT", "Ask another owner to change your role, access or password.");
  }
  const passwordHash = temporary_password ? await hashPassword(temporary_password) : undefined;
  const user = await db.$transaction(async (tx) => {
    // Lock owners in a fixed order, so two owners cannot remove each other at the same moment.
    await tx.$queryRaw`SELECT id FROM users WHERE role = 'OWNER' ORDER BY id FOR UPDATE`;
    const found = await tx.user.findUnique({ where: { id } });
    if (!found || found.role === "FARMER") throw new ApiError(404, "NOT_FOUND", "User not found.");
    const updated = await tx.user.update({
      where: { id },
      data: { ...changes, ...(passwordHash && { passwordHash, mustChangePassword: true }) },
    });
    if (!(await tx.user.count({ where: { role: "OWNER", active: true } }))) {
      throw new ApiError(409, "LAST_OWNER", "At least one active owner is needed.");
    }
    if (changes.active === false || changes.role || passwordHash) await tx.session.deleteMany({ where: { userId: id } });
    return updated;
  });
  res.json(publicUser(user));
});
