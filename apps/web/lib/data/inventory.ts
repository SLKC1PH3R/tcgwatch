import 'server-only';
import { prisma } from '@tcgwatch/db';
import { toNumber, variantLabel } from '@tcgwatch/shared';
import { getCardInvestment } from './card-investment';
import { getCollection } from './collection';

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Inventaire daté de la collection (assurance, suivi patrimonial) : scellé ligne par ligne,
 * cartes par extension, détail des cartes au-dessus d'un seuil, lots et achats à l'unité.
 */
export async function getInventory(userId: string, threshold: number) {
  const [collection, investment, owned] = await Promise.all([
    getCollection(userId),
    getCardInvestment(userId),
    prisma.ownedCard.findMany({
      where: { userId, quantity: { gt: 0 } },
      select: {
        variant: true,
        quantity: true,
        purchasePrice: true,
        lotId: true,
        card: {
          select: {
            id: true,
            localId: true,
            name: true,
            rarity: true,
            priceTrend: true,
            variants: true,
            release: { select: { tcgdexId: true, nameFr: true, releaseDate: true } },
          },
        },
      },
    }),
  ]);

  // Cartes par extension.
  const byRelease = new Map<
    string,
    { code: string; name: string; date: Date | null; copies: number; value: number; paid: number }
  >();
  const detailed: {
    id: string;
    name: string;
    localId: string;
    release: string;
    rarity: string | null;
    variant: string;
    quantity: number;
    unit: number;
    value: number;
    paid: number | null;
  }[] = [];
  for (const o of owned) {
    const unit = toNumber(o.card.priceTrend) ?? 0;
    const paid = o.purchasePrice !== null && !o.lotId ? toNumber(o.purchasePrice)! : null;
    const code = o.card.release.tcgdexId ?? o.card.release.nameFr;
    const r = byRelease.get(code) ?? {
      code,
      name: o.card.release.nameFr,
      date: o.card.release.releaseDate,
      copies: 0,
      value: 0,
      paid: 0,
    };
    r.copies += o.quantity;
    r.value += unit * o.quantity;
    r.paid += (paid ?? 0) * o.quantity;
    byRelease.set(code, r);
    if (unit >= threshold) {
      detailed.push({
        id: `${o.card.id}:${o.variant}`,
        name: o.card.name,
        localId: o.card.localId,
        release: o.card.release.nameFr,
        rarity: o.card.rarity,
        variant: variantLabel(o.variant, o.card.variants),
        quantity: o.quantity,
        unit,
        value: round(unit * o.quantity),
        paid,
      });
    }
  }
  const releases = [...byRelease.values()]
    .map((r) => ({ ...r, value: round(r.value), paid: round(r.paid) }))
    .sort((a, b) => b.value - a.value);
  detailed.sort((a, b) => b.value - a.value);

  const sealed = collection.rows
    .map((r) => ({
      id: r.id,
      name: r.product.name,
      type: r.product.type,
      quantity: r.quantity,
      purchaseDate: r.purchaseDate,
      store: r.store,
      condition: r.condition,
      unitCost: r.unitCost,
      paid: round(r.unitCost * r.quantity),
      unitValue: r.unitValue,
      value: r.unitValue !== null ? round(r.unitValue * r.quantity) : null,
      valueSource: r.valueSource,
    }))
    .sort((a, b) => (b.value ?? b.paid) - (a.value ?? a.paid));

  const v = collection.valuation;
  return {
    totals: {
      sealedValue: v.sealed.estimatedValue,
      sealedCost: v.sealed.totalCost,
      sealedCount: sealed.reduce((n, s) => n + s.quantity, 0),
      cardsValue: v.cards.value,
      cardsCost: v.cards.cost,
      cardsCount: v.cards.copies,
      cardsDistinct: v.cards.distinct,
      value: v.estimatedValue,
      cost: v.totalCost,
    },
    sealed,
    releases,
    detailed,
    detailedValue: round(detailed.reduce((n, d) => n + d.value, 0)),
    lots: investment.lots.map((l) => ({
      id: l.id,
      name: l.name,
      purchasedAt: l.purchasedAt,
      paid: l.paid,
      value: l.cm,
      releases: l.releases,
    })),
  };
}
