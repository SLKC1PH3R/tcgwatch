'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { prisma } from '@tcgwatch/db';
import { requireUser } from '@/lib/auth';
import {
  firstIssue,
  formToObject,
  optionalDate,
  optionalPrice,
  optionalText,
  requiredPrice,
} from '@/lib/form';

export interface OrderState {
  error?: string;
  success?: string;
}

const orderSchema = z.object({
  productId: z.string().min(1, 'Choisissez un produit'),
  quantity: z.coerce.number().int().min(1, 'Quantité minimale : 1').max(10_000),
  unitPrice: requiredPrice,
  shipping: optionalPrice,
  store: optionalText,
  preorder: z.string().optional(),
  orderedAt: optionalDate.refine((d) => d !== null, 'Date de commande requise'),
  expectedAt: optionalDate,
  notes: optionalText,
});

const PATH = '/collection/commandes';

/** Nouvelle commande ou précommande. */
export async function addOrderAction(_prev: OrderState, formData: FormData): Promise<OrderState> {
  const user = await requireUser();
  const parsed = orderSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const d = parsed.data;
  if (d.expectedAt && d.expectedAt < d.orderedAt!) {
    return { error: 'La livraison attendue est avant la date de commande.' };
  }
  await prisma.productOrder.create({
    data: {
      userId: user.id,
      productId: d.productId,
      quantity: d.quantity,
      unitPrice: d.unitPrice,
      shipping: d.shipping,
      store: d.store,
      preorder: d.preorder === 'on',
      orderedAt: d.orderedAt!,
      expectedAt: d.expectedAt,
      notes: d.notes,
    },
  });
  revalidatePath(PATH);
  return { success: d.preorder === 'on' ? 'Précommande ajoutée.' : 'Commande ajoutée.' };
}

async function ownOrder(userId: string, id: string) {
  return prisma.productOrder.findFirst({ where: { id, userId, receivedAt: null } });
}

/** Commande expédiée (lien de suivi facultatif), ou retour à « en attente ». */
export async function setOrderShippedAction(id: string, formData: FormData) {
  const user = await requireUser();
  const order = await ownOrder(user.id, id);
  if (!order) return;
  const undo = formData.get('annuler') === '1';
  const raw = String(formData.get('suivi') ?? '').trim();
  const tracking = /^https?:\/\//i.test(raw) ? raw.slice(0, 500) : null;
  await prisma.productOrder.update({
    where: { id },
    data: undo
      ? { shippedAt: null, trackingUrl: null }
      : { shippedAt: new Date(), trackingUrl: tracking },
  });
  revalidatePath(PATH);
}

/** Nouvelle date de livraison attendue. */
export async function setOrderExpectedAction(id: string, formData: FormData) {
  const user = await requireUser();
  const order = await ownOrder(user.id, id);
  if (!order) return;
  const parsed = optionalDate.safeParse(String(formData.get('date') ?? ''));
  if (!parsed.success) return;
  await prisma.productOrder.update({ where: { id }, data: { expectedAt: parsed.data } });
  revalidatePath(PATH);
}

/**
 * Commande reçue : elle entre dans « Mon scellé » avec son prix, ses frais de port et la date
 * de commande (date de la dépense).
 */
export async function receiveOrderAction(id: string) {
  const user = await requireUser();
  const order = await ownOrder(user.id, id);
  if (!order) return;
  await prisma.$transaction(async (tx) => {
    const item = await tx.collectionItem.create({
      data: {
        userId: user.id,
        productId: order.productId,
        quantity: order.quantity,
        purchasePrice: order.unitPrice,
        purchaseDate: order.orderedAt,
        store: order.store,
        shipping: order.shipping,
        notes: order.notes,
      },
    });
    await tx.productOrder.update({
      where: { id },
      data: { receivedAt: new Date(), collectionItemId: item.id },
    });
  });
  revalidatePath(PATH);
  revalidatePath('/collection');
  revalidatePath('/');
  redirect(`${PATH}?recue=${encodeURIComponent(id)}`);
}

/** Commande annulée ou saisie par erreur. */
export async function deleteOrderAction(id: string) {
  const user = await requireUser();
  const order = await ownOrder(user.id, id);
  if (!order) return;
  await prisma.productOrder.delete({ where: { id } });
  revalidatePath(PATH);
}
