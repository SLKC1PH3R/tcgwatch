'use client';

import { ChevronDown, Plus } from 'lucide-react';
import Link from 'next/link';
import { IntentLink } from '@/components/intent-link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Fragment, useEffect, useRef, useState } from 'react';
import { NAV, isLinkActive, type NavGroup } from '@/lib/navigation';
import { cn } from '@/lib/utils';

/**
 * Onglets de l'espace courant, en haut de la page (comme les intercalaires d'un classeur) :
 * ils remplacent les sous-menus. Les actions (ajouter des cartes…) sont dans un bouton à droite.
 */
export function SpaceTabs() {
  const path = usePathname();
  const params = useSearchParams();
  const entry = NAV.find((e) => e.match(path, params));
  if (!entry) return null;
  const tabs = entry.groups.filter((g) => !g.action);
  const actions = entry.groups.filter((g) => g.action);
  // Un seul onglet et aucune action (Bot Telegram) : pas de barre d'onglets.
  if (actions.length === 0 && tabs.flatMap((g) => g.items).length < 2) return null;
  const Icon = entry.icon;
  return (
    <div
      className={cn(
        'mb-5 flex items-end gap-3 border-b border-border/70 print:hidden fit:mb-3',
        entry.tone,
      )}
    >
      <nav aria-label={`${entry.label} : onglets`} className="min-w-0 flex-1">
        <ul className="flex [scrollbar-width:none] items-end gap-1 overflow-x-auto">
          <li aria-hidden className="mr-2 hidden items-center gap-2 pb-2.5 sm:flex">
            <Icon className="size-5 text-(--space)" />
            <span className="font-display text-sm font-bold tracking-wide whitespace-nowrap">
              {entry.label}
            </span>
          </li>
          {tabs.map((g, gi) => (
            <Fragment key={gi}>
              {gi > 0 && (
                <li aria-hidden className="mx-1.5 mb-2.5 h-5 w-px shrink-0 self-end bg-border" />
              )}
              {g.items.map((link) => {
                const on = isLinkActive(link, path, params);
                return (
                  <li key={link.href} className="shrink-0">
                    <IntentLink
                      href={link.href}
                      title={link.hint}
                      aria-current={on ? 'page' : undefined}
                      className={cn(
                        'relative flex h-11 items-center rounded-t-lg px-3.5 text-sm font-medium whitespace-nowrap text-foreground/70 transition-colors hover:bg-accent/60 hover:text-foreground',
                        on &&
                          'bg-accent/40 font-semibold text-foreground shadow-[inset_0_-3px_0_var(--space)]',
                      )}
                    >
                      {link.label}
                    </IntentLink>
                  </li>
                );
              })}
            </Fragment>
          ))}
        </ul>
      </nav>
      {actions.map((g) => (
        <ActionMenu key={g.label} group={g} path={path} params={params} />
      ))}
    </div>
  );
}

function ActionMenu({
  group,
  path,
  params,
}: {
  group: NavGroup;
  path: string;
  params: URLSearchParams;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const [seenPath, setSeenPath] = useState(path);
  if (seenPath !== path) {
    setSeenPath(path);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  const current = group.items.some((l) => isLinkActive(l, path, params));
  return (
    <div ref={ref} className="relative mb-1.5 shrink-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cn(
          'flex h-9 items-center gap-1.5 rounded-full bg-(--space) px-3.5 text-sm font-semibold text-background transition-opacity hover:opacity-90',
          current && 'ring-2 ring-(--space) ring-offset-2 ring-offset-background',
        )}
      >
        <Plus aria-hidden className="size-4" />
        {group.label}
        <ChevronDown
          aria-hidden
          className={cn('size-3.5 transition-transform', open && 'rotate-180')}
        />
      </button>
      {open && (
        <ul className="absolute top-full right-0 z-40 mt-2 w-72 rounded-2xl border bg-popover p-1.5 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.7)]">
          {group.items.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className="flex items-start gap-3 rounded-xl px-2.5 py-2 hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
              >
                {link.icon && (
                  <link.icon aria-hidden className="mt-0.5 size-4 shrink-0 text-(--space)" />
                )}
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{link.label}</span>
                  {link.hint && (
                    <span className="block text-xs leading-snug text-muted-foreground">
                      {link.hint}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
