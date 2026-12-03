/**
 * Annonces de revente prêtes à copier (Vinted, Leboncoin, eBay) : titre, description et prix
 * conseillés à partir de la cote du jour.
 */

export type SalePlatform = 'vinted' | 'leboncoin' | 'ebay';

export const SALE_PLATFORMS: { key: SalePlatform; label: string; titleMax: number }[] = [
  { key: 'vinted', label: 'Vinted', titleMax: 70 },
  { key: 'leboncoin', label: 'Leboncoin', titleMax: 70 },
  // Limite d'eBay pour le titre d'une annonce.
  { key: 'ebay', label: 'eBay', titleMax: 80 },
];

export type CardCondition = 'mint' | 'nm' | 'ex' | 'good';

export const CARD_CONDITIONS: Record<CardCondition, { label: string; text: string }> = {
  mint: { label: 'Neuve', text: 'Neuve, sortie du booster et protégée aussitôt.' },
  nm: { label: 'Quasi neuve (NM)', text: 'Quasi neuve (Near Mint), aucun défaut visible.' },
  ex: {
    label: 'Excellent état (EX)',
    text: 'Excellent état, légère usure possible sur les bords (voir photos).',
  },
  good: { label: 'Bon état', text: 'Bon état, quelques marques d’usure (voir photos).' },
};

export interface SaleItem {
  kind: 'card' | 'product';
  name: string;
  /** Carte : numéro « 155/131 ». */
  number?: string | null;
  /** Extension (carte) ou série du produit. */
  setName?: string | null;
  rarity?: string | null;
  /** Variante lisible (« Reverse », « Holo ») ; rien pour la version classique. */
  variant?: string | null;
  /** Produit : type lisible (« Coffret Dresseur d'Élite »). */
  typeLabel?: string | null;
  condition?: CardCondition;
  /** Prix de référence (eBay FR, à défaut la cote Cardmarket ou la cote de l'occasion). */
  reference: number | null;
}

export interface SaleListing {
  title: string;
  description: string;
  prices: { fast: number; fair: number; patient: number } | null;
}

/** Prix « rond » : au 0,50 € sous 20 €, à l'euro au-dessus. */
export function roundSalePrice(n: number): number {
  if (n < 20) return Math.max(0.5, Math.round(n * 2) / 2);
  return Math.round(n);
}

const clip = (s: string, max: number) =>
  s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`;

const hashtag = (s: string) =>
  `#${s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '')
    .toLowerCase()}`;

export function buildSaleListing(item: SaleItem, platform: SalePlatform): SaleListing {
  const max = SALE_PLATFORMS.find((p) => p.key === platform)!.titleMax;
  const isCard = item.kind === 'card';
  const parts = isCard
    ? [
        'Carte Pokémon',
        item.name,
        item.number,
        item.variant,
        item.setName,
        item.rarity && !/commune|peu commune|common/i.test(item.rarity) ? item.rarity : null,
        'FR',
      ]
    : ['Pokémon', item.name, 'FR', 'neuf scellé'];
  const title = clip(parts.filter(Boolean).join(' '), max);

  const lines: string[] = [];
  if (isCard) {
    lines.push(
      `Carte Pokémon ${item.name}${item.number ? ` (${item.number})` : ''}${item.setName ? `, extension ${item.setName}` : ''}, en français.`,
    );
    if (item.variant) lines.push(`Version : ${item.variant}.`);
    if (item.rarity) lines.push(`Rareté : ${item.rarity}.`);
    lines.push(`État : ${CARD_CONDITIONS[item.condition ?? 'nm'].text}`);
    lines.push('');
    lines.push(
      platform === 'leboncoin'
        ? 'Envoi soigné (sleeve, toploader, enveloppe à bulles) ou remise en main propre.'
        : 'Envoi soigné : sleeve, toploader et enveloppe à bulles.',
    );
    lines.push('Carte venant d’une collection personnelle, non-fumeur.');
  } else {
    lines.push(
      `${item.typeLabel ? `${item.typeLabel} ` : ''}${item.name}, en français, neuf et scellé d’origine.`,
    );
    lines.push('Jamais ouvert, conservé à l’abri de la lumière et de l’humidité.');
    lines.push('');
    lines.push(
      platform === 'leboncoin'
        ? 'Envoi en carton renforcé ou remise en main propre.'
        : 'Envoi en carton renforcé, produit protégé (papier bulle).',
    );
  }
  if (platform === 'ebay') lines.push('Photos non contractuelles du produit réel : voir images.');
  if (platform === 'vinted') {
    const tags = ['pokemon', isCard ? 'cartepokemon' : 'pokemonscelle', item.name, item.setName]
      .filter((t): t is string => !!t)
      .map(hashtag);
    lines.push('');
    lines.push([...new Set(tags)].join(' '));
  }

  const ref = item.reference;
  const prices =
    ref && ref > 0
      ? {
          fast: roundSalePrice(ref * 0.9),
          fair: roundSalePrice(ref),
          patient: roundSalePrice(ref * 1.1),
        }
      : null;
  return { title, description: lines.join('\n'), prices };
}
