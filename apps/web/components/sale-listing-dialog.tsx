'use client';

import { Megaphone, X } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  buildSaleListing,
  CARD_CONDITIONS,
  type CardCondition,
  formatPrice,
  SALE_PLATFORMS,
  type SaleItem,
  type SalePlatform,
} from '@tcgwatch/shared';
import { CopyButton } from '@/components/copy-button';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

/** Prix de référence proposé (eBay FR, Cardmarket, cote de l'occasion…). */
export interface SaleReference {
  label: string;
  value: number;
}

/**
 * « Préparer une annonce » : titre, description et prix conseillés pour Vinted, Leboncoin ou
 * eBay, à copier tels quels.
 */
export function SaleListingDialog({
  item,
  references,
  variants,
}: {
  item: Omit<SaleItem, 'reference' | 'condition' | 'variant'>;
  references: SaleReference[];
  /** Carte : variantes possibles (« Reverse »…), la première par défaut. */
  variants?: { key: string; label: string | null }[];
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [platform, setPlatform] = useState<SalePlatform>('vinted');
  const [condition, setCondition] = useState<CardCondition>('nm');
  const [source, setSource] = useState(0);
  const [variant, setVariant] = useState(0);
  const listing = buildSaleListing(
    {
      ...item,
      condition,
      variant: variants?.[variant]?.label ?? null,
      reference: references[source]?.value ?? null,
    },
    platform,
  );
  const [edited, setEdited] = useState<string | null>(null);
  const description = edited ?? listing.description;
  const isCard = item.kind === 'card';

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => ref.current?.showModal()}>
        <Megaphone /> Préparer une annonce
      </Button>
      <dialog
        ref={ref}
        aria-labelledby="annonce-titre"
        onClick={(e) => {
          if (e.target === e.currentTarget) ref.current?.close();
        }}
        className="m-auto w-[min(40rem,calc(100vw-2rem))] rounded-2xl border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
      >
        <div className="max-h-[calc(100dvh-4rem)] space-y-4 overflow-y-auto p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 id="annonce-titre" className="font-display text-xl font-bold">
                Préparer une annonce
              </h2>
              <p className="text-sm text-muted-foreground">
                Titre, description et prix à copier. Ajoutez vos propres photos : recto, verso et
                les coins pour une carte.
              </p>
            </div>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              onClick={() => ref.current?.close()}
              aria-label="Fermer"
              className="-mt-1 -mr-2 size-8 shrink-0"
            >
              <X />
            </Button>
          </div>

          <div className="flex gap-1.5" role="tablist" aria-label="Plateforme">
            {SALE_PLATFORMS.map((p) => (
              <button
                key={p.key}
                type="button"
                role="tab"
                aria-selected={platform === p.key}
                onClick={() => {
                  setPlatform(p.key);
                  setEdited(null);
                }}
                className={cn(
                  'rounded-full border px-3 py-1 text-sm font-medium transition-colors hover:bg-accent',
                  platform === p.key && 'border-ink bg-ink text-ink-foreground hover:bg-ink',
                )}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {isCard && (
              <div className="space-y-1.5">
                <Label htmlFor="annonce-etat">État</Label>
                <NativeSelect
                  id="annonce-etat"
                  value={condition}
                  onChange={(e) => {
                    setCondition(e.target.value as CardCondition);
                    setEdited(null);
                  }}
                >
                  {Object.entries(CARD_CONDITIONS).map(([k, c]) => (
                    <option key={k} value={k}>
                      {c.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            )}
            {variants && variants.length > 1 && (
              <div className="space-y-1.5">
                <Label htmlFor="annonce-variante">Version</Label>
                <NativeSelect
                  id="annonce-variante"
                  value={variant}
                  onChange={(e) => {
                    setVariant(Number(e.target.value));
                    setEdited(null);
                  }}
                >
                  {variants.map((v, i) => (
                    <option key={v.key} value={i}>
                      {v.label ?? 'Classique'}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            )}
            {references.length > 1 && (
              <div className="space-y-1.5">
                <Label htmlFor="annonce-ref">Prix de référence</Label>
                <NativeSelect
                  id="annonce-ref"
                  value={source}
                  onChange={(e) => setSource(Number(e.target.value))}
                >
                  {references.map((r, i) => (
                    <option key={r.label} value={i}>
                      {r.label} · {formatPrice(r.value)}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            )}
          </div>

          {listing.prices ? (
            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                { label: 'Vente rapide', value: listing.prices.fast, hint: '−10 %' },
                { label: 'Prix juste', value: listing.prices.fair, hint: 'la cote' },
                { label: 'Sans se presser', value: listing.prices.patient, hint: '+10 %' },
              ].map((p, i) => (
                <div
                  key={p.label}
                  className={cn('rounded-xl border px-2 py-2.5', i === 1 && 'border-primary')}
                >
                  <p className="text-xs text-muted-foreground">{p.label}</p>
                  <p className="font-display text-xl font-bold tabular-nums">
                    {formatPrice(p.value)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{p.hint}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Pas encore de cote pour proposer un prix.
            </p>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label>Titre</Label>
              <CopyButton text={listing.title} label="Copier" />
            </div>
            <p className="rounded-lg border bg-muted/40 px-3 py-2 text-sm">{listing.title}</p>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="annonce-desc">Description</Label>
              <CopyButton text={description} label="Copier" />
            </div>
            <textarea
              id="annonce-desc"
              value={description}
              onChange={(e) => setEdited(e.target.value)}
              rows={8}
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm"
            />
          </div>
        </div>
      </dialog>
    </>
  );
}
