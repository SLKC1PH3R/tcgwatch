import type { SVGProps } from 'react';

/**
 * Icônes des six espaces du menu : trait fin, dessinées pour TCGWatch (pas de marque Pokémon).
 * Elles prennent la couleur du texte (currentColor) : la couleur de l'espace vient du parent.
 */
type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'>;

function Glyph({ children, ...props }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...props}
    >
      {children}
    </svg>
  );
}

export function HomeGlyph(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="M3 11 12 4l9 7" />
      <path d="M5 10v10h14V10" />
      <path d="M10 20v-5h4v5" />
    </Glyph>
  );
}

/** Classeur à anneaux. */
export function BinderGlyph(props: IconProps) {
  return (
    <Glyph {...props}>
      <rect x="6" y="3" width="14" height="18" rx="2" />
      <path d="M3.5 7H8M3.5 12H8M3.5 17H8" />
      <path d="M11 8h6M11 12h6M11 16h3" />
    </Glyph>
  );
}

/** Pile de pièces. */
export function ValueGlyph(props: IconProps) {
  return (
    <Glyph {...props}>
      <ellipse cx="12" cy="6" rx="7" ry="3" />
      <path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6" />
      <path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" />
    </Glyph>
  );
}

/** Livre ouvert. */
export function BookGlyph(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="M3 5c3-1 6-1 9 1 3-2 6-2 9-1v14c-3-1-6-1-9 1-3-2-6-2-9-1z" />
      <path d="M12 6v14" />
    </Glyph>
  );
}

/** Devanture de boutique. */
export function ShopGlyph(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="M3 9l2-5h14l2 5" />
      <path d="M3 9h18v1.5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z" />
      <path d="M5 13v7h14v-7" />
      <path d="M10 20v-4h4v4" />
    </Glyph>
  );
}

/** Chandeliers de cours. */
export function MarketGlyph(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="M3 20h18" />
      <rect x="5" y="10" width="3" height="6" rx="1" />
      <rect x="10.5" y="6" width="3" height="8" rx="1" />
      <rect x="16" y="8" width="3" height="5" rx="1" />
      <path d="M6.5 7v3M12 3v3M17.5 5v3M6.5 16v2M12 14v3M17.5 13v3" />
    </Glyph>
  );
}

/** Avion en papier : le bot qui envoie les alertes. */
export function BotGlyph(props: IconProps) {
  return (
    <Glyph {...props}>
      <path d="M21 4 3 11l6.5 2.5L18 7l-6.5 8v5l3.5-4 3.5 2z" />
    </Glyph>
  );
}

/** Cartes en éventail : le catalogue des cartes. */
export function CardsGlyph(props: IconProps) {
  return (
    <Glyph {...props}>
      <rect x="9" y="4" width="11" height="15" rx="1.8" transform="rotate(8 14.5 11.5)" />
      <rect x="4" y="5" width="11" height="15" rx="1.8" transform="rotate(-6 9.5 12.5)" />
      <path d="M8 10.5l1.5 2.5 1.5-2.5" />
    </Glyph>
  );
}
