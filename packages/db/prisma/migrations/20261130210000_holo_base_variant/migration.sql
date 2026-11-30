-- Exemplaire de base d'une carte tout holo : rangé sous « normal » (comme l'ajout rapide et
-- les classeurs). Seules les lignes « holo » sans ligne « normal » sont renommées ; les
-- doublons éventuels sont proposés à la fusion sur la page Achats.
UPDATE "OwnedCard" o
SET "variant" = 'normal'
FROM "Card" c
WHERE o."cardId" = c."id"
  AND o."variant" = 'holo'
  AND NOT ('normal' = ANY (c."variants"))
  AND NOT EXISTS (
    SELECT 1 FROM "OwnedCard" n
    WHERE n."userId" = o."userId" AND n."cardId" = o."cardId" AND n."variant" = 'normal'
  );
