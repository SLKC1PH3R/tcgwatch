'use client';

import { IntentLink } from '@/components/intent-link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Fragment } from 'react';
import { NAV } from '@/lib/navigation';
import { cn } from '@/lib/utils';

/**
 * Menu principal (ordinateur, en haut) : les six espaces, chacun avec son icône de couleur.
 * Pas de sous-menu : les sous-pages sont les onglets en haut de la page de l'espace.
 */
export function MainNav() {
  const path = usePathname();
  const params = useSearchParams();
  return (
    <nav aria-label="Navigation principale" className="flex w-fit max-w-full flex-wrap gap-0.5">
      {NAV.map((entry, index) => {
        const active = entry.match(path, params);
        return (
          <Fragment key={entry.label}>
            {/* Trait fin entre les trois grandes catégories (Mon espace, Pokédex, Stocks). */}
            {index > 0 && NAV[index - 1]!.section !== entry.section && (
              <span
                aria-hidden
                title={entry.section}
                className="mx-2 h-6 w-px self-center bg-border"
              />
            )}
            <IntentLink
              href={entry.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex h-10 shrink-0 items-center gap-2 rounded-xl px-3 text-[14.5px] font-medium text-foreground/75 transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                entry.tone,
                active && 'bg-accent font-semibold text-foreground',
              )}
            >
              <entry.icon className="size-5 text-(--space)" />
              {entry.label}
            </IntentLink>
          </Fragment>
        );
      })}
    </nav>
  );
}
