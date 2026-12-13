import { Bell, ChevronLeft, ChevronRight, ExternalLink, Minus, Plus, Trash2 } from 'lucide-react';
import { Fragment } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { after } from 'next/server';
import {
  cardListingQuery,
  cardmarketUrl,
  collectionVariants,
  formatPercent,
  formatPrice,
  toNumber,
  variantLabel,
} from '@tcgwatch/shared';
import { CardChart } from '@/components/card-chart';
import { HeroStage } from '@/components/hero-stage';
import { SaleListingDialog } from '@/components/sale-listing-dialog';
import { ShareVisual } from '@/components/share-visual';
import { FitPage } from '@/components/fit-page';
import { FormError } from '@/components/form-message';
import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getCardPage } from '@/lib/data/cards';
import { searchCards, type LocalCard } from '@/lib/data/encyclopedia';
import { fitCard, fitColumn, fitGrid, fitScroll } from '@/lib/fit';
import { PERIODS, periodOf, periodStart } from '@/lib/data/history';
import { ReportButton } from '@/components/report-button';
import { requireUser } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { prisma } from '@tcgwatch/db';
import {
  adjustOwnedCardAction,
  cancelCardSaleAction,
  setCardPurchaseAction,
} from '../../collection/cartes/actions';
import { SellCardDialog } from './sell-card-dialog';
import { followCardAction, setCardAlertAction, unfollowCardAction } from '../actions';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ erreur?: string; periode?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `Carte ${decodeURIComponent(id)}` };
}

const DAY_MS = 86_400_000;
/** Heure de la requête (fraîcheur du prix FR). */
const currentTime = () => Date.now();

export default async function CardPage({ params, searchParams }: Props) {
  const [{ id }, { erreur, periode }] = await Promise.all([params, searchParams]);
  const tcgdexId = decodeURIComponent(id);
  const user = await requireUser();
  const card = await getCardPage(tcgdexId);
  if (!card) notFound();
  const owned = card.local
    ? await prisma.ownedCard.findMany({
        where: { cardId: tcgdexId, userId: user.id },
        select: { variant: true, quantity: true, purchasePrice: true, purchasedAt: true },
      })
    : [];
  const sales = card.local
    ? await prisma.cardSale.findMany({
        where: { cardId: tcgdexId, userId: user.id },
        orderBy: { soldAt: 'desc' },
        take: 10,
      })
    : [];
  const purchaseOf = Object.fromEntries(
    owned.map((o) => [
      o.variant,
      { price: toNumber(o.purchasePrice), at: o.purchasedAt?.toISOString().slice(0, 10) ?? '' },
    ]),
  );
  // Prix d'achat moyen des exemplaires achetés à l'unité : repère sur la courbe.
  const bought = owned.filter((o) => o.purchasePrice !== null);
  const purchaseLine = bought.length
    ? bought.reduce((n, o) => n + toNumber(o.purchasePrice)! * o.quantity, 0) /
      bought.reduce((n, o) => n + o.quantity, 0)
    : null;
  const ownedBy = Object.fromEntries(owned.map((o) => [o.variant, o.quantity]));
  // Variantes de collection : la base d'une carte tout holo est rangée sous « normal ».
  const cardVariants = card.local?.variants ?? [];
  const label = (v: string) => variantLabel(v, cardVariants);
  const variants = [
    ...new Set([...collectionVariants(cardVariants), ...owned.map((o) => o.variant)]),
  ].filter((v) => VARIANT_LABELS[v]);
  const period = periodOf(periode);
  const since = periodStart(period.days);
  const history = card.history.filter((h) => h.day >= since);
  const fmt = (v: number | null | undefined) => (v != null ? String(v).replace('.', ',') : '');

  const first = history.find((h) => h.trend !== null)?.trend ?? null;
  const change = first && card.current?.trend ? card.current.trend / first - 1 : null;
  // Autres cartes du même Pokémon (premier mot du nom : « Noctali ex » → « Noctali »).
  const pokemon = card.name.split(/\s+/)[0] ?? card.name;
  const siblings = (await searchCards(pokemon)).cards
    .filter((c) => c.id !== card.tcgdexId)
    .slice(0, 12);
  const stats: {
    label: string;
    value: number | null;
    hint?: string;
    href?: string;
    /** Prix en français : mis en couleur à part. */
    fr?: boolean;
  }[] = [
    { label: 'Tendance', value: card.current?.trend ?? null },
    {
      label: 'Prix moyen',
      value: card.current?.avg ?? toNumber(card.local?.priceAvg) ?? null,
      hint: 'ventes Cardmarket',
    },
    { label: 'Prix bas', value: card.current?.low ?? null },
    { label: 'Moyenne 7 j', value: card.current?.avg7 ?? null },
    { label: 'Moyenne 30 j', value: card.current?.avg30 ?? null },
  ];
  // Prix en français : annonces eBay (relevées chaque jour pour les cartes possédées, et pour
  // celles dont on consulte la fiche).
  const fr = card.local;
  const ebayUrl = fr
    ? `https://www.ebay.fr/sch/i.html?${new URLSearchParams({
        _nkw: cardListingQuery(fr),
        _sacat: '183454',
      })}`
    : undefined;
  if (fr?.frPriceAt) {
    const count = fr.frPriceCount ?? 0;
    stats.push({
      label: 'Prix FR (eBay)',
      value: toNumber(fr.frPrice),
      hint: count
        ? `médiane de ${count} annonce${count > 1 ? 's' : ''} en français`
        : 'aucune annonce en français',
      href: ebayUrl,
      fr: true,
    });
  } else if (fr) {
    stats.push({
      label: 'Prix FR (eBay)',
      value: null,
      hint: 'relevé demandé, sous 24 h',
      href: ebayUrl,
      fr: true,
    });
  }
  // Prix en français sur CardNexus (place de marché française) : annonce la moins chère.
  if (fr?.cnFrAt) {
    const count = fr.cnFrCount ?? 0;
    stats.push({
      label: 'FR CardNexus',
      value: toNumber(fr.cnFrPrice),
      hint:
        toNumber(fr.cnFrPrice) !== null
          ? `la moins chère${count ? ` de ${count} annonce${count > 1 ? 's' : ''}` : ''}`
          : 'aucune annonce en français',
      fr: true,
    });
  }
  // Fiche consultée sans prix FR du jour : la carte entre dans le prochain relevé eBay.
  const now = currentTime();
  if (fr && (!fr.frPriceAt || now - fr.frPriceAt.getTime() > DAY_MS)) {
    const requested = fr.frRequestedAt?.getTime() ?? 0;
    if (now - requested > DAY_MS / 2) {
      after(() =>
        prisma.card.update({ where: { id: fr.id }, data: { frRequestedAt: new Date() } }).then(
          () => undefined,
          () => undefined,
        ),
      );
    }
  }
  const cardmarketFr = cardmarketUrl({}, card.name);

  return (
    <FitPage>
      <PageHeader
        title={card.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {card.setName &&
              (card.setId ? (
                <Link
                  href={`/extensions/${encodeURIComponent(card.setId)}?onglet=cartes`}
                  className="font-medium text-primary hover:underline"
                >
                  {card.setName}
                </Link>
              ) : (
                <span>{card.setName}</span>
              ))}
            <span className="text-muted-foreground">
              ·{' '}
              {card.local
                ? `n° ${card.local.localId}${card.local.release.cardCountOfficial ? `/${card.local.release.cardCountOfficial}` : ''}`
                : card.tcgdexId}
            </span>
            {card.rarity && <Badge variant="outline">{card.rarity}</Badge>}
            {card.tracked && (
              <Badge variant="info">
                {card.tracked.manual ? 'Suivie' : 'Carte phare (sélection automatique)'}
              </Badge>
            )}
          </span>
        }
        actions={
          <>
            <ShareVisual
              src={`/partage/carte/${encodeURIComponent(card.tcgdexId)}`}
              filename={`tcgwatch-${card.tcgdexId}`}
            />
            {user.role !== 'ADMIN' ? null : card.tracked ? (
              <form action={unfollowCardAction.bind(null, card.tcgdexId)}>
                <Button type="submit" variant="outline">
                  <Trash2 /> Ne plus suivre
                </Button>
              </form>
            ) : (
              <form action={followCardAction.bind(null, card.tcgdexId)}>
                <Button type="submit">
                  <Plus /> Suivre cette carte
                </Button>
              </form>
            )}
          </>
        }
      />
      <FormError message={erreur} />

      <div
        className={cn(
          fitGrid,
          'lg:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,20rem)_minmax(0,1fr)_20rem]',
        )}
      >
        {/* La carte en grand, dans un cadre ajusté à sa hauteur. */}
        <HeroStage className="px-6 py-8 lg:self-start">
          {card.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              referrerPolicy="no-referrer"
              src={card.image}
              alt={card.name}
              className="h-auto w-[84%] max-w-64 -rotate-3 rounded-[4.5%/3.2%] shadow-[0_30px_60px_-20px_rgb(0_0_0/0.6),0_0_50px_-8px_color-mix(in_oklab,var(--primary)_50%,transparent)]"
            />
          ) : (
            <div className="aspect-[63/88] w-full max-w-60 -rotate-3 rounded-xl border bg-muted" />
          )}
        </HeroStage>

        <div className={fitColumn}>
          <div
            className={cn(
              'card-frame grid shrink-0 grid-cols-2 gap-px overflow-hidden rounded-[1.375rem] border bg-border shadow-(--card-shadow)',
              stats.length > 6
                ? 'sm:grid-cols-4'
                : stats.length > 4
                  ? 'sm:grid-cols-3'
                  : 'sm:grid-cols-4',
            )}
          >
            {stats.map((s, i) => (
              <div key={s.label} className="min-w-0 bg-card px-5 py-4">
                <p className="label-mono text-muted-foreground">{s.label}</p>
                <p
                  className={cn(
                    'mt-1.5 font-display text-xl font-bold tabular-nums',
                    i === 0 && 'text-primary',
                    s.fr && 'text-info',
                  )}
                >
                  {formatPrice(s.value)}
                </p>
                {s.hint && (
                  <p className="truncate text-[11px] text-muted-foreground" title={s.hint}>
                    {s.href ? (
                      <a
                        href={s.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-foreground hover:underline"
                      >
                        {s.hint}
                      </a>
                    ) : (
                      s.hint
                    )}
                  </p>
                )}
              </div>
            ))}
          </div>
          <Card className={cn(fitCard, 'fit:flex-1')}>
            <CardHeader className="flex-col">
              <CardTitle>Cotes Cardmarket</CardTitle>
              <CardDescription>
                Guide des prix Cardmarket, toutes langues et états confondus (Cardmarket ne publie
                pas de cote par langue : une carte rare en français s’y vend souvent plus cher)
                {card.tracked
                  ? ' — relevé chaque jour.'
                  : ' — suivez la carte pour garder son historique.'}
                {change !== null &&
                  ` ${period.days ? `Sur ${period.label}` : 'Depuis le premier relevé'} : ${formatPercent(change)}.`}
              </CardDescription>
              <a
                href={cardmarketFr}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
              >
                <ExternalLink aria-hidden className="size-3.5" /> Voir les offres en français sur
                Cardmarket
              </a>
              <nav aria-label="Période" className="flex flex-wrap gap-1">
                {PERIODS.map((p) => (
                  <Link
                    key={p.key}
                    href={`/cartes/${encodeURIComponent(card.tcgdexId)}?periode=${p.key}`}
                    scroll={false}
                    aria-current={p.key === period.key ? 'true' : undefined}
                    className={cn(
                      'rounded-full border px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-accent',
                      p.key === period.key && 'border-ink bg-ink text-ink-foreground hover:bg-ink',
                    )}
                  >
                    {p.label}
                  </Link>
                ))}
              </nav>
            </CardHeader>
            <CardContent className="fit:min-h-0 fit:flex-1">
              <CardChart data={history} purchase={purchaseLine} />
            </CardContent>
          </Card>
          {siblings.length > 0 && (
            <Card className={cn(fitCard, 'shrink-0')}>
              <CardHeader className="items-center">
                <CardTitle>Autres cartes {pokemon}</CardTitle>
                <Link
                  href={`/cartes?q=${encodeURIComponent(pokemon)}`}
                  className="text-sm text-primary hover:underline"
                >
                  Toutes ›
                </Link>
              </CardHeader>
              <CardContent>
                <ul className="flex [scrollbar-width:thin] gap-2 overflow-x-auto pb-1">
                  {siblings.map((c) => (
                    <li key={c.id} className="w-20 shrink-0 fit:w-[4.5rem]">
                      <Link
                        href={`/cartes/${encodeURIComponent(c.id)}`}
                        title={`${c.name} · ${c.setName}`}
                        className="block"
                      >
                        {c.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            referrerPolicy="no-referrer"
                            src={c.image}
                            alt={c.name}
                            loading="lazy"
                            className="aspect-[63/88] w-full rounded-md border bg-muted object-cover transition-transform hover:scale-[1.04]"
                          />
                        ) : (
                          <span className="block aspect-[63/88] w-full rounded-md border bg-muted" />
                        )}
                        <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                          {c.setName}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>

        <Card className={cn(fitCard, 'lg:col-span-2 xl:col-span-1')}>
          <CardHeader>
            <CardTitle>Détails</CardTitle>
          </CardHeader>
          <CardContent className={cn('space-y-4', fitScroll)}>
            {card.local && <CardFacts card={card.local} />}
            {card.local && (
              <div className="space-y-2 rounded-xl border bg-card p-3">
                <p className="text-sm font-semibold">Dans ma collection</p>
                <ul className="space-y-1.5">
                  {variants.map((v) => (
                    <li key={v} className="flex items-center justify-between gap-2 text-sm">
                      <span className="text-muted-foreground">{label(v)}</span>
                      <span className="flex items-center gap-1">
                        <form action={adjustOwnedCardAction.bind(null, tcgdexId, -1, v)}>
                          <Button
                            type="submit"
                            size="icon"
                            variant="ghost"
                            className="size-7"
                            disabled={!ownedBy[v]}
                            aria-label={`Retirer une ${label(v)}`}
                          >
                            <Minus />
                          </Button>
                        </form>
                        <span className="w-6 text-center font-bold tabular-nums">
                          {ownedBy[v] ?? 0}
                        </span>
                        <form action={adjustOwnedCardAction.bind(null, tcgdexId, 1, v)}>
                          <Button
                            type="submit"
                            size="icon"
                            variant="ghost"
                            className="size-7"
                            aria-label={`Ajouter une ${label(v)}`}
                          >
                            <Plus />
                          </Button>
                        </form>
                      </span>
                    </li>
                  ))}
                </ul>
                {owned.length > 0 && (
                  <div className="space-y-2 border-t pt-2">
                    <p className="text-xs text-muted-foreground">
                      Prix d’achat par exemplaire, si vous l’avez achetée à l’unité (laissez vide
                      pour une carte tirée d’un booster ou d’un lot).
                    </p>
                    {owned.map((o) => {
                      const p = purchaseOf[o.variant]!;
                      const now = card.current?.trend ?? null;
                      return (
                        <form
                          key={o.variant}
                          action={setCardPurchaseAction.bind(null, tcgdexId, o.variant)}
                          className="space-y-1"
                        >
                          <p className="text-xs font-semibold">
                            {label(o.variant)} · {o.quantity} ex.
                            {p.price !== null && now !== null && (
                              <span
                                className={cn(
                                  'ml-2 font-normal',
                                  now >= p.price ? 'text-success' : 'text-destructive',
                                )}
                              >
                                {now >= p.price ? '+' : ''}
                                {formatPrice((now - p.price) * o.quantity)} depuis l’achat
                              </span>
                            )}
                          </p>
                          <div className="flex items-center gap-1.5">
                            <Input
                              name="purchasePrice"
                              inputMode="decimal"
                              placeholder="Prix payé (u.)"
                              aria-label={`Prix payé par exemplaire (${label(o.variant)})`}
                              defaultValue={fmt(p.price)}
                              className="h-8 min-w-0 flex-1"
                            />
                            <Input
                              name="purchasedAt"
                              type="date"
                              aria-label="Date d’achat"
                              defaultValue={p.at}
                              className="h-8 w-36"
                            />
                            <Button type="submit" size="sm" variant="outline" className="h-8">
                              OK
                            </Button>
                          </div>
                        </form>
                      );
                    })}
                  </div>
                )}
                {owned.length > 0 && card.local && (
                  <SaleListingDialog
                    item={{
                      kind: 'card',
                      name: card.name,
                      number: `${card.local.localId}${card.local.release.cardCountOfficial ? `/${card.local.release.cardCountOfficial}` : ''}`,
                      setName: card.setName,
                      rarity: card.rarity,
                    }}
                    variants={owned.map((o) => ({
                      key: o.variant,
                      label: o.variant === 'normal' ? null : label(o.variant),
                    }))}
                    references={[
                      ...(toNumber(card.local.frPrice) !== null
                        ? [{ label: 'eBay FR', value: toNumber(card.local.frPrice)! }]
                        : []),
                      ...(card.current?.trend != null
                        ? [{ label: 'Cardmarket (tendance)', value: card.current.trend }]
                        : []),
                      ...(card.current?.avg30 != null
                        ? [{ label: 'Cardmarket (moyenne 30 j)', value: card.current.avg30 }]
                        : []),
                    ]}
                  />
                )}
                {owned.length > 0 && (
                  <SellCardDialog
                    cardId={tcgdexId}
                    name={card.name}
                    owned={owned.map((o) => ({
                      variant: o.variant,
                      label: label(o.variant),
                      quantity: o.quantity,
                    }))}
                    suggestedPrice={toNumber(card.local.frPrice) ?? card.current?.trend ?? null}
                    today={new Date().toISOString().slice(0, 10)}
                  />
                )}
                {sales.length > 0 && (
                  <div className="space-y-1.5 border-t pt-2">
                    <p className="flex items-center justify-between text-xs font-semibold">
                      Ventes
                      <Link href="/collection/bilan" className="font-normal text-primary">
                        Bilan des reventes
                      </Link>
                    </p>
                    <ul className="space-y-1">
                      {sales.map((s) => {
                        const proceeds =
                          toNumber(s.salePrice)! * s.quantity - toNumber(s.saleFees)!;
                        return (
                          <li key={s.id} className="flex items-center gap-2 text-xs">
                            <span className="min-w-0 flex-1">
                              {s.quantity} × {label(s.variant)} ·{' '}
                              {s.soldAt.toLocaleDateString('fr-FR', { timeZone: 'UTC' })}
                              {s.saleChannel && ` · ${s.saleChannel}`}
                            </span>
                            <b className="tabular-nums">{formatPrice(proceeds)}</b>
                            <form action={cancelCardSaleAction.bind(null, s.id)}>
                              <Button
                                type="submit"
                                size="icon"
                                variant="ghost"
                                className="size-6 text-muted-foreground hover:text-destructive"
                                aria-label="Annuler cette vente (les cartes reviennent dans la collection)"
                                title="Annuler la vente"
                              >
                                <Trash2 />
                              </Button>
                            </form>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            )}
            {card.tracked && user.role === 'ADMIN' && (
              <div className="space-y-3 rounded-xl border bg-popover/40 p-3">
                <div className="space-y-1">
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    <Bell className="size-4" /> Alertes de prix
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Prévenir quand la tendance Cardmarket du relevé quotidien passe sous ou
                    au-dessus d’un seuil (une alerte par jour au plus). Laisser vide pour ne pas
                    être prévenu.
                  </p>
                </div>
                <div>
                  <form
                    action={setCardAlertAction.bind(null, card.tcgdexId)}
                    className="flex flex-wrap items-end gap-3"
                  >
                    <div className="space-y-1.5">
                      <Label htmlFor="alertBelow">Sous (€)</Label>
                      <Input
                        id="alertBelow"
                        name="alertBelow"
                        inputMode="decimal"
                        placeholder="ex. 80"
                        defaultValue={fmt(card.tracked.alertBelow)}
                        className="w-32"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="alertAbove">Au-dessus de (€)</Label>
                      <Input
                        id="alertAbove"
                        name="alertAbove"
                        inputMode="decimal"
                        placeholder="ex. 150"
                        defaultValue={fmt(card.tracked.alertAbove)}
                        className="w-32"
                      />
                    </div>
                    <Button type="submit">Enregistrer</Button>
                  </form>
                </div>
              </div>
            )}
            <a
              href={`https://www.tcgdex.dev/cards/${encodeURIComponent(card.tcgdexId)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              Fiche TCGdex <ExternalLink className="size-3" />
            </a>
            <ReportButton
              cardId={card.tcgdexId}
              subject={`Carte ${card.tcgdexId}`}
              className="ml-4"
            />
          </CardContent>
        </Card>
      </div>
    </FitPage>
  );
}

const VARIANT_LABELS: Record<string, string> = {
  normal: 'Normale',
  reverse: 'Reverse',
  holo: 'Holo',
  firstEdition: '1re édition',
};

/** Fiche de l'encyclopédie : illustrateur, types, variantes, cartes voisines. */
function CardFacts({ card }: { card: LocalCard }) {
  const rows = [
    { label: 'Série', value: card.release.serieRef?.name ?? null },
    { label: 'Catégorie', value: card.category },
    { label: 'Types', value: card.types.join(', ') || null },
    { label: 'Illustrateur', value: card.illustrator },
    {
      label: 'Variantes',
      value: card.variants.map((v) => VARIANT_LABELS[v] ?? v).join(', ') || null,
    },
  ].filter((r) => r.value);
  return (
    <div className="space-y-3 text-sm">
      {card.nameMissing && (
        <p className="text-xs text-muted-foreground">
          Nom FR manquant dans TCGdex : nom anglais affiché.
        </p>
      )}
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        {rows.map((r) => (
          <Fragment key={r.label}>
            <dt className="text-muted-foreground">{r.label}</dt>
            <dd>{r.value}</dd>
          </Fragment>
        ))}
      </dl>
      <nav aria-label="Cartes voisines" className="flex justify-between gap-2 text-xs">
        {card.prev ? (
          <Link
            href={`/cartes/${encodeURIComponent(card.prev.id)}`}
            className="flex min-w-0 items-center gap-1 hover:underline"
          >
            <ChevronLeft className="size-3 shrink-0" />
            <span className="truncate">
              {card.prev.localId} · {card.prev.name}
            </span>
          </Link>
        ) : (
          <span />
        )}
        {card.next && (
          <Link
            href={`/cartes/${encodeURIComponent(card.next.id)}`}
            className="flex min-w-0 items-center gap-1 text-right hover:underline"
          >
            <span className="truncate">
              {card.next.localId} · {card.next.name}
            </span>
            <ChevronRight className="size-3 shrink-0" />
          </Link>
        )}
      </nav>
    </div>
  );
}
