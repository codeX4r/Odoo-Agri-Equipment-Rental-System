-- On their own, because PostgreSQL cannot use a new value in the transaction that adds it.
-- AlterEnum
ALTER TYPE "JobStatus" ADD VALUE 'STOPPED';

-- AlterEnum
ALTER TYPE "LeaveStatus" ADD VALUE 'CANCELLED';
