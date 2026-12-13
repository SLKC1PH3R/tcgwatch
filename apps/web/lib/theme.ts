export type Theme = 'dark' | 'light' | 'system';

/** Valeur du cookie « theme » : sombre par défaut. */
export function parseTheme(value: string | undefined): Theme {
  return value === 'light' || value === 'system' ? value : 'dark';
}

/** Couleur du site : violet (d'origine) ou or. */
export type Palette = 'violet' | 'or';

/** Valeur du cookie « palette » : violet par défaut. */
export function parsePalette(value: string | undefined): Palette {
  return value === 'or' ? 'or' : 'violet';
}
