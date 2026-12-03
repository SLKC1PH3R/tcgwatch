import 'server-only';
import { prisma } from '@tcgwatch/db';
import { isBuyable, toNumber } from '@tcgwatch/shared';

export interface ListingLow {
  price: number;
  date: Date;
}

/**
 * Plus bas prix jamais relevé pour chaque fiche revendeur, quand le produit était achetable
 * (prix écartés comme suspects ou exclus à la main non comptés).
 */
export async function getListingLows(listingIds: string[]): Promise<Map<string, ListingLow>> {
  const lows = new Map<string, ListingLow>();
  if (listingIds.length === 0) return lows;
  const rows = await prisma.listingDaily.findMany({
    where: {
      listingId: { in: listingIds },
      minBuyablePrice: { not: null },
      OR: [{ excluded: false }, { excluded: null, suspect: false }],
    },
    select: { listingId: true, date: true, minBuyablePrice: true },
  });
  for (const r of rows) {
    const price = toNumber(r.minBuyablePrice)!;
    const cur = lows.get(r.listingId);
    // À prix égal, la date la plus récente : « vu encore à ce prix le … ».
    if (!cur || price < cur.price || (price === cur.price && r.date > cur.date)) {
      lows.set(r.listingId, { price, date: r.date });
    }
  }
  return lows;
}

/**
 * Verdict d'un prix face au plus bas historique de la fiche : record (au plus bas ou en
 * dessous), proche (moins de 5 % au-dessus) ou écart en pourcentage.
 */
export function lowVerdict(price: number | null, low: ListingLow | undefined) {
  if (price === null || !low) return null;
  const gap = price / low.price - 1;
  return { gap, record: gap <= 0.001, near: gap > 0.001 && gap < 0.05 };
}

const DAY_MS = 86_400_000;

/**
 * Ruptures en cours : produits achetables chez plusieurs boutiques ces derniers jours et
 * désormais épuisés chez au moins deux d'entre elles. Souvent le signe d'une hausse à venir
 * sur le marché de l'occasion.
 */
export async function getStockOuts(days = 7) {
  const since = new Date(Date.now() - days * DAY_MS);
  const listings = await prisma.listing.findMany({
    where: { state: 'ACTIVE', product: { type: { notIn: ['AUTRE', 'DECK'] } } },
    select: {
      id: true,
      productId: true,
      lastAvailability: true,
      lastPrice: true,
      lastInStockAt: true,
      retailer: { select: { name: true } },
      product: { select: { id: true, name: true, imageUrl: true, type: true, msrp: true } },
      daily: {
        where: { date: { gte: since }, wasBuyable: true },
        orderBy: { date: 'desc' },
        take: 1,
        select: { date: true },
      },
    },
  });

  const byProduct = new Map<
    string,
    {
      product: (typeof listings)[number]['product'];
      gone: { retailer: string; lastBuyable: Date }[];
      stillBuyable: { retailer: string; price: number | null }[];
      tracked: number;
    }
  >();
  for (const l of listings) {
    const entry = byProduct.get(l.productId) ?? {
      product: l.product,
      gone: [],
      stillBuyable: [],
      tracked: 0,
    };
    entry.tracked += 1;
    if (isBuyable(l.lastAvailability)) {
      entry.stillBuyable.push({ retailer: l.retailer.name, price: toNumber(l.lastPrice) });
    } else if (l.lastAvailability === 'OUT_OF_STOCK' && l.daily[0]) {
      entry.gone.push({
        retailer: l.retailer.name,
        lastBuyable: l.lastInStockAt ?? l.daily[0].date,
      });
    }
    byProduct.set(l.productId, entry);
  }

  return [...byProduct.values()]
    .filter((e) => e.gone.length >= 2)
    .map((e) => {
      const latest = Math.max(...e.gone.map((g) => g.lastBuyable.getTime()));
      const prices = e.stillBuyable.map((s) => s.price).filter((p): p is number => p !== null);
      return {
        ...e,
        gone: e.gone.sort((a, b) => b.lastBuyable.getTime() - a.lastBuyable.getTime()),
        latest: new Date(latest),
        /** Part des boutiques qui l'avaient et ne l'ont plus. */
        share: e.gone.length / (e.gone.length + e.stillBuyable.length),
        cheapest: prices.length ? Math.min(...prices) : null,
        msrp: toNumber(e.product.msrp),
      };
    })
    .sort((a, b) => b.share - a.share || b.gone.length - a.gone.length);
}
