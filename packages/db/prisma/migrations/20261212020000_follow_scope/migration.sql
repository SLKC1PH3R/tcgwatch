-- Suivi : alerte de retour en stock par produit, et suivi de tous les produits.
ALTER TABLE "ProductFollow" ADD COLUMN "restock" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "AlertSettings" ADD COLUMN "followAll" BOOLEAN;
