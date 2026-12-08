'use server';

import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { prisma } from '@tcgwatch/db';
import { parseCollectionCsv, toCollectionVariant } from '@tcgwatch/shared';
import { requireUser } from '@/lib/auth';
import { previewImport } from '@/lib/data/collection-import';
import {
  firstIssue,
  formToObject,
  optionalDate,
  optionalPrice,
  optionalText,
  requiredPrice,
} from '@/lib/form';

const BASE = '/collection/cartes';

/**
 * Variantes de collection des cartes : la base d'une carte tout holo est rangée sous `normal`
 * (comme l'ajout rapide et les classeurs), pour ne jamais créer deux lignes pour un exemplaire.
 */
async function variantsOf(cardIds: string[]): Promise<Map<string, string[]>> {
  const cards = await prisma.card.findMany({
    where: { id: { in: [...new Set(cardIds)] } },
    select: { id: true, variants: true },
  });
  return new Map(cards.map((c) => [c.id, c.variants]));
}
const VARIANTS = ['normal', 'reverse', 'holo', 'firstEdition', 'stamp'] as const;

// ─── Ajout rapide / quantités ────────────────────────────

const quickSchema = z.object({
  variant: z.enum(VARIANTS),
  quantities: z.record(z.string(), z.number().int().min(0).max(999)),
});

/**
 * Ajout rapide : quantités d'une variante pour les cartes d'une extension (0 = retirée).
 * Seules les cartes de cette extension sont modifiées.
 */
export async function saveQuickAddAction(
  code: string,
  payload: { variant: string; quantities: Record<string, number> },
): Promise<{ saved: number; error?: string }> {
  const user = await requireUser();
  const parsed = quickSchema.safeParse(payload);
  if (!parsed.success) return { saved: 0, error: firstIssue(parsed.error) };
  const { variant, quantities } = parsed.data;
  const cards = await prisma.card.findMany({
    where: { id: { in: Object.keys(quantities) }, release: { tcgdexId: code } },
    select: { id: true },
  });
  await prisma.$transaction(
    cards.map(({ id }) =>
      quantities[id]! > 0
        ? prisma.ownedCard.upsert({
            where: { userId_cardId_variant: { userId: user.id, cardId: id, variant } },
            update: { quantity: quantities[id]! },
            create: { userId: user.id, cardId: id, variant, quantity: quantities[id]! },
          })
        : prisma.ownedCard.deleteMany({ where: { userId: user.id, cardId: id, variant } }),
    ),
  );
  revalidatePath(BASE, 'layout');
  return { saved: cards.length };
}

/** +1 / −1 sur une carte (fiche carte, classeurs). */
export async function adjustOwnedCardAction(cardId: string, delta: 1 | -1, asked = 'normal') {
  const user = await requireUser();
  if (!VARIANTS.includes(asked as never)) return;
  const variant = toCollectionVariant(asked, (await variantsOf([cardId])).get(cardId) ?? []);
  const current = await prisma.ownedCard.findUnique({
    where: { userId_cardId_variant: { userId: user.id, cardId, variant } },
  });
  const next = (current?.quantity ?? 0) + delta;
  if (next <= 0) {
    if (current) await prisma.ownedCard.delete({ where: { id: current.id } });
  } else if (current) {
    await prisma.ownedCard.update({ where: { id: current.id }, data: { quantity: next } });
  } else {
    await prisma.ownedCard.create({ data: { userId: user.id, cardId, variant, quantity: next } });
  }
  revalidatePath(BASE, 'layout');
  revalidatePath(`/cartes/${cardId}`);
}

const pileSchema = z
  .array(
    z.object({
      cardId: z.string().min(1).max(80),
      variant: z.enum(VARIANTS),
      quantity: z.number().int().min(1).max(99),
    }),
  )
  .min(1)
  .max(500);

/** Scanner en rafale : ajoute d'un coup les cartes de la pile (exemplaires en plus). */
export async function addOwnedCardsAction(
  items: { cardId: string; variant: string; quantity: number }[],
): Promise<{ saved: number; error?: string }> {
  const user = await requireUser();
  const parsed = pileSchema.safeParse(items);
  if (!parsed.success) return { saved: 0, error: firstIssue(parsed.error) };
  const known = await variantsOf(parsed.data.map((i) => i.cardId));
  const rows = parsed.data
    .filter((i) => known.has(i.cardId))
    .map((i) => ({ ...i, variant: toCollectionVariant(i.variant, known.get(i.cardId)!) }));
  await prisma.$transaction(
    rows.map((i) =>
      prisma.ownedCard.upsert({
        where: {
          userId_cardId_variant: { userId: user.id, cardId: i.cardId, variant: i.variant },
        },
        update: { quantity: { increment: i.quantity } },
        create: { userId: user.id, cardId: i.cardId, variant: i.variant, quantity: i.quantity },
      }),
    ),
  );
  revalidatePath(BASE, 'layout');
  return { saved: rows.reduce((n, i) => n + i.quantity, 0) };
}

// ─── Classeurs ───────────────────────────────────────────

const binderSchema = z.object({
  name: optionalText,
  description: optionalText,
  release: optionalText,
});

export async function createBinderAction(formData: FormData) {
  const user = await requireUser();
  const parsed = binderSchema.safeParse(formToObject(formData));
  if (!parsed.success)
    redirect(`${BASE}/classeurs?erreur=${encodeURIComponent(firstIssue(parsed.error))}`);
  const { name, description, release: code } = parsed.data;
  const release = code
    ? await prisma.release.findUnique({
        where: { tcgdexId: code },
        select: { id: true, nameFr: true },
      })
    : null;
  if (code && !release)
    redirect(`${BASE}/classeurs?erreur=${encodeURIComponent('Extension inconnue')}`);
  if (!release && !name) {
    redirect(`${BASE}/classeurs?erreur=${encodeURIComponent('Donnez un nom au classeur')}`);
  }
  const binder = await prisma.cardBinder.create({
    data: {
      userId: user.id,
      name: name ?? release!.nameFr,
      description: description ?? null,
      releaseId: release?.id ?? null,
    },
  });
  redirect(`${BASE}/classeurs/${binder.id}`);
}

export async function updateBinderAction(id: string, formData: FormData) {
  const user = await requireUser();
  const parsed = binderSchema.safeParse(formToObject(formData));
  if (!parsed.success || !parsed.data.name) return;
  await prisma.cardBinder.updateMany({
    where: { id, userId: user.id },
    data: { name: parsed.data.name, description: parsed.data.description ?? null },
  });
  revalidatePath(`${BASE}/classeurs/${id}`);
}

export async function deleteBinderAction(id: string) {
  const user = await requireUser();
  await prisma.cardBinder.deleteMany({ where: { id, userId: user.id } });
  redirect(`${BASE}/classeurs`);
}

export async function addBinderCardAction(binderId: string, cardId: string) {
  const user = await requireUser();
  if (!(await prisma.cardBinder.count({ where: { id: binderId, userId: user.id } }))) return;
  const last = await prisma.binderCard.aggregate({ where: { binderId }, _max: { position: true } });
  await prisma.binderCard.upsert({
    where: { binderId_cardId: { binderId, cardId } },
    update: {},
    create: { binderId, cardId, position: (last._max.position ?? -1) + 1 },
  });
  await prisma.cardBinder.update({ where: { id: binderId }, data: { updatedAt: new Date() } });
  revalidatePath(`${BASE}/classeurs/${binderId}`);
}

export async function removeBinderCardAction(binderId: string, cardId: string) {
  const user = await requireUser();
  await prisma.binderCard.deleteMany({ where: { binderId, cardId, binder: { userId: user.id } } });
  revalidatePath(`${BASE}/classeurs/${binderId}`);
}

// ─── Vitrines ────────────────────────────────────────────

const showcaseSchema = z.object({
  title: z.string().trim().min(1, 'Donnez un titre à la vitrine').max(120),
  description: optionalText,
});

export async function createShowcaseAction(formData: FormData) {
  const user = await requireUser();
  const parsed = showcaseSchema.safeParse(formToObject(formData));
  if (!parsed.success) {
    redirect(`${BASE}/vitrines?erreur=${encodeURIComponent(firstIssue(parsed.error))}`);
  }
  const showcase = await prisma.showcase.create({
    data: {
      userId: user.id,
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      slug: randomBytes(9).toString('base64url'),
      wanted: formData.get('wanted') === 'on',
    },
  });
  redirect(`${BASE}/vitrines/${showcase.id}`);
}

export async function updateShowcaseAction(id: string, formData: FormData) {
  const user = await requireUser();
  const data = formToObject(formData);
  const parsed = showcaseSchema.safeParse(data);
  if (!parsed.success) {
    redirect(`${BASE}/vitrines/${id}?erreur=${encodeURIComponent(firstIssue(parsed.error))}`);
  }
  await prisma.showcase.updateMany({
    where: { id, userId: user.id },
    data: {
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      public: data.public === 'on',
      showPrices: data.showPrices === 'on',
      wanted: data.wanted === 'on',
    },
  });
  revalidatePath(`${BASE}/vitrines/${id}`);
  revalidatePath(`${BASE}/vitrines`);
}

/** Nouveau lien public (l'ancien ne fonctionne plus). */
export async function renewShowcaseLinkAction(id: string) {
  const user = await requireUser();
  await prisma.showcase.updateMany({
    where: { id, userId: user.id },
    data: { slug: randomBytes(9).toString('base64url') },
  });
  revalidatePath(`${BASE}/vitrines/${id}`);
}

export async function deleteShowcaseAction(id: string) {
  const user = await requireUser();
  await prisma.showcase.deleteMany({ where: { id, userId: user.id } });
  redirect(`${BASE}/vitrines`);
}

export async function addShowcaseCardAction(showcaseId: string, cardId: string) {
  const user = await requireUser();
  if (!(await prisma.showcase.count({ where: { id: showcaseId, userId: user.id } }))) return;
  const last = await prisma.showcaseCard.aggregate({
    where: { showcaseId },
    _max: { position: true },
  });
  await prisma.showcaseCard.upsert({
    where: { showcaseId_cardId: { showcaseId, cardId } },
    update: {},
    create: { showcaseId, cardId, position: (last._max.position ?? -1) + 1 },
  });
  await prisma.showcase.update({ where: { id: showcaseId }, data: { updatedAt: new Date() } });
  revalidatePath(`${BASE}/vitrines/${showcaseId}`);
  revalidatePath(`${BASE}/vitrines/${showcaseId}/ajouter`);
}

export async function removeShowcaseCardAction(showcaseId: string, cardId: string) {
  const user = await requireUser();
  await prisma.showcaseCard.deleteMany({
    where: { showcaseId, cardId, showcase: { userId: user.id } },
  });
  revalidatePath(`${BASE}/vitrines/${showcaseId}`);
}

// ─── Prix d'achat ────────────────────────────────────────

export interface LotState {
  error?: string;
  success?: string;
}

const lotSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, 'Donnez un nom au lot').max(80),
  price: requiredPrice,
  purchasedAt: optionalDate.refine((d) => d !== null, 'Date d’achat requise'),
  notes: optionalText,
});

/** Crée ou modifie un lot d'achat (prix payé, extensions couvertes). */
export async function saveCardLotAction(_prev: LotState, formData: FormData): Promise<LotState> {
  const user = await requireUser();
  const parsed = lotSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const releases = [...new Set(formData.getAll('releases').map(String))].filter(Boolean);
  if (releases.length === 0) return { error: 'Cochez au moins une extension' };
  const data = {
    name: parsed.data.name,
    price: parsed.data.price,
    purchasedAt: parsed.data.purchasedAt!,
    notes: parsed.data.notes,
    releases,
  };
  if (parsed.data.id) {
    await prisma.cardLot.updateMany({ where: { id: parsed.data.id, userId: user.id }, data });
  } else {
    await prisma.cardLot.create({ data: { ...data, userId: user.id } });
  }
  revalidatePath(BASE, 'layout');
  return { success: parsed.data.id ? 'Lot modifié' : 'Lot ajouté' };
}

export async function deleteCardLotAction(id: string) {
  const user = await requireUser();
  await prisma.cardLot.deleteMany({ where: { id, userId: user.id } });
  revalidatePath(BASE, 'layout');
}

const purchaseSchema = z.object({
  purchasePrice: optionalPrice,
  purchasedAt: optionalDate,
});

/** Prix d'achat par exemplaire d'une carte possédée (vide : prix inconnu, lot ou booster). */
export async function setCardPurchaseAction(
  cardId: string,
  variant: string,
  formData: FormData,
): Promise<void> {
  const user = await requireUser();
  const parsed = purchaseSchema.safeParse(formToObject(formData));
  if (!parsed.success) redirect(`/cartes/${encodeURIComponent(cardId)}?erreur=achat`);
  await prisma.ownedCard.updateMany({
    where: { userId: user.id, cardId, variant },
    data: {
      purchasePrice: parsed.data.purchasePrice,
      purchasedAt: parsed.data.purchasePrice === null ? null : parsed.data.purchasedAt,
    },
  });
  revalidatePath(`/cartes/${encodeURIComponent(cardId)}`);
  revalidatePath(BASE, 'layout');
}

// ─── Import de collection ────────────────────────────────

/** Analyse d'un fichier CSV : colonnes reconnues et carte trouvée pour chaque ligne. */
export async function previewImportAction(text: string) {
  await requireUser();
  if (text.length > 2_000_000) return { error: 'Fichier trop gros (2 Mo au plus)' } as const;
  const { columns, rows } = parseCollectionCsv(text);
  if (rows.length === 0) {
    return {
      error:
        'Aucune ligne lisible : il faut au moins une colonne « Numéro » ou « Nom » dans la première ligne.',
    } as const;
  }
  if (rows.length > 5000) return { error: '5 000 lignes au plus par import' } as const;
  return { columns, rows: await previewImport(rows) } as const;
}

const importSchema = z
  .array(
    z.object({
      cardId: z.string().min(1).max(80),
      variant: z.enum(VARIANTS),
      quantity: z.number().int().min(1).max(999),
      price: z.number().min(0).max(100_000).nullable(),
    }),
  )
  .min(1)
  .max(5000);

/**
 * Import confirmé : exemplaires ajoutés à ceux déjà possédés ; le prix d'achat du fichier est
 * gardé quand la carte n'en a pas encore.
 */
export async function importCardsAction(
  items: { cardId: string; variant: string; quantity: number; price: number | null }[],
): Promise<{ saved: number; error?: string }> {
  const user = await requireUser();
  const parsed = importSchema.safeParse(items);
  if (!parsed.success) return { saved: 0, error: firstIssue(parsed.error) };
  // Lignes identiques regroupées (même carte, même version).
  const merged = new Map<
    string,
    { cardId: string; variant: string; quantity: number; price: number | null }
  >();
  const cardVariants = await variantsOf(parsed.data.map((i) => i.cardId));
  for (const raw of parsed.data) {
    const i = {
      ...raw,
      variant: toCollectionVariant(raw.variant, cardVariants.get(raw.cardId) ?? []),
    };
    const k = `${i.cardId}:${i.variant}`;
    const prev = merged.get(k);
    merged.set(
      k,
      prev
        ? { ...prev, quantity: prev.quantity + i.quantity, price: prev.price ?? i.price }
        : { ...i },
    );
  }
  const rows = [...merged.values()];
  const known = new Set(
    (
      await prisma.card.findMany({
        where: { id: { in: rows.map((r) => r.cardId) } },
        select: { id: true },
      })
    ).map((c) => c.id),
  );
  const valid = rows.filter((r) => known.has(r.cardId));
  for (let i = 0; i < valid.length; i += 200) {
    await prisma.$transaction(
      valid.slice(i, i + 200).map((r) =>
        prisma.ownedCard.upsert({
          where: {
            userId_cardId_variant: { userId: user.id, cardId: r.cardId, variant: r.variant },
          },
          update: { quantity: { increment: r.quantity } },
          create: {
            userId: user.id,
            cardId: r.cardId,
            variant: r.variant,
            quantity: r.quantity,
            purchasePrice: r.price,
          },
        }),
      ),
    );
    // Prix d'achat pour les cartes qui n'en avaient pas.
    for (const r of valid.slice(i, i + 200).filter((x) => x.price !== null)) {
      await prisma.ownedCard.updateMany({
        where: { userId: user.id, cardId: r.cardId, variant: r.variant, purchasePrice: null },
        data: { purchasePrice: r.price },
      });
    }
  }
  revalidatePath(BASE, 'layout');
  return { saved: valid.reduce((n, r) => n + r.quantity, 0) };
}

// ─── Revente de cartes ───────────────────────────────────

const cardSaleSchema = z.object({
  variant: z.enum(VARIANTS),
  quantity: z.coerce.number().int().min(1, 'Quantité minimale : 1').max(999),
  salePrice: requiredPrice,
  saleFees: optionalPrice,
  soldAt: optionalDate.refine((d) => d !== null, 'Date de vente requise'),
  saleChannel: optionalText,
});

export type CardSaleState = { error?: string; success?: string };

/**
 * Revente d'exemplaires d'une carte : retirés de la collection et enregistrés avec leur prix
 * d'achat connu, pour le bilan des reventes.
 */
export async function sellCardAction(
  cardId: string,
  _prev: CardSaleState,
  formData: FormData,
): Promise<CardSaleState> {
  const user = await requireUser();
  const parsed = cardSaleSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const d = parsed.data;
  const owned = await prisma.ownedCard.findUnique({
    where: { userId_cardId_variant: { userId: user.id, cardId, variant: d.variant } },
  });
  if (!owned) return { error: 'Vous ne possédez pas cette variante.' };
  if (d.quantity > owned.quantity) {
    return { error: `Vous n’en possédez que ${owned.quantity}.` };
  }
  if (d.soldAt! > new Date()) return { error: 'La date de vente est dans le futur.' };
  await prisma.$transaction([
    prisma.cardSale.create({
      data: {
        userId: user.id,
        cardId,
        variant: d.variant,
        quantity: d.quantity,
        salePrice: d.salePrice,
        saleFees: d.saleFees ?? 0,
        saleChannel: d.saleChannel,
        soldAt: d.soldAt!,
        unitCost: owned.purchasePrice,
        purchasedAt: owned.purchasedAt,
      },
    }),
    d.quantity === owned.quantity
      ? prisma.ownedCard.delete({ where: { id: owned.id } })
      : prisma.ownedCard.update({
          where: { id: owned.id },
          data: { quantity: owned.quantity - d.quantity },
        }),
  ]);
  revalidatePath(`/cartes/${encodeURIComponent(cardId)}`);
  revalidatePath(BASE, 'layout');
  revalidatePath('/collection/bilan');
  return { success: 'Vente enregistrée.' };
}

/** Annule une vente : les exemplaires reviennent dans la collection. */
export async function cancelCardSaleAction(id: string): Promise<void> {
  const user = await requireUser();
  const sale = await prisma.cardSale.findFirst({ where: { id, userId: user.id } });
  if (!sale) return;
  await prisma.$transaction([
    prisma.cardSale.delete({ where: { id: sale.id } }),
    prisma.ownedCard.upsert({
      where: {
        userId_cardId_variant: { userId: user.id, cardId: sale.cardId, variant: sale.variant },
      },
      update: { quantity: { increment: sale.quantity } },
      create: {
        userId: user.id,
        cardId: sale.cardId,
        variant: sale.variant,
        quantity: sale.quantity,
        purchasePrice: sale.unitCost,
        purchasedAt: sale.purchasedAt,
      },
    }),
  ]);
  revalidatePath(`/cartes/${encodeURIComponent(sale.cardId)}`);
  revalidatePath(BASE, 'layout');
  revalidatePath('/collection/bilan');
}

/** Prix cible d'une carte d'une liste de recherche (vide : pas d'alerte). */
export async function setWantedTargetAction(
  showcaseId: string,
  cardId: string,
  formData: FormData,
): Promise<void> {
  const user = await requireUser();
  const parsed = optionalPrice.safeParse(String(formData.get('target') ?? ''));
  const base = `${BASE}/vitrines/${showcaseId}`;
  if (!parsed.success) redirect(`${base}?erreur=${encodeURIComponent(firstIssue(parsed.error))}`);
  await prisma.showcaseCard.updateMany({
    where: { showcaseId, cardId, showcase: { userId: user.id, wanted: true } },
    data: { targetPrice: parsed.data },
  });
  revalidatePath(base);
}

// ─── Achat d'une carte à l'unité ─────────────────────────

const cardPurchaseSchema = z.object({
  variant: z.enum(VARIANTS),
  /** « attach » : prix rattaché aux exemplaires déjà dans la collection ; « new » : achat en plus. */
  mode: z.enum(['attach', 'new']).default('new'),
  quantity: z.coerce.number().int().min(1, 'Quantité minimale : 1').max(999),
  purchasePrice: requiredPrice,
  purchasedAt: optionalDate.refine((d) => d !== null, 'Date d’achat requise'),
  /** Prix déjà payé dans ce lot (master set…) : détail, pas compté en plus. */
  lotId: optionalText,
});

export type CardPurchaseState = { error?: string; success?: string };

/**
 * Enregistre un achat sur une ligne de la collection (carte + variante).
 * - « attach » : prix rattaché à `quantity` exemplaires déjà possédés ;
 * - « new » : exemplaires ajoutés.
 * Prix par exemplaire en moyenne pondérée, les exemplaires sans prix comptant pour 0 €.
 */
async function applyPurchase(
  userId: string,
  cardId: string,
  variant: string,
  p: { mode: 'attach' | 'new'; quantity: number; price: number; date: Date; lotId: string | null },
): Promise<{ error?: string; attached?: boolean }> {
  const key = { userId_cardId_variant: { userId, cardId, variant } };
  const owned = await prisma.ownedCard.findUnique({ where: key });
  const before = owned?.quantity ?? 0;
  const known = owned?.purchasePrice ? Number(owned.purchasePrice) : 0;
  const round = (n: number) => Math.round(n * 100) / 100;
  if (p.mode === 'attach') {
    if (!owned) return { error: 'Cette variante n’est pas dans votre collection.' };
    if (p.quantity > before) return { error: `Vous n’en avez que ${before} dans la collection.` };
    const unit = round((p.price * p.quantity + known * (before - p.quantity)) / before);
    await prisma.ownedCard.update({
      where: key,
      data: { purchasePrice: unit, purchasedAt: p.date, lotId: p.lotId },
    });
    return { attached: true };
  }
  const quantity = before + p.quantity;
  const unit = round((known * before + p.price * p.quantity) / quantity);
  await prisma.ownedCard.upsert({
    where: key,
    create: {
      userId,
      cardId,
      variant,
      quantity,
      purchasePrice: unit,
      purchasedAt: p.date,
      lotId: p.lotId,
    },
    update: { quantity, purchasePrice: unit, purchasedAt: p.date, lotId: p.lotId },
  });
  return { attached: false };
}

export interface CardmarketImportResult {
  attached: number;
  added: number;
  /** Produits Cardmarket introuvables dans la base (nom si le fichier le donne). */
  unknown: { productId: number; name: string | null }[];
  error?: string;
}

/**
 * Import des achats Cardmarket (CSV) : chaque article est retrouvé par son identifiant de
 * produit Cardmarket. Une carte déjà dans la collection reçoit le prix payé (rattaché),
 * sauf `addAll` : les exemplaires sont alors ajoutés en plus.
 */
export async function importCardmarketAction(
  rows: {
    productId: number;
    name: string | null;
    quantity: number;
    price: number | null;
    reverse: boolean;
    firstEdition: boolean;
    date: string | null;
  }[],
  opts: { addAll: boolean; date: string },
): Promise<CardmarketImportResult> {
  const user = await requireUser();
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > 2000) {
    return { attached: 0, added: 0, unknown: [], error: 'Fichier vide ou trop long.' };
  }
  const fallback = new Date(
    `${/^\d{4}-\d{2}-\d{2}$/.test(opts.date) ? opts.date : new Date().toISOString().slice(0, 10)}T00:00:00Z`,
  );
  const cards = await prisma.card.findMany({
    where: { cardmarketId: { in: [...new Set(rows.map((r) => r.productId))] } },
    select: { id: true, cardmarketId: true, variants: true },
  });
  const byProduct = new Map(cards.map((c) => [c.cardmarketId!, c]));
  const result: CardmarketImportResult = { attached: 0, added: 0, unknown: [] };
  for (const r of rows) {
    const card = byProduct.get(r.productId);
    if (!card) {
      if (!result.unknown.some((u) => u.productId === r.productId)) {
        result.unknown.push({ productId: r.productId, name: r.name });
      }
      continue;
    }
    if (!r.price || r.price <= 0) continue;
    const variant = toCollectionVariant(
      r.reverse ? 'reverse' : r.firstEdition ? 'firstEdition' : 'normal',
      card.variants,
    );
    const date = r.date ? new Date(`${r.date}T00:00:00Z`) : fallback;
    const quantity = Math.max(1, Math.min(999, Math.round(r.quantity)));
    let mode: 'attach' | 'new' = 'new';
    if (!opts.addAll) {
      const owned = await prisma.ownedCard.findUnique({
        where: { userId_cardId_variant: { userId: user.id, cardId: card.id, variant } },
        select: { quantity: true },
      });
      if (owned && owned.quantity >= quantity) mode = 'attach';
    }
    const done = await applyPurchase(user.id, card.id, variant, {
      mode,
      quantity,
      price: r.price,
      date,
      lotId: null,
    });
    if (done.attached) result.attached += quantity;
    else if (!done.error) result.added += quantity;
  }
  revalidatePath(BASE, 'layout');
  return result;
}

/**
 * Achat d'une carte à l'unité.
 * - « attach » : la carte est déjà dans la collection (classeur, ajout rapide) ; le prix est
 *   rattaché à `quantity` de ses exemplaires, sans en ajouter.
 * - « new » : achat en plus (enchère, autre vente) ; les exemplaires sont ajoutés.
 * Une ligne ne garde qu'un prix par exemplaire : moyenne pondérée, les exemplaires sans prix
 * (booster, lot) comptant pour 0 €, pour que le total investi reste juste.
 */
export async function addCardPurchaseAction(
  cardId: string,
  _prev: CardPurchaseState,
  formData: FormData,
): Promise<CardPurchaseState> {
  const user = await requireUser();
  const parsed = cardPurchaseSchema.safeParse(formToObject(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const d = parsed.data;
  if (d.purchasedAt! > new Date()) return { error: 'La date d’achat est dans le futur.' };
  const card = await prisma.card.findUnique({
    where: { id: cardId },
    select: { name: true, variants: true },
  });
  if (!card) return { error: 'Carte introuvable.' };
  const variant = toCollectionVariant(d.variant, card.variants);
  const lotId = d.lotId
    ? ((await prisma.cardLot.findFirst({ where: { id: d.lotId, userId: user.id } }))?.id ?? null)
    : null;
  const applied = await applyPurchase(user.id, cardId, variant, {
    mode: d.mode,
    quantity: d.quantity,
    price: d.purchasePrice,
    date: d.purchasedAt!,
    lotId,
  });
  if (applied.error) return { error: applied.error };
  revalidatePath(`/cartes/${encodeURIComponent(cardId)}`);
  revalidatePath(BASE, 'layout');
  return {
    success:
      d.mode === 'attach'
        ? `Prix rattaché à ${card.name} de votre collection.`
        : `${d.quantity > 1 ? `${d.quantity} × ` : ''}${card.name} ajoutée${d.quantity > 1 ? 's' : ''} à votre collection.`,
  };
}

/**
 * Réparation : achats enregistrés en « Holo » alors que la carte (tout holo) était déjà dans un
 * classeur sous sa base. `same` : c'est le même exemplaire (on garde le plus grand nombre et le
 * prix) ; sinon les exemplaires s'additionnent. La ligne « Holo » disparaît dans les deux cas.
 */
export async function mergeHoloDuplicatesAction(same: boolean, cardIds?: string[]) {
  const user = await requireUser();
  const holo = await prisma.ownedCard.findMany({
    where: {
      userId: user.id,
      variant: 'holo',
      ...(cardIds ? { cardId: { in: cardIds } } : {}),
      card: { NOT: { variants: { has: 'normal' } } },
    },
  });
  for (const h of holo) {
    const base = await prisma.ownedCard.findUnique({
      where: { userId_cardId_variant: { userId: user.id, cardId: h.cardId, variant: 'normal' } },
    });
    const holoCost = (h.purchasePrice ? Number(h.purchasePrice) : 0) * h.quantity;
    const baseCost = (base?.purchasePrice ? Number(base.purchasePrice) : 0) * (base?.quantity ?? 0);
    const quantity = !base
      ? h.quantity
      : same
        ? Math.max(base.quantity, h.quantity)
        : base.quantity + h.quantity;
    const cost = same ? Math.max(holoCost, baseCost) : holoCost + baseCost;
    const priced = h.purchasePrice !== null || base?.purchasePrice != null;
    const data = {
      quantity,
      purchasePrice: priced ? Math.round((cost / quantity) * 100) / 100 : null,
      purchasedAt: h.purchasedAt ?? base?.purchasedAt ?? null,
    };
    await prisma.$transaction([
      prisma.ownedCard.delete({ where: { id: h.id } }),
      prisma.ownedCard.upsert({
        where: { userId_cardId_variant: { userId: user.id, cardId: h.cardId, variant: 'normal' } },
        create: { userId: user.id, cardId: h.cardId, variant: 'normal', ...data },
        update: data,
      }),
    ]);
  }
  revalidatePath(BASE, 'layout');
  revalidatePath('/cartes', 'layout');
}

/**
 * Prix à l'unité déjà payé dans un lot (master set…) ou achat en plus : rattache la ligne au
 * lot (`lotId`) ou l'en détache.
 */
export async function setOwnedCardLotAction(ownedId: string, lotId: string | null) {
  const user = await requireUser();
  if (lotId) {
    const lot = await prisma.cardLot.findFirst({ where: { id: lotId, userId: user.id } });
    if (!lot) return;
  }
  await prisma.ownedCard.updateMany({ where: { id: ownedId, userId: user.id }, data: { lotId } });
  revalidatePath(BASE, 'layout');
}

// ─── Finir un set : prix cible sur les manquantes ────────

/** Titre de la liste de recherche créée pour finir une extension. */
const completionTitle = (name: string) => `À compléter : ${name}`;

/**
 * « Prévenez-moi » pour toute une extension : les cartes manquantes (version classique) sont
 * ajoutées à une liste de recherche « À compléter : … », chacune avec un prix cible à `percent`
 * de sa cote Cardmarket du jour. Les alertes partent sur eBay FR, sinon Cardmarket.
 */
export async function watchMissingCardsAction(code: string, formData: FormData) {
  const user = await requireUser();
  const percent = Math.min(100, Math.max(30, Number(formData.get('pourcent')) || 80)) / 100;
  const release = await prisma.release.findUnique({
    where: { tcgdexId: code },
    select: { id: true, nameFr: true },
  });
  if (!release) return;
  const missing = await prisma.card.findMany({
    where: {
      releaseId: release.id,
      priceTrend: { gt: 0 },
      owned: {
        none: { userId: user.id, quantity: { gt: 0 }, variant: { notIn: ['reverse', 'stamp'] } },
      },
    },
    select: { id: true, priceTrend: true },
  });
  const title = completionTitle(release.nameFr);
  const showcase =
    (await prisma.showcase.findFirst({ where: { userId: user.id, wanted: true, title } })) ??
    (await prisma.showcase.create({
      data: {
        userId: user.id,
        title,
        description: `Cartes manquantes de ${release.nameFr}, avec un prix cible.`,
        slug: randomBytes(9).toString('base64url'),
        wanted: true,
      },
    }));
  // La liste suit l'extension : les cartes obtenues depuis en sortent.
  await prisma.showcaseCard.deleteMany({
    where: { showcaseId: showcase.id, cardId: { notIn: missing.map((m) => m.id) } },
  });
  await prisma.$transaction(
    missing.map((m, i) => {
      const targetPrice = Math.max(0.1, Math.round(Number(m.priceTrend) * percent * 100) / 100);
      return prisma.showcaseCard.upsert({
        where: { showcaseId_cardId: { showcaseId: showcase.id, cardId: m.id } },
        create: { showcaseId: showcase.id, cardId: m.id, position: i, targetPrice },
        update: { targetPrice },
      });
    }),
  );
  revalidatePath(`${BASE}/a-completer`);
  revalidatePath(`${BASE}/vitrines`, 'layout');
}

/** Arrête les alertes d'une extension : supprime sa liste « À compléter ». */
export async function unwatchMissingCardsAction(code: string) {
  const user = await requireUser();
  const release = await prisma.release.findUnique({
    where: { tcgdexId: code },
    select: { nameFr: true },
  });
  if (!release) return;
  await prisma.showcase.deleteMany({
    where: { userId: user.id, wanted: true, title: completionTitle(release.nameFr) },
  });
  revalidatePath(`${BASE}/a-completer`);
  revalidatePath(`${BASE}/vitrines`, 'layout');
}
