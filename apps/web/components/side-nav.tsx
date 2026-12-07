'use client';

import { ChevronDown, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Fragment, useState } from 'react';
import { BrandLogo } from '@/components/brand-logo';
import { MENU_RAIL_COOKIE } from '@/lib/menu-layout';
import { NAV, isLinkActive } from '@/lib/navigation';
import { cn } from '@/lib/utils';

/** Retient le menu replié ou déplié (cookie lu au rendu serveur). */
function rememberRail(collapsed: boolean) {
  document.cookie = `${MENU_RAIL_COOKIE}=${collapsed ? '1' : '0'}; path=/; max-age=31536000; samesite=lax`;
}

/**
 * Menu en barre latérale (ordinateur) : une section repliable par rubrique ; celle de la page
 * en cours est ouverte, les autres se déplient au clic. Le menu se replie en une colonne
 * d'icônes (le nom apparaît au survol) et se déplie d'un clic ; le choix est retenu.
 */
export function SideNav({
  className,
  footer,
  initialCollapsed = false,
}: {
  className?: string;
  footer?: React.ReactNode;
  initialCollapsed?: boolean;
}) {
  const path = usePathname();
  const [collapsed, setCollapsedState] = useState(initialCollapsed);
  const setCollapsed = (value: boolean) => {
    setCollapsedState(value);
    rememberRail(value);
  };
  const params = useSearchParams();
  const current = NAV.find((e) => e.groups && e.match(path))?.label ?? null;
  const [open, setOpen] = useState<Set<string>>(() => new Set(current ? [current] : []));
  const [seenPath, setSeenPath] = useState(path);
  // Changement de page : la section de la nouvelle page s'ouvre (les autres restent comme
  // la personne les a laissées).
  if (seenPath !== path) {
    setSeenPath(path);
    if (current && !open.has(current)) setOpen(new Set(open).add(current));
  }
  const toggle = (label: string) => {
    const next = new Set(open);
    if (next.has(label)) next.delete(label);
    else next.add(label);
    setOpen(next);
  };

  if (collapsed) {
    return (
      <aside
        className={cn(
          'sticky top-0 z-30 h-dvh w-[72px] shrink-0 flex-col items-center gap-3 border-r border-border/60 bg-card/40 py-5',
          className,
        )}
      >
        <Link
          href="/"
          aria-label="TCGWatch, accueil"
          className="flex size-11 items-center justify-center rounded-xl hover:bg-accent"
        >
          <span
            aria-hidden
            className="size-3 rounded-full bg-[#f5c84b] shadow-[0_0_12px_#f5c84b]"
          />
        </Link>
        <nav aria-label="Navigation principale" className="flex flex-col items-center gap-1">
          {NAV.map((entry, i) => {
            const active = entry.match(path);
            const divider = i > 0 && NAV[i - 1]!.section !== entry.section;
            const cls = cn(
              'group relative flex size-11 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-foreground',
              active && 'bg-accent text-foreground shadow-[inset_3px_0_0_var(--primary)]',
            );
            // Infobulle : le nom de la rubrique au survol ou au focus clavier.
            const tip = (
              <span
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-full z-30 ml-3 -translate-y-1/2 rounded-lg bg-foreground px-2.5 py-1.5 text-[13px] font-semibold whitespace-nowrap text-background opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                {entry.label}
              </span>
            );
            return (
              <Fragment key={entry.label}>
                {divider && <span aria-hidden className="my-1.5 h-px w-8 bg-border" />}
                {entry.href ? (
                  <Link
                    href={entry.href}
                    aria-label={entry.label}
                    aria-current={active ? 'page' : undefined}
                    className={cls}
                  >
                    <entry.icon aria-hidden className="size-5" />
                    {tip}
                  </Link>
                ) : (
                  <button
                    type="button"
                    aria-label={`${entry.label} : déplier le menu`}
                    onClick={() => {
                      // Déplie le menu sur cette rubrique.
                      if (!open.has(entry.label)) setOpen(new Set(open).add(entry.label));
                      setCollapsed(false);
                    }}
                    className={cls}
                  >
                    <entry.icon aria-hidden className="size-5" />
                    {tip}
                  </button>
                )}
              </Fragment>
            );
          })}
        </nav>
        <button
          type="button"
          aria-label="Déplier le menu"
          title="Déplier le menu"
          onClick={() => setCollapsed(false)}
          className="mt-auto flex size-11 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <PanelLeftOpen aria-hidden className="size-5" />
        </button>
      </aside>
    );
  }

  return (
    <aside
      className={cn(
        'sticky top-0 h-dvh w-64 shrink-0 flex-col gap-4 overflow-y-auto border-r border-border/60 bg-card/40 px-3 py-5',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 pl-3">
        <Link href="/" aria-label="TCGWatch, accueil">
          <BrandLogo compact />
        </Link>
        <button
          type="button"
          aria-label="Replier le menu"
          title="Replier le menu"
          onClick={() => setCollapsed(true)}
          className="flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <PanelLeftClose aria-hidden className="size-4.5" />
        </button>
      </div>
      <nav aria-label="Navigation principale" className="flex flex-col gap-1">
        {NAV.map((entry, i) => {
          const active = entry.match(path);
          // Titre de la grande catégorie avant sa première rubrique.
          const heading =
            i === 0 || NAV[i - 1]!.section !== entry.section ? (
              <span
                className={cn(
                  'px-3 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase',
                  i > 0 && 'mt-3',
                )}
              >
                {entry.section}
              </span>
            ) : null;
          if (!entry.groups) {
            return (
              <Fragment key={entry.label}>
                {heading}
                <Link
                  href={entry.href!}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex h-10 items-center gap-3 rounded-xl px-3 text-[14.5px] font-medium text-foreground/80 transition-colors hover:bg-accent hover:text-foreground',
                    active && 'bg-accent font-semibold text-foreground',
                  )}
                >
                  <entry.icon aria-hidden className="size-4.5 text-muted-foreground" />
                  {entry.label}
                </Link>
              </Fragment>
            );
          }
          const isOpen = open.has(entry.label);
          const panelId = `side-${i}`;
          return (
            <div key={entry.label} className="flex flex-col">
              {heading}
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggle(entry.label)}
                className={cn(
                  'flex h-10 items-center gap-3 rounded-xl px-3 text-left text-[14.5px] font-medium text-foreground/80 transition-colors hover:bg-accent hover:text-foreground',
                  active && 'font-semibold text-foreground',
                )}
              >
                <entry.icon
                  aria-hidden
                  className={cn('size-4.5 text-muted-foreground', active && 'text-primary')}
                />
                <span className="flex-1">{entry.label}</span>
                <ChevronDown
                  aria-hidden
                  className={cn(
                    'size-4 text-muted-foreground transition-transform',
                    !isOpen && '-rotate-90',
                  )}
                />
              </button>
              {isOpen && (
                <div id={panelId} className="mt-0.5 mb-2 ml-5 flex flex-col gap-2 border-l pl-2">
                  {entry.groups.map((g, gi) => (
                    <div key={gi} className="flex flex-col">
                      {g.label && entry.groups!.length > 1 && (
                        <span className="px-2.5 pt-1 pb-0.5 text-[11px] font-semibold text-primary">
                          {g.label}
                        </span>
                      )}
                      <ul className="flex flex-col">
                        {g.items.map((link) => {
                          const on = isLinkActive(link, path, params);
                          return (
                            <li key={link.href}>
                              <Link
                                href={link.href}
                                title={link.hint}
                                aria-current={on ? 'page' : undefined}
                                className={cn(
                                  'block truncate rounded-lg px-2.5 py-1.5 text-sm text-foreground/75 transition-colors hover:bg-accent hover:text-foreground',
                                  on &&
                                    'bg-accent font-semibold text-foreground shadow-[inset_3px_0_0_var(--primary)]',
                                )}
                              >
                                {link.label}
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>
      {footer && <div className="mt-auto">{footer}</div>}
    </aside>
  );
}
