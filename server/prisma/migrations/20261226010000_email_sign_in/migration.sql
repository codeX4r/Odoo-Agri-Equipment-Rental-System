-- Staff sign in with email, so every account needs one. Phone is an optional contact number.
ALTER TABLE "users" DROP CONSTRAINT "users_phone_or_email";
ALTER TABLE "users" ALTER COLUMN "email" SET NOT NULL;
