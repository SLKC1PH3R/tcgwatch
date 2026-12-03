import 'server-only';
import { prisma } from '@tcgwatch/db';
import { variantLabel } from '@tcgwatch/shared';
import { cardSelectFor, toCollectionCard } from './card-collection';

/**
 * Doubles d'un collectionneur : chaque carte (par variante) possédée en plusieurs exemplaires,
 * avec le nombre d'exemplaires en trop (on en garde un) et leur valeur à la cote du jour.
 */
export async function getDoubles(userId: string) {
  const rows = await prisma.ownedCard.findMany({
    where: { userId, quantity: { gt: 1 } },
    select: { variant: true, quantity: true, card: { select: cardSelectFor(userId) } },
  });
  return rows
    .map((d) => {
      const card = toCollectionCard(d.card);
      const spare = d.quantity - 1;
      return {
        key: `${card.id}:${d.variant}`,
        variant: d.variant,
        variantLabel: variantLabel(d.variant, card.variants),
        quantity: d.quantity,
        spare,
        card,
        value: (card.price ?? 0) * spare,
      };
    })
    .sort((a, b) => (b.card.price ?? 0) - (a.card.price ?? 0));
}

/**
 * Cartes cherchées : celles des listes de recherche qui ne sont pas encore dans la collection
 * (une fois chacune, même si plusieurs listes la contiennent).
 */
export async function getWantedCards(userId: string, onlyPublic = false) {
  const rows = await prisma.showcaseCard.findMany({
    where: { showcase: { userId, wanted: true, ...(onlyPublic ? { public: true } : {}) } },
    orderBy: [{ showcase: { createdAt: 'asc' } }, { position: 'asc' }],
    select: {
      targetPrice: true,
      showcase: { select: { title: true } },
      card: { select: cardSelectFor(userId) },
    },
  });
  const seen = new Set<string>();
  const out = [];
  for (const r of rows) {
    if (seen.has(r.card.id)) continue;
    seen.add(r.card.id);
    const card = toCollectionCard(r.card);
    if (card.owned > 0) continue;
    out.push({ card, list: r.showcase.title });
  }
  return out.sort((a, b) => (b.card.price ?? 0) - (a.card.price ?? 0));
}

/** Liste texte à coller dans une conversation (WhatsApp, Discord…). */
export function tradeText(
  doubles: Awaited<ReturnType<typeof getDoubles>>,
  wanted: Awaited<ReturnType<typeof getWantedCards>>,
  withPrices: boolean,
): string {
  const price = (p: number | null) =>
    withPrices && p !== null ? ` (${p.toFixed(2).replace('.', ',')} €)` : '';
  const lines: string[] = [];
  if (doubles.length > 0) {
    lines.push('Mes doubles :');
    for (const d of doubles) {
      lines.push(
        `- ${d.card.name} ${d.card.localId} · ${d.card.release.name}${d.variant !== 'normal' ? ` · ${d.variantLabel}` : ''}${d.spare > 1 ? ` ×${d.spare}` : ''}${price(d.card.price)}`,
      );
    }
  }
  if (wanted.length > 0) {
    if (lines.length > 0) lines.push('');
    lines.push('Je cherche :');
    for (const w of wanted) {
      lines.push(
        `- ${w.card.name} ${w.card.localId} · ${w.card.release.name}${price(w.card.price)}`,
      );
    }
  }
  return lines.join('\n');
}

/** Page publique d'échange : doubles et cartes cherchées, selon ce que le profil partage. */
export async function getPublicTrades(slug: string) {
  const user = await prisma.user.findFirst({
    where: {
      profileSlug: slug,
      profilePublic: true,
      OR: [{ profileDoubles: true }, { profileWanted: true }],
    },
    select: {
      id: true,
      profileName: true,
      profileAccent: true,
      profilePrices: true,
      profileContact: true,
      profileDoubles: true,
      profileWanted: true,
    },
  });
  if (!user) return null;
  const [doubles, wanted] = await Promise.all([
    user.profileDoubles ? getDoubles(user.id) : [],
    user.profileWanted ? getWantedCards(user.id, true) : [],
  ]);
  return {
    name: user.profileName?.trim() || 'Collectionneur',
    accent: user.profileAccent,
    contact: user.profileContact,
    showPrices: user.profilePrices,
    doubles,
    wanted,
    text: tradeText(doubles, wanted, user.profilePrices),
  };
}
