import 'server-only';
import { prisma, type Prisma, type ProductType } from '@tcgwatch/db';
import { PRODUCT_TYPES, toNumber, type ProductTypeKey } from '@tcgwatch/shared';

/** Produits affichés par « page » (le bouton « Voir plus » en ajoute autant). */
export const CATALOG_PAGE = 48;
const DAY_MS = 86_400_000;

export const CATALOG_SORTS = [
  { key: 'recent', label: 'Plus récent' },
  { key: 'prix-desc', label: 'Prix décroissant' },
  { key: 'prix-asc', label: 'Prix croissant' },
  { key: 'hausse', label: 'Plus forte hausse' },
  { key: 'baisse', label: 'Plus forte baisse' },
  { key: 'nom', label: 'Nom (A → Z)' },
] as const;
export type CatalogSort = (typeof CATALOG_SORTS)[number]['key'];

export interface CatalogFilters {
  q?: string;
  types: ProductTypeKey[];
  extensions: string[];
  sort: CatalogSort;
  page: number;
}

export interface CatalogProduct {
  id: string;
  name: string;
  type: ProductTypeKey;
  image: string | null;
  extension: string | null;
  /** Cote du jour (tendance Cardmarket, sinon dernier prix relevé). */
  price: number | null;
  /** Variation sur 30 jours, en %. */
  change: number | null;
}

/** Lit les filtres de l'adresse (?q=&type=ETB&type=DISPLAY&ext=…&tri=&page=). */
export function parseCatalogFilters(params: Record<string, string | string[] | undefined>) {
  const list = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);
  const sort = CATALOG_SORTS.find((s) => s.key === params.tri)?.key ?? 'recent';
  const page = Math.max(1, Math.min(50, Number(params.page) || 1));
  return {
    q: typeof params.q === 'string' ? params.q.trim().slice(0, 80) : undefined,
    types: list(params.type).filter((t): t is ProductTypeKey =>
      (PRODUCT_TYPES as readonly string[]).includes(t),
    ),
    extensions: list(params.ext).slice(0, 30),
    sort,
    page,
  } satisfies CatalogFilters;
}

/**
 * Catalogue des produits scellés : recherche, filtres par type et par extension, tri par
 * date, prix ou variation sur 30 jours. Renvoie aussi les extensions (avec leur nombre de
 * produits) pour le volet de filtres.
 */
export async function getProductCatalog(f: CatalogFilters) {
  const words = (f.q ?? '').split(/\s+/).filter(Boolean).slice(0, 5);
  const search: Prisma.ProductWhereInput[] = words.map((w) => ({
    OR: [
      { name: { contains: w, mode: 'insensitive' } },
      { extension: { nameFr: { contains: w, mode: 'insensitive' } } },
    ],
  }));
  const byType: Prisma.ProductWhereInput = f.types.length
    ? { type: { in: f.types as ProductType[] } }
    : {};
  const where: Prisma.ProductWhereInput = {
    AND: [...search, byType, f.extensions.length ? { extensionId: { in: f.extensions } } : {}],
  };

  const [rows, extensionCounts] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy: [{ releaseDate: { sort: 'desc', nulls: 'last' } }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        type: true,
        imageUrl: true,
        images: true,
        extension: { select: { nameFr: true } },
      },
    }),
    // Extensions du volet de filtres : comptées sans le filtre d'extension lui-même.
    prisma.product.groupBy({
      by: ['extensionId'],
      where: { AND: [...search, byType, { extensionId: { not: null } }] },
      _count: { _all: true },
    }),
  ]);

  const ids = rows.map((r) => r.id);
  const cutoff = new Date(Date.now() - 30 * DAY_MS);
  const select = { productId: true, price: true, trend: true } as const;
  const [latest, before, earliest, extensions] = await Promise.all([
    prisma.marketPrice.findMany({
      where: { productId: { in: ids } },
      orderBy: { date: 'desc' },
      distinct: ['productId'],
      select,
    }),
    prisma.marketPrice.findMany({
      where: { productId: { in: ids }, date: { lte: cutoff } },
      orderBy: { date: 'desc' },
      distinct: ['productId'],
      select,
    }),
    // Produit récent, sans relevé d'il y a 30 jours : son premier relevé.
    prisma.marketPrice.findMany({
      where: { productId: { in: ids }, date: { gt: cutoff } },
      orderBy: { date: 'asc' },
      distinct: ['productId'],
      select,
    }),
    prisma.release.findMany({
      where: { id: { in: extensionCounts.map((e) => e.extensionId!) } },
      orderBy: [{ releaseDate: { sort: 'desc', nulls: 'last' } }, { nameFr: 'asc' }],
      select: { id: true, nameFr: true },
    }),
  ]);
  const value = (m: { price: Prisma.Decimal; trend: Prisma.Decimal | null }) =>
    toNumber(m.trend) ?? toNumber(m.price);
  const now = new Map(latest.map((m) => [m.productId, value(m)]));
  const then = new Map(earliest.map((m) => [m.productId, value(m)]));
  for (const m of before) then.set(m.productId, value(m));

  let products: CatalogProduct[] = rows.map((r) => {
    const price = now.get(r.id) ?? null;
    const old = then.get(r.id) ?? null;
    return {
      id: r.id,
      name: r.name,
      type: r.type as ProductTypeKey,
      image: r.imageUrl ?? r.images[0] ?? null,
      extension: r.extension?.nameFr ?? null,
      price,
      change: price !== null && old ? ((price - old) / old) * 100 : null,
    };
  });

  const last = (v: number | null, dir: 1 | -1) => (v === null ? Infinity : dir * v);
  switch (f.sort) {
    case 'prix-desc':
      products = products.sort((a, b) => last(a.price, -1) - last(b.price, -1));
      break;
    case 'prix-asc':
      products = products.sort((a, b) => last(a.price, 1) - last(b.price, 1));
      break;
    case 'hausse':
      products = products.sort((a, b) => last(a.change, -1) - last(b.change, -1));
      break;
    case 'baisse':
      products = products.sort((a, b) => last(a.change, 1) - last(b.change, 1));
      break;
    case 'nom':
      products = products.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
      break;
  }

  const count = new Map(extensionCounts.map((e) => [e.extensionId, e._count._all]));
  return {
    total: products.length,
    products: products.slice(0, f.page * CATALOG_PAGE),
    extensions: extensions.map((e) => ({ id: e.id, name: e.nameFr, count: count.get(e.id) ?? 0 })),
  };
}
