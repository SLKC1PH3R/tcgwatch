'use client';

import { Bell, Package, Plus, Tag, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  formatPrice,
  marketSearchQuery,
  PRODUCT_TYPE_LABELS,
  type ProductTypeKey,
} from '@tcgwatch/shared';
import { ProductPicker } from '@/components/product-picker';
import { SafeImg } from '@/components/safe-img';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { ProductOption } from '@/lib/data/products';
import { cn } from '@/lib/utils';
import { saveMyProductAction } from './actions';

export type MyProductOption = ProductOption & { msrp: number | null; marketQuery: string | null };

/**
 * « Ajouter un produit » : la fenêtre des extensions et de leurs produits, puis, sur le produit
 * choisi, une seconde fenêtre par-dessus : simple alerte de retour en stock, ou bon prix.
 */
export function AddMyProduct({
  products,
  preselected,
}: {
  products: MyProductOption[];
  /** Venu d'une fiche (« Ajouter aux suivis ») : formulaire ouvert sur ce produit. */
  preselected?: string;
}) {
  const [product, setProduct] = useState<MyProductOption | null>(
    () => products.find((p) => p.id === preselected) ?? null,
  );
  const form = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<'stock' | 'prix'>('stock');

  useEffect(() => {
    if (product && !form.current?.open) form.current?.showModal();
  }, [product]);

  return (
    <>
      <ProductPicker
        products={products}
        trigger={
          <>
            <Plus /> Ajouter un produit
          </>
        }
        onSelect={(p) => setProduct(products.find((o) => o.id === p.id) ?? null)}
      />
      <dialog
        ref={form}
        aria-label={product ? `Suivre ${product.name}` : 'Suivre un produit'}
        onClose={() => {
          setProduct(null);
          setMode('stock');
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) form.current?.close();
        }}
        className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-2xl border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/50"
      >
        {product && (
          <form action={saveMyProductAction} className="flex gap-5 p-5 sm:p-6">
            <input type="hidden" name="productId" value={product.id} />
            <div className="hidden w-36 shrink-0 sm:block">
              <SafeImg
                src={product.image}
                alt=""
                fallback={
                  <span className="grid aspect-square w-full place-items-center rounded-xl border border-dashed text-muted-foreground">
                    <Package aria-hidden className="size-8" />
                  </span>
                }
                className="aspect-square w-full rounded-xl bg-muted object-contain p-2"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <h2 className="font-display text-lg leading-tight font-bold">{product.name}</h2>
                  <p className="text-sm text-muted-foreground">
                    {[
                      PRODUCT_TYPE_LABELS[product.type as ProductTypeKey],
                      product.extension?.name,
                      product.msrp !== null ? `prix public ${formatPrice(product.msrp)}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Fermer"
                  onClick={() => form.current?.close()}
                  className="-mt-1 -mr-2 size-8 shrink-0"
                >
                  <X />
                </Button>
              </div>
              <fieldset className="space-y-2">
                <legend className="mb-2 text-sm font-semibold">
                  Comment voulez-vous être alerté ?
                </legend>
                <input type="hidden" name="mode" value={mode} />
                {(
                  [
                    {
                      key: 'stock',
                      icon: Bell,
                      title: 'Retour en stock',
                      text: 'Dès qu’une boutique le remet en vente ou ouvre les précommandes.',
                    },
                    {
                      key: 'prix',
                      icon: Tag,
                      title: 'Sous un bon prix',
                      text: 'Retour en stock aussi, plus une alerte quand une boutique, Cardmarket ou une annonce eBay passe sous votre prix.',
                    },
                  ] as const
                ).map((o) => (
                  <label
                    key={o.key}
                    className={cn(
                      'flex cursor-pointer gap-3 rounded-xl border p-3 transition-colors hover:bg-accent/50 has-focus-visible:ring-2 has-focus-visible:ring-ring',
                      mode === o.key && 'border-primary bg-primary/10',
                    )}
                  >
                    <input
                      type="radio"
                      name="mode-choice"
                      value={o.key}
                      checked={mode === o.key}
                      onChange={() => setMode(o.key)}
                      className="sr-only"
                    />
                    <o.icon
                      aria-hidden
                      className={cn(
                        'mt-0.5 size-5 shrink-0',
                        mode === o.key ? 'text-primary' : 'text-muted-foreground',
                      )}
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">{o.title}</span>
                      <span className="block text-xs text-muted-foreground">{o.text}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
              {mode === 'prix' && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="mp-target">Votre bon prix (€)</Label>
                    <Input
                      id="mp-target"
                      name="targetPrice"
                      inputMode="decimal"
                      required
                      autoFocus
                      placeholder={
                        product.msrp !== null ? String(Math.round(product.msrp * 2)) : '130'
                      }
                    />
                    {product.msrp !== null && (
                      <p className="text-xs text-muted-foreground">
                        Prix public {formatPrice(product.msrp)} : un bon achat se situe souvent
                        entre {formatPrice(product.msrp * 1.5)} et {formatPrice(product.msrp * 2.4)}{' '}
                        une fois l’extension épuisée.
                      </p>
                    )}
                  </div>
                  <details className="text-sm">
                    <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                      Mots-clés des annonces (facultatif)
                    </summary>
                    <div className="mt-2 space-y-1.5">
                      <Input
                        aria-label="Mots-clés des annonces"
                        name="marketQuery"
                        defaultValue={marketSearchQuery({
                          name: product.name,
                          type: product.type,
                          marketQuery: product.marketQuery,
                          extension: product.extension
                            ? { nameFr: product.extension.name, setCode: product.extension.setCode }
                            : null,
                        })}
                      />
                      <p className="text-xs text-muted-foreground">
                        Recherches d’annonces eBay, Leboncoin et Vinted.
                      </p>
                    </div>
                  </details>
                </>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => form.current?.close()}>
                  Annuler
                </Button>
                <Button type="submit">
                  {mode === 'stock' ? 'M’alerter du retour en stock' : 'Suivre à ce prix'}
                </Button>
              </div>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
