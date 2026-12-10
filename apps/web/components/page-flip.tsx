'use client';

import { usePathname } from 'next/navigation';
import { useLayoutEffect, useRef } from 'react';

/** Durée de l'animation (avec une marge), en millisecondes. */
const FLIP_MS = 700;

/**
 * Changement de page : la nouvelle page apparaît en fondu en profondeur (styles dans
 * globals.css, [data-flip]). Rien au premier affichage.
 */
export function PageFlip({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const ref = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  // Avant l'affichage : sinon la nouvelle page apparaît une image avant de se retourner.
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const el = ref.current;
    if (!el) return;
    el.dataset.flip = '';
    const timer = setTimeout(() => delete el.dataset.flip, FLIP_MS);
    return () => {
      clearTimeout(timer);
      delete el.dataset.flip;
    };
  }, [path]);
  return (
    <div ref={ref} className="contents">
      {children}
    </div>
  );
}
