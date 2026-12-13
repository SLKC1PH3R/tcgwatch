import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import '@fontsource-variable/inter';
import '@fontsource-variable/inter-tight';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/playfair-display';
import '@fontsource-variable/playfair-display/wght-italic.css';
import './globals.css';
import { ServiceWorkerRegister } from '@/components/sw-register';
import { parsePalette, parseTheme } from '@/lib/theme';

const DESCRIPTION =
  'Le tout-en-1 de l’univers Pokémon : retours en stock, prix des boutiques, alertes Telegram et collection de cartes.';

/**
 * Métadonnées communes. L'adresse publique (APP_URL) sert de base aux images d'aperçu : sans
 * elle, les liens partagés pointeraient vers localhost et les messageries prendraient une
 * image au hasard dans la page.
 */
export function generateMetadata(): Metadata {
  const base = process.env.APP_URL?.replace(/\/$/, '');
  return {
    metadataBase: base ? new URL(base) : undefined,
    title: { default: 'TCGWatch', template: '%s · TCGWatch' },
    description: DESCRIPTION,
    applicationName: 'TCGWatch',
    openGraph: {
      type: 'website',
      locale: 'fr_FR',
      siteName: 'TCGWatch',
      title: 'TCGWatch',
      description: DESCRIPTION,
    },
    twitter: { card: 'summary_large_image' },
    robots: { index: false, follow: false },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#050508' },
    { media: '(prefers-color-scheme: light)', color: '#f5f6fb' },
  ],
};

// Toutes les pages lisent la base et la session : aucun rendu statique au build.
export const dynamic = 'force-dynamic';

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Thème choisi dans l'en-tête (cookie) : posé côté serveur, sans flash au chargement.
  const jar = await cookies();
  const theme = parseTheme(jar.get('theme')?.value);
  // Couleur du site (menu du compte) : violet d'origine ou or.
  const palette = parsePalette(jar.get('palette')?.value);
  return (
    <html lang="fr" data-theme={theme} data-palette={palette}>
      <body>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
