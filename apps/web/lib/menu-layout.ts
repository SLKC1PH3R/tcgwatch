/** Disposition du menu principal sur ordinateur : en haut (méga-menu) ou en barre latérale. */
export type MenuLayout = 'top' | 'side';

export const MENU_COOKIE = 'menu';

/** Valeur du cookie « menu » : menu en haut par défaut. */
export function parseMenuLayout(value: string | undefined): MenuLayout {
  return value === 'side' ? 'side' : 'top';
}

/** Menu latéral replié en colonne d'icônes (« 1 ») ou déplié. */
export const MENU_RAIL_COOKIE = 'menu-replie';
