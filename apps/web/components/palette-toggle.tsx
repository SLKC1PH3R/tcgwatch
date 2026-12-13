'use client';

import { useState } from 'react';
import type { Palette } from '@/lib/theme';
import { cn } from '@/lib/utils';

const PALETTES: { key: Palette; label: string; swatch: string }[] = [
  { key: 'violet', label: 'Violet', swatch: 'linear-gradient(135deg, #c4b5fd, #6d4ee8)' },
  { key: 'or', label: 'Or', swatch: 'linear-gradient(135deg, #f7cf4f, #a77a08)' },
];

/** Couleur du site : violet (d'origine) ou or. Cookie d'un an, appliqué sans recharger. */
export function PaletteToggle({ className }: { className?: string }) {
  const [palette, setPalette] = useState<Palette>(() =>
    typeof document !== 'undefined' && document.documentElement.dataset.palette === 'or'
      ? 'or'
      : 'violet',
  );
  return (
    <fieldset className={cn('px-2.5 py-2', className)}>
      <legend className="mb-1.5 text-xs text-muted-foreground">Couleur du site</legend>
      <div className="flex gap-2">
        {PALETTES.map((p) => (
          <button
            key={p.key}
            type="button"
            aria-pressed={palette === p.key}
            onClick={() => {
              document.documentElement.dataset.palette = p.key;
              document.cookie = `palette=${p.key}; path=/; max-age=31536000; samesite=lax`;
              setPalette(p.key);
            }}
            className={cn(
              'flex flex-1 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-sm font-medium hover:bg-accent',
              palette === p.key && 'border-primary bg-accent',
            )}
          >
            <span aria-hidden className="size-4 rounded-full" style={{ background: p.swatch }} />
            {p.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
