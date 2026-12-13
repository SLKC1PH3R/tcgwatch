-- Premiers pas après l'inscription. Les comptes existants les ont déjà faits.
ALTER TABLE "User" ADD COLUMN "onboardedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "collects" TEXT;
UPDATE "User" SET "onboardedAt" = CURRENT_TIMESTAMP;
