-- « Prix moyen » Cardmarket, demande de prix FR à la consultation, prix FR CardNexus.
ALTER TABLE "Card" ADD COLUMN "priceAvg" DECIMAL(10,2);
ALTER TABLE "Card" ADD COLUMN "frRequestedAt" TIMESTAMP(3);
ALTER TABLE "Card" ADD COLUMN "cnFrPrice" DECIMAL(10,2);
ALTER TABLE "Card" ADD COLUMN "cnFrCount" INTEGER;
ALTER TABLE "Card" ADD COLUMN "cnFrAt" TIMESTAMP(3);
