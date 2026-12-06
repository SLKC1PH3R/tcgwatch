'use client';

import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Fragment, useState } from 'react';
import { BrandLogo } from '@/components/brand-logo';
import { NAV, isLinkActive } from '@/lib/navigation';
import { cn } from '@/lib/utils';

/**
 * Menu en barre latérale (ordinateur) : une section repliable par rubrique ; celle de la page
 * en cours est ouverte, les autres se déplient au clic.
 */
export function SideNav({ className, footer }: { className?: string; footer?: React.ReactNode }) {
  const path = usePathname();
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

  return (
    <aside
      className={cn(
        'sticky top-0 h-dvh w-64 shrink-0 flex-col gap-4 overflow-y-auto border-r border-border/60 bg-card/40 px-3 py-5',
        className,
      )}
    >
      <Link href="/" aria-label="TCGWatch, accueil" className="px-3">
        <BrandLogo compact />
      </Link>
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
