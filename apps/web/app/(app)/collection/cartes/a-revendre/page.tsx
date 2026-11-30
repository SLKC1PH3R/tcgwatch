import type { Metadata } from 'next';
import Link from 'next/link';
import { prisma } from '@tcgwatch/db';
import { tcgdexAsset } from '@tcgwatch/market';
import { formatPrice, toNumber } from '@tcgwatch/shared';
import { FitPage } from '@/components/fit-page';
import { PageHeader } from '@/components/page-header';
import { SafeImg } from '@/components/safe-img';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireUser } from '@/lib/auth';
import { fitCard, fitScroll } from '@/lib/fit';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'À revendre en France' };

/** Écarts minimaux proposés (eBay FR au moins x % au-dessus de Cardmarket). */
const GAPS = [20, 30, 50, 100] as const;
/** En dessous de ce prix eBay FR, l'écart ne couvre pas les frais d'envoi. */
const MIN_FR = 5;

type Props = { searchParams: Promise<{ ecart?: string }> };

/**
 * Cartes possédées nettement plus chères sur eBay en français que sur Cardmarket : les
 * meilleures candidates à la revente en France (ou à garder, leur valeur FR est plus haute).
 */
export default async function ResalePage({ searchParams }: Props) {
  const user = await requireUser();
  const { ecart } = await searchParams;
  const gap = GAPS.find((g) => String(g) === ecart) ?? 30;

  const owned = await prisma.ownedCard.findMany({
    where: {
      userId: user.id,
      quantity: { gt: 0 },
      variant: 'normal',
      card: { frPrice: { gte: MIN_FR }, priceTrend: { gt: 0 } },
    },
    select: {
      quantity: true,
      purchasePrice: true,
      lotId: true,
      card: {
        select: {
          id: true,
          localId: true,
          name: true,
          rarity: true,
          imageUrl: true,
          priceTrend: true,
          frPrice: true,
          frPriceLow: true,
          frPriceCount: true,
          release: { select: { nameFr: true } },
        },
      },
    },
  });

  const rows = owned
    .map((o) => {
      const cm = toNumber(o.card.priceTrend)!;
      const fr = toNumber(o.card.frPrice)!;
      return {
        ...o.card,
        quantity: o.quantity,
        paid: o.lotId ? null : toNumber(o.purchasePrice),
        cm,
        fr,
        low: toNumber(o.card.frPriceLow),
        ratio: fr / cm - 1,
        gain: (fr - cm) * o.quantity,
      };
    })
    .filter((r) => r.ratio * 100 >= gap)
    .sort((a, b) => b.gain - a.gain);
  const totalGain = rows.reduce((n, r) => n + r.gain, 0);

  return (
    <FitPage>
      <PageHeader
        title="À revendre en France"
        description="Vos cartes bien plus chères sur eBay en français que sur Cardmarket. Le prix eBay est la médiane des annonces en cours (prix demandés, pas des ventes) : vérifiez les ventes conclues avant de fixer votre prix."
      />
      <Card className={cn(fitCard, 'pb-0')}>
        <CardHeader className="shrink-0 flex-wrap gap-y-3">
          <div className="min-w-0 space-y-1">
            <CardTitle>
              {rows.length} carte{rows.length > 1 ? 's' : ''}
            </CardTitle>
            <CardDescription>
              {rows.length > 0 ? (
                <>
                  Écart total ≈ <b className="text-foreground">{formatPrice(totalGain)}</b> en
                  vendant en France plutôt qu’à la cote Cardmarket (cartes à plus de{' '}
                  {formatPrice(MIN_FR)} sur eBay).
                </>
              ) : (
                `Aucune carte avec un écart d’au moins ${gap} % (et plus de ${formatPrice(MIN_FR)} sur eBay). Seules les cartes déjà relevées sur eBay FR sont comparées.`
              )}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-sm text-muted-foreground">Écart</span>
            {GAPS.map((g) => (
              <Link
                key={g}
                href={`/collection/cartes/a-revendre?ecart=${g}`}
                aria-current={gap === g ? 'page' : undefined}
                className={cn(
                  'rounded-full border px-3 py-1 text-sm font-medium transition-colors hover:bg-accent',
                  gap === g && 'border-ink bg-ink text-ink-foreground hover:bg-ink',
                )}
              >
                +{g} %
              </Link>
            ))}
          </div>
        </CardHeader>
        <CardContent className={cn('px-0', fitScroll)}>
          {rows.length > 0 && (
            <ul className="divide-y">
              {rows.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/cartes/${encodeURIComponent(r.id)}`}
                    className="flex items-center gap-3 px-6 py-2 transition-colors hover:bg-accent"
                  >
                    <SafeImg
                      src={tcgdexAsset(r.imageUrl ?? undefined, '/low.webp') ?? null}
                      alt=""
                      className="h-14 w-10 shrink-0 rounded bg-muted object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {r.name}
                        {r.quantity > 1 && (
                          <span className="font-normal text-muted-foreground"> ×{r.quantity}</span>
                        )}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {r.release.nameFr} · n° {r.localId}
                        {r.rarity ? ` · ${r.rarity}` : ''}
                        {r.paid !== null && r.paid > 0 && ` · payée ${formatPrice(r.paid)}`}
                      </p>
                    </div>
                    <div className="hidden w-28 shrink-0 text-right text-xs text-muted-foreground tabular-nums sm:block">
                      <p>Cardmarket {formatPrice(r.cm)}</p>
                      {r.frPriceCount !== null && (
                        <p>
                          {r.frPriceCount} annonce{r.frPriceCount > 1 ? 's' : ''}
                          {r.low !== null && `, dès ${formatPrice(r.low)}`}
                        </p>
                      )}
                    </div>
                    <div className="w-24 shrink-0 text-right tabular-nums">
                      <p className="text-sm font-semibold">{formatPrice(r.fr)}</p>
                      <p className="text-xs font-semibold text-success">
                        +{Math.round(r.ratio * 100)} %
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </FitPage>
  );
}
