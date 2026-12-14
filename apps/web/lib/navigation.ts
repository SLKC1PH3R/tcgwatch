import {
  Activity,
  BadgePercent,
  Bell,
  Calculator,
  CalendarDays,
  ChartLine,
  FileText,
  FileUp,
  FlaskConical,
  GraduationCap,
  HandCoins,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  Library,
  ListChecks,
  Package,
  PackageCheck,
  PackageOpen,
  PackageSearch,
  PackageX,
  Receipt,
  Repeat,
  Scale,
  Send,
  Settings,
  ScanLine,
  Sparkles,
  Star,
  Store,
  Truck,
  UserRound,
  Vault,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { ComponentType } from 'react';
import {
  BinderGlyph,
  BookGlyph,
  BotGlyph,
  CardsGlyph,
  HomeGlyph,
  MarketGlyph,
  ShopGlyph,
  ValueGlyph,
} from '@/components/space-icons';

/**
 * Plan du site : une seule source pour le menu principal (ordinateur), le menu mobile
 * et les onglets des pages.
 */

export interface NavLink {
  href: string;
  label: string;
  /** Pictogramme du lien dans les sous-menus. */
  icon?: LucideIcon;
  /** Une ligne d'explication sous le libellé, dans les sous-menus. */
  hint?: string;
  /** Actif quand ce test passe (sinon : chemin identique). */
  active?: (path: string, params: URLSearchParams) => boolean;
}

export interface NavGroup {
  label?: string;
  /** Actions (pas des onglets) : regroupées dans un bouton à droite des onglets. */
  action?: boolean;
  items: NavLink[];
}

/** Les trois grandes catégories du menu, dans l'ordre. */
export const NAV_SECTIONS = ['Mon espace', 'Pokédex', 'Stocks'] as const;
export type NavSection = (typeof NAV_SECTIONS)[number];

export interface NavEntry {
  label: string;
  /** Grande catégorie du menu (séparateurs et titres). */
  section: NavSection;
  icon: ComponentType<{ className?: string }>;
  /**
   * Couleur de l'espace (icône, onglet actif) : variable CSS --space, plus foncée en thème clair
   * pour rester lisible.
   */
  tone: string;
  /** Page d'arrivée de l'espace (premier onglet). */
  href: string;
  /** Espace auquel appartient la page courante (paramètres de l'adresse si besoin). */
  match: (path: string, params?: URLSearchParams) => boolean;
  /** Onglets de l'espace, par groupes (séparés par un trait). */
  groups: NavGroup[];
}

const exact = (href: string) => (path: string) => path === href;
/** Pages de valeur de la collection (espace Valeur) ; le reste de /collection va dans Collection. */
const VALUE_PAGES = [
  '/collection/cartes/achats',
  '/collection/cartes/a-revendre',
  '/collection/bilan',
];
const isProductSheet = (p: string) =>
  /^\/produits\/[^/]+$/.test(p) &&
  !['/produits/prix', '/produits/bons-plans', '/produits/mes-produits'].includes(p);

/**
 * Six espaces, une page chacun : le menu n'a plus de sous-menus, les sous-pages sont des
 * onglets en haut de la page de l'espace.
 */
export const NAV: NavEntry[] = [
  {
    label: 'Accueil',
    section: 'Mon espace',
    icon: HomeGlyph,
    tone: '[--space:#4f5bd5] dark:[--space:#9aa8ff]',
    href: '/',
    match: (p) =>
      p === '/' || p === '/apercu' || p.startsWith('/calendrier') || p.startsWith('/alertes'),
    groups: [
      {
        items: [
          {
            href: '/',
            label: 'Tableau de bord',
            icon: LayoutDashboard,
            hint: 'Votre collection, vos alertes et les sorties en un coup d’œil',
            active: (p) => p === '/' || p === '/apercu',
          },
          {
            href: '/calendrier',
            label: 'Sorties',
            icon: CalendarDays,
            hint: 'Calendrier des prochaines extensions et produits',
            active: (p) => p.startsWith('/calendrier'),
          },
          {
            href: '/alertes',
            label: 'Alertes',
            icon: Bell,
            hint: 'Tout ce qui vous a été envoyé, et les réglages',
            active: (p) => p.startsWith('/alertes'),
          },
        ],
      },
    ],
  },
  {
    label: 'Collection',
    section: 'Mon espace',
    icon: BinderGlyph,
    tone: '[--space:#a16207] dark:[--space:#f5c84b]',
    href: '/collection/cartes',
    match: (p) => p.startsWith('/collection') && !VALUE_PAGES.some((h) => p.startsWith(h)),
    groups: [
      {
        label: 'Cartes',
        items: [
          {
            href: '/collection/cartes',
            label: 'Mes cartes',
            icon: LayoutGrid,
            hint: 'Valeur et avancement par extension',
            active: exact('/collection/cartes'),
          },
          {
            href: '/collection/cartes/classeurs',
            label: 'Classeurs',
            icon: Library,
            hint: 'Full Set, Master Set ou personnels',
            active: (p) => p.startsWith('/collection/cartes/classeurs'),
          },
          {
            href: '/collection/cartes/manquantes',
            label: 'Il me manque',
            icon: ListChecks,
            hint: 'Coût pour finir vos sets, liste d’achat et alertes',
            active: exact('/collection/cartes/manquantes'),
          },
          {
            href: '/collection/cartes/doublons',
            label: 'Doublons',
            icon: Repeat,
            hint: 'Vos doubles, vos recherches et un lien d’échange',
            active: exact('/collection/cartes/doublons'),
          },
          {
            href: '/collection/cartes/vitrines',
            label: 'Vitrines',
            icon: Sparkles,
            hint: 'Vos plus belles cartes, à partager par un lien',
            active: (p) => p.startsWith('/collection/cartes/vitrines'),
          },
        ],
      },
      {
        label: 'Scellé',
        items: [
          {
            href: '/collection',
            label: 'Mon scellé',
            icon: Vault,
            hint: 'Valeur, plus-value, achats et reventes',
            active: exact('/collection'),
          },
          {
            href: '/collection/commandes',
            label: 'Commandes',
            icon: Truck,
            hint: 'Précommandes et livraisons attendues',
            active: (p) => p.startsWith('/collection/commandes'),
          },
          {
            href: '/collection/ouvertures',
            label: 'Ouvertures',
            icon: PackageOpen,
            hint: 'Ce qu’un display ou un ETB ouvert a rapporté',
            active: (p) => p.startsWith('/collection/ouvertures'),
          },
        ],
      },
      {
        label: 'Ajouter',
        action: true,
        items: [
          {
            href: '/collection/cartes/ajout-rapide',
            label: 'Ajout rapide',
            icon: Zap,
            hint: 'Toutes les cartes d’une extension, en quelques touchers',
            active: exact('/collection/cartes/ajout-rapide'),
          },
          {
            href: '/collection/cartes/import',
            label: 'Importer un fichier',
            icon: FileUp,
            hint: 'Une collection exportée en CSV (Dragon Shield, tableur…)',
            active: exact('/collection/cartes/import'),
          },
          {
            href: '/collection/cartes/scanner',
            label: 'Scanner',
            icon: ScanLine,
            hint: 'Par la caméra ou des photos, une carte ou en rafale',
            active: exact('/collection/cartes/scanner'),
          },
        ],
      },
    ],
  },
  {
    label: 'Valeur',
    section: 'Mon espace',
    icon: ValueGlyph,
    tone: '[--space:#047857] dark:[--space:#6ee7b7]',
    href: '/collection/cartes/achats',
    match: (p) => VALUE_PAGES.some((h) => p.startsWith(h)),
    groups: [
      {
        items: [
          {
            href: '/collection/cartes/achats',
            label: 'Plus-value',
            icon: Receipt,
            hint: 'Lots, cartes achetées à l’unité et leur valeur',
            active: exact('/collection/cartes/achats'),
          },
          {
            href: '/collection/cartes/a-revendre',
            label: 'À revendre',
            icon: Scale,
            hint: 'Vos cartes plus chères sur eBay FR que sur Cardmarket',
            active: exact('/collection/cartes/a-revendre'),
          },
          {
            href: '/collection/bilan',
            label: 'Bilan des reventes',
            icon: HandCoins,
            hint: 'Plus-values réalisées de l’année, en CSV ou PDF',
            active: (p) => p.startsWith('/collection/bilan'),
          },
          {
            href: '/inventaire',
            label: 'Inventaire',
            icon: FileText,
            hint: 'Collection datée, valeur et prix payé, en PDF (assurance)',
            active: exact('/inventaire'),
          },
        ],
      },
    ],
  },
  {
    label: 'Catalogue des produits',
    section: 'Pokédex',
    icon: BookGlyph,
    tone: '[--space:#be185d] dark:[--space:#f9a8d4]',
    href: '/series',
    match: (p, q) =>
      p === '/series' ||
      p.startsWith('/series/tous') ||
      (p.startsWith('/extensions') && q?.get('onglet') !== 'cartes'),
    groups: [
      {
        items: [
          {
            href: '/series',
            label: 'Par extension',
            icon: LayoutGrid,
            hint: 'Les extensions par série : un clic ouvre leurs produits scellés',
            active: (p) => p === '/series' || p.startsWith('/extensions'),
          },
          {
            href: '/series/tous',
            label: 'Catalogue global',
            icon: Package,
            hint: 'Tous les produits scellés : filtres par type et par extension, cote du jour',
            active: (p) => p.startsWith('/series/tous'),
          },
        ],
      },
    ],
  },
  {
    label: 'Catalogue des cartes',
    section: 'Pokédex',
    icon: CardsGlyph,
    tone: '[--space:#6d28d9] dark:[--space:#c4b5fd]',
    href: '/series/cartes',
    match: (p, q) =>
      p.startsWith('/series/cartes') ||
      p.startsWith('/cartes') ||
      (p.startsWith('/extensions') && q?.get('onglet') === 'cartes'),
    groups: [
      {
        items: [
          {
            href: '/series/cartes',
            label: 'Catalogue des cartes',
            icon: Layers,
            hint: 'Toutes les extensions par série, et les cartes de chacune',
            active: (p) =>
              p.startsWith('/series/cartes') ||
              p.startsWith('/cartes') ||
              p.startsWith('/extensions'),
          },
        ],
      },
    ],
  },
  {
    label: 'Boutiques',
    section: 'Stocks',
    icon: ShopGlyph,
    tone: '[--space:#0369a1] dark:[--space:#7dd3fc]',
    href: '/produits',
    match: (p) =>
      (p.startsWith('/produits') && !p.startsWith('/produits/prix')) ||
      p.startsWith('/retours-en-stock') ||
      p.startsWith('/revendeurs'),
    groups: [
      {
        items: [
          {
            href: '/produits',
            label: 'Tous les produits',
            icon: PackageSearch,
            hint: 'Stock et meilleur prix chez chaque revendeur',
            active: (p) => p === '/produits' || isProductSheet(p),
          },
          {
            href: '/produits/mes-produits',
            label: 'Mes suivis',
            icon: Star,
            hint: 'Votre bon prix, les annonces et les alertes',
            active: exact('/produits/mes-produits'),
          },
          {
            href: '/retours-en-stock',
            label: 'Retours en stock',
            icon: PackageCheck,
            hint: 'Les dernières remises en vente',
            active: (p) => p.startsWith('/retours-en-stock'),
          },
          {
            href: '/produits/bons-plans',
            label: 'Bons plans',
            icon: BadgePercent,
            hint: 'Offres sous la cote ou sous le prix public',
            active: exact('/produits/bons-plans'),
          },
          {
            href: '/revendeurs',
            label: 'Revendeurs',
            icon: Store,
            hint: 'Boutiques suivies, frais de port et fiabilité',
            active: (p) => p.startsWith('/revendeurs'),
          },
        ],
      },
    ],
  },
  {
    label: 'Marché',
    section: 'Stocks',
    icon: MarketGlyph,
    tone: '[--space:#c2410c] dark:[--space:#fdba74]',
    href: '/marche',
    match: (p) =>
      p.startsWith('/marche') || p.startsWith('/produits/prix') || p.startsWith('/calculateurs'),
    groups: [
      {
        label: 'Tendances',
        items: [
          {
            href: '/marche',
            label: 'Prix',
            icon: ChartLine,
            hint: 'Cote des produits et des cartes phares',
            active: (p) => p === '/marche',
          },
          {
            href: '/marche/indice',
            label: 'Indice',
            icon: Activity,
            hint: 'Tendance globale, plus fortes hausses et baisses',
            active: (p) => p.startsWith('/marche/indice'),
          },
          {
            href: '/marche/ruptures',
            label: 'Ruptures',
            icon: PackageX,
            hint: 'Produits épuisés dans plusieurs boutiques à la fois',
            active: (p) => p.startsWith('/marche/ruptures'),
          },
          {
            href: '/produits/prix',
            label: 'Par type',
            icon: Layers,
            hint: 'Cote par type de produit : display, ETB, coffret…',
            active: (p) => p.startsWith('/produits/prix'),
          },
        ],
      },
      {
        label: 'Calculateurs',
        items: [
          {
            href: '/calculateurs/rentabilite',
            label: 'Ouvrir ou garder ?',
            icon: Calculator,
            hint: 'Rentabilité d’une ouverture face au scellé',
            active: (p) => p.startsWith('/calculateurs/rentabilite'),
          },
          {
            href: '/calculateurs/budget',
            label: 'Mon budget',
            icon: Wallet,
            hint: 'Les meilleurs achats pour une somme donnée',
            active: (p) => p.startsWith('/calculateurs/budget'),
          },
          {
            href: '/calculateurs/prix-par-booster',
            label: 'Prix par booster',
            icon: Scale,
            hint: 'Display, ETB, tripack… : le format le moins cher d’une extension',
            active: (p) => p.startsWith('/calculateurs/prix-par-booster'),
          },
        ],
      },
    ],
  },
  {
    label: 'Bot Telegram',
    section: 'Stocks',
    icon: BotGlyph,
    tone: '[--space:#0e7490] dark:[--space:#67e8f9]',
    href: '/bot-telegram',
    match: (p) => p.startsWith('/bot-telegram'),
    groups: [
      {
        items: [
          {
            href: '/bot-telegram',
            label: 'Réglages du bot',
            icon: Send,
            hint: 'Ce qui part dans le groupe, heures silencieuses, pause et test',
            active: (p) => p.startsWith('/bot-telegram'),
          },
        ],
      },
    ],
  },
];

/** Liens hors des espaces : menu du compte (avatar) et bas du menu mobile. */
export const ACCOUNT_LINKS = [
  { href: '/profil', label: 'Mon profil', icon: UserRound },
  { href: '/compte', label: 'Mon compte', icon: Settings },
  { href: '/guides', label: 'Guides', icon: GraduationCap },
  { href: '/methode', label: 'Méthode des prix', icon: FlaskConical },
];

export function isLinkActive(link: NavLink, path: string, params: URLSearchParams) {
  return link.active ? link.active(path, params) : path === link.href;
}

/** Section et sous-page courantes, pour le fil d'Ariane. */
export function currentLocation(path: string, params: URLSearchParams) {
  const entry = NAV.find((e) => e.match(path, params));
  if (!entry) return null;
  for (const group of entry.groups) {
    const link = group.items.find((l) => isLinkActive(l, path, params));
    if (link) return { entry, group, link };
  }
  return { entry, group: undefined, link: undefined };
}
