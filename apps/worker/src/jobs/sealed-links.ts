import { prisma } from '@tcgwatch/db';
import {
  type CardmarketGuideProvider,
  type CardmarketProduct,
  cardmarketCaseKind,
  expansionsOfReleases,
  matchSealedProduct,
  plausibleCardmarketMatch,
} from '@tcgwatch/market';

interface SealedRef {
  id: string;
  name: string;
  type: string;
  cardmarketId: number | null;
  cardmarketName?: string | null;
  cardmarketCategory?: string | null;
  releaseDate: Date | null;
  extensionId: string | null;
}

/**
 * Relie les produits scellés à leur produit Cardmarket sans passer par CardNexus : l'extension
 * Cardmarket vient des cartes de l'extension (déjà reliées), puis le produit de même format
 * parmi les produits scellés de cette extension (catalogue officiel de Cardmarket).
 * Un lien existant et plausible est gardé ; un lien jugé faux est remplacé.
 */
export async function linkSealedProducts(
  provider: CardmarketGuideProvider,
  products: SealedRef[],
): Promise<number> {
  const withExtension = products.filter((p) => p.extensionId);
  if (withExtension.length === 0) return 0;
  const [list, singles] = await Promise.all([provider.productList(), provider.singlesList()]);

  const cards = await prisma.card.findMany({
    where: {
      cardmarketId: { not: null },
      releaseId: { in: [...new Set(withExtension.map((p) => p.extensionId!))] },
    },
    select: { releaseId: true, cardmarketId: true },
  });
  const expansionOf = expansionsOfReleases(
    cards.map((c) => ({ releaseId: c.releaseId, cardmarketId: c.cardmarketId! })),
    singles,
  );
  const byExpansion = new Map<number, CardmarketProduct[]>();
  for (const p of list.values()) {
    if (!p.idExpansion) continue;
    byExpansion.set(p.idExpansion, [...(byExpansion.get(p.idExpansion) ?? []), p]);
  }

  let linked = 0;
  for (const p of withExtension) {
    const current = p.cardmarketId ? list.get(p.cardmarketId) : undefined;
    if (current && plausibleCardmarketMatch(p, current)) continue;
    const expansion = expansionOf.get(p.extensionId!);
    if (!expansion) continue;
    const match = matchSealedProduct(p, byExpansion.get(expansion) ?? []);
    const cm = match ? list.get(match) : undefined;
    if (!match || !cm || !plausibleCardmarketMatch(p, cm) || match === p.cardmarketId) continue;
    await prisma.product.update({ where: { id: p.id }, data: { cardmarketId: match } });
    p.cardmarketId = match;
    linked++;
  }
  // Cases (cartons de 10 ETB, de 6 displays) que Cardmarket référence pour l'extension :
  // créées au catalogue, avec leur lien Cardmarket (cote dès le relevé du guide).
  linked += await createCaseProducts(products, expansionOf, byExpansion);

  // Nom (anglais) et catégorie Cardmarket des produits liés : lien direct vers leur fiche.
  for (const p of products) {
    const cm = p.cardmarketId ? list.get(p.cardmarketId) : undefined;
    const name = cm?.name ?? null;
    const category = cm?.categoryName ?? null;
    if (name === (p.cardmarketName ?? null) && category === (p.cardmarketCategory ?? null)) {
      continue;
    }
    await prisma.product.update({
      where: { id: p.id },
      data: { cardmarketName: name, cardmarketCategory: category },
    });
    p.cardmarketName = name;
    p.cardmarketCategory = category;
  }
  return linked;
}

const CASE_NAMES = { etb: 'Case ETB', display: 'Case Displays' } as const;

const slugify = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/**
 * Crée « Case ETB {extension} » et « Case Displays {extension} » quand Cardmarket les
 * référence et qu'ils manquent au catalogue. Photo : celle de l'ETB ou du display de
 * l'extension. Les produits créés rejoignent `products` (cotés dans la foulée).
 */
async function createCaseProducts(
  products: SealedRef[],
  expansionOf: Map<string, number>,
  byExpansion: Map<number, CardmarketProduct[]>,
): Promise<number> {
  const extensionIds = [...expansionOf.keys()];
  if (extensionIds.length === 0) return 0;
  const releases = await prisma.release.findMany({
    where: { id: { in: extensionIds } },
    select: {
      id: true,
      nameFr: true,
      releaseDate: true,
      extensionProducts: { select: { type: true, imageUrl: true, cardmarketId: true } },
    },
  });
  let created = 0;
  for (const rel of releases) {
    const expansion = expansionOf.get(rel.id)!;
    const known = new Set(rel.extensionProducts.map((p) => p.cardmarketId).filter(Boolean));
    const haveType = new Set(
      rel.extensionProducts.filter((p) => p.type === 'CASE').map((p) => p.cardmarketId),
    );
    for (const cm of byExpansion.get(expansion) ?? []) {
      const kind = cardmarketCaseKind(cm);
      if (!kind || known.has(cm.idProduct) || haveType.has(cm.idProduct)) continue;
      const name = `${CASE_NAMES[kind]} ${rel.nameFr}`;
      const slug = slugify(name);
      if (await prisma.product.findUnique({ where: { slug }, select: { id: true } })) continue;
      const image = rel.extensionProducts.find(
        (p) => p.type === (kind === 'etb' ? 'ETB' : 'DISPLAY') && p.imageUrl,
      )?.imageUrl;
      const product = await prisma.product.create({
        data: {
          name,
          slug,
          type: 'CASE',
          imageUrl: image ?? null,
          images: image ? [image] : [],
          extensionId: rel.id,
          releaseDate: rel.releaseDate,
          cardmarketId: cm.idProduct,
          cardmarketName: cm.name,
          cardmarketCategory: cm.categoryName ?? null,
        },
        select: { id: true, name: true, type: true, releaseDate: true, extensionId: true },
      });
      products.push({
        ...product,
        cardmarketId: cm.idProduct,
        cardmarketName: cm.name,
        cardmarketCategory: cm.categoryName ?? null,
      });
      known.add(cm.idProduct);
      created++;
    }
  }
  return created;
}
