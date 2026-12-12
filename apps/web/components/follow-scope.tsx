'use client';

import { BellRing, BellOff, Loader2, X } from 'lucide-react';
import { useRef, useTransition } from 'react';
import { setFollowAllAction } from '@/app/(app)/produits/mes-produits/actions';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Suivre tous les produits du site ou seulement les siens. Arrêter ouvre un message : garder
 * ses produits suivis (retour en stock, bon prix), ou tout arrêter, eux compris.
 */
export function FollowScope({
  followAll,
  mine,
  compact = false,
  className,
}: {
  followAll: boolean;
  /** Produits ajoutés par l'utilisateur (alerte de stock ou bon prix). */
  mine: number;
  /** Version courte (en-tête de page) : le bouton seul, l'état dans son infobulle. */
  compact?: boolean;
  className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, start] = useTransition();
  const run = (all: boolean, keep: boolean) =>
    start(async () => {
      await setFollowAllAction(all, keep);
      dialog.current?.close();
    });
  const products = `${mine} produit${mine > 1 ? 's' : ''}`;
  const status = followAll
    ? 'Vous suivez tous les produits du site : retours en stock, précommandes, plus bas et variations de marché.'
    : mine > 0
      ? `Vous ne suivez que vos ${products}.`
      : 'Vous ne suivez aucun produit pour le moment.';

  const button = followAll ? (
    <Button
      type="button"
      variant="outline"
      size={compact ? 'sm' : 'default'}
      title={compact ? status : undefined}
      disabled={pending}
      onClick={() => dialog.current?.showModal()}
    >
      <BellOff /> Ne plus rien suivre
    </Button>
  ) : (
    <Button
      type="button"
      variant={compact ? 'outline' : 'secondary'}
      size={compact ? 'sm' : 'default'}
      title={compact ? status : undefined}
      disabled={pending}
      onClick={() => run(true, true)}
    >
      {pending ? <Loader2 className="animate-spin" /> : <BellRing />} Suivre tous les produits
    </Button>
  );

  return (
    <>
      {compact ? (
        <div className={className}>{button}</div>
      ) : (
        <div
          className={cn(
            'flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-card px-4 py-3',
            className,
          )}
        >
          <p className="flex min-w-0 flex-1 items-center gap-2.5 text-sm">
            {followAll ? (
              <BellRing aria-hidden className="size-5 shrink-0 text-primary" />
            ) : (
              <BellOff aria-hidden className="size-5 shrink-0 text-muted-foreground" />
            )}
            <span>{status}</span>
          </p>
          {button}
        </div>
      )}

      <dialog
        ref={dialog}
        aria-labelledby="follow-scope-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
        className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-2xl border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/50"
      >
        <div className="space-y-4 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <h2 id="follow-scope-title" className="font-display text-lg font-bold">
              Ne plus suivre tous les produits ?
            </h2>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Fermer"
              onClick={() => dialog.current?.close()}
              className="-mt-1 -mr-2 size-8 shrink-0"
            >
              <X />
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            Vous ne recevrez plus les alertes des produits que vous n’avez pas ajoutés vous-même.
            {mine > 0 && ` Que faire de vos ${products} suivis ?`}
          </p>
          <div className="flex flex-col gap-2">
            {mine > 0 ? (
              <>
                <Button type="button" disabled={pending} onClick={() => run(false, true)}>
                  Garder mes {products} suivis
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  onClick={() => run(false, false)}
                  className="border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  Tout arrêter, mes {products} compris
                </Button>
              </>
            ) : (
              <Button type="button" disabled={pending} onClick={() => run(false, true)}>
                Ne plus rien suivre
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => dialog.current?.close()}
            >
              Annuler
            </Button>
          </div>
          {mine > 0 && (
            <p className="text-xs text-muted-foreground">
              « Tout arrêter » retire aussi vos bons prix. Vous pourrez rajouter des produits à tout
              moment.
            </p>
          )}
        </div>
      </dialog>
    </>
  );
}
