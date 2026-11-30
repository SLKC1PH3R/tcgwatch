'use client';

import { Plus, X } from 'lucide-react';
import { useActionState, useRef, useState } from 'react';
import { FormError } from '@/components/form-message';
import { ProductPicker } from '@/components/product-picker';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { ProductOption } from '@/lib/data/products';
import { addOrderAction, type OrderState } from './actions';

/** « Nouvelle commande » : produit, prix, boutique, date de commande et livraison attendue. */
export function OrderDialog({ products, today }: { products: ProductOption[]; today: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [round, setRound] = useState(0);
  const [state, action, pending] = useActionState<OrderState, FormData>(async (prev, fd) => {
    const res = await addOrderAction(prev, fd);
    if (res.success) {
      formRef.current?.reset();
      setRound((n) => n + 1);
      ref.current?.close();
    }
    return res;
  }, {});

  return (
    <>
      <Button type="button" onClick={() => ref.current?.showModal()}>
        <Plus /> Nouvelle commande
      </Button>
      <dialog
        ref={ref}
        aria-labelledby="commande-titre"
        onClick={(e) => {
          if (e.target === e.currentTarget) ref.current?.close();
        }}
        className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-2xl border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
      >
        <div className="max-h-[calc(100dvh-4rem)] overflow-y-auto p-5 sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 id="commande-titre" className="font-display text-xl font-bold">
                Nouvelle commande
              </h2>
              <p className="text-sm text-muted-foreground">
                Une commande ou une précommande pas encore reçue. À la réception, elle passe dans «
                Mon scellé » en un clic.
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
          <form ref={formRef} action={action} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="o-product">Produit</Label>
              <ProductPicker key={round} id="o-product" products={products} />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="preorder" />
              Précommande (produit pas encore sorti)
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="o-qty">Quantité</Label>
                <Input id="o-qty" name="quantity" type="number" min={1} defaultValue={1} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="o-price">Prix unitaire (€)</Label>
                <Input
                  id="o-price"
                  name="unitPrice"
                  inputMode="decimal"
                  required
                  placeholder="59,90"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="o-store">Boutique</Label>
                <Input id="o-store" name="store" placeholder="Play-In, Fnac…" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="o-shipping">Frais de port (€)</Label>
                <Input id="o-shipping" name="shipping" inputMode="decimal" placeholder="0" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="o-ordered">Commandée le</Label>
                <Input
                  id="o-ordered"
                  name="orderedAt"
                  type="date"
                  defaultValue={today}
                  max={today}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="o-expected">Livraison attendue</Label>
                <Input id="o-expected" name="expectedAt" type="date" min={today} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="o-notes">Notes</Label>
              <Textarea id="o-notes" name="notes" rows={2} placeholder="N° de commande…" />
            </div>
            <FormError message={state.error} />
            <Button type="submit" disabled={pending}>
              {pending ? 'Ajout…' : 'Ajouter la commande'}
            </Button>
          </form>
        </div>
      </dialog>
    </>
  );
}
