import { prisma } from '@tcgwatch/db';
import { CardNexusFeeds, frenchCardPrices } from '@tcgwatch/market';
import type { WorkerContext } from '../context';

/**
 * Prix des cartes en français sur CardNexus (place de marché française, API officielle) : pour
 * chaque carte reliée à Cardmarket, l'annonce en français la moins chère en Europe et le nombre
 * d'annonces, d'après les fichiers du catalogue et des prix. Une carte présente au catalogue sans
 * annonce en français est notée « aucune annonce ».
 */
export async function runCardNexusCards(ctx: WorkerContext): Promise<number> {
  const key = ctx.env.CARDNEXUS_API_KEY;
  if (!key) return 0;
  const cards = await prisma.card.findMany({
    where: { cardmarketId: { not: null } },
    select: { id: true, cardmarketId: true },
  });
  const known = new Set(cards.map((c) => c.cardmarketId!));
  const feeds = new CardNexusFeeds(key, ctx.env.CARDNEXUS_API_URL);
  const { prices, catalogued } = await frenchCardPrices((kind) => feeds.lines(kind), known);
  // Fichier vide ou illisible : on garde les prix de la veille.
  if (catalogued.size < 100) {
    ctx.logger.warn({ catalogued: catalogued.size }, 'CardNexus : catalogue des cartes trop court');
    return 0;
  }
  const rows = cards
    .filter((c) => catalogued.has(c.cardmarketId!))
    .map((c) => {
      const p = prices.get(c.cardmarketId!);
      return { id: c.id, price: p?.price ?? null, count: p?.count ?? 0 };
    });
  const CHUNK = 5000;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK);
    await prisma.$executeRaw`
      UPDATE "Card" AS c SET "cnFrPrice" = v.price, "cnFrCount" = v.count, "cnFrAt" = NOW()
      FROM jsonb_to_recordset(${JSON.stringify(chunk)}::jsonb) AS v(id text, price numeric, count int)
      WHERE c.id = v.id`;
  }
  const priced = rows.filter((r) => r.price !== null).length;
  ctx.logger.info(
    { cards: rows.length, priced },
    'CardNexus : prix des cartes en français mis à jour',
  );
  return rows.length;
}
