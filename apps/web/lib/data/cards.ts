import 'server-only';
import { prisma } from '@tcgwatch/db';
import { cardmarketQuote, tcgdexAsset, TcgdexClient, type CardmarketQuote } from '@tcgwatch/market';
import { toNumber } from '@tcgwatch/shared';
import { getLocalCard } from './encyclopedia';

export interface CardPoint {
  day: string;
  trend: number | null;
  low: number | null;
  avg7: number | null;
  avg30: number | null;
  /** Prix français du jour (annonces eBay). */
  fr: number | null;
}

/** Âge maximal de la cote en base avant de relire la fiche TCGdex en direct. */
const LIVE_TTL_MS = 24 * 3600_000;

/**
 * Page d'une carte : fiche suivie (historique des cotes en base) et, si possible, la fiche
 * TCGdex du jour (image haute définition, extension, cotes actuelles).
 */
export async function getCardPage(tcgdexId: string) {
  const local = await getLocalCard(tcgdexId);
  // Carte de l'encyclopédie cotée depuis moins d'un jour (relevé quotidien du worker) : la fiche
  // s'affiche sans attendre TCGdex. Sinon, TCGdex quelques secondes au plus.
  const fresh =
    local?.imageUrl && local.priceAt && Date.now() - local.priceAt.getTime() < LIVE_TTL_MS;
  const [tracked, live, daily] = await Promise.all([
    prisma.chaseCard.findUnique({
      where: { tcgdexId },
      include: {
        release: { select: { id: true, nameFr: true, setCode: true } },
        prices: { orderBy: { date: 'asc' } },
      },
    }),
    fresh
      ? null
      : TcgdexClient.forPage()
          .getCard(tcgdexId)
          .catch(() => null),
    prisma.cardPriceDaily.findMany({ where: { cardId: tcgdexId }, orderBy: { date: 'asc' } }),
  ]);
  if (!tracked && !live && !local) return null;
  // La cote du jour lue sur TCGdex sert aussi de cache à la grille de l'extension.
  const liveQuote = live ? cardmarketQuote(live) : null;
  if (local && live) {
    await prisma.card.update({
      where: { id: local.id },
      data: {
        priceTrend: liveQuote?.trend ?? liveQuote?.price ?? null,
        priceLow: liveQuote?.low ?? null,
        priceAvg30: liveQuote?.avg30 ?? null,
        priceAvg: liveQuote?.avg ?? null,
        priceAt: new Date(),
      },
    });
  }

  // Historique quotidien de toutes les cartes cotées ; à défaut, celui des cartes suivies.
  const history: CardPoint[] = daily.length
    ? daily.map((p) => ({
        day: p.date.toISOString().slice(0, 10),
        trend: toNumber(p.trend),
        low: toNumber(p.low),
        avg7: toNumber(p.avg7),
        avg30: toNumber(p.avg30),
        fr: toNumber(p.frPrice),
      }))
    : (tracked?.prices ?? []).map((p) => ({
        day: p.date.toISOString().slice(0, 10),
        // Anciens relevés : seule la valeur affichée (tendance) était gardée.
        trend: toNumber(p.trend) ?? toNumber(p.price),
        low: toNumber(p.low),
        avg7: toNumber(p.avg7),
        avg30: toNumber(p.avg30),
        fr: null,
      }));
  const last = history.at(-1);
  const current: CardmarketQuote | null = live
    ? liveQuote
    : fresh && local.priceTrend !== null
      ? {
          // Cote du jour en base (relevée par le worker, ou par la dernière visite).
          price: toNumber(local.priceTrend)!,
          trend: toNumber(local.priceTrend),
          low: toNumber(local.priceLow),
          avg7: last?.avg7 ?? null,
          avg30: toNumber(local.priceAvg30),
          avg: toNumber(local.priceAvg),
        }
      : last && last.trend !== null
        ? {
            price: last.trend,
            trend: last.trend,
            low: last.low,
            avg7: last.avg7,
            avg30: last.avg30,
            avg: toNumber(local?.priceAvg),
          }
        : null;

  return {
    tcgdexId,
    name: live?.name ?? local?.name ?? tracked!.name,
    rarity: live?.rarity ?? local?.rarity ?? tracked?.rarity ?? null,
    image:
      // Image locale d'abord : vérifiée (ou reprise de pokemontcg.io quand TCGdex n'en a pas).
      tcgdexAsset(local?.imageUrl ?? live?.image ?? undefined, '/high.webp') ??
      tracked?.imageUrl ??
      null,
    setId: live?.set?.id ?? local?.release.tcgdexId ?? null,
    setName: live?.set?.name ?? local?.release.nameFr ?? tracked?.release.nameFr ?? null,
    local,
    tracked: tracked
      ? {
          id: tracked.id,
          manual: tracked.manual,
          alertBelow: toNumber(tracked.alertBelow),
          alertAbove: toNumber(tracked.alertAbove),
        }
      : null,
    current,
    history,
  };
}
