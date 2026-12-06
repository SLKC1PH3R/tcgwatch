'use client';

import { PanelLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useOptimistic, useTransition } from 'react';
import { setMenuLayoutAction } from '@/app/menu-layout-action';
import type { MenuLayout } from '@/lib/menu-layout';
import { cn } from '@/lib/utils';

/**
 * Interrupteur « Menu latéral » : menu en barre latérale (activé) ou en haut de page
 * (désactivé), retenu dans un cookie pour tout le site.
 */
export function MenuLayoutSwitch({
  current,
  className,
  showLabel = false,
}: {
  current: MenuLayout;
  className?: string;
  showLabel?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [layout, setLayout] = useOptimistic(current);
  const on = layout === 'side';
  const toggle = () =>
    start(async () => {
      const next: MenuLayout = on ? 'top' : 'side';
      setLayout(next);
      await setMenuLayoutAction(next);
      router.refresh();
    });
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Menu latéral"
      title={on ? 'Menu latéral activé : revenir au menu en haut' : 'Passer au menu latéral'}
      onClick={toggle}
      className={cn(
        'flex h-9 shrink-0 items-center gap-2 rounded-full px-2 text-sm font-medium text-foreground/80 transition-colors hover:bg-accent hover:text-foreground',
        pending && 'opacity-70',
        className,
      )}
    >
      <PanelLeft aria-hidden className="size-4.5" />
      {showLabel && <span>Menu latéral</span>}
      <span
        aria-hidden
        className={cn(
          'relative h-5 w-9 rounded-full border transition-colors',
          on ? 'border-primary bg-primary' : 'border-border bg-muted',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 size-3.5 rounded-full transition-all',
            on ? 'left-[1.15rem] bg-primary-foreground' : 'left-0.5 bg-foreground/70',
          )}
        />
      </span>
    </button>
  );
}
