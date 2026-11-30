import { describe, expect, it } from 'vitest';
import { collectionVariants, toCollectionVariant, variantLabel } from '../src/card-variants';

describe('variantes de collection', () => {
  it('range la base d’une carte tout holo sous normal, affichée Holo', () => {
    expect(collectionVariants(['holo'])).toEqual(['normal']);
    expect(collectionVariants(['holo', 'reverse'])).toEqual(['normal', 'reverse']);
    expect(variantLabel('normal', ['holo'])).toBe('Holo');
    expect(toCollectionVariant('holo', ['holo'])).toBe('normal');
  });
  it('garde normal et holo distincts quand la carte a les deux', () => {
    expect(collectionVariants(['normal', 'holo', 'reverse'])).toEqual([
      'normal',
      'holo',
      'reverse',
    ]);
    expect(variantLabel('normal', ['normal', 'holo'])).toBe('Normale');
    expect(toCollectionVariant('holo', ['normal', 'holo'])).toBe('holo');
  });
  it('sans variantes connues : normal seul', () => {
    expect(collectionVariants([])).toEqual(['normal']);
  });
});
