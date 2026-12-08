/**
 * Variantes d'une carte dans la collection. L'exemplaire « de base » d'une carte est toujours
 * rangé sous `normal` (classeurs, ajout rapide, Full Set), même quand la carte n'existe qu'en
 * holo : `normal` s'affiche alors « Holo ». Les autres variantes (reverse, 1re édition, holo
 * d'une carte qui existe aussi en normale) gardent leur nom.
 */
export const VARIANT_NAMES: Record<string, string> = {
  normal: 'Normale',
  reverse: 'Reverse',
  holo: 'Holo',
  firstEdition: '1re édition',
  stamp: 'Tampon',
};

/**
 * Exemplaire « classique » pour le Full Set : ni reverse, ni version à tampon (promo vendue à
 * part, comme « Quel est ton préféré ? »).
 */
export function isClassicVariant(variant: string): boolean {
  return variant !== 'reverse' && variant !== 'stamp';
}

/** La carte n'existe qu'en holo (pas de version normale) : sa base s'affiche « Holo ». */
export function holoBase(cardVariants: readonly string[]): boolean {
  return cardVariants.includes('holo') && !cardVariants.includes('normal');
}

/** Variantes proposées pour une carte, base (`normal`) en premier. */
export function collectionVariants(cardVariants: readonly string[]): string[] {
  const base = holoBase(cardVariants);
  const list = cardVariants.filter((v) => VARIANT_NAMES[v] && !(base && v === 'holo'));
  return ['normal', ...list.filter((v) => v !== 'normal')];
}

/** Nom affiché d'une variante de la collection pour cette carte. */
export function variantLabel(variant: string, cardVariants: readonly string[]): string {
  if (variant === 'normal' && holoBase(cardVariants)) return 'Holo';
  return VARIANT_NAMES[variant] ?? variant;
}

/** Variante de collection d'une variante de carte (holo d'une carte tout holo → `normal`). */
export function toCollectionVariant(variant: string, cardVariants: readonly string[]): string {
  return variant === 'holo' && holoBase(cardVariants) ? 'normal' : variant;
}
