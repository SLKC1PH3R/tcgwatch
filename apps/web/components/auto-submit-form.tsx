'use client';

import { useRef, type ComponentProps } from 'react';

/**
 * Formulaire de filtres envoyé dès qu'un choix change (cases, listes) ; les champs de texte
 * attendent une courte pause dans la frappe. Sans JavaScript, le bouton « Filtrer » reste.
 */
export function AutoSubmitForm({ children, ...props }: ComponentProps<'form'>) {
  const ref = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  return (
    <form
      ref={ref}
      {...props}
      onChange={(e) => {
        const target = e.target as unknown as HTMLInputElement;
        // Champ de recherche interne à une liste (data-local) : il filtre sans envoyer.
        if (target.dataset.local !== undefined) return;
        clearTimeout(timer.current);
        const wait = target.type === 'search' || target.type === 'text' ? 450 : 0;
        timer.current = setTimeout(() => ref.current?.requestSubmit(), wait);
      }}
    >
      {children}
    </form>
  );
}

/** Liste de cases à cocher avec son propre champ de recherche (extensions). */
export function FilterList({
  name,
  items,
  checked,
  placeholder,
}: {
  name: string;
  items: { value: string; label: string; count?: number }[];
  checked: string[];
  placeholder: string;
}) {
  return (
    <div className="space-y-2">
      <input
        type="search"
        data-local
        placeholder={placeholder}
        aria-label={placeholder}
        onInput={(e) => {
          const q = e.currentTarget.value.trim().toLowerCase();
          const list = e.currentTarget.nextElementSibling;
          list?.querySelectorAll<HTMLElement>('[data-label]').forEach((li) => {
            li.hidden = q !== '' && !li.dataset.label!.includes(q);
          });
        }}
        className="h-9 w-full rounded-lg border bg-background px-3 text-sm"
      />
      <ul className="max-h-72 space-y-0.5 overflow-y-auto pr-1">
        {items.map((it) => (
          <li key={it.value} data-label={it.label.toLowerCase()}>
            <label className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-1.5 text-sm hover:bg-accent/50">
              <input
                type="checkbox"
                name={name}
                value={it.value}
                defaultChecked={checked.includes(it.value)}
                className="size-4 shrink-0 accent-primary"
              />
              <span className="min-w-0 flex-1 truncate">{it.label}</span>
              {it.count !== undefined && (
                <span className="text-xs text-muted-foreground tabular-nums">({it.count})</span>
              )}
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
