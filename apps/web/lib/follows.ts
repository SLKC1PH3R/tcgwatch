import 'server-only';
import { prisma, type AlertType } from '@tcgwatch/db';

/**
 * Product.targetPrice = plus haut bon prix parmi les suiveurs : c'est lui qui déclenche les
 * alertes de prix et la recherche d'annonces ; le worker filtre ensuite par le bon prix de
 * chacun. À rappeler après chaque changement de suivi.
 */
export async function syncProductTarget(productId: string) {
  const top = await prisma.productFollow.aggregate({
    where: { productId, targetPrice: { not: null } },
    _max: { targetPrice: true },
  });
  await prisma.product.update({
    where: { id: productId },
    data: { targetPrice: top._max.targetPrice },
  });
}

/**
 * Suit un produit (ou change son bon prix ; null : suivi sans bon prix). Un produit suivi
 * déclenche aussi les alertes de retour en stock, sauf si `restock` vaut false.
 */
export async function setFollowTarget(
  userId: string,
  productId: string,
  targetPrice: number | null,
  restock = true,
) {
  await prisma.productFollow.upsert({
    where: { userId_productId: { userId, productId } },
    create: { userId, productId, targetPrice, restock },
    update: { targetPrice, restock },
  });
  await syncProductTarget(productId);
}

/**
 * Suivre tous les produits (alertes de stock, précommandes, plus bas, marché) ou seulement les
 * siens. `dropMine` : arrête aussi le suivi de chacun de ses produits, bons prix compris.
 */
export async function setFollowAll(userId: string, followAll: boolean, dropMine = false) {
  await prisma.alertSettings.upsert({
    where: { userId },
    create: { userId, followAll },
    update: { followAll },
  });
  if (followAll || !dropMine) return;
  const mine = await prisma.productFollow.findMany({
    where: { userId },
    select: { productId: true },
  });
  await prisma.productFollow.deleteMany({ where: { userId } });
  for (const { productId } of mine) await syncProductTarget(productId);
  // Produits que plus personne ne suit à un bon prix : annonces eBay effacées.
  const orphan = await prisma.product.findMany({
    where: { id: { in: mine.map((m) => m.productId) }, targetPrice: null },
    select: { id: true },
  });
  if (orphan.length) {
    await prisma.marketListing.deleteMany({
      where: { productId: { in: orphan.map((o) => o.id) } },
    });
  }
}

/** Suit-on tous les produits ? Réglage explicite, sinon oui pour un administrateur. */
export function followsAll(
  user: { role: string },
  settings: { followAll: boolean | null } | null,
): boolean {
  return settings?.followAll ?? user.role === 'ADMIN';
}

/** Ne suit plus le produit (bon prix et sourdines effacés). */
export async function unfollow(userId: string, productId: string) {
  await prisma.productFollow.deleteMany({ where: { userId, productId } });
  await syncProductTarget(productId);
}

/** Coupe ou rétablit un type d'alerte pour un produit (le suivi est créé au besoin). */
export async function setFollowMute(
  userId: string,
  productId: string,
  type: AlertType,
  mute: boolean,
) {
  const follow = await prisma.productFollow.findUnique({
    where: { userId_productId: { userId, productId } },
    select: { mutedAlerts: true },
  });
  const set = new Set(follow?.mutedAlerts ?? []);
  if (mute) set.add(type);
  else set.delete(type);
  await prisma.productFollow.upsert({
    where: { userId_productId: { userId, productId } },
    create: { userId, productId, mutedAlerts: [...set] },
    update: { mutedAlerts: [...set] },
  });
}

/** État du suivi pour le bouton « Suivre tout » : suit-on tout, et combien de produits à soi. */
export async function getFollowScope(user: { id: string; role: string }) {
  const [settings, mine] = await Promise.all([
    prisma.alertSettings.findUnique({ where: { userId: user.id }, select: { followAll: true } }),
    prisma.productFollow.count({
      where: { userId: user.id, OR: [{ restock: true }, { targetPrice: { not: null } }] },
    }),
  ]);
  return { followAll: followsAll(user, settings), mine };
}
