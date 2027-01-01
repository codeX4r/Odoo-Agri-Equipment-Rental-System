import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { loginLimits, registerLimits } from "../lib/attempts.js";
import { ApiError } from "../lib/errors.js";
import { checkDistrict, districtId, village } from "../lib/farmers.js";
import { email, personName, phone } from "../lib/identity.js";
import { checkPassword, hashPassword, newPassword } from "../lib/password.js";
import { currentAuth, endSession, publicUser, requireSession, startSession } from "../lib/session.js";

export const authRouter = Router();

const registrationBody = z.strictObject({
  name: personName,
  email,
  phone,
  village,
  district_id: districtId,
  password: newPassword,
});
const loginBody = z.object({ email, password: z.string().min(1).max(128) });

authRouter.post("/register", ...registerLimits, async (req, res) => {
  const { name, email, phone, village, district_id, password } = registrationBody.parse(req.body);
  await checkDistrict(district_id);
  // Staff may already have a record with this number. Phones are not verified, so only staff can connect it to the account.
  const known = await db.farmer.findUnique({ where: { phone }, select: { id: true } });
  const user = await db.user.create({
    data: {
      name, email, phone, role: "FARMER", passwordHash: await hashPassword(password), mustChangePassword: false,
      ...(!known && { farmer: { create: { name, phone, village, districtId: district_id } } }),
    },
  });
  res.status(201).json(publicUser(user));
});

authRouter.post("/login", ...loginLimits, async (req, res) => {
  const { email, password } = loginBody.parse(req.body);
  const user = await db.user.findUnique({ where: { email } });
  const ok = await checkPassword(user?.passwordHash, password);
  if (!ok || !user?.active) {
    throw new ApiError(401, "WRONG_LOGIN", "Wrong email or password.");
  }
  res.json({ user: publicUser(user), csrf_token: await startSession(res, user.id) });
});

authRouter.get("/me", requireSession, (req, res) => {
  const { user, csrfToken, expiresAt } = currentAuth(req);
  if (["OPERATOR", "FARMER", "MECHANIC"].includes(user.role)) {
    res.set("X-Session-Expires", expiresAt.toISOString());
    if (user.role === "OPERATOR") res.set("X-Operator-Sync", "1");
    else res.set("X-Portal-Sync", "1");
  }
  res.json({ user: publicUser(user), csrf_token: csrfToken });
});

authRouter.post("/logout", requireSession, async (req, res) => {
  await endSession(res, currentAuth(req).tokenHash);
  res.status(204).end();
});

const passwordBody = z.object({ current_password: z.string().min(1).max(128), new_password: newPassword });

authRouter.post("/password", requireSession, async (req, res) => {
  const { user } = currentAuth(req);
  const body = passwordBody.parse(req.body);
  if (!(await checkPassword(user.passwordHash, body.current_password))) {
    throw new ApiError(422, "WRONG_PASSWORD", "Current password is wrong.");
  }
  if (body.current_password === body.new_password) {
    throw new ApiError(422, "SAME_PASSWORD", "Choose a different password.");
  }
  const passwordHash = await hashPassword(body.new_password);
  const [updated] = await db.$transaction([
    db.user.update({ where: { id: user.id }, data: { passwordHash, mustChangePassword: false } }),
    db.session.deleteMany({ where: { userId: user.id } }), // signs out every device
  ]);
  res.json({ user: publicUser(updated), csrf_token: await startSession(res, user.id) });
});
