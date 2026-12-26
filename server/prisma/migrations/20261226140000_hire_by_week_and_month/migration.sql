-- Alone in this file, because PostgreSQL cannot use a new enum value in the transaction that adds it.
ALTER TYPE "Basis" ADD VALUE 'WEEK';
ALTER TYPE "Basis" ADD VALUE 'MONTH';
