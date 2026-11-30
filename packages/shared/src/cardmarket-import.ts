import { parseCsv } from './collection-import';
import { fold } from './search';

/**
 * Import des achats Cardmarket : fichier CSV d'une commande (« Télécharger en CSV » :
 * idProduct;groupCount;price;…;isReverseHolo;isFirstEd) ou liste des articles achetés des
 * statistiques (Product ID, Localized Product Name, Expansion, Amount, Article Value, Date…).
 * Les cartes sont retrouvées par leur identifiant de produit Cardmarket.
 */
export interface CardmarketRow {
  line: number;
  productId: number;
  name: string | null;
  quantity: number;
  /** Prix payé par exemplaire. */
  price: number | null;
  reverse: boolean;
  firstEdition: boolean;
  /** Date d'achat (AAAA-MM-JJ) si le fichier en donne une. */
  date: string | null;
}

const norm = (s: string) =>
  fold(s)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const COLUMNS = {
  productId: ['idproduct', 'id product', 'product id', 'productid'],
  quantity: ['groupcount', 'amount', 'article count', 'count', 'quantity', 'quantite'],
  price: ['price', 'article value', 'unit price', 'prix', 'prix unitaire', 'valeur article'],
  reverse: ['isreverseholo', 'reverse holo', 'is reverse holo'],
  firstEdition: ['isfirsted', 'first edition', 'is first ed'],
  date: ['date of purchase', 'purchase date', 'date', 'date d achat'],
  name: ['localized product name', 'product name', 'english name', 'local name', 'name', 'article'],
} as const;
type Column = keyof typeof COLUMNS;

const yes = (v: string | undefined) => /^(1|x|y|yes|true|oui)$/i.test(v?.trim() ?? '');

const number = (v: string | undefined) => {
  if (!v) return null;
  const n = Number(v.replace(/[€\s]/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

/** Date lue en AAAA-MM-JJ (formats « 2026-11-30 », « 30.11.2026 », « 30/11/2026 »). */
export function parseCardmarketDate(v: string | undefined): string | null {
  const t = v?.trim() ?? '';
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})/.exec(t);
  if (m) return `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
  return null;
}

/** Lignes d'achat d'un CSV Cardmarket ; `ok` faux si aucune colonne d'identifiant produit. */
export function parseCardmarketCsv(text: string): { ok: boolean; rows: CardmarketRow[] } {
  const table = parseCsv(text);
  const header = (table[0] ?? []).map(norm);
  const col = {} as Partial<Record<Column, number>>;
  for (const key of Object.keys(COLUMNS) as Column[]) {
    for (const alias of COLUMNS[key]) {
      const i = header.indexOf(alias);
      if (i >= 0) {
        col[key] = i;
        break;
      }
    }
  }
  if (col.productId === undefined) return { ok: false, rows: [] };
  const get = (r: string[], k: Column) => (col[k] === undefined ? undefined : r[col[k]!]);
  const rows: CardmarketRow[] = [];
  table.slice(1).forEach((r, i) => {
    const productId = number(get(r, 'productId'));
    if (!productId || !Number.isInteger(productId)) return;
    const qty = number(get(r, 'quantity'));
    const quantity = qty && qty > 0 ? Math.min(999, Math.round(qty)) : 1;
    const price = number(get(r, 'price'));
    rows.push({
      line: i + 2,
      productId,
      name: get(r, 'name')?.trim() || null,
      quantity,
      price: price && price > 0 ? Math.round(price * 100) / 100 : null,
      reverse: yes(get(r, 'reverse')),
      firstEdition: yes(get(r, 'firstEdition')),
      date: parseCardmarketDate(get(r, 'date')),
    });
  });
  return { ok: true, rows };
}
