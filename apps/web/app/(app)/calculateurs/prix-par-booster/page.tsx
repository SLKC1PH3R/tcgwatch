import { ExternalLink } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { prisma } from '@tcgwatch/db';
import { boosterCount, formatPercent, formatPrice, toNumber } from '@tcgwatch/shared';
import { FitPage } from '@/components/fit-page';
import { PageHeader } from '@/components/page-header';
import { SafeImg } from '@/components/safe-img';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireUser } from '@/lib/auth';
import { getListingLows } from '@/lib/data/price-records';
import { getFormatComparison } from '@/lib/data/release';
import { fitCard, fitScroll } from '@/lib/fit';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Prix par booster' };

type Props = { searchParams: Promise<{ extension?: string }> };

/**
 * Comparateur des formats d'une extension (display, demi-display, ETB, tripack, coffrets…) :
 * le prix par booster de la meilleure offre du jour, face au prix public conseillé et au plus
 * bas jamais relevé.
 */
export default async function PerBoosterPage({ searchParams }: Props) {
  await requireUser();
  const { extension } = await searchParams;
  // Extensions récentes qui ont des produits scellés.
  const releases = await prisma.release.findMany({
    where: { tcgdexId: { not: null }, extensionProducts: { some: {} } },
    orderBy: { releaseDate: { sort: 'desc', nulls: 'last' } },
    take: 16,
    select: { id: true, tcgdexId: true, nameFr: true, imageUrl: true, symbolUrl: true },
  });
  const current = releases.find((r) => r.tcgdexId === extension) ?? releases[0];
  const [offers, products] = current
    ? await Promise.all([
        getFormatComparison({ id: current.id, name: current.nameFr }),
        prisma.product.findMany({
          where: { extensionId: current.id },
          select: {
            id: true,
            name: true,
            type: true,
            msrp: true,
            imageUrl: true,
            listings: { select: { id: true } },
          },
        }),
      ])
    : [[], []];
  const lows = await getListingLows(products.flatMap((p) => p.listings.map((l) => l.id)));
  const info = new Map(
    products.map((p) => {
      const boosters = boosterCount(p.name, p.type);
      const low = Math.min(...p.listings.map((l) => lows.get(l.id)?.price ?? Infinity));
      const msrp = toNumber(p.msrp);
      return [
        p.id,
        {
          image: p.imageUrl,
          msrpPer: boosters && msrp ? msrp / boosters : null,
          lowPer: boosters && Number.isFinite(low) ? low / boosters : null,
        },
      ];
    }),
  );
  // Formats sans offre achetable aujourd'hui (pour mémoire, avec le prix conseillé).
  const unavailable = products.filter(
    (p) => boosterCount(p.name, p.type) && !offers.some((o) => o.productId === p.id),
  );
  const cheapest = offers[0]?.perBooster ?? null;

  return (
    <FitPage>
      <PageHeader
        title="Prix par booster"
        description="Pour une extension, le prix d’un booster selon le format acheté : la meilleure offre du jour (port compris quand il est connu), le prix public conseillé et le plus bas jamais relevé."
      />
      <div className="flex shrink-0 gap-1.5 overflow-x-auto pb-1">
        {releases.map((r) => (
          <Link
            key={r.id}
            href={`/calculateurs/prix-par-booster?extension=${r.tcgdexId}`}
            aria-current={r.id === current?.id ? 'page' : undefined}
            className={cn(
              'flex shrink-0 items-center gap-2 rounded-full border px-3 py-1 text-sm font-medium whitespace-nowrap transition-colors hover:bg-accent',
              r.id === current?.id && 'border-ink bg-ink text-ink-foreground hover:bg-ink',
            )}
          >
            {r.symbolUrl && <SafeImg src={r.symbolUrl} alt="" className="size-4 object-contain" />}
            {r.nameFr}
          </Link>
        ))}
      </div>
      <Card className={cn(fitCard, 'pb-0')}>
        <CardHeader className="shrink-0">
          <CardTitle>{current?.nameFr ?? 'Aucune extension'}</CardTitle>
          <CardDescription>
            {offers.length > 0
              ? `${offers.length} format${offers.length > 1 ? 's' : ''} achetable${offers.length > 1 ? 's' : ''} aujourd’hui, du moins cher au plus cher par booster.`
              : 'Aucun format achetable aujourd’hui dans les boutiques suivies.'}
          </CardDescription>
        </CardHeader>
        <CardContent className={cn('px-0', fitScroll)}>
          <ul className="divide-y">
            {offers.map((o, i) => {
              const extra = info.get(o.productId);
              return (
                <li
                  key={o.productId}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 px-6 py-3"
                >
                  <Link
                    href={`/produits/${o.productId}`}
                    className="flex min-w-0 flex-1 basis-72 items-center gap-3"
                  >
                    <SafeImg
                      src={extra?.image ?? null}
                      alt=""
                      className="size-12 shrink-0 rounded-lg bg-muted object-contain"
                    />
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 text-sm font-semibold">
                        <span className="truncate hover:underline">{o.name}</span>
                        {i === 0 && <Badge variant="success">Le moins cher</Badge>}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {o.boosters} booster{o.boosters > 1 ? 's' : ''} · {formatPrice(o.price)}
                        {o.delivered ? ' livré' : ''} chez {o.retailerName}
                      </p>
                    </div>
                  </Link>
                  <div className="w-36 text-right text-xs text-muted-foreground tabular-nums">
                    {extra?.msrpPer != null && (
                      <p>
                        Prix public {formatPrice(extra.msrpPer)}
                        <span
                          className={cn(
                            'ml-1 font-semibold',
                            o.perBooster <= extra.msrpPer ? 'text-success' : 'text-destructive',
                          )}
                        >
                          {formatPercent(o.perBooster / extra.msrpPer - 1)}
                        </span>
                      </p>
                    )}
                    {extra?.lowPer != null && <p>Plus bas vu {formatPrice(extra.lowPer)}</p>}
                  </div>
                  <div className="w-28 text-right tabular-nums">
                    <p className="text-lg font-bold">
                      {formatPrice(o.perBooster)}
                      <span className="text-xs font-normal text-muted-foreground"> /b.</span>
                    </p>
                    {cheapest !== null && i > 0 && (
                      <p className="text-xs text-muted-foreground">
                        +{formatPrice(o.perBooster - cheapest)} /b.
                      </p>
                    )}
                  </div>
                  <Button asChild size="sm" variant={i === 0 ? 'default' : 'secondary'}>
                    <a href={o.url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink /> Acheter
                    </a>
                  </Button>
                </li>
              );
            })}
            {unavailable.map((p) => {
              const extra = info.get(p.id);
              return (
                <li
                  key={p.id}
                  className="flex items-center gap-3 px-6 py-2 text-sm text-muted-foreground"
                >
                  <Link
                    href={`/produits/${p.id}`}
                    className="min-w-0 flex-1 truncate hover:underline"
                  >
                    {p.name}
                  </Link>
                  <span className="text-xs">
                    Indisponible
                    {extra?.msrpPer != null && ` · prix public ${formatPrice(extra.msrpPer)} /b.`}
                  </span>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>
    </FitPage>
  );
}
