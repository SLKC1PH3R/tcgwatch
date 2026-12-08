import { guessProductType, todayUtc } from '@tcgwatch/shared';
import { z } from 'zod';
import { matchProduct, type CatalogProduct } from './matching';
import type { MarketPriceProvider, MarketQuote, ProductRef } from './providers';

/**
 * CardNexus (https://docs.cardnexus.com) : marketplace française de cartes, API publique
 * officielle et gratuite (clé créée dans Réglages → API de son compte CardNexus).
 * Aucun scraping : leurs CGU l'interdisent, l'API est la voie prévue.
 *
 * Sans permission particulière, l'API donne les annonces en ligne sur CardNexus par langue :
 * on retient la moins chère des annonces en FRANÇAIS, région Europe (prix de revente actuel
 * d'un produit FR). Les valeurs Cardmarket et l'historique demandent une permission accordée
 * par CardNexus sur demande ; elles ne distinguent pas la langue, donc on ne s'en sert pas.
 *
 * Le catalogue scellé Pokémon est lu en entier (noms en français, 200 produits par appel),
 * puis rapproché du catalogue local avec le même algorithme prudent que les revendeurs.
 */
export class CardNexusProvider implements MarketPriceProvider {
  readonly key = 'cardnexus';
  readonly label = 'CardNexus (annonces FR)';
  /** Limite globale CardNexus : 60 requêtes/minute ; on reste large. */
  static readonly MAX_PAGES = 40;
  /**
   * Médiane : une recherche d'annonces par produit (quota « listing-search » de 600/heure).
   * Seulement pour les produits avec assez d'annonces FR, dans la limite de ce plafond.
   */
  static readonly MEDIAN_MAX_PRODUCTS = 150;
  static readonly MEDIAN_MIN_LISTINGS = 3;

  constructor(
    private readonly apiKey: string | undefined,
    private readonly baseUrl = 'https://public-api.cardnexus.com',
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly pauseMs = 1_100,
    /** 600 recherches d'annonces par heure : une toutes les 6,1 s. */
    private readonly listingPauseMs = 6_100,
  ) {}

  isEnabled() {
    return Boolean(this.apiKey);
  }

  private links = new Map<string, number>();

  /**
   * Identifiants Cardmarket des produits locaux rapprochés lors du dernier `fetchQuotes`
   * (CardNexus les fournit dans `externalIds`) : servent au guide des prix Cardmarket.
   */
  cardmarketLinks(): Map<string, number> {
    return this.links;
  }

  /** Tous les produits scellés Pokémon, noms en français quand une traduction existe. */
  async sealedCatalog(): Promise<CardNexusSealed[]> {
    const all: CardNexusSealed[] = [];
    for (let page = 0; page < CardNexusProvider.MAX_PAGES; page++) {
      if (page > 0) await new Promise((r) => setTimeout(r, this.pauseMs));
      const res = await this.fetchImpl(`${this.baseUrl.replace(/\/$/, '')}/v1/products/search`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${this.apiKey}`,
          'accept-language': 'fr',
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          gameFilters: { game: 'pokemon' },
          productType: { op: 'or', values: ['sealed'] },
          limit: 200,
          offset: page * 200,
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) throw new Error(`CardNexus /products/search : HTTP ${res.status}`);
      const body = searchSchema.parse(await res.json());
      all.push(...body.data);
      if (!body.pagination.hasMore || body.data.length === 0) break;
    }
    return all;
  }

  async fetchQuotes(products: ProductRef[]): Promise<MarketQuote[]> {
    if (!this.isEnabled() || products.length === 0) return [];
    const catalog = products
      .filter((p) => p.type)
      .map((p) => ({ id: p.id, name: p.name, type: p.type! }));
    const date = todayUtc();
    const sealed = await this.sealedCatalog();
    this.links = cardmarketLinks(sealed, catalog);
    const matched = quotesFromCatalog(sealed, catalog);

    // Médiane des annonces FR, pour les produits les plus fournis d'abord.
    const medians = new Map<number, number | null>();
    const eligible = matched
      .filter((q) => (q.listingCount ?? 0) >= CardNexusProvider.MEDIAN_MIN_LISTINGS)
      .sort((a, b) => (b.listingCount ?? 0) - (a.listingCount ?? 0))
      .slice(0, CardNexusProvider.MEDIAN_MAX_PRODUCTS);
    for (const [i, q] of eligible.entries()) {
      if (i > 0) await new Promise((r) => setTimeout(r, this.listingPauseMs));
      try {
        medians.set(q.cardnexusId, medianPrice(await this.frenchListings(q.cardnexusId)));
      } catch {
        // Quota atteint ou recherche indisponible : la médiane reste vide pour la suite.
        break;
      }
    }

    return matched.map(({ cardnexusId, ...q }) => ({
      ...q,
      median: medians.get(cardnexusId) ?? null,
      source: this.key,
      currency: 'EUR',
      date,
    }));
  }

  /** Annonces scellées en français d'un produit, livrables en France (100 premières, par prix). */
  async frenchListings(cardnexusId: number): Promise<CardNexusListing[]> {
    const res = await this.fetchImpl(`${this.baseUrl.replace(/\/$/, '')}/v1/listings/search`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        productIds: [cardnexusId],
        language: ['fr'],
        graded: false,
        deliveryCountry: 'FR',
        sortBy: 'price',
        limit: 100,
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`CardNexus /listings/search : HTTP ${res.status}`);
    return listingsSchema.parse(await res.json()).data;
  }
}

/**
 * Médiane des prix unitaires des annonces FR en euros (hors port), ou null s'il y en a
 * moins de MEDIAN_MIN_LISTINGS.
 */
export function medianPrice(listings: CardNexusListing[]): number | null {
  const prices = listings
    .filter(
      (l) => l.price.currency === 'EUR' && l.price.amount > 0 && (l.language ?? 'fr') === 'fr',
    )
    .map((l) => l.price.amount)
    .sort((a, b) => a - b);
  if (prices.length < CardNexusProvider.MEDIAN_MIN_LISTINGS) return null;
  const mid = Math.floor(prices.length / 2);
  const m = prices.length % 2 ? prices[mid]! : (prices[mid - 1]! + prices[mid]!) / 2;
  return Math.round(m * 100) / 100;
}

/** Catégorie CardNexus → libellé FR, quand le nom seul ne dit pas le type de produit. */
const CATEGORY_LABEL: Record<string, string> = {
  booster: 'Booster',
  booster_box: 'Display',
  elite_trainer_box: 'Coffret Dresseur d’élite',
  booster_bundle: 'Lot de boosters',
  bundle: 'Lot de boosters',
  premium_collection: 'Coffret',
  box_set: 'Coffret',
  ex_box: 'Coffret',
  gift_set: 'Coffret',
  tin: 'Pokébox',
  mini_tin: 'Mini Tin',
  blister: 'Blister',
  deck: 'Deck',
  starter_deck: 'Deck',
  theme_deck: 'Deck',
};

/** Caisses de plusieurs boîtes, kits d'avant-première… : jamais dans le catalogue FR. */
const SKIPPED = /_case$|^(?:deck_display|prerelease_kit|kit|redemption_box|promo_pack|other)$/;

/** Intitulé à rapprocher : nom FR, complété du type et de l'extension s'ils manquent. */
export function cardNexusTitle(p: CardNexusSealed): string | null {
  const category = p.productCategory ?? '';
  if (SKIPPED.test(category)) return null;
  let title = p.name;
  if (guessProductType(title) === 'AUTRE') {
    const label = CATEGORY_LABEL[category];
    if (!label) return null;
    title = `${label} ${title}`;
  }
  const set = p.expansion?.name;
  return set && !title.toLowerCase().includes(set.toLowerCase()) ? `${title} ${set}` : title;
}

/** Annonce FR la moins chère en Europe, tous états confondus (scellé), ou null. */
export function frenchListingPrice(p: CardNexusSealed): number | null {
  const conditions = p.prices?.cardnexus?.regions?.eu?.byCondition ?? {};
  const lows = Object.values(conditions)
    .map((c) => c.byLanguage?.fr)
    .filter((fr): fr is { low: number; listingCount?: number } => !!fr && fr.low > 0)
    .map((fr) => fr.low);
  return lows.length ? Math.round(Math.min(...lows) * 100) / 100 : null;
}

/** Nombre d'annonces FR en Europe, tous états confondus, si CardNexus le fournit. */
export function frenchListingCount(p: CardNexusSealed): number | null {
  const conditions = p.prices?.cardnexus?.regions?.eu?.byCondition ?? {};
  const counts = Object.values(conditions)
    .map((c) => c.byLanguage?.fr?.listingCount)
    .filter((n): n is number => typeof n === 'number');
  return counts.length ? counts.reduce((a, b) => a + b, 0) : null;
}

/**
 * Produit local → identifiant Cardmarket, via le rapprochement prudent du catalogue CardNexus.
 * Écarté si plusieurs produits CardNexus (ou plusieurs ids Cardmarket) visent le même produit.
 */
export function cardmarketLinks(
  sealed: CardNexusSealed[],
  catalog: CatalogProduct[],
): Map<string, number> {
  const hits = new Map<string, Set<number>>();
  for (const p of sealed) {
    if (p.languages && p.languages.length > 0 && !p.languages.includes('fr')) continue;
    const ids = p.externalIds?.cardmarket ?? [];
    const standard = ids.find((i) => !i.finish || i.finish === 'Standard') ?? ids[0];
    if (!standard) continue;
    const title = cardNexusTitle(p);
    if (!title) continue;
    const match = matchProduct(title, catalog);
    if (!match) continue;
    const set = hits.get(match.productId) ?? new Set<number>();
    set.add(standard.id);
    hits.set(match.productId, set);
  }
  // Un même produit Cardmarket pour plusieurs produits locaux : rapprochement douteux, écarté.
  const owners = new Map<number, number>();
  for (const ids of hits.values())
    if (ids.size === 1) {
      const id = [...ids][0]!;
      owners.set(id, (owners.get(id) ?? 0) + 1);
    }
  const links = new Map<string, number>();
  for (const [productId, ids] of hits) {
    const id = [...ids][0]!;
    if (ids.size === 1 && owners.get(id) === 1) links.set(productId, id);
  }
  return links;
}

export interface CatalogQuote {
  productId: string;
  cardnexusId: number;
  price: number;
  listingCount: number | null;
}

/**
 * Rapproche le catalogue CardNexus du catalogue local. Un produit local visé par plusieurs
 * produits CardNexus est écarté (ambiguïté) : pas de prix plutôt qu'un mauvais prix.
 */
export function quotesFromCatalog(
  sealed: CardNexusSealed[],
  catalog: CatalogProduct[],
): CatalogQuote[] {
  const hits = new Map<string, Omit<CatalogQuote, 'productId'>[]>();
  for (const p of sealed) {
    if (p.languages && p.languages.length > 0 && !p.languages.includes('fr')) continue;
    const title = cardNexusTitle(p);
    if (!title) continue;
    const match = matchProduct(title, catalog);
    if (!match) continue;
    const price = frenchListingPrice(p);
    const list = hits.get(match.productId) ?? [];
    list.push({ cardnexusId: p.id, price: price ?? NaN, listingCount: frenchListingCount(p) });
    hits.set(match.productId, list);
  }
  const quotes: CatalogQuote[] = [];
  for (const [productId, found] of hits) {
    if (found.length === 1 && Number.isFinite(found[0]!.price))
      quotes.push({ productId, ...found[0]! });
  }
  return quotes;
}

const languagePrice = z.object({ low: z.number(), listingCount: z.number().optional() });
const sealedSchema = z.object({
  id: z.number(),
  name: z.string(),
  productCategory: z.string().nullish(),
  languages: z.array(z.string()).nullish(),
  expansion: z.object({ name: z.string() }).partial().nullish(),
  externalIds: z
    .object({
      cardmarket: z.array(z.object({ id: z.number(), finish: z.string().nullish() })).nullish(),
    })
    .passthrough()
    .nullish(),
  prices: z
    .object({
      cardnexus: z
        .object({
          regions: z
            .object({
              eu: z
                .object({
                  byCondition: z
                    .record(
                      z.string(),
                      z.object({ byLanguage: z.record(z.string(), languagePrice).optional() }),
                    )
                    .optional(),
                })
                .optional(),
            })
            .optional(),
        })
        .optional(),
    })
    .nullish(),
});
export type CardNexusSealed = z.infer<typeof sealedSchema>;

const searchSchema = z.object({
  // Les produits non scellés (au cas où) sont ignorés plutôt que de faire échouer la page.
  data: z.array(z.unknown()).transform((items) =>
    items.flatMap((i) => {
      const r = sealedSchema.safeParse(i);
      return r.success ? [r.data] : [];
    }),
  ),
  pagination: z.object({ hasMore: z.boolean() }),
});

const listingSchema = z.object({
  listingId: z.string(),
  price: z.object({ amount: z.number(), currency: z.string() }),
  language: z.string().nullish(),
});
export type CardNexusListing = z.infer<typeof listingSchema>;

const listingsSchema = z.object({
  data: z.array(z.unknown()).transform((items) =>
    items.flatMap((i) => {
      const r = listingSchema.safeParse(i);
      return r.success ? [r.data] : [];
    }),
  ),
});

// ─── Cartes à l'unité : fichiers (feeds) du catalogue et des prix ──────────────────────────

/** Adresse de téléchargement dans la réponse d'un feed : premier lien http trouvé. */
export function findDownloadUrl(body: unknown): string | null {
  if (typeof body === 'string') return /^https?:\/\//.test(body) ? body : null;
  if (!body || typeof body !== 'object') return null;
  const o = body as Record<string, unknown>;
  for (const k of ['url', 'downloadUrl', 'download_url', 'signedUrl', 'href', 'link']) {
    const v = o[k];
    if (typeof v === 'string' && /^https?:\/\//.test(v)) return v;
  }
  for (const v of Object.values(o)) {
    const found = findDownloadUrl(v);
    if (found) return found;
  }
  return null;
}

const feedCardSchema = z
  .object({
    id: z.number(),
    productType: z.string().nullish(),
    printNumber: z.union([z.string(), z.number()]).nullish(),
    externalIds: z
      .object({
        cardmarket: z.array(z.object({ id: z.number(), finish: z.string().nullish() })).nullish(),
      })
      .passthrough()
      .nullish(),
  })
  .passthrough();

const languageBlock = z
  .object({ low: z.number().nullish(), listingCount: z.number().nullish() })
  .passthrough();
const finishPrices = z
  .object({
    cardnexus: z
      .object({
        regions: z
          .object({
            eu: z
              .object({
                byCondition: z
                  .record(
                    z.string(),
                    z
                      .object({ byLanguage: z.record(z.string(), languageBlock).nullish() })
                      .passthrough(),
                  )
                  .nullish(),
              })
              .passthrough()
              .nullish(),
          })
          .passthrough()
          .nullish(),
      })
      .passthrough()
      .nullish(),
  })
  .passthrough();
const feedPriceSchema = z
  .object({
    productId: z.number(),
    pricesByFinish: z.record(z.string(), finishPrices).nullish(),
  })
  .passthrough();

export interface FrenchCardPrice {
  /** Annonce en français la moins chère en Europe (€), tous états confondus. */
  price: number | null;
  /** Annonces en français en Europe. */
  count: number;
}

/**
 * Prix FR d'une finition dans le fichier des prix : plus bas et nombre d'annonces en français,
 * Europe, tous états confondus.
 */
export function frenchFinishPrice(f: z.infer<typeof finishPrices>): FrenchCardPrice {
  const conditions = f.cardnexus?.regions?.eu?.byCondition ?? {};
  let low: number | null = null;
  let count = 0;
  for (const c of Object.values(conditions)) {
    const fr = c.byLanguage?.fr;
    if (!fr) continue;
    count += fr.listingCount ?? 0;
    if (typeof fr.low === 'number' && fr.low > 0)
      low = low === null ? fr.low : Math.min(low, fr.low);
  }
  return { price: low === null ? null : Math.round(low * 100) / 100, count };
}

/** Finition « classique » d'une carte : ni reverse ni variante promotionnelle. */
const isReverse = (finish: string) => /reverse/i.test(finish);

/**
 * Lit les fichiers CardNexus (catalogue puis prix) et renvoie, par produit Cardmarket, le prix
 * FR de la version classique de la carte. `known` : produit Cardmarket → numéros des cartes
 * locales qui le portent (les autres produits sont ignorés pour garder la mémoire basse).
 * Une fiche CardNexus dont le numéro ne correspond pas est écartée, et un produit Cardmarket
 * visé par plusieurs fiches CardNexus aussi : pas de prix plutôt qu'un prix d'une autre carte.
 */
export async function frenchCardPrices(
  lines: (kind: 'catalog' | 'prices') => AsyncIterable<string>,
  known: Map<number, Set<number>>,
): Promise<{ prices: Map<number, FrenchCardPrice>; catalogued: Set<number> }> {
  // Produit CardNexus → produit Cardmarket (finition classique) et sa finition.
  const toCardmarket = new Map<number, { cm: number; finish: string | null }>();
  const owners = new Map<number, number>();
  for await (const line of lines('catalog')) {
    if (!line.trim()) continue;
    let parsed;
    try {
      parsed = feedCardSchema.safeParse(JSON.parse(line));
    } catch {
      continue;
    }
    if (!parsed.success || parsed.data.productType !== 'card') continue;
    const ids = parsed.data.externalIds?.cardmarket ?? [];
    const standard = ids.find((i) => !i.finish || !isReverse(i.finish)) ?? ids[0];
    const numbers = standard ? known.get(standard.id) : undefined;
    if (!standard || !numbers) continue;
    const printed = /^\D*(\d+)/.exec(String(parsed.data.printNumber ?? ''));
    if (printed && numbers.size > 0 && !numbers.has(Number(printed[1]))) continue;
    toCardmarket.set(parsed.data.id, { cm: standard.id, finish: standard.finish ?? null });
    owners.set(standard.id, (owners.get(standard.id) ?? 0) + 1);
  }
  for (const [id, link] of toCardmarket)
    if ((owners.get(link.cm) ?? 0) > 1) toCardmarket.delete(id);
  const catalogued = new Set([...toCardmarket.values()].map((l) => l.cm));
  const prices = new Map<number, FrenchCardPrice>();
  for await (const line of lines('prices')) {
    if (!line.trim()) continue;
    let parsed;
    try {
      parsed = feedPriceSchema.safeParse(JSON.parse(line));
    } catch {
      continue;
    }
    if (!parsed.success) continue;
    const link = toCardmarket.get(parsed.data.productId);
    if (!link) continue;
    const finishes = Object.entries(parsed.data.pricesByFinish ?? {});
    // La finition liée à Cardmarket d'abord, sinon toutes celles qui ne sont pas reverse.
    const chosen = link.finish ? finishes.filter(([k]) => k === link.finish) : [];
    const pool = chosen.length ? chosen : finishes.filter(([k]) => !isReverse(k));
    let best: FrenchCardPrice = { price: null, count: 0 };
    for (const [, f] of pool) {
      const p = frenchFinishPrice(f);
      best = {
        count: best.count + p.count,
        price:
          p.price === null
            ? best.price
            : best.price === null
              ? p.price
              : Math.min(best.price, p.price),
      };
    }
    const prev = prices.get(link.cm);
    prices.set(
      link.cm,
      prev
        ? {
            count: prev.count + best.count,
            price:
              best.price === null
                ? prev.price
                : prev.price === null
                  ? best.price
                  : Math.min(prev.price, best.price),
          }
        : best,
    );
  }
  return { prices, catalogued };
}

/** Client des fichiers CardNexus (catalogue et prix du jeu Pokémon). */
export class CardNexusFeeds {
  constructor(
    private readonly apiKey: string,
    private readonly baseUrl = 'https://public-api.cardnexus.com',
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private gameId: string | null = null;

  private async api(path: string): Promise<Response> {
    return this.fetchImpl(`${this.baseUrl.replace(/\/$/, '')}${path}`, {
      headers: { authorization: `Bearer ${this.apiKey}`, accept: 'application/json' },
      signal: AbortSignal.timeout(30_000),
    });
  }

  /** Identifiant du jeu Pokémon : « pokemon », sinon celui que donne la liste des jeux. */
  private async pokemonId(kind: 'catalog' | 'prices'): Promise<{ id: string; res: Response }> {
    if (this.gameId)
      return { id: this.gameId, res: await this.api(`/v1/feeds/${this.gameId}/${kind}`) };
    const first = await this.api(`/v1/feeds/pokemon/${kind}`);
    if (first.ok) {
      this.gameId = 'pokemon';
      return { id: 'pokemon', res: first };
    }
    const games = await this.api('/v1/games');
    if (!games.ok) throw new Error(`CardNexus /games : HTTP ${games.status}`);
    const body = (await games.json()) as unknown;
    const list = (
      Array.isArray(body) ? body : ((body as { data?: unknown[] })?.data ?? [])
    ) as Record<string, unknown>[];
    const game = list.find((g) =>
      [g.slug, g.name, g.code, g.key].some((v) => typeof v === 'string' && /pok[eé]mon/i.test(v)),
    );
    if (!game?.id) throw new Error('CardNexus : jeu Pokémon introuvable');
    this.gameId = String(game.id);
    return { id: this.gameId, res: await this.api(`/v1/feeds/${this.gameId}/${kind}`) };
  }

  /** Lignes du fichier (une fiche JSON par ligne), lues au fil du téléchargement. */
  async *lines(kind: 'catalog' | 'prices'): AsyncIterable<string> {
    const { res } = await this.pokemonId(kind);
    if (!res.ok) throw new Error(`CardNexus feed ${kind} : HTTP ${res.status}`);
    const url = findDownloadUrl(await res.json());
    if (!url) throw new Error(`CardNexus feed ${kind} : lien de téléchargement absent`);
    const file = await this.fetchImpl(url, { signal: AbortSignal.timeout(10 * 60_000) });
    if (!file.ok || !file.body) throw new Error(`CardNexus feed ${kind} : HTTP ${file.status}`);
    let stream: ReadableStream<Uint8Array> = file.body;
    // Fichier compressé servi tel quel (.gz sans en-tête d'encodage).
    if (/\.gz(\?|$)/.test(url) && !file.headers.get('content-encoding')) {
      stream = stream.pipeThrough(new DecompressionStream('gzip') as never);
    }
    const reader = stream
      .pipeThrough(new TextDecoderStream() as never)
      .getReader() as ReadableStreamDefaultReader<string>;
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      let nl = buffer.indexOf('\n');
      while (nl >= 0) {
        yield buffer.slice(0, nl);
        buffer = buffer.slice(nl + 1);
        nl = buffer.indexOf('\n');
      }
    }
    if (buffer.trim()) yield buffer;
  }
}
