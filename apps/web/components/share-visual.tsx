'use client';

import { Download, ImageIcon, Loader2, Share2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

/**
 * « Créer un visuel » : ouvre l'image générée (cote du jour, Top 10, évolution d'un prix) avec
 * « Enregistrer » et, si le téléphone le permet, « Partager » (feuille de partage native).
 */
export function ShareVisual({
  src,
  filename,
  label = 'Créer un visuel',
  iconOnly = false,
}: {
  /** Adresse de l'image (/partage/...). */
  src: string;
  /** Nom du fichier enregistré, sans extension. */
  filename: string;
  label?: string;
  /** Bouton carré avec la seule icône de partage (le libellé devient l'info-bulle). */
  iconOnly?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const open = () => {
    setOpened(true);
    setNote(null);
    dialog.current?.showModal();
  };

  const share = async () => {
    setBusy(true);
    setNote(null);
    try {
      const blob = await (await fetch(src)).blob();
      const file = new File([blob], `${filename}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: filename });
      } else {
        await navigator.clipboard.writeText(new URL(src, location.href).toString());
        setNote('Lien de l’image copié.');
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError')
        setNote('Partage impossible : enregistrez l’image.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {iconOnly ? (
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={open}
          aria-label={label}
          title={label}
          className="size-10 rounded-xl bg-background/40"
        >
          <Share2 />
        </Button>
      ) : (
        <Button type="button" variant="outline" size="sm" onClick={open}>
          <ImageIcon /> {label}
        </Button>
      )}
      <dialog
        ref={dialog}
        aria-label="Visuel à partager"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
        className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-2xl border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/60"
      >
        <div className="space-y-4 p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold">Visuel à partager</h2>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Fermer"
              onClick={() => dialog.current?.close()}
              className="size-8"
            >
              <X />
            </Button>
          </div>
          <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-muted">
            {opened && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={src}
                alt="Aperçu du visuel"
                onLoad={() => setLoaded(true)}
                className="size-full object-contain"
              />
            )}
            {!loaded && (
              <div className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">
                <Loader2 className="size-6 animate-spin" aria-label="Création du visuel" />
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <Button asChild variant="outline" className="flex-1">
              <a href={src} download={`${filename}.png`}>
                <Download /> Enregistrer
              </a>
            </Button>
            <Button type="button" className="flex-1" disabled={busy || !loaded} onClick={share}>
              {busy ? <Loader2 className="animate-spin" /> : <Share2 />} Partager
            </Button>
          </div>
          {note && (
            <p className="text-center text-xs text-muted-foreground" aria-live="polite">
              {note}
            </p>
          )}
        </div>
      </dialog>
    </>
  );
}
