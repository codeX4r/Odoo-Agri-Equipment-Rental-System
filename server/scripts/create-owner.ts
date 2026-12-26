/**
 * npm run owner:create -- "Full Name" owner@example.com
 * Makes the first owner of a new site, who then adds everyone else on the website. Works only while there is no owner.
 */
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "../src/db.js";
import { email, personName } from "../src/lib/identity.js";
import { hashPassword } from "../src/lib/password.js";

const input = z.tuple([personName, email]).safeParse(process.argv.slice(2));
try {
  if (!input.success) throw new Error('Give a name and an email: npm run owner:create -- "Full Name" owner@example.com');
  const [name, address] = input.data;
  const password = randomBytes(12).toString("base64url");
  const passwordHash = await hashPassword(password);
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE`; // two runs at once cannot both succeed
    if (await tx.user.count({ where: { role: "OWNER" } })) throw new Error("This site already has an owner. Owners add staff on the website.");
    await tx.user.create({ data: { name, email: address, role: "OWNER", passwordHash, mustChangePassword: true } });
  });
  console.log(`Owner created: ${address}\nTemporary password: ${password}\nSign in now. You will be asked to set your own password.`);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
