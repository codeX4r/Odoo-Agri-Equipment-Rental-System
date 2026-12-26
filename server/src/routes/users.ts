import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import type { Role } from "../generated/prisma/client.js";
import { ApiError } from "../lib/errors.js";
import { personName, text } from "../lib/identity.js";
import { hashPassword, newPassword } from "../lib/password.js";
import { id as idParam, page, paged, pageQuery } from "../lib/input.js";
import { currentAuth, publicUser, requireRole } from "../lib/session.js";

/** Existing accounts. Owner only. Nothing here creates an account or moves one between staff and farmer. */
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

usersRouter.patch("/:id", async (req, res) => {
  const id = idParam.parse(req.params.id);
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
    if (!found) throw new ApiError(404, "NOT_FOUND", "User not found.");
    if (found.role === "FARMER" && changes.role) {
      throw new ApiError(409, "FARMER_ACCOUNT", "A farmer account cannot become a staff account.");
    }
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
