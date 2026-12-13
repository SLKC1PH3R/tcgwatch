'use client';

import { ChevronDown, LogOut } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PaletteToggle } from '@/components/palette-toggle';
import { ACCOUNT_LINKS } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { logoutAction } from '@/app/(auth)/actions';

/** Menu du compte (ordinateur) : profil, compte, aide et déconnexion, derrière l'avatar. */
export function AccountMenu({ name, className }: { name: string; className?: string }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [seenPath, setSeenPath] = useState(path);
  const ref = useRef<HTMLDivElement>(null);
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
  const initial = name.trim().charAt(0).toUpperCase() || '?';
  const here = path.startsWith('/profil') || path.startsWith('/compte');
  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Mon compte (${name})`}
        title={name}
        onClick={() => setOpen(!open)}
        className={cn(
          'flex h-9 items-center gap-1 rounded-full pr-1.5 pl-0.5 transition-colors hover:bg-accent',
          (open || here) && 'bg-accent',
        )}
      >
        <span
          aria-hidden
          className="grid size-8 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground"
        >
          {initial}
        </span>
        <ChevronDown aria-hidden className="size-3.5 text-muted-foreground" />
      </button>
      {open && (
        <div className="absolute top-full right-0 z-40 mt-2 w-60 rounded-2xl border bg-popover p-1.5 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.7)]">
          <p className="truncate px-2.5 pt-1.5 pb-2 text-xs text-muted-foreground">{name}</p>
          <ul className="flex flex-col">
            {ACCOUNT_LINKS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  aria-current={path.startsWith(l.href) ? 'page' : undefined}
                  className="flex h-10 items-center gap-3 rounded-xl px-2.5 text-sm font-medium hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                >
                  <l.icon aria-hidden className="size-4 text-muted-foreground" />
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          <PaletteToggle className="mt-1 border-t" />
          <form action={logoutAction} className="mt-1 border-t pt-1">
            <button
              type="submit"
              className="flex h-10 w-full items-center gap-3 rounded-xl px-2.5 text-sm font-medium hover:bg-accent"
            >
              <LogOut aria-hidden className="size-4 text-muted-foreground" />
              Se déconnecter
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
