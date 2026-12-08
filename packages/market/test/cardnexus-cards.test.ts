import { describe, expect, it } from 'vitest';
import { findDownloadUrl, frenchCardPrices } from '../src/cardnexus';

async function* from(lines: string[]) {
  for (const l of lines) yield l;
}

const fr = (low: number, listingCount: number) => ({ byLanguage: { fr: { low, listingCount } } });

describe('findDownloadUrl', () => {
  it('trouve le lien de téléchargement, même imbriqué', () => {
    expect(findDownloadUrl({ data: { url: 'https://cdn.example/feed.jsonl.gz' } })).toBe(
      'https://cdn.example/feed.jsonl.gz',
    );
    expect(findDownloadUrl({ data: { expiresAt: 'demain' } })).toBeNull();
  });
});

describe('frenchCardPrices', () => {
  it('prix FR de la version classique, relié au produit Cardmarket', async () => {
    const catalog = [
      JSON.stringify({
        id: 1,
        productType: 'card',
        printNumber: '138',
        externalIds: { cardmarket: [{ id: 500, finish: 'Holofoil' }] },
      }),
      JSON.stringify({ id: 2, productType: 'sealed', externalIds: { cardmarket: [{ id: 501 }] } }),
      JSON.stringify({ id: 3, productType: 'card', externalIds: { cardmarket: [{ id: 999 }] } }),
      'pas du json',
    ];
    const prices = [
      JSON.stringify({
        productId: 1,
        pricesByFinish: {
          Holofoil: {
            cardnexus: { regions: { eu: { byCondition: { NM: fr(12.5, 3), LP: fr(9.9, 2) } } } },
          },
          'Reverse Holofoil': { cardnexus: { regions: { eu: { byCondition: { NM: fr(2, 9) } } } } },
        },
      }),
    ];
    const { prices: out, catalogued } = await frenchCardPrices(
      (kind) => from(kind === 'catalog' ? catalog : prices),
      new Map([
        [500, new Set([138])],
        [501, new Set([1])],
      ]),
    );
    expect([...catalogued]).toEqual([500]);
    expect(out.get(500)).toEqual({ price: 9.9, count: 5 });
  });
});

describe('frenchCardPrices, garde-fous', () => {
  it('écarte une fiche d’un autre numéro, et un produit visé par deux fiches', async () => {
    const catalog = [
      { id: 1, printNumber: '012', cm: 600 },
      { id: 2, printNumber: '138', cm: 700 },
      { id: 3, printNumber: '138', cm: 700 },
    ].map((c) =>
      JSON.stringify({
        id: c.id,
        productType: 'card',
        printNumber: c.printNumber,
        externalIds: { cardmarket: [{ id: c.cm, finish: 'Standard' }] },
      }),
    );
    const { catalogued } = await frenchCardPrices(
      (kind) => from(kind === 'catalog' ? catalog : []),
      new Map([
        [600, new Set([138])],
        [700, new Set([138])],
      ]),
    );
    expect(catalogued.size).toBe(0);
  });
});
