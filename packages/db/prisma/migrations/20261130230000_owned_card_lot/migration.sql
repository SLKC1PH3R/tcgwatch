-- Prix à l'unité déjà payé dans un lot (master set…) : détail, pas un achat en plus
ALTER TABLE "OwnedCard" ADD COLUMN "lotId" TEXT;
ALTER TABLE "OwnedCard" ADD CONSTRAINT "OwnedCard_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "CardLot"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "OwnedCard_lotId_idx" ON "OwnedCard"("lotId");

-- Cartes à prix détaillé dont l’extension est couverte par un lot :
-- rattachées au lot le plus récent qui la couvre (modifiable sur la page Achats).
UPDATE "OwnedCard" o
SET "lotId" = (
  SELECT l."id" FROM "CardLot" l
  JOIN "Card" c ON c."id" = o."cardId"
  JOIN "Release" r ON r."id" = c."releaseId"
  WHERE l."userId" = o."userId" AND r."tcgdexId" = ANY (l."releases")
  ORDER BY l."purchasedAt" DESC
  LIMIT 1
)
WHERE o."purchasePrice" IS NOT NULL;
