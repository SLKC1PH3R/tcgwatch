import { todayUtc } from '@tcgwatch/shared';
import { z } from 'zod';
import type { MarketPriceProvider, MarketQuote, ProductRef } from './providers';

/**
 * Guide des prix Cardmarket, publié chaque jour par Cardmarket sous forme de fichier JSON
 * (tous les produits Pokémon, scellés compris) : aucune page du site n'est lue.
 * Valeurs de la page produit : « À partir de » (low), tendance, moyennes 1, 7 et 30 jours.
 * Le nombre d'articles en vente n'y figure pas, et les prix couvrent toutes les langues.
 * Le produit Cardmarket d'un produit local vient de CardNexus (`externalIds`).
 */
export const CARDMARKET_PRICE_GUIDE_URL =
  'https://downloads.s3.cardmarket.com/productCatalog/priceGuide/price_guide_6.json';

/** Liste officielle des produits scellés Pokémon de Cardmarket (noms anglais, catégories). */
export const CARDMARKET_PRODUCTS_URL =
  'https://downloads.s3.cardmarket.com/productCatalog/productList/products_nonsingles_6.json';

/** Liste officielle des cartes à l'unité Pokémon de Cardmarket (versions, extensions). */
export const CARDMARKET_SINGLES_URL =
  'https://downloads.s3.cardmarket.com/productCatalog/productList/products_singles_6.json';

const singleSchema = z
  .object({
    idProduct: z.number(),
    name: z.string().nullish(),
    idMetacard: z.number().nullish(),
    idExpansion: z.number().nullish(),
  })
  .passthrough();
const singlesSchema = z.object({ products: z.array(singleSchema) });
export type CardmarketSingle = z.infer<typeof singleSchema>;

/**
 * TCGdex relie parfois toutes les versions d'une carte d'une extension (double rare, illustration
 * spéciale, hyper rare…) au même produit Cardmarket, celui de la version de base. Cardmarket range
 * ces versions sous la même « métacarte » dans la même extension, créées dans l'ordre des numéros :
 * quand le nombre de versions concorde, chacune reçoit son produit ; sinon seule la première
 * (numéro le plus bas) garde le lien, les autres restent sans cote plutôt qu'avec une cote fausse.
 *
 * `cards` : cartes d'une même extension avec l'id Cardmarket donné par TCGdex.
 */
export function disambiguateCardVersions(
  cards: { id: string; number: number | null; localId: string; cardmarketId: number }[],
  singles: Map<number, CardmarketSingle>,
  byMetacard: Map<string, number[]>,
): Map<string, number | null> {
  const out = new Map<string, number | null>();
  const groups = new Map<number, typeof cards>();
  for (const c of cards) groups.set(c.cardmarketId, [...(groups.get(c.cardmarketId) ?? []), c]);
  for (const [cmId, group] of groups) {
    if (group.length === 1) {
      out.set(group[0]!.id, cmId);
      continue;
    }
    const sorted = [...group].sort(
      (a, b) =>
        (a.number ?? Infinity) - (b.number ?? Infinity) || a.localId.localeCompare(b.localId),
    );
    const base = singles.get(cmId);
    const versions =
      base?.idMetacard && base.idExpansion
        ? (byMetacard.get(`${base.idMetacard}:${base.idExpansion}`) ?? [])
        : [];
    if (versions.length === sorted.length) {
      sorted.forEach((c, i) => out.set(c.id, versions[i]!));
    } else {
      sorted.forEach((c, i) => out.set(c.id, i === 0 ? cmId : null));
    }
  }
  return out;
}

/**
 * Versions à tampon vendues à part sur Cardmarket (extensions « … Additionals ») : leur nom
 * porte le code et le numéro de la carte d'origine, « Groudon (xDLR053) ». Chaque version est
 * rattachée à la carte locale de même métacarte Cardmarket et de même numéro.
 *
 * `cards` : cartes locales reliées à Cardmarket (produit de la version classique).
 * Résultat : carte locale → produit Cardmarket de sa version à tampon.
 */
export function stampedVersions(
  singles: Map<number, CardmarketSingle>,
  cards: { id: string; number: number | null; cardmarketId: number }[],
): Map<string, number> {
  const byMetacard = new Map<number, number[]>();
  for (const s of singles.values()) {
    if (!s.idMetacard) continue;
    byMetacard.set(s.idMetacard, [...(byMetacard.get(s.idMetacard) ?? []), s.idProduct]);
  }
  const byProduct = new Map<number, typeof cards>();
  for (const c of cards)
    byProduct.set(c.cardmarketId, [...(byProduct.get(c.cardmarketId) ?? []), c]);
  const out = new Map<string, number>();
  const taken = new Map<string, number>();
  for (const s of singles.values()) {
    const m = /\(x[A-Z]{2,5}(\d{1,3})\)\s*$/i.exec(s.name ?? '');
    if (!m || !s.idMetacard) continue;
    const number = Number(m[1]);
    const siblings = (byMetacard.get(s.idMetacard) ?? []).filter((id) => id !== s.idProduct);
    const matches = siblings
      .flatMap((id) => byProduct.get(id) ?? [])
      .filter((c) => c.number === number);
    if (matches.length !== 1) continue;
    const card = matches[0]!;
    // Deux versions à tampon pour la même carte : douteux, aucune n'est gardée.
    taken.set(card.id, (taken.get(card.id) ?? 0) + 1);
    out.set(card.id, s.idProduct);
  }
  for (const [id, n] of taken) if (n > 1) out.delete(id);
  return out;
}

/** Index des versions : « métacarte:extension » → produits triés par id (ordre de création). */
export function indexSingles(singles: Map<number, CardmarketSingle>): Map<string, number[]> {
  const index = new Map<string, number[]>();
  for (const s of singles.values()) {
    if (!s.idMetacard || !s.idExpansion) continue;
    const key = `${s.idMetacard}:${s.idExpansion}`;
    index.set(key, [...(index.get(key) ?? []), s.idProduct]);
  }
  for (const ids of index.values()) ids.sort((a, b) => a - b);
  return index;
}

const productSchema = z
  .object({
    idProduct: z.number(),
    name: z.string(),
    categoryName: z.string().nullish(),
    idExpansion: z.number().nullish(),
    dateAdded: z.string().nullish(),
  })
  .passthrough();
const productsSchema = z.object({ products: z.array(productSchema) });
export type CardmarketProduct = z.infer<typeof productSchema>;

/** Écart maximal entre la sortie d'un produit et son ajout sur Cardmarket. */
const MAX_DATE_GAP_MS = 400 * 86_400_000;
const years = (s: string) => new Set(s.match(/\b20\d\d\b/g) ?? []);
const isBundle = (s: string) => /\bbundle\b|lot de (?:6 )?boosters|lot de 6/i.test(s);
const isHalf = (s: string) => /\bdemi\b|demi-|half|\(18 boosters?\)/i.test(s);

/**
 * Le produit Cardmarket donné par CardNexus est-il plausible pour ce produit local ? Contrôles
 * prudents (un doute = pas de prix) : même format (lot de boosters, demi-display, booster seul,
 * display, ETB, tripack, deck), même année citée, date d'ajout sur Cardmarket proche de la
 * sortie du produit.
 */
export function plausibleCardmarketMatch(
  local: { name: string; type?: string; releaseDate?: Date | null },
  cm: CardmarketProduct,
): boolean {
  const name = cm.name;
  const category = cm.categoryName ?? '';

  const added = cm.dateAdded ? Date.parse(cm.dateAdded.replace(' ', 'T') + 'Z') : NaN;
  if (local.releaseDate && Number.isFinite(added) && new Date(added).getUTCFullYear() >= 2010) {
    if (Math.abs(local.releaseDate.getTime() - added) > MAX_DATE_GAP_MS) return false;
  }
  const ours = years(local.name);
  const theirs = years(name);
  if (ours.size > 0 && ![...ours].some((y) => theirs.has(y))) return false;
  if (ours.size === 0 && theirs.size > 0 && local.releaseDate) {
    if (!theirs.has(String(local.releaseDate.getUTCFullYear()))) return false;
  }

  if (isBundle(local.name) !== isBundle(name)) return false;
  // « Booster Bundle Display » : carton de plusieurs lots, pas un lot de boosters.
  if (isBundle(name) && /display|case/i.test(name)) return false;
  switch (local.type) {
    case 'DISPLAY':
      if (!/booster box|display/i.test(name)) return false;
      if (isHalf(local.name) !== isHalf(name)) return false;
      break;
    case 'ETB':
      if (!/elite trainer box/i.test(name)) return false;
      break;
    case 'TRIPACK':
      if (!/3-pack/i.test(name)) return false;
      break;
    case 'BOOSTER':
      if (!isBundle(local.name)) {
        if (!/booster$/i.test(category) || /fun pack|box|bundle|display/i.test(name)) return false;
      }
      break;
    case 'DECK':
      if (!/deck/i.test(name)) return false;
      break;
  }
  return true;
}

type SealedKind =
  | 'display'
  | 'half-display'
  | 'etb'
  | 'center-etb'
  | 'bundle'
  | 'booster'
  | 'tripack'
  | 'build-battle'
  | 'build-stadium';

/** Format d'un produit Cardmarket d'après la fin de son nom (« Pitch Black Booster Box »…). */
function cardmarketKind(cm: CardmarketProduct): SealedKind | null {
  const n = cm.name.trim();
  if (/\bcase\b|\bset\b|display$/i.test(n)) return null;
  if (/booster box \(18 boosters?\)$/i.test(n)) return 'half-display';
  if (/booster box$/i.test(n)) return 'display';
  if (/pok[ée]mon center elite trainer box$/i.test(n)) return 'center-etb';
  if (/elite trainer box$/i.test(n)) return 'etb';
  if (/booster bundle$/i.test(n)) return 'bundle';
  if (/3-pack blister$/i.test(n)) return 'tripack';
  if (/build & battle box$/i.test(n)) return 'build-battle';
  if (/build & battle stadium(?: box)?$/i.test(n)) return 'build-stadium';
  if (/(?<!sleeved )booster$/i.test(n) && /booster$/i.test(cm.categoryName ?? '')) return 'booster';
  return null;
}

/** Format d'un produit local (nom français et type). */
function localKind(local: { name: string; type?: string }): SealedKind | null {
  const n = local.name;
  // Pack loisir (« Fun Pack ») : cotes Cardmarket trop rares et erratiques, pas de lien.
  if (/pack loisir|fun pack/i.test(n)) return null;
  if (/stade strat[ée]gies et combats|build (?:&|and) battle stadium/i.test(n)) {
    return 'build-stadium';
  }
  if (/strat[ée]gies et combats|build (?:&|and) battle/i.test(n)) return 'build-battle';
  if (isBundle(n)) return 'bundle';
  switch (local.type) {
    case 'DISPLAY':
      return isHalf(n) ? 'half-display' : 'display';
    case 'ETB':
      return /pok[ée]mon center/i.test(n) ? 'center-etb' : 'etb';
    case 'BOOSTER':
      // « Pack 6 boosters », « Packs 3 booster » : plusieurs boosters, pas un seul.
      return /\b(?:[2-9]|1\d)\s*boosters?\b/i.test(n) ? null : 'booster';
    case 'TRIPACK':
      return 'tripack';
  }
  return null;
}

/**
 * Produit Cardmarket d'un produit scellé, cherché parmi les produits de son extension sur
 * Cardmarket (`candidates` : même `idExpansion`) : le seul de même format (display, demi-display,
 * ETB, lot de boosters, booster, tripack…). Plusieurs possibles (ETB en deux versions, tripacks de
 * Pokémon différents) ou aucun : pas de lien, plutôt qu'un prix faux.
 */
export function matchSealedProduct(
  local: { name: string; type?: string },
  candidates: CardmarketProduct[],
): number | null {
  const kind = localKind(local);
  if (!kind) return null;
  const found = candidates.filter((c) => cardmarketKind(c) === kind);
  return found.length === 1 ? found[0]!.idProduct : null;
}

/**
 * Carton scellé Cardmarket (« Delta Reign 10 Elite Trainer Box Case », « … Booster Box Case ») :
 * case d'ETB ou de displays ; null pour le reste (cases de blisters, Pokémon Center…).
 */
export function cardmarketCaseKind(cm: { name: string }): 'etb' | 'display' | null {
  const n = cm.name.trim();
  if (/pok[ée]mon center/i.test(n)) return null;
  if (/elite trainer box case$/i.test(n)) return 'etb';
  if (/booster box case$/i.test(n) && !/\(18 boosters?\)/i.test(n)) return 'display';
  return null;
}

/**
 * Extension Cardmarket de chaque extension locale, déduite de ses cartes déjà reliées à
 * Cardmarket (`idExpansion` majoritaire de leurs produits).
 */
export function expansionsOfReleases(
  cards: { releaseId: string; cardmarketId: number }[],
  singles: Map<number, CardmarketSingle>,
): Map<string, number> {
  const votes = new Map<string, Map<number, number>>();
  for (const c of cards) {
    const exp = singles.get(c.cardmarketId)?.idExpansion;
    if (!exp) continue;
    const v = votes.get(c.releaseId) ?? new Map<number, number>();
    v.set(exp, (v.get(exp) ?? 0) + 1);
    votes.set(c.releaseId, v);
  }
  const out = new Map<string, number>();
  for (const [releaseId, v] of votes) {
    const [best] = [...v].sort((a, b) => b[1] - a[1]);
    if (best) out.set(releaseId, best[0]);
  }
  return out;
}

const num = z.number().nullish();
const guideEntry = z
  .object({
    idProduct: z.number(),
    avg: num,
    low: num,
    trend: num,
    avg1: num,
    avg7: num,
    avg30: num,
  })
  .passthrough();
const guideSchema = z.object({
  createdAt: z.string().optional(),
  priceGuides: z.array(guideEntry),
});
export type CardmarketGuideEntry = z.infer<typeof guideEntry>;

const positive = (v: number | null | undefined) =>
  typeof v === 'number' && v > 0 ? Math.round(v * 100) / 100 : null;

/**
 * Cotation d'un produit du guide : prix affiché = tendance, sinon moyenne, sinon prix le plus
 * bas. Un « à partir de » démesuré (annonce à 100 000 € posée pour bloquer un produit) est
 * écarté quand il dépasse trois fois la tendance.
 */
export function quoteFromGuide(e: CardmarketGuideEntry) {
  const trend = positive(e.trend);
  const avg = positive(e.avg);
  let low = positive(e.low);
  const ref = trend ?? avg;
  if (low !== null && ref !== null && low > ref * 3) low = null;
  const price = trend ?? avg ?? low;
  if (price === null) return null;
  return {
    price,
    low,
    trend,
    avg1: positive(e.avg1),
    avg7: positive(e.avg7),
    avg30: positive(e.avg30),
  };
}

/**
 * Cote d'une carte à l'unité dans le guide : valeurs normales, sinon « holo » (cartes qui
 * n'existent qu'en version brillante). Tendance d'abord, comme sur la fiche Cardmarket.
 */
export function cardQuoteFromGuide(e: CardmarketGuideEntry) {
  const x = e as Record<string, unknown>;
  const pick = (k: string) =>
    positive(x[k] as number | null | undefined) ?? positive(x[`${k}-holo`] as number | null);
  const trend = pick('trend');
  const avg30 = pick('avg30');
  const price = trend ?? avg30 ?? pick('avg');
  if (price === null) return null;
  let low = pick('low');
  if (low !== null && low > price * 3) low = null;
  return { price, trend, low, avg: pick('avg'), avg1: pick('avg1'), avg7: pick('avg7'), avg30 };
}

export class CardmarketGuideProvider implements MarketPriceProvider {
  readonly key = 'cardmarket';
  readonly label = 'Cardmarket (guide des prix officiel)';

  constructor(
    private readonly enabled = true,
    private readonly url = CARDMARKET_PRICE_GUIDE_URL,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly productsUrl = CARDMARKET_PRODUCTS_URL,
  ) {}

  /** Produits écartés au dernier relevé (lien CardNexus jugé faux). */
  rejected = 0;

  private products?: Promise<Map<number, CardmarketProduct>>;
  private singles?: Promise<Map<number, CardmarketSingle>>;

  /** Catalogue des produits scellés, téléchargé une seule fois par instance. */
  productList(): Promise<Map<number, CardmarketProduct>> {
    this.products ??= this.downloadProducts();
    this.products.catch(() => (this.products = undefined));
    return this.products;
  }

  /** Catalogue des cartes à l'unité (versions de chaque carte), une fois par instance. */
  singlesList(): Promise<Map<number, CardmarketSingle>> {
    this.singles ??= this.downloadSingles();
    this.singles.catch(() => (this.singles = undefined));
    return this.singles;
  }

  private async downloadProducts(): Promise<Map<number, CardmarketProduct>> {
    const res = await this.fetchImpl(this.productsUrl, {
      headers: { accept: 'application/json', 'user-agent': 'TCGWatch (self-hosted)' },
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) throw new Error(`Produits Cardmarket : HTTP ${res.status}`);
    const body = productsSchema.parse(await res.json());
    return new Map(body.products.map((p) => [p.idProduct, p]));
  }

  private async downloadSingles(): Promise<Map<number, CardmarketSingle>> {
    const res = await this.fetchImpl(CARDMARKET_SINGLES_URL, {
      headers: { accept: 'application/json', 'user-agent': 'TCGWatch (self-hosted)' },
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) throw new Error(`Cartes Cardmarket : HTTP ${res.status}`);
    const body = singlesSchema.parse(await res.json());
    return new Map(body.products.map((p) => [p.idProduct, p]));
  }

  isEnabled() {
    return this.enabled;
  }

  private guide?: Promise<Map<number, CardmarketGuideEntry>>;

  /** Guide des prix, téléchargé une seule fois par instance (produits scellés et cartes). */
  priceGuide(): Promise<Map<number, CardmarketGuideEntry>> {
    this.guide ??= this.downloadGuide();
    this.guide.catch(() => (this.guide = undefined));
    return this.guide;
  }

  private async downloadGuide(): Promise<Map<number, CardmarketGuideEntry>> {
    const res = await this.fetchImpl(this.url, {
      headers: { accept: 'application/json', 'user-agent': 'TCGWatch (self-hosted)' },
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) throw new Error(`Guide des prix Cardmarket : HTTP ${res.status}`);
    const body = guideSchema.parse(await res.json());
    return new Map(body.priceGuides.map((e) => [e.idProduct, e]));
  }

  async fetchQuotes(products: ProductRef[]): Promise<MarketQuote[]> {
    const linked = products.filter((p) => p.cardmarketId);
    if (!this.isEnabled() || linked.length === 0) return [];
    const [guide, list] = await Promise.all([this.priceGuide(), this.productList()]);
    const date = todayUtc();
    this.rejected = 0;
    return linked.flatMap((p): MarketQuote[] => {
      const cm = list.get(p.cardmarketId!);
      if (!cm || !plausibleCardmarketMatch(p, cm)) {
        this.rejected++;
        return [];
      }
      const entry = guide.get(p.cardmarketId!);
      const q = entry ? quoteFromGuide(entry) : null;
      return q ? [{ productId: p.id, source: this.key, currency: 'EUR', date, ...q }] : [];
    });
  }
}
