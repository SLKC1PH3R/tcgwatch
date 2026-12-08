import 'server-only';
import { prisma } from '@tcgwatch/db';
import { tcgdexAsset } from '@tcgwatch/market';
import { isClassicVariant, toNumber } from '@tcgwatch/shared';

/** Prix plancher d'une reverse (pas de cote reverse séparée sur le guide Cardmarket). */
export const REVERSE_FLOOR = 0.2;

export interface MissingSlot {
  key: string;
  cardId: string;
  localId: string;
  name: string;
  rarity: string | null;
  image: string | null;
  variant: 'normal' | 'reverse';
  /** Cote Cardmarket du jour (pour une reverse : estimation, au moins REVERSE_FLOOR). */
  cm: number | null;
  /** Prix eBay FR relevé (version classique seulement). */
  fr: number | null;
  /** Tendance : moyenne 7 j face à la moyenne 30 j (0,1 = +10 %), null si inconnue. */
  momentum: number | null;
  /** Prix cible déjà réglé dans une liste de recherche. */
  target: number | null;
}

export interface SetCompletion {
  code: string;
  name: string;
  logo: string | null;
  releaseDate: Date | null;
  full: { owned: number; total: number; cost: number; costFr: number; frKnown: number };
  master: { owned: number; total: number; cost: number } | null;
  missing: MissingSlot[];
}

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Ce qu'il reste à acheter pour finir chaque extension commencée : cartes manquantes du
 * Full Set (version classique) et du Master Set (reverses en plus), avec leur cote du jour.
 */
export async function getSetCompletion(userId: string, only?: string): Promise<SetCompletion[]> {
  const releases = await prisma.release.findMany({
    where: {
      tcgdexId: only ? only : { not: null },
      cards: { some: { owned: { some: { userId, quantity: { gt: 0 } } } } },
    },
    select: { id: true, tcgdexId: true, nameFr: true, imageUrl: true, releaseDate: true },
    orderBy: { releaseDate: { sort: 'desc', nulls: 'last' } },
  });
  if (releases.length === 0) return [];
  const [cards, targets] = await Promise.all([
    prisma.card.findMany({
      where: { releaseId: { in: releases.map((r) => r.id) } },
      orderBy: [{ number: { sort: 'asc', nulls: 'last' } }, { localId: 'asc' }],
      select: {
        id: true,
        releaseId: true,
        localId: true,
        name: true,
        rarity: true,
        imageUrl: true,
        variants: true,
        priceTrend: true,
        priceAvg7: true,
        priceAvg30: true,
        frPrice: true,
        owned: { where: { userId }, select: { variant: true, quantity: true } },
      },
    }),
    prisma.showcaseCard.findMany({
      where: { showcase: { userId, wanted: true }, targetPrice: { not: null } },
      select: { cardId: true, targetPrice: true },
    }),
  ]);
  const targetOf = new Map(targets.map((t) => [t.cardId, toNumber(t.targetPrice)]));

  return releases.map((r) => {
    const list = cards.filter((c) => c.releaseId === r.id);
    const missing: MissingSlot[] = [];
    let fullOwned = 0;
    let reverseSlots = 0;
    let reverseOwned = 0;
    let fullCost = 0;
    let fullCostFr = 0;
    let frKnown = 0;
    let masterCost = 0;
    for (const c of list) {
      const classic = c.owned
        .filter((o) => isClassicVariant(o.variant))
        .reduce((n, o) => n + o.quantity, 0);
      const reverse = c.owned
        .filter((o) => o.variant === 'reverse')
        .reduce((n, o) => n + o.quantity, 0);
      const cm = toNumber(c.priceTrend);
      const fr = toNumber(c.frPrice);
      const avg7 = toNumber(c.priceAvg7);
      const avg30 = toNumber(c.priceAvg30);
      const base = {
        cardId: c.id,
        localId: c.localId,
        name: c.name,
        rarity: c.rarity,
        image: tcgdexAsset(c.imageUrl ?? undefined, '/low.webp') ?? null,
        momentum: avg7 && avg30 ? avg7 / avg30 - 1 : null,
        target: targetOf.get(c.id) ?? null,
      };
      if (classic > 0) fullOwned++;
      else {
        missing.push({ ...base, key: c.id, variant: 'normal', cm, fr });
        fullCost += cm ?? 0;
        fullCostFr += fr ?? cm ?? 0;
        if (fr !== null) frKnown++;
      }
      if (c.variants.includes('reverse')) {
        reverseSlots++;
        if (reverse > 0) reverseOwned++;
        else {
          const est = Math.max(cm ?? 0, REVERSE_FLOOR);
          missing.push({ ...base, key: `${c.id}:reverse`, variant: 'reverse', cm: est, fr: null });
          masterCost += est;
        }
      }
    }
    return {
      code: r.tcgdexId!,
      name: r.nameFr,
      logo: r.imageUrl,
      releaseDate: r.releaseDate,
      full: {
        owned: fullOwned,
        total: list.length,
        cost: round(fullCost),
        costFr: round(fullCostFr),
        frKnown,
      },
      master: reverseSlots
        ? {
            owned: fullOwned + reverseOwned,
            total: list.length + reverseSlots,
            cost: round(fullCost + masterCost),
          }
        : null,
      missing,
    };
  });
}
