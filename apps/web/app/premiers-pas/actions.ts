'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@tcgwatch/db';
import { toNumber } from '@tcgwatch/shared';
import { requireUser } from '@/lib/auth';
import { setFollowTarget } from '@/lib/follows';
import { PROFILE_ACCENTS } from '@/lib/profile-accents';

export type Collects = 'cartes' | 'scelles' | 'les-deux';

/** Étape « Ton profil » : pseudo, carte d'avatar (n'importe laquelle) et couleur. */
export async function saveOnboardingProfileAction(input: {
  name: string;
  avatarCardId: string | null;
  accent: string | null;
}) {
  const user = await requireUser();
  const name = input.name.trim().slice(0, 40);
  const avatar =
    input.avatarCardId &&
    (await prisma.card.count({ where: { id: input.avatarCardId, imageUrl: { not: null } } }))
      ? input.avatarCardId
      : null;
  const accent = PROFILE_ACCENTS.some((a) => a.key === input.accent) ? input.accent : null;
  await prisma.user.update({
    where: { id: user.id },
    data: {
      profileName: name || null,
      ...(name && !user.name ? { name } : {}),
      profileAvatarCardId: avatar,
      profileAccent: accent,
    },
  });
}

/** Étape 1 : ce que l'utilisateur collectionne (décide des étapes suivantes). */
export async function setCollectsAction(collects: Collects) {
  const user = await requireUser();
  if (!['cartes', 'scelles', 'les-deux'].includes(collects)) return;
  await prisma.user.update({ where: { id: user.id }, data: { collects } });
}

/** Étape 2 : première carte de la collection (un exemplaire, version normale). */
export async function addFirstCardAction(cardId: string) {
  const user = await requireUser();
  if (!(await prisma.card.count({ where: { id: cardId } }))) return;
  await prisma.ownedCard.upsert({
    where: { userId_cardId_variant: { userId: user.id, cardId, variant: 'normal' } },
    create: { userId: user.id, cardId, variant: 'normal', quantity: 1 },
    update: {},
  });
}

export interface ProductResult {
  id: string;
  name: string;
  image: string | null;
  extension: string | null;
  msrp: number | null;
}

/** Recherche d'un produit scellé : chaque mot dans le nom ou l'extension. */
export async function searchProductsAction(q: string): Promise<ProductResult[]> {
  await requireUser();
  const words = q.trim().split(/\s+/).filter(Boolean).slice(0, 5);
  if (words.length === 0 || q.trim().length < 2) return [];
  const products = await prisma.product.findMany({
    where: {
      AND: words.map((w) => ({
        OR: [
          { name: { contains: w, mode: 'insensitive' as const } },
          { extension: { nameFr: { contains: w, mode: 'insensitive' as const } } },
        ],
      })),
    },
    orderBy: [{ releaseDate: { sort: 'desc', nulls: 'last' } }, { name: 'asc' }],
    take: 8,
    select: {
      id: true,
      name: true,
      imageUrl: true,
      msrp: true,
      extension: { select: { nameFr: true } },
    },
  });
  return products.map((p) => ({
    id: p.id,
    name: p.name,
    image: p.imageUrl,
    extension: p.extension?.nameFr ?? null,
    msrp: toNumber(p.msrp),
  }));
}

/**
 * Étape 3 : premier scellé. « have » : dans la collection, au prix payé ; « follow » : suivi,
 * avec alerte de retour en stock.
 */
export async function addFirstSealedAction(
  productId: string,
  mode: 'have' | 'follow',
  price: number | null,
) {
  const user = await requireUser();
  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { id: true, msrp: true },
  });
  if (!product) return;
  if (mode === 'follow') {
    await setFollowTarget(user.id, product.id, null);
    return;
  }
  const paid =
    price !== null && Number.isFinite(price) && price >= 0 ? price : toNumber(product.msrp);
  await prisma.collectionItem.create({
    data: {
      userId: user.id,
      productId: product.id,
      quantity: 1,
      purchasePrice: paid ?? 0,
      purchaseDate: new Date(),
    },
  });
}

/** Fin des premiers pas : direction l'accueil. */
export async function finishOnboardingAction() {
  const user = await requireUser();
  await prisma.user.update({ where: { id: user.id }, data: { onboardedAt: new Date() } });
  revalidatePath('/', 'layout');
  redirect('/');
}
