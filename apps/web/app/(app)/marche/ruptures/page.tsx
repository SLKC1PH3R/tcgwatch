import type { Metadata } from 'next';
import Link from 'next/link';
import {
  formatDate,
  formatPrice,
  PRODUCT_TYPE_LABELS,
  type ProductTypeKey,
} from '@tcgwatch/shared';
import { FitPage } from '@/components/fit-page';
import { PageHeader } from '@/components/page-header';
import { SafeImg } from '@/components/safe-img';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireUser } from '@/lib/auth';
import { latestMarketPrices } from '@/lib/data/collection';
import { getStockOuts } from '@/lib/data/price-records';
import { fitCard, fitScroll } from '@/lib/fit';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Ruptures en cours' };

const WINDOWS = [3, 7, 14] as const;

type Props = { searchParams: Promise<{ jours?: string }> };

/**
 * Produits qui disparaissent de plusieurs boutiques en même temps : achetables ces derniers
 * jours, épuisés maintenant. Souvent le signe d'une hausse à venir sur l'occasion.
 */
export default async function StockOutsPage({ searchParams }: Props) {
  await requireUser();
  const { jours } = await searchParams;
  const days = WINDOWS.find((d) => String(d) === jours) ?? 7;
  const [rows, market] = await Promise.all([getStockOuts(days), latestMarketPrices()]);

  return (
    <FitPage>
      <PageHeader
        title="Ruptures en cours"
        description="Produits achetables ces derniers jours et désormais épuisés dans au moins deux boutiques suivies. Une rupture large précède souvent une hausse sur le marché de l’occasion."
      />
      <Card className={cn(fitCard, 'pb-0')}>
        <CardHeader className="shrink-0 flex-wrap gap-y-3">
          <div className="min-w-0 space-y-1">
            <CardTitle>
              {rows.length} produit{rows.length > 1 ? 's' : ''}
            </CardTitle>
            <CardDescription>
              Les plus touchés d’abord : part des boutiques qui l’avaient et ne l’ont plus.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-sm text-muted-foreground">Achetable il y a moins de</span>
            {WINDOWS.map((d) => (
              <Link
                key={d}
                href={`/marche/ruptures?jours=${d}`}
                aria-current={days === d ? 'page' : undefined}
                className={cn(
                  'rounded-full border px-3 py-1 text-sm font-medium transition-colors hover:bg-accent',
                  days === d && 'border-ink bg-ink text-ink-foreground hover:bg-ink',
                )}
              >
                {d} j
              </Link>
            ))}
          </div>
        </CardHeader>
        <CardContent className={cn('px-0', fitScroll)}>
          {rows.length === 0 ? (
            <p className="px-6 py-8 text-sm text-muted-foreground">
              Aucune rupture : pas de produit épuisé dans au moins deux boutiques sur cette période.
            </p>
          ) : (
            <ul className="divide-y">
              {rows.map((r) => {
                const cote = market.get(r.product.id)?.price ?? null;
                const total = r.gone.length + r.stillBuyable.length;
                return (
                  <li key={r.product.id}>
                    <Link
                      href={`/produits/${r.product.id}`}
                      className="flex flex-wrap items-center gap-x-4 gap-y-2 px-6 py-3 transition-colors hover:bg-accent"
                    >
                      <div className="flex min-w-0 flex-1 basis-72 items-center gap-3">
                        <SafeImg
                          src={r.product.imageUrl}
                          alt=""
                          className="size-14 shrink-0 rounded-lg bg-muted object-contain"
                        />
                        <div className="min-w-0 space-y-0.5">
                          <p className="truncate text-sm font-semibold">{r.product.name}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {PRODUCT_TYPE_LABELS[r.product.type as ProductTypeKey] ??
                              r.product.type}{' '}
                            · épuisé chez {r.gone.map((g) => g.retailer).join(', ')}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {r.stillBuyable.length > 0
                              ? `Encore chez ${r.stillBuyable.map((s) => s.retailer).join(', ')}${r.cheapest !== null ? ` dès ${formatPrice(r.cheapest)}` : ''}`
                              : 'Plus disponible dans aucune boutique suivie'}{' '}
                            · dernier vu en stock le {formatDate(r.latest)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="w-28 text-right text-xs text-muted-foreground tabular-nums">
                          {r.msrp !== null && <p>Prix public {formatPrice(r.msrp)}</p>}
                          {cote !== null && (
                            <p className="font-semibold text-foreground">
                              Occasion {formatPrice(cote)}
                            </p>
                          )}
                        </div>
                        <Badge variant={r.stillBuyable.length === 0 ? 'destructive' : 'warning'}>
                          {r.gone.length}/{total} épuisé{r.gone.length > 1 ? 's' : ''}
                        </Badge>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </FitPage>
  );
}
