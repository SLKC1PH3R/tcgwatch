'use client';

import { ArrowLeft, BookOpen, ImageOff, Layers, Plus, Search, X } from 'lucide-react';
import { useActionState, useEffect, useMemo, useRef, useState } from 'react';
import {
  collectionVariants,
  fold,
  formatPrice,
  queryWords,
  toCollectionVariant,
  variantLabel,
} from '@tcgwatch/shared';
import { FormError, FormSuccess } from '@/components/form-message';
import { SafeImg } from '@/components/safe-img';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { CollectionCard } from '@/lib/data/card-collection';
import { cn } from '@/lib/utils';
import { addCardPurchaseAction, type CardPurchaseState } from '../actions';

export interface PickerRelease {
  code: string;
  name: string;
  logo: string | null;
  serie: string | null;
  /** Cartes différentes possédées. */
  owned: number;
  total: number;
}

export interface PickerLot {
  id: string;
  name: string;
  releases: string[];
}

export interface PickerBinder {
  id: string;
  name: string;
  logo: string | null;
  owned: number;
  total: number;
}

type Source =
  { kind: 'ext'; id: string; name: string } | { kind: 'binder'; id: string; name: string };
type Scope = 'mine' | 'all' | 'binders';
type CardFilter = 'all' | 'owned' | 'missing';

async function loadCards(params: Record<string, string>): Promise<CollectionCard[]> {
  const res = await fetch(`/api/collection/cartes?${new URLSearchParams(params)}`);
  if (!res.ok) return [];
  return ((await res.json()) as { cards: CollectionCard[] }).cards;
}

/**
 * « Nouvelle carte » : achat d'une carte à l'unité. Fenêtre des extensions (les miennes,
 * toutes, mes classeurs) avec recherche, puis cartes de l'extension (toutes, possédées,
 * manquantes), puis prix d'achat, date et quantité.
 */
export function NewCardDialog({
  releases,
  binders,
  lots,
  today,
}: {
  releases: PickerRelease[];
  binders: PickerBinder[];
  lots: PickerLot[];
  today: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [scope, setScope] = useState<Scope>(releases.some((r) => r.owned > 0) ? 'mine' : 'all');
  const [source, setSource] = useState<Source | null>(null);
  const [cards, setCards] = useState<CollectionCard[] | null>(null);
  const [filter, setFilter] = useState<CardFilter>('all');
  const [q, setQ] = useState('');
  const [found, setFound] = useState<CollectionCard[] | null>(null);
  const [card, setCard] = useState<CollectionCard | null>(null);

  const words = queryWords(q);
  // Recherche de cartes dans toutes les extensions (hors extension ouverte), après une pause.
  useEffect(() => {
    if (source || q.trim().length < 2) return;
    let live = true;
    const t = setTimeout(() => {
      loadCards({ q: q.trim() }).then((r) => live && setFound(r));
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, source]);

  const openSource = (s: Source) => {
    setSource(s);
    setCards(null);
    setFilter('all');
    setQ('');
    loadCards(s.kind === 'ext' ? { ext: s.id } : { classeur: s.id }).then(setCards);
  };
  const back = () => {
    setSource(null);
    setCards(null);
    setQ('');
  };

  const shownReleases = useMemo(() => {
    const base = scope === 'mine' ? releases.filter((r) => r.owned > 0) : releases;
    return words.length
      ? base.filter((r) => {
          const hay = fold(`${r.name} ${r.code} ${r.serie ?? ''}`);
          return words.every((w) => hay.includes(w));
        })
      : base;
  }, [releases, scope, words]);
  const shownBinders = words.length
    ? binders.filter((b) => words.every((w) => fold(b.name).includes(w)))
    : binders;

  const shownCards = (cards ?? []).filter((c) => {
    if (filter === 'owned' && c.owned === 0) return false;
    if (filter === 'missing' && c.owned > 0) return false;
    if (!words.length) return true;
    const hay = fold(`${c.name} ${c.localId}`);
    return words.every((w) => hay.includes(w));
  });

  const open = () => {
    dialog.current?.showModal();
    searchRef.current?.focus();
  };
  const close = () => dialog.current?.close();

  return (
    <>
      <Button type="button" size="sm" onClick={open}>
        <Plus /> Nouvelle carte
      </Button>
      <dialog
        ref={dialog}
        aria-label="Nouvelle carte achetée à l’unité"
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        className="m-auto h-[min(48rem,calc(100dvh-2rem))] w-[min(68rem,calc(100vw-2rem))] rounded-2xl border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
      >
        <div className="flex h-full flex-col">
          <div className="space-y-3 border-b p-3 sm:p-4">
            <div className="flex items-center gap-2">
              {source && (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={back}
                  aria-label="Retour aux extensions"
                  className="size-9 shrink-0"
                >
                  <ArrowLeft />
                </Button>
              )}
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  ref={searchRef}
                  type="search"
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    if (e.target.value.trim().length < 2) setFound(null);
                  }}
                  placeholder={
                    source
                      ? `Chercher dans ${source.name} : nom ou numéro…`
                      : 'Chercher une extension ou une carte : Dracaufeu, Évolutions Prismatiques…'
                  }
                  aria-label="Rechercher"
                  className="pl-9"
                />
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={close}
                aria-label="Fermer"
                className="size-9 shrink-0"
              >
                <X />
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {source ? (
                <>
                  <span className="mr-2 font-display font-bold">{source.name}</span>
                  {(
                    [
                      ['all', 'Toutes'],
                      ['owned', 'Possédées'],
                      ['missing', 'Manquantes'],
                    ] as const
                  ).map(([key, label]) => (
                    <Pill key={key} on={filter === key} onClick={() => setFilter(key)}>
                      {label}
                    </Pill>
                  ))}
                </>
              ) : (
                (
                  [
                    ['mine', 'Mes extensions', Layers],
                    ['all', 'Toutes les extensions', Layers],
                    ['binders', 'Mes classeurs', BookOpen],
                  ] as const
                ).map(([key, label, Icon]) => (
                  <Pill key={key} on={scope === key} onClick={() => setScope(key)}>
                    <Icon className="size-3.5" /> {label}
                  </Pill>
                ))
              )}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
            {source ? (
              cards === null ? (
                <p className="py-10 text-center text-sm text-muted-foreground">Chargement…</p>
              ) : shownCards.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">Aucune carte ici.</p>
              ) : (
                <CardGrid cards={shownCards} onPick={setCard} />
              )
            ) : (
              <div className="space-y-5">
                {words.length > 0 && q.trim().length >= 2 && (
                  <section className="space-y-2">
                    <h3 className="label-mono text-muted-foreground">Cartes</h3>
                    {found === null ? (
                      <p className="text-sm text-muted-foreground">Recherche…</p>
                    ) : found.length === 0 ? (
                      <p className="text-sm text-muted-foreground">Aucune carte pour « {q} ».</p>
                    ) : (
                      <CardGrid cards={found} onPick={setCard} showRelease />
                    )}
                  </section>
                )}
                <section className="space-y-2">
                  {words.length > 0 && (
                    <h3 className="label-mono text-muted-foreground">
                      {scope === 'binders' ? 'Classeurs' : 'Extensions'}
                    </h3>
                  )}
                  {scope === 'binders' ? (
                    shownBinders.length ? (
                      <TileGrid>
                        {shownBinders.map((b) => (
                          <Tile
                            key={b.id}
                            logo={b.logo}
                            name={b.name}
                            meta={`${b.owned}/${b.total} cartes`}
                            onClick={() => openSource({ kind: 'binder', id: b.id, name: b.name })}
                          />
                        ))}
                      </TileGrid>
                    ) : (
                      <p className="text-sm text-muted-foreground">Aucun classeur.</p>
                    )
                  ) : shownReleases.length ? (
                    <TileGrid>
                      {shownReleases.map((r) => (
                        <Tile
                          key={r.code}
                          logo={r.logo}
                          name={r.name}
                          meta={
                            r.owned > 0
                              ? `${r.code.toUpperCase()} · ${r.owned}/${r.total}`
                              : `${r.code.toUpperCase()} · ${r.total} cartes`
                          }
                          onClick={() => openSource({ kind: 'ext', id: r.code, name: r.name })}
                        />
                      ))}
                    </TileGrid>
                  ) : (
                    <p className="text-sm text-muted-foreground">Aucune extension.</p>
                  )}
                </section>
              </div>
            )}
          </div>
        </div>
        {card && (
          <PurchaseForm
            key={card.id}
            card={card}
            today={today}
            lot={lots.find((l) => card.release.code && l.releases.includes(card.release.code))}
            onClose={() => setCard(null)}
            onSaved={(c, variant, qty) => {
              // Mise à jour locale : la carte apparaît possédée sans recharger la liste.
              const bump = (list: CollectionCard[] | null) =>
                list?.map((x) =>
                  x.id === c.id
                    ? {
                        ...x,
                        owned: x.owned + qty,
                        byVariant: { ...x.byVariant, [variant]: (x.byVariant[variant] ?? 0) + qty },
                      }
                    : x,
                ) ?? null;
              setCards(bump);
              setFound(bump);
            }}
          />
        )}
      </dialog>
    </>
  );
}

function Pill({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent',
        on && 'border-ink bg-ink text-ink-foreground hover:bg-ink',
      )}
    >
      {children}
    </button>
  );
}

function TileGrid({ children }: { children: React.ReactNode }) {
  return <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{children}</ul>;
}

function Tile({
  logo,
  name,
  meta,
  onClick,
}: {
  logo: string | null;
  name: string;
  meta: string;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="flex h-full w-full flex-col items-center gap-2 rounded-xl border p-3 text-center transition-colors hover:bg-accent/50"
      >
        <span className="flex h-14 w-full items-center justify-center">
          {logo ? (
            <SafeImg src={logo} alt="" className="max-h-14 max-w-full object-contain" />
          ) : (
            <Layers className="size-8 text-muted-foreground/60" />
          )}
        </span>
        <span className="line-clamp-2 text-sm font-medium">{name}</span>
        <span className="text-xs text-muted-foreground">{meta}</span>
      </button>
    </li>
  );
}

function CardImage({ card, className }: { card: CollectionCard; className?: string }) {
  return card.image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={card.image}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      className={cn('aspect-[63/88] w-full rounded-lg object-cover', className)}
    />
  ) : (
    <span
      className={cn(
        'grid aspect-[63/88] w-full place-items-center rounded-lg border bg-muted',
        className,
      )}
    >
      <ImageOff className="size-5 text-muted-foreground/50" />
    </span>
  );
}

function CardGrid({
  cards,
  onPick,
  showRelease,
}: {
  cards: CollectionCard[];
  onPick: (c: CollectionCard) => void;
  showRelease?: boolean;
}) {
  return (
    <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-7">
      {cards.map((c) => (
        <li key={c.id}>
          <button
            type="button"
            onClick={() => onPick(c)}
            className="group flex w-full flex-col gap-1 rounded-xl p-1 text-left transition-colors hover:bg-accent/50"
          >
            <span className="relative">
              <CardImage card={c} className={cn(c.owned === 0 && 'opacity-55')} />
              <span className="absolute top-1 left-1 rounded-full bg-black/70 px-1.5 text-[10px] text-white">
                {c.localId}
              </span>
              {c.owned > 0 && (
                <span className="absolute right-1 bottom-1 rounded-full bg-ink px-1.5 text-[10px] font-bold text-ink-foreground">
                  ×{c.owned}
                </span>
              )}
            </span>
            <span className="truncate text-xs font-medium">{c.name}</span>
            <span className="truncate text-[11px] text-muted-foreground">
              {showRelease ? c.release.name : c.price !== null ? formatPrice(c.price) : '—'}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Deuxième fenêtre : variante, quantité, prix payé et date. */
function PurchaseForm({
  card,
  today,
  lot,
  onClose,
  onSaved,
}: {
  card: CollectionCard;
  today: string;
  lot?: PickerLot;
  onClose: () => void;
  onSaved: (card: CollectionCard, variant: string, quantity: number) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const variants = collectionVariants(card.variants);
  // Exemplaires déjà possédés par variante de collection (anciennes lignes « holo » comprises).
  const ownedOf = (v: string) =>
    Object.entries(card.byVariant)
      .filter(([k]) => toCollectionVariant(k, card.variants) === v)
      .reduce((n, [, q]) => n + q, 0);
  const [variant, setVariant] = useState(variants.find((v) => ownedOf(v) > 0) ?? variants[0]!);
  const inCollection = ownedOf(variant);
  const [mode, setMode] = useState<'attach' | 'new'>('attach');
  const attach = inCollection > 0 && mode === 'attach';
  const [state, action, pending] = useActionState<CardPurchaseState, FormData>(async (prev, fd) => {
    const res = await addCardPurchaseAction(card.id, prev, fd);
    if (res.success && fd.get('mode') !== 'attach') {
      onSaved(card, String(fd.get('variant')), Number(fd.get('quantity')) || 1);
    }
    return res;
  }, {});
  useEffect(() => {
    ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={`Achat de ${card.name}`}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) ref.current?.close();
      }}
      className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-2xl border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/50"
    >
      <form action={action} className="flex gap-4 p-5 sm:p-6">
        <div className="hidden w-36 shrink-0 sm:block">
          <CardImage card={card} />
        </div>
        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-display text-xl font-bold">{card.name}</h2>
              <p className="text-sm text-muted-foreground">
                {card.release.name} · n° {card.localId}
                {card.price !== null && ` · cote ${formatPrice(card.price)}`}
              </p>
              <p className="text-xs text-muted-foreground">
                {card.owned > 0
                  ? `Vous en avez déjà ${card.owned}.`
                  : 'Pas encore dans votre collection.'}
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
          {inCollection > 0 && (
            <fieldset className="space-y-1.5 rounded-xl border p-3">
              <legend className="px-1 text-xs font-semibold">
                Vous avez déjà cette carte ({inCollection} ex.)
              </legend>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="radio"
                  name="mode"
                  value="attach"
                  checked={mode === 'attach'}
                  onChange={() => setMode('attach')}
                  className="mt-1"
                />
                <span>
                  Rattacher le prix à la carte de ma collection
                  <span className="block text-xs text-muted-foreground">
                    C’est l’exemplaire déjà rangé dans un classeur : rien n’est ajouté.
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="radio"
                  name="mode"
                  value="new"
                  checked={mode === 'new'}
                  onChange={() => setMode('new')}
                  className="mt-1"
                />
                <span>
                  Achat séparé, en plus
                  <span className="block text-xs text-muted-foreground">
                    Un autre exemplaire (enchère, double…) : il s’ajoute à la collection.
                  </span>
                </span>
              </label>
            </fieldset>
          )}
          {inCollection === 0 && <input type="hidden" name="mode" value="new" />}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="np-variant">Variante</Label>
              <select
                id="np-variant"
                name="variant"
                value={variant}
                onChange={(e) => setVariant(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm"
              >
                {variants.map((v) => (
                  <option key={v} value={v}>
                    {variantLabel(v, card.variants)}
                    {ownedOf(v) ? ` (${ownedOf(v)} ex.)` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="np-qty">
                {attach ? 'Exemplaires concernés' : 'Quantité achetée'}
              </Label>
              <Input
                id="np-qty"
                name="quantity"
                type="number"
                min={1}
                max={attach ? inCollection : 999}
                defaultValue={1}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="np-price">Prix payé (u., €)</Label>
              <Input
                id="np-price"
                name="purchasePrice"
                inputMode="decimal"
                required
                autoFocus
                placeholder={card.price !== null ? card.price.toFixed(2).replace('.', ',') : '0'}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="np-date">Date d’achat</Label>
              <Input id="np-date" name="purchasedAt" type="date" defaultValue={today} max={today} />
            </div>
          </div>
          {lot && (
            <label className="flex items-start gap-2 rounded-xl border p-3 text-sm">
              <input
                type="checkbox"
                name="lotId"
                value={lot.id}
                defaultChecked={attach}
                className="mt-1"
              />
              <span>
                Déjà payée dans le lot « {lot.name} »
                <span className="block text-xs text-muted-foreground">
                  Le prix détaille la carte sans s’ajouter à l’investi.
                </span>
              </span>
            </label>
          )}
          <FormError message={state.error} />
          <FormSuccess message={state.success} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending}>
              {pending
                ? 'Enregistrement…'
                : attach
                  ? 'Rattacher le prix'
                  : 'Ajouter à ma collection'}
            </Button>
            {state.success && (
              <Button type="button" variant="outline" onClick={() => ref.current?.close()}>
                Choisir une autre carte
              </Button>
            )}
          </div>
        </div>
      </form>
    </dialog>
  );
}
