'use client';

import Link, { useLinkStatus } from 'next/link';
import { useState, type ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/**
 * Lien du menu et des onglets : la page est préchargée entière dès que le pointeur la survole
 * (ou au toucher, ou au clavier), ce qui rend le clic presque instantané sans précharger toutes
 * les pages visibles. Pendant le chargement, un trait animé montre que le clic a été pris.
 */
export function IntentLink({ children, ...props }: ComponentProps<typeof Link>) {
  const [intent, setIntent] = useState(false);
  const warm = () => setIntent(true);
  return (
    <Link
      {...props}
      prefetch={intent ? true : false}
      onPointerEnter={warm}
      onTouchStart={warm}
      onFocus={warm}
    >
      {children}
      <Pending />
    </Link>
  );
}

function Pending() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      className={cn(
        'pointer-events-none absolute inset-x-2 bottom-0.5 h-0.5 origin-left scale-x-0 rounded-full bg-(--space,var(--primary)) opacity-0',
        pending && 'animate-[link-pending_0.9s_ease-in-out_infinite] opacity-100',
      )}
    />
  );
}
