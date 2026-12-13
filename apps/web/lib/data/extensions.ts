import 'server-only';
import { Prisma, prisma } from '@tcgwatch/db';
import { cardmarketProductId, cardmarketQuote, tcgdexAsset, TcgdexClient } from '@tcgwatch/market';
import { boosterCount, fold, toNumber } from '@tcgwatch/shared';
import { getProductsByIds, type ProductDTO } from './products';

/** Durée de validité d'une cote de carte lue sur TCGdex (Cardmarket). */
export const CARD_PRICE_TTL_MS = 24 * 3_600_000;
/** Cotes rafraîchies au plus par affichage de page (le reste au passage suivant). */
const PRICE_REFRESH_MAX = 250;
const PRICE_REFRESH_CONCURRENCY = 6;

/** Extension par son code (id TCGdex, ex. « me06 », insensible à la casse). */
export async function getExtension(code: string) {
  return prisma.release.findFirst({
    where: { tcgdexId: { equals: code, mode: 'insensitive' } },
    include: {
      serieRef: true,
      _count: { select: { cards: true, chaseCards: true, extensionProducts: true } },
    },
  });
}
export type Extension = NonNullable<Awaited<ReturnType<typeof getExtension>>>;

/** Produits scellés de l'extension, avec prix par booster. */
export async function getExtensionProducts(releaseId: string) {
  const ids = await prisma.product.findMany({
    where: { extensionId: releaseId },
    select: { id: true },
  });
  const products = await getProductsByIds(ids.map((p) => p.id));
  return products
    .map((p) => {
      const boosters = boosterCount(p.name, p.type);
      const price = p.best ? (p.best.delivered ?? p.best.price) : null;
      return { ...p, boosters, perBooster: boosters && price ? price / boosters : null };
    })
    .sort(
      (a, b) =>
        (a.releaseDate?.getTime() ?? Infinity) - (b.releaseDate?.getTime() ?? Infinity) ||
        a.name.localeCompare(b.name, 'fr'),
    );
}
export type ExtensionProduct = ProductDTO & { boosters: number | null; perBooster: number | null };

export interface CardFilters {
  rarity?: string;
  type?: string;
  secret?: boolean;
  /** Nom ou numéro de la carte. */
  q?: string;
  /** numero (défaut), prix-desc, prix-asc, hausse, baisse, nom. */
  sort?: string;
}

/** Tris des cartes d'une extension. */
export const CARD_SORTS = [
  { key: 'numero', label: 'Numéro' },
  { key: 'prix-desc', label: 'Prix décroissant' },
  { key: 'prix-asc', label: 'Prix croissant' },
  { key: 'hausse', label: 'Plus forte hausse' },
  { key: 'baisse', label: 'Plus forte baisse' },
  { key: 'nom', label: 'Nom (A → Z)' },
] as const;

/** Cartes de l'extension (ordre du numéro), avec filtres et valeurs possibles des filtres. */
export async function getExtensionCards(ext: Extension, filters: CardFilters) {
  const cards = await prisma.card.findMany({
    where: { releaseId: ext.id },
    orderBy: [{ number: { sort: 'asc', nulls: 'last' } }, { localId: 'asc' }],
  });
  const tracked = new Set(
    (
      await prisma.chaseCard.findMany({
        where: { tcgdexId: { in: cards.map((c) => c.id) } },
        select: { tcgdexId: true },
      })
    ).map((c) => c.tcgdexId),
  );
  const official = ext.cardCountOfficial;
  const isSecret = (c: { number: number | null; localId: string }) =>
    official !== null && (c.number === null ? /\D/.test(c.localId) : c.number > official);
  const rarities = [...new Set(cards.map((c) => c.rarity).filter((r): r is string => !!r))];
  const types = [...new Set(cards.flatMap((c) => c.types))].sort((a, b) =>
    a.localeCompare(b, 'fr'),
  );
  const needle = filters.q?.trim() ? fold(filters.q.trim()) : null;
  const shown = cards.filter(
    (c) =>
      (!filters.rarity || c.rarity === filters.rarity) &&
      (!filters.type || c.types.includes(filters.type)) &&
      (!filters.secret || isSecret(c)) &&
      (!needle || fold(c.name).includes(needle) || c.localId === filters.q!.trim()),
  );
  return {
    total: cards.length,
    rarities,
    types,
    cards: shown
      .map((c) => ({
        id: c.id,
        localId: c.localId,
        name: c.name,
        nameMissing: c.nameMissing,
        image: tcgdexAsset(c.imageUrl ?? undefined, '/low.webp') ?? null,
        rarity: c.rarity,
        secret: isSecret(c),
        tracked: tracked.has(c.id),
        price: toNumber(c.priceTrend) ?? toNumber(c.priceAvg30),
        // Variation de la cote du jour sur la moyenne des 30 derniers jours.
        change:
          toNumber(c.priceTrend) !== null && (toNumber(c.priceAvg30) ?? 0) > 0
            ? ((toNumber(c.priceTrend)! - toNumber(c.priceAvg30)!) / toNumber(c.priceAvg30)!) * 100
            : null,
        priceAt: c.priceAt,
      }))
      .sort(cardSorter(filters.sort)),
  };
}

type SortableCard = { name: string; price: number | null; change: number | null };

/** Comparateur du tri choisi ; les cartes sans cote vont à la fin. */
function cardSorter(sort?: string): (a: SortableCard, b: SortableCard) => number {
  const last = (v: number | null, dir: 1 | -1) => (v === null ? Infinity : dir * v);
  switch (sort) {
    case 'prix-desc':
      return (a, b) => last(a.price, -1) - last(b.price, -1);
    case 'prix-asc':
      return (a, b) => last(a.price, 1) - last(b.price, 1);
    case 'hausse':
      return (a, b) => last(a.change, -1) - last(b.change, -1);
    case 'baisse':
      return (a, b) => last(a.change, 1) - last(b.change, 1);
    case 'nom':
      return (a, b) => a.name.localeCompare(b.name, 'fr');
    default:
      return () => 0;
  }
}

/** Cartes dont la cote manque ou date de plus de 24 h. */
export function staleCardIds(cards: { id: string; priceAt: Date | null }[], now = Date.now()) {
  return cards
    .filter((c) => !c.priceAt || now - c.priceAt.getTime() > CARD_PRICE_TTL_MS)
    .map((c) => c.id);
}

/**
 * Cartes pas encore reliées à Cardmarket : lit leur produit Cardmarket sur TCGdex (gardé pour
 * la cote quotidienne du guide des prix) et, en attendant, leur cote TCGdex. Pas de cote pour
 * une carte qui existe en plusieurs versions dans l'extension : TCGdex leur donne la cote de la
 * version de base. Appelé après l'affichage d'une page (pas d'attente pour l'utilisateur).
 */
export async function refreshCardPrices(ids: string[]): Promise<number> {
  const client = new TcgdexClient();
  const pending = await prisma.card.findMany({
    where: { id: { in: ids }, cardmarketId: null },
    select: { id: true, name: true, releaseId: true },
  });
  const queue = pending.slice(0, PRICE_REFRESH_MAX);
  let done = 0;
  await Promise.all(
    Array.from({ length: PRICE_REFRESH_CONCURRENCY }, async () => {
      for (let c = queue.shift(); c; c = queue.shift()) {
        const card = await client.getCard(c.id).catch(() => null);
        if (!card) continue;
        const versions = await prisma.card.count({
          where: { releaseId: c.releaseId, name: c.name },
        });
        const q = versions > 1 ? null : cardmarketQuote(card);
        await prisma.card.update({
          where: { id: c.id },
          data: {
            cardmarketId: cardmarketProductId(card),
            cardmarketCheckedAt: new Date(),
            priceTrend: q?.trend ?? q?.price ?? null,
            priceLow: q?.low ?? null,
            priceAvg30: q?.avg30 ?? null,
            priceAt: new Date(),
          },
        });
        done++;
      }
    }),
  );
  return done;
}

/** Cartes phares suivies de l'extension, avec l'historique de leurs cotes. */
export async function getExtensionChaseCards(releaseId: string) {
  const cards = await prisma.chaseCard.findMany({
    where: { releaseId },
    include: {
      prices: { orderBy: { date: 'asc' }, select: { date: true, price: true, trend: true } },
    },
  });
  return cards
    .map((c) => {
      const values = c.prices
        .map((p) => toNumber(p.trend) ?? toNumber(p.price))
        .filter((v): v is number => v !== null);
      return {
        tcgdexId: c.tcgdexId,
        name: c.name,
        rarity: c.rarity,
        imageUrl: c.imageUrl,
        manual: c.manual,
        values,
        last: values.at(-1) ?? null,
        first: values[0] ?? null,
      };
    })
    .sort((a, b) => (b.last ?? 0) - (a.last ?? 0));
}

/**
 * Évolution du meilleur prix achetable des displays et ETB de l'extension, jour par jour
 * (historique quotidien des fiches, plus le prix relevé aujourd'hui).
 * - en écart au prix conseillé si tous les produits suivis en ont un (0 % = prix conseillé) ;
 * - sinon en euros, pour ne pas laisser le graphique vide faute de prix conseillé.
 */
export async function getExtensionPriceEvolution(products: ExtensionProduct[]) {
  const tracked = products.filter((p) => p.type === 'DISPLAY' || p.type === 'ETB');
  const unit: 'pct' | 'eur' =
    tracked.length > 0 && tracked.every((p) => p.msrp && p.msrp > 0) ? 'pct' : 'eur';
  if (tracked.length === 0) return { unit, data: [], series: [], days: 0 };
  const rows = await prisma.$queryRaw<{ productId: string; date: Date; best: number }[]>`
    SELECT l."productId", d."date", MIN(d."minBuyablePrice")::float8 AS best
    FROM "ListingDaily" d JOIN "Listing" l ON l."id" = d."listingId"
    WHERE l."productId" IN (${Prisma.join(tracked.map((p) => p.id))})
      AND d."minBuyablePrice" IS NOT NULL AND NOT COALESCE(d."excluded", d."suspect")
    GROUP BY l."productId", d."date"
    ORDER BY d."date"`;
  // Aujourd'hui : meilleur prix achetable actuel (l'historique du jour n'est calculé que la nuit).
  const today = new Date().toISOString().slice(0, 10);
  const points = [
    ...rows.map((r) => ({
      productId: r.productId,
      day: r.date.toISOString().slice(0, 10),
      best: r.best,
    })),
    ...tracked
      .filter((p) => p.best)
      .map((p) => ({ productId: p.id, day: today, best: p.best!.price })),
  ];
  const byDay = new Map<string, Record<string, number | string>>();
  const msrp = new Map(tracked.map((p) => [p.id, p.msrp ?? 0]));
  for (const r of points) {
    const row = byDay.get(r.day) ?? { day: r.day };
    row[r.productId] =
      unit === 'pct'
        ? Math.round((r.best / msrp.get(r.productId)! - 1) * 1000) / 10
        : Math.round(r.best * 100) / 100;
    byDay.set(r.day, row);
  }
  const present = new Set(points.map((r) => r.productId));
  const data = [...byDay.values()].sort((a, b) => String(a.day).localeCompare(String(b.day)));
  return {
    unit,
    data,
    days: data.length,
    series: tracked.filter((p) => present.has(p.id)).map((p) => ({ id: p.id, name: p.name })),
  };
}

/** Dates de l'extension : sortie, dates de ses produits et premières précommandes relevées. */
export async function getExtensionDates(ext: Extension, products: ExtensionProduct[]) {
  const ids = products.map((p) => p.id);
  const firstSeen = ids.length
    ? await prisma.$queryRaw<{ productId: string; preorder: Date | null; buyable: Date | null }[]>`
        SELECT l."productId",
          MIN(d."date") FILTER (WHERE d."lastAvailability" = 'PREORDER') AS preorder,
          MIN(d."date") FILTER (WHERE d."wasBuyable") AS buyable
        FROM "ListingDaily" d JOIN "Listing" l ON l."id" = d."listingId"
        WHERE l."productId" IN (${Prisma.join(ids)})
        GROUP BY l."productId"`
    : [];
  const seen = new Map(firstSeen.map((r) => [r.productId, r]));
  return {
    release: ext.releaseDate,
    products: products.map((p) => ({
      id: p.id,
      name: p.name,
      type: p.type,
      releaseDate: p.releaseDate,
      preorderSeen: seen.get(p.id)?.preorder ?? null,
      buyableSeen: seen.get(p.id)?.buyable ?? null,
    })),
  };
}

/**
 * Cartes possédées sans produit Cardmarket : reliées (et cotées) en tâche de fond, pour que la
 * valeur de la collection en tienne compte. Ensuite, la cote quotidienne du worker suffit.
 */
export async function refreshOwnedCardPrices(): Promise<number> {
  const owned = await prisma.ownedCard.findMany({
    where: { card: { cardmarketId: null, cardmarketCheckedAt: null } },
    select: { cardId: true },
    distinct: ['cardId'],
  });
  return owned.length ? refreshCardPrices(owned.map((o) => o.cardId)) : 0;
}
