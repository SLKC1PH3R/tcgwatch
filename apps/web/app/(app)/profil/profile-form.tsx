'use client';

import { ExternalLink, Globe, Heart, Lock, MapPin, Save, Search, X } from 'lucide-react';
import { useEffect, useRef, useState, useTransition } from 'react';
import { CopyButton } from '@/components/copy-button';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, NativeSelect, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { fitCard, fitGrid, fitScroll } from '@/lib/fit';
import { accentColor, PROFILE_ACCENTS } from '@/lib/profile-accents';
import { cn } from '@/lib/utils';
import { type AvatarResult, saveProfileAction, searchAvatarCardsAction } from './actions';

export interface ProfileFormProps {
  profile: {
    profilePublic: boolean;
    profileSlug: string | null;
    profileName: string | null;
    profileBio: string | null;
    profileFavorite: string | null;
    profileLocation: string | null;
    profileContact: string | null;
    profileAccent: string | null;
    profileAvatarCardId: string | null;
    profileFeaturedId: string | null;
    profileBinders: boolean;
    profileShowcases: boolean;
    profileWanted: boolean;
    profileDoubles: boolean;
    profilePrices: boolean;
    profilePurchases: boolean;
  };
  avatars: { id: string; name: string; image: string | null }[];
  showcases: { id: string; title: string; public: boolean; wanted: boolean }[];
  url: string | null;
}

/** Valeurs du formulaire (case décochée = « »), pour compter les modifications. */
function snapshot(form: HTMLFormElement): Record<string, string> {
  const out: Record<string, string> = {};
  for (const el of Array.from(form.elements) as HTMLInputElement[]) {
    if (!el.name) continue;
    if (el.type === 'checkbox') out[el.name] = el.checked ? 'on' : '';
    else if (el.type === 'radio') {
      if (el.checked) out[el.name] = el.value;
      else out[el.name] ??= '';
    } else out[el.name] = el.value;
  }
  return out;
}

/**
 * Formulaire du profil : l'aperçu de la page suit les choix en direct (pseudo, couleur,
 * avatar…) ; « Enregistrer » compte les modifications pas encore enregistrées.
 */
export function ProfileForm({ profile, avatars, showcases, url }: ProfileFormProps) {
  const form = useRef<HTMLFormElement>(null);
  const initial = useRef<Record<string, string> | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [changes, setChanges] = useState(0);
  // Carte choisie par la recherche (possédée ou non), ajoutée aux avatars proposés.
  const [picked, setPicked] = useState<AvatarResult | null>(null);
  const choices =
    picked && !avatars.some((a) => a.id === picked.id) ? [picked, ...avatars] : avatars;

  useEffect(() => {
    if (!form.current) return;
    initial.current = snapshot(form.current);
    setValues(initial.current);
  }, []);

  const update = () => {
    if (!form.current || !initial.current) return;
    const now = snapshot(form.current);
    const base = initial.current;
    setValues(now);
    setChanges(Object.keys(now).filter((k) => (now[k] ?? '') !== (base[k] ?? '')).length);
  };

  // Carte choisie par la recherche : cochée, et comptée comme une modification.
  useEffect(() => {
    if (!picked || !form.current) return;
    const radio = form.current.querySelector<HTMLInputElement>(
      `input[name="profileAvatarCardId"][value="${CSS.escape(picked.id)}"]`,
    );
    if (radio) radio.checked = true;
    update();
  }, [picked]);

  // Aperçu : valeurs en cours de saisie (celles enregistrées tant que le formulaire charge).
  const v = (key: keyof ProfileFormProps['profile']) =>
    key in values ? values[key] || null : ((profile[key] as string | null) ?? null);
  const accent = accentColor(v('profileAccent'));
  const avatarId = v('profileAvatarCardId');
  const avatar = choices.find((a) => a.id === avatarId) ?? null;
  const live = Boolean(profile.profilePublic && url);
  const willBePublic =
    'profilePublic' in values ? values.profilePublic === 'on' : profile.profilePublic;
  const check = (name: string, checked: boolean, label: string, hint?: string) => (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" name={name} defaultChecked={checked} className="mt-0.5 size-4" />
      <span>
        {label}
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );

  return (
    <>
      {/* Aperçu de l'en-tête de la page publique, mis à jour pendant la saisie. */}
      <div
        className="flex shrink-0 items-center gap-4 rounded-2xl border p-4"
        style={{ background: `linear-gradient(120deg, ${accent}33, transparent 60%)` }}
      >
        <div
          className="size-16 shrink-0 overflow-hidden rounded-2xl border-2 bg-muted"
          style={{ borderColor: accent }}
        >
          {avatar?.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatar.image}
              alt=""
              referrerPolicy="no-referrer"
              className="size-full scale-150 object-cover object-[50%_30%]"
            />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-xl font-bold">
            {v('profileName') || 'Collectionneur'}
          </p>
          <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
            {v('profileFavorite') && (
              <span className="inline-flex items-center gap-1">
                <Heart className="size-3.5" /> {v('profileFavorite')}
              </span>
            )}
            {v('profileLocation') && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5" /> {v('profileLocation')}
              </span>
            )}
            {!v('profileFavorite') && !v('profileLocation') && (
              <span>{v('profileBio') ?? 'Ajoutez une présentation ci-dessous.'}</span>
            )}
          </p>
        </div>
        {willBePublic ? (
          <Badge variant="success">
            <Globe className="size-3" /> Publique
          </Badge>
        ) : (
          <Badge variant="secondary">
            <Lock className="size-3" /> Privée
          </Badge>
        )}
      </div>

      <form
        ref={form}
        action={saveProfileAction}
        onChange={update}
        onInput={update}
        className={cn(fitGrid, 'lg:grid-cols-2 xl:grid-cols-[1fr_1.2fr_1fr]')}
      >
        <Card className={fitCard}>
          <CardHeader className="flex-wrap gap-y-3">
            <div className="min-w-0 space-y-1">
              <CardTitle>Identité</CardTitle>
              <CardDescription>Votre e-mail n’apparaît jamais sur la page.</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" disabled={changes === 0}>
                <Save /> Enregistrer{changes > 0 ? ` (${changes})` : ''}
              </Button>
              {live && url && (
                <Button asChild variant="outline">
                  <a href={url} target="_blank" rel="noopener">
                    <ExternalLink /> Voir ma page
                  </a>
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className={cn('space-y-3', fitScroll)}>
            <div className="space-y-1.5">
              <Label htmlFor="p-name">Pseudo</Label>
              <Input
                id="p-name"
                name="profileName"
                defaultValue={profile.profileName ?? ''}
                maxLength={40}
                placeholder="Sacha"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-bio">Présentation</Label>
              <Textarea
                id="p-bio"
                name="profileBio"
                defaultValue={profile.profileBio ?? ''}
                maxLength={300}
                rows={3}
                placeholder="Je complète les extensions EX, échanges bienvenus."
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="p-fav">Pokémon préféré</Label>
                <Input
                  id="p-fav"
                  name="profileFavorite"
                  defaultValue={profile.profileFavorite ?? ''}
                  maxLength={40}
                  placeholder="Dracaufeu"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="p-loc">Région</Label>
                <Input
                  id="p-loc"
                  name="profileLocation"
                  defaultValue={profile.profileLocation ?? ''}
                  maxLength={60}
                  placeholder="Île-de-France"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-contact">Contact pour les échanges</Label>
              <Input
                id="p-contact"
                name="profileContact"
                defaultValue={profile.profileContact ?? ''}
                maxLength={120}
                placeholder="Discord : sacha#0001, ou https://…"
              />
              <p className="text-xs text-muted-foreground">
                Visible par tous : un pseudo ou un lien, jamais votre adresse e-mail perso de
                préférence.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className={fitCard}>
          <CardHeader>
            <CardTitle>Apparence</CardTitle>
            <CardDescription>Une couleur et une de vos cartes comme avatar.</CardDescription>
          </CardHeader>
          <CardContent className={cn('space-y-4', fitScroll)}>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Couleur</legend>
              <div className="flex flex-wrap gap-2">
                {PROFILE_ACCENTS.map((a) => (
                  <label key={a.key} title={a.label} className="cursor-pointer">
                    <input
                      type="radio"
                      name="profileAccent"
                      value={a.key}
                      defaultChecked={(profile.profileAccent ?? 'jaune') === a.key}
                      className="peer sr-only"
                    />
                    <span
                      className="block size-8 rounded-full ring-offset-2 ring-offset-background peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring"
                      style={{ background: a.color }}
                    />
                    <span className="sr-only">{a.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Avatar</legend>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-4 xl:grid-cols-6">
                <label className="cursor-pointer" title="Pas d’avatar">
                  <input
                    type="radio"
                    name="profileAvatarCardId"
                    value=""
                    defaultChecked={!profile.profileAvatarCardId}
                    className="peer sr-only"
                  />
                  <span className="grid aspect-[63/88] place-items-center rounded-md border border-dashed text-xs text-muted-foreground peer-checked:ring-2 peer-checked:ring-primary">
                    Aucun
                  </span>
                </label>
                <AvatarSearch onPick={setPicked} />
                {choices.map((a) => (
                  <label key={a.id} className="cursor-pointer" title={a.name}>
                    <input
                      type="radio"
                      name="profileAvatarCardId"
                      value={a.id}
                      defaultChecked={profile.profileAvatarCardId === a.id}
                      className="peer sr-only"
                    />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={a.image ?? undefined}
                      alt={a.name}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="aspect-[63/88] w-full rounded-md bg-muted object-cover opacity-70 transition peer-checked:opacity-100 peer-checked:ring-2 peer-checked:ring-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring hover:opacity-100"
                    />
                  </label>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Vos plus belles cartes, ou n’importe quelle carte avec « Choisir une carte ».
              </p>
            </fieldset>
          </CardContent>
        </Card>

        <Card className={cn(fitCard, 'lg:col-span-2 xl:col-span-1')}>
          <CardHeader>
            <CardTitle>Page publique</CardTitle>
            <CardDescription>
              {live
                ? 'Visible par toute personne qui a le lien (non référencée par les moteurs de recherche).'
                : 'Désactivée : personne ne peut la voir.'}
            </CardDescription>
          </CardHeader>
          <CardContent className={cn('space-y-4', fitScroll)}>
            {check('profilePublic', profile.profilePublic, 'Page publique activée')}
            <div className="space-y-1.5">
              <Label htmlFor="p-slug">Adresse</Label>
              <div className="flex h-10 items-center rounded-md border bg-transparent text-sm focus-within:ring-2 focus-within:ring-ring">
                <span className="pl-3 text-muted-foreground">/collectionneur/</span>
                <input
                  id="p-slug"
                  name="profileSlug"
                  defaultValue={profile.profileSlug ?? ''}
                  placeholder="sacha-du-bourg"
                  maxLength={30}
                  className="h-full min-w-0 flex-1 bg-transparent pr-3 outline-none"
                />
              </div>
              {live && url && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <code className="min-w-0 flex-1 truncate">{url}</code>
                  <CopyButton text={url} />
                </div>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-featured">Vitrine mise en avant</Label>
              <NativeSelect
                id="p-featured"
                name="profileFeaturedId"
                defaultValue={profile.profileFeaturedId ?? ''}
                className="w-full"
              >
                <option value="">Aucune</option>
                {showcases.map((s) => (
                  <option key={s.id} value={s.id} disabled={!s.public}>
                    {s.title}
                    {s.wanted ? ' (recherche)' : ''}
                    {s.public ? '' : ' — privée'}
                  </option>
                ))}
              </NativeSelect>
              <p className="text-xs text-muted-foreground">
                Affichée en grand en haut de votre page. Seules les vitrines publiques sont
                possibles.
              </p>
            </div>
            <fieldset className="space-y-2">
              <legend className="mb-1 text-sm font-medium">Sections affichées</legend>
              {check(
                'profileBinders',
                profile.profileBinders,
                'Classeurs d’extension',
                'Avec leur avancement, consultables carte par carte',
              )}
              {check('profileShowcases', profile.profileShowcases, 'Vitrines publiques')}
              {check('profileWanted', profile.profileWanted, 'Listes de recherche publiques')}
              {check('profileDoubles', profile.profileDoubles, 'Doubles à l’échange')}
              {check('profilePrices', profile.profilePrices, 'Cote des cartes')}
              {check(
                'profilePurchases',
                profile.profilePurchases,
                'Mes achats à l’unité',
                'Page à part : prix payé, valeur du jour et plus-value de chaque carte',
              )}
            </fieldset>
          </CardContent>
        </Card>
      </form>
    </>
  );
}

/** Case « Choisir une carte » : recherche dans toutes les cartes, possédées ou non. */
function AvatarSearch({ onPick }: { onPick: (card: AvatarResult) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<AvatarResult[]>([]);
  const [pending, start] = useTransition();

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const timer = setTimeout(
      () => start(async () => setResults(await searchAvatarCardsAction(term))),
      250,
    );
    return () => clearTimeout(timer);
  }, [q]);

  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="grid aspect-[63/88] place-items-center gap-1 rounded-md border border-dashed p-1 text-center text-xs text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
      >
        <span className="flex flex-col items-center gap-1">
          <Search aria-hidden className="size-4" />
          Choisir une carte
        </span>
      </button>
      <dialog
        ref={dialog}
        aria-label="Choisir une carte comme avatar"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
        className="m-auto h-[min(40rem,calc(100dvh-2rem))] w-[min(52rem,calc(100vw-2rem))] rounded-2xl border bg-card p-0 text-card-foreground shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center gap-2 border-b p-3 sm:p-4">
            <label className="flex h-11 flex-1 items-center gap-2 rounded-xl border bg-secondary px-3 focus-within:ring-2 focus-within:ring-ring">
              <Search aria-hidden className="size-4 text-muted-foreground" />
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Nom de la carte, extension ou numéro : Dracaufeu, Mentali 155…"
                aria-label="Rechercher une carte"
                className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none"
              />
            </label>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Fermer"
              onClick={() => dialog.current?.close()}
            >
              <X />
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
            {q.trim().length < 2 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                Toutes les cartes, possédées ou non : tapez au moins deux lettres.
              </p>
            ) : results.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                {pending ? 'Recherche…' : 'Aucune carte trouvée.'}
              </p>
            ) : (
              <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5 md:grid-cols-6">
                {results.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onPick(c);
                        dialog.current?.close();
                      }}
                      className="group block w-full text-left"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={c.image ?? undefined}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="aspect-[63/88] w-full rounded-md bg-muted object-cover transition group-hover:ring-2 group-hover:ring-primary"
                      />
                      <span className="mt-1 block truncate text-xs font-medium">{c.name}</span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {c.release} · {c.localId}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
