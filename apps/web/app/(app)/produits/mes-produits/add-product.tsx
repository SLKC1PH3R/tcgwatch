'use client';

import { Package, Plus, X } from 'lucide-react';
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
import { saveMyProductAction } from './actions';

export type MyProductOption = ProductOption & { msrp: number | null; marketQuery: string | null };

/**
 * « Ajouter un produit » : la fenêtre des extensions et de leurs produits, puis, sur le produit
 * choisi, une seconde fenêtre par-dessus avec le bon prix et le nom de recherche.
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
        aria-label={product ? `Bon prix pour ${product.name}` : 'Bon prix'}
        onClose={() => setProduct(null)}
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
              <div className="space-y-1.5">
                <Label htmlFor="mp-target">Bon prix (€)</Label>
                <Input
                  id="mp-target"
                  name="targetPrice"
                  inputMode="decimal"
                  required
                  autoFocus
                  placeholder={product.msrp !== null ? String(Math.round(product.msrp * 2)) : '130'}
                />
                <p className="text-xs text-muted-foreground">
                  Vous êtes alerté dès qu’une boutique, Cardmarket ou une annonce eBay passe
                  dessous.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mp-query">Nom de recherche (facultatif)</Label>
                <Input
                  id="mp-query"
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
                  Mots-clés des recherches d’annonces (eBay, Leboncoin, Vinted).
                </p>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => form.current?.close()}>
                  Annuler
                </Button>
                <Button type="submit">Ajouter à mes produits suivis</Button>
              </div>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
