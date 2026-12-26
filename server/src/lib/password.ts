import argon2 from "argon2";
import { z } from "zod";

export const newPassword = z.string().min(10, "Use at least 10 characters.").max(128);
export const hashPassword = (password: string) => argon2.hash(password);

const dummyHash = argon2.hash("no such account");

/** Unknown accounts take as long as wrong passwords, so timing does not reveal who has an account. */
export async function checkPassword(hash: string | undefined, password: string) {
  const ok = await argon2.verify(hash ?? (await dummyHash), password);
  return ok && hash !== undefined;
}
