import {
  ArrowLeft,
  CalendarDays,
  Check,
  Hash,
  Layers,
  Plus,
  SlidersHorizontal,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ShareVisual } from '@/components/share-visual';
import { notFound } from 'next/navigation';
import { after } from 'next/server';
import {
  formatDate,
  formatPercent,
  formatPrice,
  PRODUCT_TYPE_LABELS,
  todayUtc,
  type ProductTypeKey,
} from '@tcgwatch/shared';
import { AutoSubmitForm } from '@/components/auto-submit-form';
import { AvailabilityBadge } from '@/components/availability-badge';
import { Countdown } from '@/components/countdown';
import { FitPage } from '@/components/fit-page';
import { SafeImg } from '@/components/safe-img';
import { Sparkline } from '@/components/sparkline';
import { Thumb } from '@/components/thumb';
import { TrendChart } from '@/components/trend-chart';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  getExtension,
  CARD_SORTS,
  getExtensionCards,
  getExtensionChaseCards,
  getExtensionDates,
  getExtensionPriceEvolution,
  getExtensionProducts,
  refreshCardPrices,
  staleCardIds,
  type Extension,
  type ExtensionProduct,
} from '@/lib/data/extensions';
import { cn } from '@/lib/utils';
import { trackCardAction } from '../../cartes/actions';

const TABS = [
  { key: 'produits', label: 'Produits' },
  { key: 'cartes', label: 'Cartes' },
  { key: 'phares', label: 'Cartes phares' },
  { key: 'prix', label: 'Prix' },
  { key: 'dates', label: 'Dates' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

const CHART_COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)'];

type Props = {
  params: Promise<{ code: string }>;
  searchParams: Promise<{
    onglet?: string;
    rarete?: string;
    type?: string;
    secretes?: string;
    q?: string;
    tri?: string;
  }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const ext = await getExtension(decodeURIComponent((await params).code));
  return { title: ext?.nameFr ?? 'Extension' };
}

export default async function ExtensionPage({ params, searchParams }: Props) {
  const [{ code }, query] = await Promise.all([params, searchParams]);
  const ext = await getExtension(decodeURIComponent(code));
  if (!ext) notFound();
  const tab: TabKey = TABS.find((t) => t.key === query.onglet)?.key ?? 'produits';
  const base = `/extensions/${encodeURIComponent(ext.tcgdexId!)}`;
  const tabHref = (key: TabKey, extra: Record<string, string | undefined> = {}) => {
    const q = new URLSearchParams();
    if (key !== 'produits') q.set('onglet', key);
    for (const [k, v] of Object.entries(extra)) if (v) q.set(k, v);
    const qs = q.toString();
    return qs ? `${base}?${qs}` : base;
  };
  const counts: Record<TabKey, number | null> = {
    produits: ext._count.extensionProducts,
    cartes: ext._count.cards,
    phares: ext._count.chaseCards,
    prix: null,
    dates: null,
  };

  return (
    <FitPage>
      <ExtensionHero
        ext={ext}
        back={tab === 'cartes' || tab === 'phares' ? '/series/cartes' : '/series'}
      />

      <nav aria-label="Onglets de l’extension" className="flex shrink-0 flex-wrap gap-1.5">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={tabHref(t.key)}
            aria-current={tab === t.key ? 'page' : undefined}
            className={cn(
              'rounded-full border px-3 py-1 text-sm font-medium transition-colors hover:bg-accent',
              tab === t.key &&
                'border-primary bg-primary text-primary-foreground hover:bg-primary/90',
            )}
          >
            {t.label}
            {counts[t.key] !== null && (
              <span className="ml-1.5 text-xs opacity-70">{counts[t.key]}</span>
            )}
          </Link>
        ))}
      </nav>

      {/* Sur une page plein écran, l'onglet ouvert prend la hauteur restante et défile dedans. */}
      <div className="fit:min-h-0 fit:flex-1 fit:overflow-y-auto fit:[mask-image:linear-gradient(to_bottom,#000_calc(100%-1.75rem),transparent)] fit:pr-1 fit:pb-3">
        {tab === 'produits' && <ProductsTab ext={ext} />}
        {tab === 'cartes' && (
          <CardsTab
            ext={ext}
            rarity={query.rarete || undefined}
            type={query.type || undefined}
            secret={query.secretes === '1'}
            q={query.q || undefined}
            sort={query.tri || undefined}
            base={base}
            href={(extra) => tabHref('cartes', extra)}
          />
        )}
        {tab === 'phares' && <ChaseTab ext={ext} cardsHref={tabHref('cartes')} />}
        {tab === 'prix' && <PricesTab ext={ext} />}
        {tab === 'dates' && <DatesTab ext={ext} />}
      </div>
    </FitPage>
  );
}

/** En-tête de l'extension : code, logo, nom, série, sortie et nombre de cartes. */
function ExtensionHero({ ext, back }: { ext: Extension; back: string }) {
  const secret =
    ext.cardCountTotal && ext.cardCountOfficial !== null
      ? ext.cardCountTotal - ext.cardCountOfficial
      : 0;
  const total = ext.cardCountTotal ?? ext.cardCountOfficial ?? ext._count.cards;
  return (
    <header className="relative shrink-0 overflow-hidden rounded-3xl border bg-gradient-to-br from-card via-card to-[color-mix(in_oklab,var(--primary)_8%,var(--card))] px-5 py-5 sm:px-8 sm:py-6">
      <Link
        href={back}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft aria-hidden className="size-4" /> Retour au catalogue
      </Link>
      <div className="absolute top-5 right-5 sm:top-6 sm:right-8">
        <ShareVisual
          src={`/partage/extension/${encodeURIComponent(ext.tcgdexId!)}`}
          filename={`tcgwatch-top10-${ext.tcgdexId}`}
          label="Top 10 en visuel"
          iconOnly
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-8 gap-y-4">
        <div className="flex items-center gap-6">
          {ext.setCode && (
            <span className="rounded-md border-2 border-foreground/80 px-1.5 py-0.5 font-mono text-sm font-bold tracking-wide">
              {ext.setCode}
            </span>
          )}
          {ext.imageUrl ? (
            <SafeImg
              src={ext.imageUrl}
              alt={`Logo ${ext.nameFr}`}
              className="h-16 max-w-44 object-contain sm:h-20 sm:max-w-52"
            />
          ) : (
            ext.symbolUrl && (
              <SafeImg src={ext.symbolUrl} alt="Symbole" className="size-12 object-contain" />
            )
          )}
        </div>
        <div className="min-w-0 space-y-2">
          <h1 className="text-2xl font-bold tracking-tight">{ext.nameFr}</h1>
          {(ext.serieRef?.name ?? ext.serie) && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Layers aria-hidden className="size-4 text-gold" />
              {ext.serieRef?.name ?? ext.serie}
            </p>
          )}
          <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
            <span className="flex items-center gap-2">
              <CalendarDays aria-hidden className="size-4" />
              {ext.releaseDate ? formatDate(ext.releaseDate) : 'Date de sortie inconnue'}
              {ext.releaseDate && ext.releaseDate >= todayUtc() && (
                <Countdown date={ext.releaseDate} />
              )}
            </span>
            <span className="flex items-center gap-2">
              <Hash aria-hidden className="size-4" />
              <span>
                <span className="font-semibold text-foreground tabular-nums">{total}</span> cartes
                {secret > 0 && ` dont ${secret} secrètes`}
              </span>
            </span>
          </p>
        </div>
      </div>
    </header>
  );
}

async function ProductsTab({ ext }: { ext: Extension }) {
  const products = await getExtensionProducts(ext.id);
  if (products.length === 0) {
    return (
      <EmptyCard text="Aucun produit scellé rattaché à cette extension pour l’instant (catalogue Pokécardex)." />
    );
  }
  const ranked = products
    .filter((p): p is ExtensionProduct & { perBooster: number } => p.perBooster !== null)
    .sort((a, b) => a.perBooster - b.perBooster);
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] [&>*]:min-w-0">
      {ranked.length > 1 && (
        <Card>
          <CardHeader className="flex-col">
            <CardTitle>Comparateur des formats</CardTitle>
            <CardDescription>
              Prix par booster de chaque format achetable aujourd’hui (prix livré quand le port de
              la boutique est connu).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {ranked.map((p, i) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <Link
                    href={`/produits/${p.id}`}
                    className="min-w-0 flex-1 basis-56 truncate hover:underline"
                  >
                    {p.name}
                  </Link>
                  {i === 0 && <Badge variant="success">Le plus avantageux</Badge>}
                  <span className="text-xs text-muted-foreground">
                    {p.boosters} booster{p.boosters! > 1 ? 's' : ''} ·{' '}
                    {formatPrice(p.best!.delivered ?? p.best!.price)}
                    {p.best!.delivered !== null ? ' livré' : ''} · {p.best!.retailerName}
                  </span>
                  <span className="w-24 text-right font-semibold tabular-nums">
                    {formatPrice(p.perBooster)}
                    <span className="text-xs font-normal text-muted-foreground"> /b.</span>
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      <ul
        className={cn(
          'grid gap-3 sm:grid-cols-2',
          ranked.length <= 1 && 'xl:col-span-2 xl:grid-cols-3',
        )}
      >
        {products.map((p) => (
          <li key={p.id}>
            <Link
              href={`/produits/${p.id}`}
              className="flex h-full gap-3 rounded-xl border bg-card p-3 transition-colors hover:bg-accent/50"
            >
              <Thumb src={p.displayImage} className="size-20" />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="line-clamp-2 text-sm font-medium">{p.name}</p>
                <p className="text-xs text-muted-foreground">
                  {[
                    PRODUCT_TYPE_LABELS[p.type as ProductTypeKey] ?? p.type,
                    p.msrp !== null ? `conseillé ${formatPrice(p.msrp)}` : null,
                    p.releaseDate ? formatDate(p.releaseDate) : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {p.best ? (
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold tabular-nums">
                      {formatPrice(p.best.delivered ?? p.best.price)}
                    </span>
                    <AvailabilityBadge availability={p.best.availability} />
                    {p.perBooster !== null && (
                      <span className="text-xs text-muted-foreground">
                        {formatPrice(p.perBooster)} /booster
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {p.listings.length
                      ? 'Pas achetable actuellement'
                      : 'Aucune fiche revendeur suivie'}
                  </p>
                )}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

async function CardsTab({
  ext,
  rarity,
  type,
  secret,
  q,
  sort,
  base,
  href,
}: {
  ext: Extension;
  rarity?: string;
  type?: string;
  secret: boolean;
  q?: string;
  sort?: string;
  base: string;
  href: (extra: Record<string, string | undefined>) => string;
}) {
  const data = await getExtensionCards(ext, { rarity, type, secret, q, sort });
  if (data.total === 0) {
    return (
      <EmptyCard text="Les cartes de cette extension n’ont pas encore été importées (import TCGdex en tâche de fond)." />
    );
  }
  // Cotes manquantes ou de plus de 24 h : relues après l'affichage, visibles au passage suivant.
  const stale = staleCardIds(data.cards);
  if (stale.length) after(() => refreshCardPrices(stale).then(() => undefined));
  const returnTo = href({ rarete: rarity, type, secretes: secret ? '1' : undefined, q, tri: sort });
  const select = 'h-10 min-w-0 rounded-lg border bg-background/60 px-3 text-sm';

  return (
    <div className="space-y-5">
      <AutoSubmitForm
        action={base}
        className="space-y-3 rounded-3xl border bg-card px-5 py-4"
        aria-label="Filtres des cartes"
      >
        <input type="hidden" name="onglet" value="cartes" />
        <p className="flex items-center gap-2 text-sm font-semibold">
          <SlidersHorizontal aria-hidden className="size-4 text-gold" /> Filtres
        </p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))]">
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Rechercher une carte…"
            aria-label="Rechercher une carte"
            className={select}
          />
          <select name="rarete" defaultValue={rarity ?? ''} aria-label="Rareté" className={select}>
            <option value="">Toutes raretés</option>
            {data.rarities.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <select name="type" defaultValue={type ?? ''} aria-label="Type" className={select}>
            <option value="">Tous types</option>
            {data.types.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            name="secretes"
            defaultValue={secret ? '1' : ''}
            aria-label="Cartes secrètes"
            className={select}
            disabled={ext.cardCountOfficial === null}
          >
            <option value="">Toutes les cartes</option>
            <option value="1">Cartes secrètes</option>
          </select>
          <select
            name="tri"
            defaultValue={sort ?? 'numero'}
            aria-label="Trier par"
            className={select}
          >
            {CARD_SORTS.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <p className="text-xs text-muted-foreground">
          <span className="font-semibold text-foreground tabular-nums">
            {data.cards.length === data.total
              ? data.total
              : `${data.cards.length} sur ${data.total}`}
          </span>{' '}
          cartes{' · '}Cote Cardmarket (tendance), variation sur la moyenne 30 jours.
          {stale.length > 0 &&
            ` ${stale.length} cote${stale.length > 1 ? 's' : ''} en cours de mise à jour.`}
        </p>
        <noscript>
          <Button type="submit" size="sm">
            Filtrer
          </Button>
        </noscript>
      </AutoSubmitForm>

      {data.cards.length === 0 ? (
        <p className="rounded-2xl border py-12 text-center text-sm text-muted-foreground">
          Aucune carte pour ces filtres.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
          {data.cards.map((c) => (
            <li key={c.id} className="group/card relative">
              <Link
                href={`/cartes/${encodeURIComponent(c.id)}`}
                className="flex h-full flex-col overflow-hidden rounded-xl border bg-card transition duration-200 hover:-translate-y-1 hover:border-foreground/20 hover:bg-accent/40 hover:shadow-xl"
              >
                <span className="block aspect-[63/88] overflow-hidden bg-muted">
                  {c.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      referrerPolicy="no-referrer"
                      src={c.image}
                      alt={c.name}
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  ) : (
                    <span className="flex size-full items-center justify-center p-2 text-center text-xs text-muted-foreground">
                      Image indisponible
                    </span>
                  )}
                </span>
                <span className="flex flex-1 flex-col gap-2 px-3 pt-2.5 pb-3">
                  <span className="truncate text-[15px] font-semibold">{c.name}</span>
                  <span className="mt-auto flex items-center justify-between gap-2">
                    <span className="font-bold text-gold tabular-nums">
                      {c.price !== null ? formatPrice(c.price) : '—'}
                    </span>
                    {c.change !== null && (
                      <span
                        className={cn(
                          'rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums',
                          c.change >= 0
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                            : 'border-red-500/40 bg-red-500/15 text-red-700 dark:text-red-400',
                        )}
                        title="Cote du jour face à la moyenne des 30 derniers jours"
                      >
                        {c.change >= 0 ? '+' : ''}
                        {c.change.toFixed(1).replace('.', ',')} %
                      </span>
                    )}
                  </span>
                  {c.nameMissing && (
                    <span className="text-warning-foreground text-[11px]">Nom FR manquant</span>
                  )}
                </span>
              </Link>
              {c.tracked ? (
                <span
                  title="Carte suivie"
                  className="absolute top-2 right-2 flex size-7 items-center justify-center rounded-full bg-success text-white shadow"
                >
                  <Check aria-hidden className="size-4" />
                  <span className="sr-only">Carte suivie</span>
                </span>
              ) : (
                <form
                  action={trackCardAction.bind(null, c.id, returnTo)}
                  className="absolute top-2 right-2 opacity-0 transition-opacity group-hover/card:opacity-100 focus-within:opacity-100 max-md:opacity-100"
                >
                  <button
                    type="submit"
                    title="Suivre cette carte"
                    className="flex size-7 items-center justify-center rounded-full bg-background/85 text-foreground shadow backdrop-blur transition-colors hover:bg-primary hover:text-primary-foreground"
                  >
                    <Plus aria-hidden className="size-4" />
                    <span className="sr-only">Suivre {c.name}</span>
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

async function ChaseTab({ ext, cardsHref }: { ext: Extension; cardsHref: string }) {
  const cards = await getExtensionChaseCards(ext.id);
  if (cards.length === 0) {
    return (
      <EmptyCard
        text={
          <>
            Aucune carte suivie pour cette extension.{' '}
            <Link href={cardsHref} className="text-primary hover:underline">
              Choisir dans la liste des cartes
            </Link>
            .
          </>
        }
      />
    );
  }
  return (
    <Card>
      <CardHeader className="flex-col">
        <CardTitle>Cartes suivies</CardTitle>
        <CardDescription>
          Cotes Cardmarket relevées chaque jour (sélection automatique des mieux cotées et cartes
          ajoutées à la main).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {cards.map((c) => (
            <li key={c.tcgdexId} className="flex items-center gap-3 py-2">
              <Thumb src={c.imageUrl} className="h-14 w-10" />
              <div className="min-w-0 flex-1">
                <Link
                  href={`/cartes/${encodeURIComponent(c.tcgdexId)}`}
                  className="truncate text-sm font-medium hover:underline"
                >
                  {c.name}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {[c.rarity, c.manual ? 'ajoutée à la main' : 'sélection auto']
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <Sparkline values={c.values} />
              <div className="w-24 text-right">
                <p className="font-semibold tabular-nums">{formatPrice(c.last)}</p>
                {c.first && c.last !== null && c.values.length > 1 && (
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {formatPercent(c.last / c.first - 1)}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

async function PricesTab({ ext }: { ext: Extension }) {
  const products = await getExtensionProducts(ext.id);
  const evo = await getExtensionPriceEvolution(products);
  return (
    <Card>
      <CardHeader className="flex-col">
        <CardTitle>Displays et ETB depuis la sortie</CardTitle>
        <CardDescription>
          {evo.unit === 'pct'
            ? 'Meilleur prix achetable du jour, en écart au prix conseillé (0 % = prix conseillé).'
            : 'Meilleur prix achetable du jour, en euros (prix conseillé pas encore connu pour tous les produits).'}{' '}
          Les points mis de côté (prix aberrants) ne comptent pas.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <TrendChart
          unit={evo.unit}
          height="h-72"
          data={evo.data}
          series={evo.series.map((s, i) => ({
            key: s.id,
            label: s.name,
            color: CHART_COLORS[i % CHART_COLORS.length]!,
          }))}
          empty={
            evo.series.length === 0
              ? 'Aucun display ni ETB de cette extension n’a encore de prix relevé en boutique.'
              : 'Premier jour de relevé : la courbe apparaît dès demain (il faut au moins deux jours).'
          }
        />
      </CardContent>
    </Card>
  );
}

async function DatesTab({ ext }: { ext: Extension }) {
  const products = await getExtensionProducts(ext.id);
  const dates = await getExtensionDates(ext, products);
  return (
    <Card>
      <CardHeader className="flex-col">
        <CardTitle>Dates</CardTitle>
        <CardDescription>
          Sortie de l’extension (TCGdex), date de chaque produit (Pokécardex ou revendeur) et
          premières précommandes relevées chez les revendeurs suivis.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm">
          Sortie de l’extension :{' '}
          <span className="font-semibold">{formatDate(dates.release) || 'inconnue'}</span>
        </p>
        {dates.products.length > 0 && (
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="py-1 text-left font-normal">Produit</th>
                <th className="py-1 text-right font-normal">Sortie</th>
                <th className="hidden py-1 text-right font-normal sm:table-cell">
                  1re précommande vue
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {dates.products.map((p) => (
                <tr key={p.id}>
                  <td className="py-1.5 pr-2">
                    <Link href={`/produits/${p.id}`} className="hover:underline">
                      {p.name}
                    </Link>
                  </td>
                  <td className="py-1.5 text-right whitespace-nowrap tabular-nums">
                    {formatDate(p.releaseDate) || '—'}
                  </td>
                  <td className="hidden py-1.5 text-right whitespace-nowrap tabular-nums sm:table-cell">
                    {formatDate(p.preorderSeen) || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="text-xs text-muted-foreground">
          L’historique des changements de date arrive avec les événements séparés du calendrier.
        </p>
      </CardContent>
    </Card>
  );
}

function EmptyCard({ text }: { text: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="py-10 text-center text-sm text-muted-foreground">{text}</CardContent>
    </Card>
  );
}
