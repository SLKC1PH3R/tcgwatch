'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { prisma } from '@tcgwatch/db';
import { requireUser } from '@/lib/auth';
import { setFollowAll, setFollowTarget, unfollow } from '@/lib/follows';
import { firstIssue, formToObject, optionalText, requiredPrice } from '@/lib/form';

const PATH = '/produits/mes-produits';

const schema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('prix'),
    targetPrice: requiredPrice.refine((v) => v > 0, 'Le bon prix doit être positif'),
    marketQuery: optionalText,
  }),
  z.object({ mode: z.literal('stock'), marketQuery: optionalText }),
]);

function fail(message: string): never {
  redirect(`${PATH}?erreur=${encodeURIComponent(message)}`);
}

/**
 * Ajoute un produit à « Mes produits » ou modifie son bon prix et ses mots-clés : le bon prix
 * est aussi le prix cible des alertes boutiques, eBay et Cardmarket. `mode=stock` : suivi sans
 * bon prix, pour les seules alertes de retour en stock et de précommande.
 */
export async function saveMyProductAction(formData: FormData) {
  const user = await requireUser();
  const data = formToObject(formData);
  const parsed = schema.safeParse({ mode: 'prix', ...data });
  if (!parsed.success) fail(firstIssue(parsed.error));
  const product = await prisma.product.findUnique({
    where: { id: data.productId ?? '' },
    select: { id: true },
  });
  if (!product) fail('Produit introuvable');
  await setFollowTarget(
    user.id,
    product.id,
    parsed.data.mode === 'prix' ? parsed.data.targetPrice : null,
  );
  // Mots-clés des recherches d'annonces : communs à tous, réglés par un administrateur.
  if (user.role === 'ADMIN') {
    await prisma.product.update({
      where: { id: product.id },
      data: { marketQuery: parsed.data.marketQuery ?? null },
    });
  }
  revalidatePath(PATH);
  revalidatePath(`/produits/${product.id}`);
  redirect(`${PATH}#p-${product.id}`);
}

/** Retire un produit de « Mes produits » (plus de bon prix, annonces eBay effacées). */
export async function removeMyProductAction(productId: string) {
  const user = await requireUser();
  await unfollow(user.id, productId);
  // Plus personne avec un bon prix : annonces eBay effacées.
  const followed = await prisma.productFollow.count({
    where: { productId, targetPrice: { not: null } },
  });
  if (followed === 0) await prisma.marketListing.deleteMany({ where: { productId } });
  revalidatePath(PATH);
  revalidatePath(`/produits/${productId}`);
}

/**
 * « Suivre tout » / « Ne plus rien suivre ». `keep` : en arrêtant, garder ses produits suivis
 * (true) ou les retirer aussi, bons prix compris (false).
 */
export async function setFollowAllAction(followAll: boolean, keep: boolean) {
  const user = await requireUser();
  await setFollowAll(user.id, followAll, !followAll && !keep);
  for (const path of [PATH, '/alertes', '/retours-en-stock']) revalidatePath(path);
}
