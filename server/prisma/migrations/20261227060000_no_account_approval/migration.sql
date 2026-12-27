-- Work for a farmer without an account is billed at the finish, because nobody can approve it in the farmer portal
ALTER TYPE "ApprovalBasis" ADD VALUE 'NO_ACCOUNT';

-- Compared as text, because a new enum value cannot be used in the transaction that adds it
ALTER TABLE "jobs" DROP CONSTRAINT "jobs_approved";
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_approved" CHECK ("status" NOT IN ('APPROVED', 'INVOICED') OR
  ("approved_at" IS NOT NULL AND "approved_by" IS NOT NULL AND "approved_idle_hours" IS NOT NULL AND "approval_basis" IS NOT NULL
   AND "farmer_confirmed" = ("approval_basis" = 'FARMER')
   AND ("approval_basis"::text IN ('FARMER', 'NO_ACCOUNT') OR "resolution_reason" IS NOT NULL)));
