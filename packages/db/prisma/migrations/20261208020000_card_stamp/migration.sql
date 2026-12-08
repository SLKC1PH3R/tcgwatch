-- Versions à tampon vendues à part sur Cardmarket (« Additionals »).
ALTER TABLE "Card" ADD COLUMN "stampCardmarketId" INTEGER;
ALTER TABLE "Card" ADD COLUMN "stampPrice" DECIMAL(10,2);
