import { BellRing, TrendingUp } from 'lucide-react';
import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { prisma } from '@tcgwatch/db';
import { formatPercent, formatPrice } from '@tcgwatch/shared';
import { FitPage } from '@/components/fit-page';
import { PageHeader } from '@/components/page-header';
import { PriceSourceToggle } from '@/components/price-source-toggle';
import { SafeImg } from '@/components/safe-img';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireUser } from '@/lib/auth';
import { parseSetMode, percent, SET_MODES, type SetMode } from '@/lib/card-sets';
import { getSetCompletion } from '@/lib/data/set-completion';
import { fitCard, fitGrid, fitScroll } from '@/lib/fit';
import { PRICE_COOKIE, parsePriceSource } from '@/lib/price-source';
import { cn } from '@/lib/utils';
import { unwatchMissingCardsAction, watchMissingCardsAction } from '../actions';

export const metadata: Metadata = { title: 'Ce qu’il me manque' };

const SORTS = {
  cher: 'Plus chères',
  pascher: 'Moins chères',
  hausse: 'En hausse',
} as const;
type Sort = keyof typeof SORTS;

/** Hausse marquée : moyenne 7 j au moins 10 % au-dessus de la moyenne 30 j. */
const RISING = 0.1;

type Props = { searchParams: Promise<{ extension?: string; set?: string; tri?: string }> };

/**
 * Finir ses sets : coût restant de chaque extension commencée (Full Set et Master Set), puis la
 * liste d'achat de l'extension choisie, triée par prix ou par hausse, avec des alertes de prix
 * cible en un clic sur toutes les manquantes.
 */
export default async function MissingCardsPage({ searchParams }: Props) {
  const user = await requireUser();
  const [{ extension, set, tri }, jar, sets] = await Promise.all([
    searchParams,
    cookies(),
    getSetCompletion(user.id),
  ]);
  const priceSource = parsePriceSource(jar.get(PRICE_COOKIE)?.value);
  const current = sets.find((s) => s.code === extension) ?? sets[0];

  if (!current) {
    return (
      <FitPage>
        <PageHeader
          title="Ce qu’il me manque"
          description="Ajoutez d’abord des cartes d’une extension : ses manquantes et le coût pour la compléter apparaîtront ici."
        />
      </FitPage>
    );
  }

  const mode: SetMode = current.master ? parseSetMode(set) : 'full';
  const sort: Sort = tri && tri in SORTS ? (tri as Sort) : 'cher';
  const priceOf = (s: { cm: number | null; fr: number | null; variant: string }) =>
    priceSource === 'ebay' && s.variant === 'normal' ? (s.fr ?? s.cm) : s.cm;
  const missing = current.missing
    .filter((s) => mode === 'master' || s.variant === 'normal')
    .sort((a, b) => {
      if (sort === 'pascher') return (priceOf(a) ?? Infinity) - (priceOf(b) ?? Infinity);
      if (sort === 'hausse') return (b.momentum ?? -Infinity) - (a.momentum ?? -Infinity);
      return (priceOf(b) ?? -1) - (priceOf(a) ?? -1);
    });
  const cost = mode === 'master' ? current.master!.cost : current.full.cost;
  const watched = await prisma.showcase.findFirst({
    where: { userId: user.id, wanted: true, title: `À compléter : ${current.name}` },
    select: { id: true, _count: { select: { cards: true } } },
  });

  const href = (patch: { extension?: string; set?: SetMode; tri?: Sort }) => {
    const p = new URLSearchParams();
    p.set('extension', patch.extension ?? current.code);
    const m = patch.set ?? mode;
    if (m === 'master') p.set('set', 'master');
    const t = patch.tri ?? sort;
    if (t !== 'cher') p.set('tri', t);
    return `/collection/cartes/manquantes?${p}`;
  };

  return (
    <FitPage>
      <PageHeader
        title="Ce qu’il me manque"
        description="Ce qu’il reste à acheter pour finir chaque extension commencée, à la cote du jour, et la liste d’achat carte par carte."
        actions={<PriceSourceToggle current={priceSource} />}
      />

      <div className={cn(fitGrid, 'lg:grid-cols-[22rem_minmax(0,1fr)]')}>
        {/* Toutes les extensions commencées et leur coût restant. */}
        <Card className={cn(fitCard, 'pb-0')}>
          <CardHeader className="shrink-0">
            <CardTitle>
              Mes extensions{' '}
              <span className="font-sans text-sm text-muted-foreground">· {sets.length}</span>
            </CardTitle>
            <CardDescription>Coût restant à la cote Cardmarket du jour.</CardDescription>
          </CardHeader>
          <CardContent className={cn('px-0', fitScroll)}>
            <ul className="divide-y">
              {sets.map((s) => (
                <li key={s.code}>
                  <Link
                    href={href({ extension: s.code, tri: sort })}
                    aria-current={s.code === current.code ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-3 px-5 py-2.5 transition-colors hover:bg-accent',
                      s.code === current.code && 'bg-accent',
                    )}
                  >
                    <span className="flex h-8 w-14 shrink-0 items-center justify-center">
                      <SafeImg src={s.logo} alt="" className="max-h-8 max-w-14 object-contain" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{s.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        Full {percent(s.full)} %{s.master && ` · Master ${percent(s.master)} %`}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-xs tabular-nums">
                      <b className="block text-sm">
                        {s.full.cost ? formatPrice(s.full.cost) : 'Complet'}
                      </b>
                      {s.master && s.master.cost > s.full.cost && (
                        <span className="text-muted-foreground">
                          Master {formatPrice(s.master.cost)}
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card className={cn(fitCard, 'pb-0')}>
          <CardHeader className="shrink-0 flex-wrap gap-y-3">
            <div className="min-w-0 space-y-1">
              <CardTitle>{current.name}</CardTitle>
              <CardDescription>
                {missing.length} carte{missing.length > 1 ? 's' : ''} pour finir le{' '}
                {mode === 'master' ? 'Master Set' : 'Full Set'} :{' '}
                <b className="text-foreground">≈ {formatPrice(cost)}</b> à la cote Cardmarket
                {mode === 'full' && current.full.frKnown > 0 && (
                  <>
                    {' '}
                    · ≈ {formatPrice(current.full.costFr)} en eBay FR ({current.full.frKnown}{' '}
                    relevée{current.full.frKnown > 1 ? 's' : ''}, sinon Cardmarket)
                  </>
                )}
                {mode === 'master' && ' (reverses estimées, au moins 0,20 €)'}.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {current.master &&
                SET_MODES.map((m) => (
                  <Link
                    key={m.key}
                    href={href({ set: m.key })}
                    aria-current={mode === m.key ? 'page' : undefined}
                    className={cn(
                      'rounded-full border px-3 py-1 text-sm font-medium transition-colors hover:bg-accent',
                      mode === m.key && 'border-ink bg-ink text-ink-foreground hover:bg-ink',
                    )}
                  >
                    {m.label}
                  </Link>
                ))}
              <span className="mx-1 h-5 w-px bg-border" aria-hidden />
              {(Object.keys(SORTS) as Sort[]).map((k) => (
                <Link
                  key={k}
                  href={href({ tri: k })}
                  aria-current={sort === k ? 'page' : undefined}
                  className={cn(
                    'rounded-full border px-3 py-1 text-sm font-medium transition-colors hover:bg-accent',
                    sort === k && 'border-ink bg-ink text-ink-foreground hover:bg-ink',
                  )}
                >
                  {SORTS[k]}
                </Link>
              ))}
            </div>
            {/* Alertes de prix cible sur toutes les manquantes (version classique). */}
            <div className="flex w-full flex-wrap items-center gap-2 rounded-xl border bg-muted/40 px-3 py-2 text-sm">
              <BellRing className="size-4 shrink-0 text-primary" />
              {watched ? (
                <>
                  <span className="min-w-0 flex-1">
                    Alertes actives sur {watched._count.cards} carte
                    {watched._count.cards > 1 ? 's' : ''} (liste{' '}
                    <Link
                      href={`/collection/cartes/vitrines/${watched.id}`}
                      className="text-primary hover:underline"
                    >
                      À compléter
                    </Link>
                    ).
                  </span>
                  <form action={watchMissingCardsAction.bind(null, current.code)}>
                    <input type="hidden" name="pourcent" value="80" />
                    <Button type="submit" size="sm" variant="ghost">
                      Mettre à jour
                    </Button>
                  </form>
                  <form action={unwatchMissingCardsAction.bind(null, current.code)}>
                    <Button type="submit" size="sm" variant="ghost">
                      Arrêter
                    </Button>
                  </form>
                </>
              ) : (
                <form
                  action={watchMissingCardsAction.bind(null, current.code)}
                  className="flex flex-1 flex-wrap items-center gap-2"
                >
                  <span>Prévenez-moi quand une carte manquante passe sous</span>
                  <select
                    name="pourcent"
                    defaultValue="80"
                    aria-label="Pourcentage de la cote"
                    className="h-8 rounded-md border border-input bg-card px-2"
                  >
                    {[60, 70, 80, 90].map((p) => (
                      <option key={p} value={p}>
                        {p} %
                      </option>
                    ))}
                  </select>
                  <span>de sa cote</span>
                  <Button type="submit" size="sm" className="ml-auto">
                    Activer
                  </Button>
                </form>
              )}
            </div>
          </CardHeader>
          <CardContent className={cn('px-0', fitScroll)}>
            {missing.length === 0 ? (
              <p className="px-6 py-8 text-sm text-muted-foreground">
                Rien ne manque : le {mode === 'master' ? 'Master Set' : 'Full Set'} est complet.
              </p>
            ) : (
              <ul className="divide-y">
                {missing.map((s) => {
                  const price = priceOf(s);
                  const rising = s.momentum !== null && s.momentum >= RISING;
                  return (
                    <li key={s.key}>
                      <Link
                        href={`/cartes/${encodeURIComponent(s.cardId)}`}
                        className="flex items-center gap-3 px-6 py-2 transition-colors hover:bg-accent"
                      >
                        <SafeImg
                          src={s.image}
                          alt=""
                          className="h-14 w-10 shrink-0 rounded bg-muted object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">
                            {s.name}
                            {s.variant === 'reverse' && (
                              <span className="ml-2 rounded-full bg-info px-1.5 py-0.5 text-[10px] font-bold text-black">
                                Reverse
                              </span>
                            )}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            n° {s.localId}
                            {s.rarity ? ` · ${s.rarity}` : ''}
                            {s.target !== null && ` · alerte sous ${formatPrice(s.target)}`}
                          </p>
                        </div>
                        {s.momentum !== null && (
                          <span
                            className={cn(
                              'flex shrink-0 items-center gap-1 text-xs tabular-nums',
                              rising ? 'text-warning' : 'text-muted-foreground',
                            )}
                            title="Moyenne 7 jours face à la moyenne 30 jours (Cardmarket)"
                          >
                            {rising && <TrendingUp className="size-3.5" />}
                            {formatPercent(s.momentum)}
                          </span>
                        )}
                        <div className="w-24 shrink-0 text-right tabular-nums">
                          <p className="text-sm font-semibold">
                            {price === null ? '—' : formatPrice(price)}
                          </p>
                          {s.variant === 'normal' && (
                            <p className="text-xs text-muted-foreground">
                              {priceSource === 'ebay' ? 'CM' : 'FR'}{' '}
                              {(priceSource === 'ebay' ? s.cm : s.fr) === null
                                ? '—'
                                : formatPrice((priceSource === 'ebay' ? s.cm : s.fr)!)}
                            </p>
                          )}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </FitPage>
  );
}
