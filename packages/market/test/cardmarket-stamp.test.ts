import { describe, expect, it } from 'vitest';
import { stampedVersions, type CardmarketSingle } from '../src/cardmarket';

const single = (s: CardmarketSingle): [number, CardmarketSingle] => [s.idProduct, s];

describe('stampedVersions', () => {
  it('rattache « Groudon (xDLR053) » à la carte n° 53 de même métacarte', () => {
    const singles = new Map([
      single({ idProduct: 100, name: 'Groudon', idMetacard: 7, idExpansion: 1 }),
      single({ idProduct: 101, name: 'Groudon', idMetacard: 7, idExpansion: 2 }),
      single({ idProduct: 900, name: 'Groudon (xDLR053)', idMetacard: 7, idExpansion: 99 }),
      single({ idProduct: 901, name: 'Kyogre (xDLR020)', idMetacard: 8, idExpansion: 99 }),
    ]);
    const cards = [
      { id: 'me06-053', number: 53, cardmarketId: 100 },
      { id: 'sv01-053', number: 12, cardmarketId: 101 },
    ];
    expect([...stampedVersions(singles, cards)]).toEqual([['me06-053', 900]]);
  });
});
