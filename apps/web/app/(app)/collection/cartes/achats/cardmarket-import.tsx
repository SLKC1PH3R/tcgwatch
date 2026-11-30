'use client';

import { FileUp, X } from 'lucide-react';
import { useRef, useState, useTransition } from 'react';
import { type CardmarketRow, formatPrice, parseCardmarketCsv } from '@tcgwatch/shared';
import { FormError, FormSuccess } from '@/components/form-message';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { type CardmarketImportResult, importCardmarketAction } from '../actions';

/**
 * Import des achats Cardmarket depuis un CSV : les cartes sont retrouvées par leur produit
 * Cardmarket ; le prix payé est rattaché aux cartes déjà dans la collection (ou ajoutées).
 */
export function CardmarketImport({ today }: { today: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState<CardmarketRow[] | null>(null);
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<CardmarketImportResult | null>(null);
  const [pending, start] = useTransition();
  const [date, setDate] = useState(today);
  const [addAll, setAddAll] = useState(false);

  const read = async (file: File | undefined) => {
    setResult(null);
    setError(undefined);
    setRows(null);
    if (!file) return;
    const parsed = parseCardmarketCsv(await file.text());
    if (!parsed.ok) {
      setError(
        'Colonne « idProduct » ou « Product ID » introuvable : est-ce bien un CSV Cardmarket ?',
      );
      return;
    }
    if (parsed.rows.length === 0) setError('Aucun article dans ce fichier.');
    else setRows(parsed.rows);
  };

  const total = rows?.reduce((n, r) => n + (r.price ?? 0) * r.quantity, 0) ?? 0;
  const count = rows?.reduce((n, r) => n + r.quantity, 0) ?? 0;

  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => ref.current?.showModal()}>
        <FileUp /> Import Cardmarket
      </Button>
      <dialog
        ref={ref}
        aria-label="Importer des achats Cardmarket"
        onClick={(e) => {
          if (e.target === e.currentTarget) ref.current?.close();
        }}
        className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-2xl border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
      >
        <div className="space-y-4 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold">Importer des achats Cardmarket</h2>
              <p className="text-sm text-muted-foreground">
                Sur Cardmarket, ouvrez une commande reçue et utilisez « Télécharger en CSV », ou
                exportez la liste des articles achetés depuis vos statistiques. Les cartes sont
                retrouvées par leur produit Cardmarket.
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
          <div className="space-y-1.5">
            <Label htmlFor="cm-file">Fichier CSV</Label>
            <Input
              id="cm-file"
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => read(e.target.files?.[0])}
            />
          </div>
          {rows && (
            <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm">
              {count} carte{count > 1 ? 's' : ''} lue{count > 1 ? 's' : ''} pour{' '}
              <b>{formatPrice(total)}</b>
              {rows.some((r) => r.date) ? ', avec leur date d’achat.' : '.'}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cm-date">Date d’achat</Label>
              <Input
                id="cm-date"
                type="date"
                value={date}
                max={today}
                onChange={(e) => setDate(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">Si le fichier n’en donne pas.</p>
            </div>
            <label className="flex items-start gap-2 self-center text-sm">
              <input
                type="checkbox"
                checked={addAll}
                onChange={(e) => setAddAll(e.target.checked)}
                className="mt-1"
              />
              <span>
                Tout ajouter en plus
                <span className="block text-xs text-muted-foreground">
                  Sinon, une carte déjà dans votre collection reçoit simplement son prix.
                </span>
              </span>
            </label>
          </div>
          <FormError message={error ?? result?.error} />
          {result && !result.error && (
            <div className="space-y-1">
              <FormSuccess
                message={`${result.attached} prix rattaché${result.attached > 1 ? 's' : ''} à des cartes de votre collection, ${result.added} carte${result.added > 1 ? 's' : ''} ajoutée${result.added > 1 ? 's' : ''}.`}
              />
              {result.unknown.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  {result.unknown.length} produit{result.unknown.length > 1 ? 's' : ''} introuvable
                  {result.unknown.length > 1 ? 's' : ''} (carte pas encore liée à Cardmarket, ou
                  produit scellé) :{' '}
                  {result.unknown
                    .slice(0, 8)
                    .map((u) => u.name ?? `n° ${u.productId}`)
                    .join(', ')}
                  {result.unknown.length > 8 ? '…' : ''}
                </p>
              )}
            </div>
          )}
          <Button
            type="button"
            disabled={!rows || pending}
            onClick={() =>
              start(async () => {
                setResult(await importCardmarketAction(rows!, { addAll, date }));
                setRows(null);
              })
            }
          >
            {pending ? 'Import…' : 'Importer'}
          </Button>
        </div>
      </dialog>
    </>
  );
}
