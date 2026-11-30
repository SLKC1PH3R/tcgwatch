import { describe, expect, it } from 'vitest';
import { parseCardmarketCsv, parseCardmarketDate } from '../src/cardmarket-import';

describe('parseCardmarketCsv', () => {
  it('lit le CSV d’une commande', () => {
    const csv =
      'idProduct;groupCount;price;idLanguage;condition;isFoil;isSigned;isAltered;isPlayset;isReverseHolo;isFirstEd\n' +
      '5942;2;3.14;2;1;;;;;1;\n6024;1;1.29;2;1;;;;;;\n';
    const { ok, rows } = parseCardmarketCsv(csv);
    expect(ok).toBe(true);
    expect(rows).toEqual([
      expect.objectContaining({ productId: 5942, quantity: 2, price: 3.14, reverse: true }),
      expect.objectContaining({ productId: 6024, quantity: 1, price: 1.29, reverse: false }),
    ]);
  });
  it('lit la liste des articles achetés avec nom et date', () => {
    const csv =
      'Shipment nr.,Date of purchase,Article,Product ID,Localized Product Name,Expansion,Amount,Article Value\n' +
      '123,30.11.2026,x,7777,Lugia,Collection Classique,1,"230,00"\n';
    const { rows } = parseCardmarketCsv(csv);
    expect(rows[0]).toMatchObject({
      productId: 7777,
      name: 'Lugia',
      price: 230,
      date: '2026-11-30',
    });
  });
  it('refuse un fichier sans identifiant produit', () => {
    expect(parseCardmarketCsv('nom;prix\nLugia;230').ok).toBe(false);
  });
});

describe('parseCardmarketDate', () => {
  it('formats courants', () => {
    expect(parseCardmarketDate('2026-11-30 10:00')).toBe('2026-11-30');
    expect(parseCardmarketDate('3/1/2026')).toBe('2026-01-03');
    expect(parseCardmarketDate('n/a')).toBeNull();
  });
});
