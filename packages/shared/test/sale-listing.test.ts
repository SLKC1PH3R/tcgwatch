import { describe, expect, it } from 'vitest';
import { buildSaleListing, roundSalePrice } from '../src/sale-listing';

describe('roundSalePrice', () => {
  it('arrondit au 0,50 € sous 20 €, à l’euro au-dessus', () => {
    expect(roundSalePrice(3.74)).toBe(3.5);
    expect(roundSalePrice(0.1)).toBe(0.5);
    expect(roundSalePrice(149.6)).toBe(150);
  });
});

describe('buildSaleListing', () => {
  const card = {
    kind: 'card' as const,
    name: 'Mentali ex',
    number: '155/131',
    setName: 'Évolutions Prismatiques',
    rarity: 'Illustration spéciale rare',
    reference: 296,
  };

  it('titre de carte avec numéro, extension et langue, limité à 80 caractères sur eBay', () => {
    const l = buildSaleListing(card, 'ebay');
    expect(l.title).toBe(
      'Carte Pokémon Mentali ex 155/131 Évolutions Prismatiques Illustration spéciale…',
    );
    expect(l.title.length).toBeLessThanOrEqual(80);
  });

  it('prix rapide, juste et patient autour de la référence', () => {
    expect(buildSaleListing(card, 'vinted').prices).toEqual({
      fast: 266,
      fair: 296,
      patient: 326,
    });
    expect(buildSaleListing({ ...card, reference: null }, 'vinted').prices).toBeNull();
  });

  it('hashtags sur Vinted, main propre sur Leboncoin', () => {
    expect(buildSaleListing(card, 'vinted').description).toContain(
      '#pokemon #cartepokemon #mentaliex #evolutionsprismatiques',
    );
    expect(buildSaleListing(card, 'leboncoin').description).toContain('main propre');
  });

  it('produit scellé', () => {
    const l = buildSaleListing(
      { kind: 'product', name: 'ETB Évolutions Prismatiques', reference: 140 },
      'leboncoin',
    );
    expect(l.title).toBe('Pokémon ETB Évolutions Prismatiques FR neuf scellé');
    expect(l.description).toContain('scellé d’origine');
  });
});
