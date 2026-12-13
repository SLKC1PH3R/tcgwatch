'use client';

import { ArrowRight, Check, Layers, Loader2, Package, Plus, Search, Sparkles } from 'lucide-react';
import { useEffect, useState, useTransition } from 'react';
import { searchAvatarCardsAction, type AvatarResult } from '@/app/(app)/profil/actions';
import { PROFILE_ACCENTS } from '@/lib/profile-accents';
import { cn } from '@/lib/utils';
import {
  addFirstCardAction,
  addFirstSealedAction,
  finishOnboardingAction,
  saveOnboardingProfileAction,
  searchProductsAction,
  setCollectsAction,
  type Collects,
  type ProductResult,
} from './actions';

type Screen = 'profil' | 'collection' | 'carte' | 'scelle';

interface Picked {
  id: string;
  name: string;
  image: string | null;
}

const GOLD = 'text-[#f2c94c]';

/** Recherche avec un petit délai, pour ne pas interroger le serveur à chaque touche. */
function useSearch<T>(query: string, search: (q: string) => Promise<T[]>) {
  const [results, setResults] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    const q = query.trim();
    const timer = setTimeout(async () => {
      if (q.length < 2) {
        setResults([]);
        return;
      }
      setLoading(true);
      try {
        setResults(await search(q));
      } finally {
        setLoading(false);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [query, search]);
  return { results, loading };
}

/**
 * Premiers pas : deux volets, comme une page de classeur. À gauche, la collection qui prend
 * forme (avatar, première carte, premier scellé) et les étapes ; à droite, la question en cours.
 */
export function Onboarding({
  initial,
}: {
  initial: {
    name: string;
    accent: string | null;
    collects: Collects | null;
    avatar: Picked | null;
  };
}) {
  const [screen, setScreen] = useState<Screen>('profil');
  const [name, setName] = useState(initial.name);
  const [accent, setAccent] = useState<string | null>(initial.accent ?? 'jaune');
  const [avatar, setAvatar] = useState<Picked | null>(initial.avatar);
  const [collects, setCollects] = useState<Collects | null>(initial.collects);
  const [card, setCard] = useState<Picked | null>(null);
  const [sealed, setSealed] = useState<(ProductResult & { mode: 'have' | 'follow' }) | null>(null);
  const [price, setPrice] = useState('');
  const [pending, start] = useTransition();

  const wantsCards = collects !== 'scelles';
  const wantsSealed = collects !== 'cartes';
  // Étapes affichées à gauche : le profil (pseudo puis « que collectionnes-tu »), puis la
  // première carte et le premier scellé selon ce qu'on collectionne.
  const steps = [
    { key: 'profil', label: 'Ton profil de collectionneur', screens: ['profil', 'collection'] },
    ...(wantsCards ? [{ key: 'carte', label: 'Première carte', screens: ['carte'] }] : []),
    ...(wantsSealed ? [{ key: 'scelle', label: 'Premier scellé', screens: ['scelle'] }] : []),
  ];
  const stepIndex = steps.findIndex((s) => s.screens.includes(screen));
  const order: Screen[] = [
    'profil',
    'collection',
    ...(wantsCards ? ['carte' as const] : []),
    ...(wantsSealed ? ['scelle' as const] : []),
  ];
  const next = order[order.indexOf(screen) + 1] ?? null;

  const go = (action?: () => Promise<unknown>) =>
    start(async () => {
      if (action) await action();
      if (next) setScreen(next);
      else await finishOnboardingAction();
    });

  const accentColor = PROFILE_ACCENTS.find((a) => a.key === accent)?.color ?? '#f2c94c';
  const displayName = name.trim() || 'collectionneur';

  const canContinue =
    screen === 'profil'
      ? name.trim().length > 0
      : screen === 'collection'
        ? collects !== null
        : screen === 'carte'
          ? card !== null
          : sealed !== null;

  const onContinue = () => {
    if (screen === 'profil') {
      go(() => saveOnboardingProfileAction({ name, avatarCardId: avatar?.id ?? null, accent }));
    } else if (screen === 'collection') {
      go(() => setCollectsAction(collects!));
    } else if (screen === 'carte') {
      go(() => addFirstCardAction(card!.id));
    } else {
      const paid = price.trim() ? Number(price.replace(',', '.')) : null;
      go(() => addFirstSealedAction(sealed!.id, sealed!.mode, paid));
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#0b0a08] text-[#f6f1e6] lg:flex-row">
      {/* ---------- Volet gauche : la collection qui prend forme ---------- */}
      <aside className="relative flex flex-col gap-10 overflow-hidden border-b border-white/5 bg-[radial-gradient(ellipse_90%_60%_at_0%_0%,rgba(232,185,35,0.16),transparent_70%),#100e0a] px-8 py-10 lg:w-[34rem] lg:shrink-0 lg:border-r lg:border-b-0 lg:px-12">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl border-2 border-[#f2c94c] text-[#f2c94c]">
            <Layers className="size-5" aria-hidden />
          </span>
          <span className="text-2xl font-bold tracking-wide">TCGWatch</span>
        </div>
        <div>
          <p className="font-[Playfair_Display_Variable,serif] text-2xl text-[#f6f1e6]/80 italic">
            Bienvenue, <span className={GOLD}>{displayName}</span>
          </p>
          <h1 className="mt-3 font-[Playfair_Display_Variable,serif] text-4xl leading-tight font-bold lg:text-5xl">
            Ta collection prend forme
          </h1>
        </div>
        <div className="flex items-end gap-5" aria-label="Aperçu de ta collection">
          <PreviewSlot
            label={avatar ? 'Avatar' : 'Avatar'}
            image={avatar?.image ?? null}
            ring={accentColor}
          />
          {wantsCards && <PreviewSlot label="Première carte" image={card?.image ?? null} />}
          {wantsSealed && (
            <PreviewSlot label="Premier scellé" image={sealed?.image ?? null} square />
          )}
        </div>
        <ol className="mt-auto space-y-4 border-t border-white/10 pt-6">
          {steps.map((s, i) => (
            <li
              key={s.key}
              className={cn(
                'flex items-center gap-3 text-base',
                i === stepIndex ? 'font-semibold text-[#f6f1e6]' : 'text-[#f6f1e6]/50',
              )}
              aria-current={i === stepIndex ? 'step' : undefined}
            >
              <span
                className={cn(
                  'grid size-7 place-items-center rounded-full border text-xs',
                  i < stepIndex
                    ? 'border-[#f2c94c] bg-[#f2c94c] text-[#1a1404]'
                    : i === stepIndex
                      ? 'border-[#f2c94c] text-[#f2c94c]'
                      : 'border-white/20',
                )}
              >
                {i < stepIndex ? <Check className="size-3.5" /> : i + 1}
              </span>
              {s.label}
            </li>
          ))}
        </ol>
      </aside>

      {/* ---------- Volet droit : la question en cours ---------- */}
      <main className="flex flex-1 flex-col bg-[radial-gradient(ellipse_70%_60%_at_100%_100%,rgba(90,80,160,0.12),transparent_70%)] px-6 py-10 sm:px-12 lg:px-20 lg:py-16">
        <p className="text-sm font-semibold tracking-[0.2em] text-[#f6f1e6]/60 uppercase">
          Étape {stepIndex + 1} sur {steps.length}
        </p>
        <div className="mt-4 flex-1">
          {screen === 'profil' && (
            <ProfileScreen
              name={name}
              setName={setName}
              accent={accent}
              setAccent={setAccent}
              avatar={avatar}
              setAvatar={setAvatar}
            />
          )}
          {screen === 'collection' && <CollectsScreen value={collects} onChange={setCollects} />}
          {screen === 'carte' && <CardScreen picked={card} onPick={setCard} />}
          {screen === 'scelle' && (
            <SealedScreen picked={sealed} onPick={setSealed} price={price} setPrice={setPrice} />
          )}
          {!canContinue && screen === 'collection' && (
            <p className="mt-5 text-sm text-[#f6f1e6]/60">Choisis une option pour continuer.</p>
          )}
        </div>
        <div className="mt-10 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => go()}
            disabled={pending}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-[#f6f1e6]/60 hover:text-[#f6f1e6] disabled:opacity-50"
          >
            {next ? 'Passer cette étape' : 'Passer et terminer'} <ArrowRight className="size-4" />
          </button>
          <button
            type="button"
            onClick={onContinue}
            disabled={!canContinue || pending}
            className="inline-flex min-h-13 items-center gap-2 rounded-xl bg-[#e8b923] px-6 text-lg font-semibold text-[#1a1404] shadow-[0_10px_40px_rgba(232,185,35,0.25)] transition hover:bg-[#f2c94c] disabled:bg-[#e8b923]/35 disabled:text-[#1a1404]/60 disabled:shadow-none"
          >
            {pending && <Loader2 className="size-5 animate-spin" />}
            {next ? 'Continuer' : 'Terminer'} <ArrowRight className="size-5" />
          </button>
        </div>
      </main>
    </div>
  );
}

function PreviewSlot({
  label,
  image,
  ring,
  square = false,
}: {
  label: string;
  image: string | null;
  ring?: string;
  square?: boolean;
}) {
  return (
    <div className="flex flex-col items-center gap-2">
      <div
        className={cn(
          'grid place-items-center overflow-hidden rounded-xl border bg-white/[0.04]',
          square ? 'size-24' : 'h-32 w-24',
          image ? 'border-transparent' : 'border-dashed border-white/20',
        )}
        style={ring && image ? { boxShadow: `0 0 0 3px ${ring}` } : undefined}
      >
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" className="size-full object-cover" referrerPolicy="no-referrer" />
        ) : (
          <Plus className="size-6 text-[#f2c94c]/70" aria-hidden />
        )}
      </div>
      <span className="text-xs text-[#f6f1e6]/60">{label}</span>
    </div>
  );
}

const QUESTION =
  'font-[Playfair_Display_Variable,serif] text-4xl leading-tight font-bold sm:text-5xl';
const INPUT =
  'h-12 w-full rounded-xl border border-white/10 bg-white/[0.04] pr-4 pl-11 text-base text-[#f6f1e6] placeholder:text-[#f6f1e6]/40 focus:border-[#e8b923] focus:outline-none';

function ProfileScreen({
  name,
  setName,
  accent,
  setAccent,
  avatar,
  setAvatar,
}: {
  name: string;
  setName: (v: string) => void;
  accent: string | null;
  setAccent: (v: string) => void;
  avatar: Picked | null;
  setAvatar: (v: Picked | null) => void;
}) {
  const [q, setQ] = useState('');
  const { results, loading } = useSearch<AvatarResult>(q, searchAvatarCardsAction);
  return (
    <div className="max-w-3xl space-y-8">
      <h2 className={QUESTION}>Présente-toi</h2>
      <div className="space-y-2">
        <label htmlFor="ob-name" className="text-sm font-semibold">
          Ton pseudo
        </label>
        <input
          id="ob-name"
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          className={cn(INPUT, 'pl-4')}
          placeholder="Ex. sacha-du-92"
          autoFocus
        />
      </div>
      <div className="space-y-3">
        <p className="text-sm font-semibold">Ta carte d’avatar</p>
        <div className="relative">
          <Search
            className="absolute top-1/2 left-4 size-4 -translate-y-1/2 text-[#f6f1e6]/40"
            aria-hidden
          />
          <input
            aria-label="Chercher une carte pour l’avatar"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className={INPUT}
            placeholder="Dracaufeu, Pikachu, Évoli…"
          />
          {loading && (
            <Loader2 className="absolute top-1/2 right-4 size-4 -translate-y-1/2 animate-spin" />
          )}
        </div>
        {results.length > 0 && (
          <ul className="grid grid-cols-4 gap-3 sm:grid-cols-6">
            {results.slice(0, 12).map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setAvatar({ id: c.id, name: c.name, image: c.image })}
                  aria-pressed={avatar?.id === c.id}
                  title={`${c.name} · ${c.release}`}
                  className={cn(
                    'block w-full overflow-hidden rounded-lg border-2 transition',
                    avatar?.id === c.id
                      ? 'border-[#e8b923]'
                      : 'border-transparent hover:border-white/30',
                  )}
                >
                  {c.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={c.image}
                      alt={c.name}
                      className="aspect-[63/88] w-full object-cover"
                    />
                  ) : (
                    <span className="grid aspect-[63/88] place-items-center text-xs">{c.name}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">Ta couleur</legend>
        <div className="flex flex-wrap gap-3">
          {PROFILE_ACCENTS.map((a) => (
            <label key={a.key} className="cursor-pointer" title={a.label}>
              <input
                type="radio"
                name="accent"
                value={a.key}
                checked={accent === a.key}
                onChange={() => setAccent(a.key)}
                className="peer sr-only"
              />
              <span
                className="block size-10 rounded-full ring-offset-2 ring-offset-[#0b0a08] peer-checked:ring-2 peer-checked:ring-white peer-focus-visible:ring-2 peer-focus-visible:ring-[#e8b923]"
                style={{ background: a.color }}
              />
              <span className="sr-only">{a.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

function CollectsScreen({
  value,
  onChange,
}: {
  value: Collects | null;
  onChange: (v: Collects) => void;
}) {
  const options: { key: Collects; title: string; text: string; icon: typeof Layers }[] = [
    { key: 'cartes', title: 'Cartes', text: 'Cartes à l’unité, brutes ou gradées', icon: Layers },
    { key: 'scelles', title: 'Scellés', text: 'Displays, ETB, coffrets, boosters…', icon: Package },
    { key: 'les-deux', title: 'Les deux', text: 'Cartes et produits scellés', icon: Sparkles },
  ];
  return (
    <div className="max-w-4xl">
      <h2 className={QUESTION}>Que collectionnes-tu ?</h2>
      <div className="mt-10 space-y-4" role="radiogroup" aria-label="Que collectionnes-tu ?">
        {options.map((o) => (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={value === o.key}
            onClick={() => onChange(o.key)}
            className={cn(
              'flex w-full items-center gap-6 rounded-2xl border px-6 py-6 text-left transition',
              value === o.key
                ? 'border-[#e8b923] bg-[#e8b923]/10'
                : 'border-white/10 bg-white/[0.03] hover:border-white/25',
            )}
          >
            <span className="grid size-16 shrink-0 place-items-center rounded-xl bg-white/5">
              <o.icon className={cn('size-7', GOLD)} aria-hidden />
            </span>
            <span className="flex-1">
              <span className="block text-xl font-semibold">{o.title}</span>
              <span className="block text-[#f6f1e6]/60">{o.text}</span>
            </span>
            <span
              className={cn(
                'grid size-7 place-items-center rounded-full border-2',
                value === o.key ? 'border-[#e8b923] bg-[#e8b923]' : 'border-white/25',
              )}
            >
              {value === o.key && <Check className="size-4 text-[#1a1404]" />}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function CardScreen({ picked, onPick }: { picked: Picked | null; onPick: (c: Picked) => void }) {
  const [q, setQ] = useState('');
  const { results, loading } = useSearch<AvatarResult>(q, searchAvatarCardsAction);
  return (
    <div className="max-w-4xl">
      <h2 className={QUESTION}>Ta première carte</h2>
      <p className="mt-4 text-lg text-[#f6f1e6]/65">
        Cherche-la par son nom : elle apparaît dans ta vitrine dès que tu la choisis.
      </p>
      <div className="relative mt-8">
        <Search
          className="absolute top-1/2 left-4 size-4 -translate-y-1/2 text-[#f6f1e6]/40"
          aria-hidden
        />
        <input
          aria-label="Chercher une carte"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className={INPUT}
          placeholder="Nom, numéro ou extension"
          autoFocus
        />
        {loading && (
          <Loader2 className="absolute top-1/2 right-4 size-4 -translate-y-1/2 animate-spin" />
        )}
      </div>
      {results.length > 0 && (
        <ul className="mt-6 grid max-h-[48vh] grid-cols-3 gap-4 overflow-y-auto pr-1 sm:grid-cols-4 lg:grid-cols-6">
          {results.slice(0, 18).map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onPick({ id: c.id, name: c.name, image: c.image })}
                aria-pressed={picked?.id === c.id}
                className={cn(
                  'block w-full rounded-xl border-2 p-1.5 text-left transition',
                  picked?.id === c.id
                    ? 'border-[#e8b923] bg-[#e8b923]/10'
                    : 'border-transparent hover:border-white/25',
                )}
              >
                {c.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={c.image}
                    alt=""
                    className="aspect-[63/88] w-full rounded-lg object-cover"
                  />
                ) : (
                  <span className="block aspect-[63/88] rounded-lg bg-white/5" />
                )}
                <span className="mt-1.5 block truncate text-sm font-semibold">{c.name}</span>
                <span className="block truncate text-xs text-[#f6f1e6]/55">
                  {c.release} · {c.localId}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {picked && (
        <p className="mt-6 text-sm text-[#f6f1e6]/70">
          <Check className={cn('mr-1 inline size-4', GOLD)} /> {picked.name} rejoindra ta
          collection.
        </p>
      )}
    </div>
  );
}

function SealedScreen({
  picked,
  onPick,
  price,
  setPrice,
}: {
  picked: (ProductResult & { mode: 'have' | 'follow' }) | null;
  onPick: (p: (ProductResult & { mode: 'have' | 'follow' }) | null) => void;
  price: string;
  setPrice: (v: string) => void;
}) {
  const [q, setQ] = useState('');
  const { results, loading } = useSearch<ProductResult>(q, searchProductsAction);
  return (
    <div className="max-w-4xl">
      <h2 className={QUESTION}>Ton premier scellé</h2>
      <p className="mt-4 text-lg text-[#f6f1e6]/65">
        Un produit que tu as déjà, ou que tu veux surveiller : tu seras alerté de son retour en
        stock.
      </p>
      <div className="relative mt-8">
        <Search
          className="absolute top-1/2 left-4 size-4 -translate-y-1/2 text-[#f6f1e6]/40"
          aria-hidden
        />
        <input
          aria-label="Chercher un produit scellé"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className={INPUT}
          placeholder="ETB Règne Delta, Display…"
          autoFocus
        />
        {loading && (
          <Loader2 className="absolute top-1/2 right-4 size-4 -translate-y-1/2 animate-spin" />
        )}
      </div>
      {picked && (
        <div className="mt-6 flex flex-wrap items-end gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex gap-2" role="radiogroup" aria-label="Que faire de ce produit ?">
            {(
              [
                ['have', 'Je l’ai'],
                ['follow', 'Je veux le suivre'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={picked.mode === mode}
                onClick={() => onPick({ ...picked, mode })}
                className={cn(
                  'min-h-11 rounded-lg border px-4 text-sm font-semibold',
                  picked.mode === mode
                    ? 'border-[#e8b923] bg-[#e8b923] text-[#1a1404]'
                    : 'border-white/15',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {picked.mode === 'have' && (
            <label className="flex flex-col gap-1 text-sm">
              Prix payé (€)
              <input
                inputMode="decimal"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder={picked.msrp !== null ? String(picked.msrp).replace('.', ',') : '0'}
                className="h-11 w-32 rounded-lg border border-white/10 bg-white/[0.04] px-3 focus:border-[#e8b923] focus:outline-none"
              />
            </label>
          )}
        </div>
      )}
      {results.length > 0 && (
        <ul className="mt-6 max-h-[42vh] space-y-2 overflow-y-auto pr-1">
          {results.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onPick({ ...p, mode: picked?.mode ?? 'have' })}
                aria-pressed={picked?.id === p.id}
                className={cn(
                  'flex w-full items-center gap-4 rounded-xl border p-3 text-left transition',
                  picked?.id === p.id
                    ? 'border-[#e8b923] bg-[#e8b923]/10'
                    : 'border-white/10 hover:border-white/25',
                )}
              >
                {p.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={p.image}
                    alt=""
                    className="size-14 shrink-0 object-contain"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <Package className="size-14 shrink-0 p-3 text-[#f6f1e6]/40" aria-hidden />
                )}
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{p.name}</span>
                  {p.extension && (
                    <span className="block text-sm text-[#f6f1e6]/55">{p.extension}</span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
