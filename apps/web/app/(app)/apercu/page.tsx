import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { prisma } from '@tcgwatch/db';
import { formatDate, formatPercent, formatPrice } from '@tcgwatch/shared';
import { getEnv } from '@tcgwatch/shared/env';
import { PriceSourceToggle } from '@/components/price-source-toggle';
import { Sparkline } from '@/components/sparkline';
import { Card, CardContent } from '@/components/ui/card';
import { ago, ALERT_STYLE } from '@/lib/alerts';
import { requireUser } from '@/lib/auth';
import { getCollection, getCollectionHistory } from '@/lib/data/collection';
import { PRICE_COOKIE, parsePriceSource } from '@/lib/price-source';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Aperçu' };

/** Heure de la requête (commandes à venir). */
const currentTime = () => new Date();

/**
 * Aperçu en un coup d'œil, pensé pour l'appli installée (raccourci de l'icône) : valeur de la
 * collection, évolution sur 30 jours, dernières alertes et prochaine livraison.
 */
export default async function GlancePage() {
  const user = await requireUser();
  const now = currentTime();
  const source = parsePriceSource((await cookies()).get(PRICE_COOKIE)?.value);
  const [collection, history, alerts, order] = await Promise.all([
    getCollection(user.id, source),
    getCollectionHistory(user.id, 30, source),
    prisma.alertEvent.findMany({
      where: { userId: user.id, muted: false },
      orderBy: { createdAt: 'desc' },
      take: 6,
      select: { id: true, type: true, title: true, createdAt: true, url: true, acknowledged: true },
    }),
    prisma.productOrder.findFirst({
      where: { userId: user.id, receivedAt: null, expectedAt: { gte: now } },
      orderBy: { expectedAt: 'asc' },
      select: { expectedAt: true, product: { select: { name: true } } },
    }),
  ]);
  const host = new URL(getEnv().APP_URL).host;
  const v = collection.valuation;
  const values = history.map((p) => p.value);
  const first = values[0] ?? null;
  // Évolution lue sur la même courbe que le graphique (premier et dernier point).
  const last = values.at(-1) ?? null;
  const change = first && last !== null && values.length > 1 ? last / first - 1 : null;

  return (
    <div className="mx-auto max-w-md space-y-4">
      <Card className="py-0">
        <CardContent className="space-y-3 px-5 py-5">
          <div className="flex items-center justify-between gap-3">
            <p className="label-mono text-muted-foreground">Ma collection</p>
            <PriceSourceToggle current={source} />
          </div>
          <p className="font-display text-4xl font-black tabular-nums">
            {formatPrice(v.estimatedValue)}
          </p>
          <p className="flex flex-wrap gap-x-3 text-sm">
            <span className={v.unrealizedGain >= 0 ? 'text-success' : 'text-destructive'}>
              {v.unrealizedGain >= 0 ? '+' : ''}
              {formatPrice(v.unrealizedGain)} de plus-value
            </span>
            {change !== null && (
              <span className={cn(change >= 0 ? 'text-success' : 'text-destructive')}>
                {formatPercent(change)} sur 30 j
              </span>
            )}
          </p>
          {values.length > 1 && <Sparkline values={values} width={320} height={48} />}
          <p className="text-xs text-muted-foreground">
            Scellé {formatPrice(v.sealed.estimatedValue)} · cartes {formatPrice(v.cards.value)}{' '}
            {source === 'ebay' ? '(prix eBay FR, à défaut cote Cardmarket)' : '(cote Cardmarket)'}
          </p>
        </CardContent>
      </Card>

      {order?.expectedAt && (
        <Link
          href="/collection/commandes"
          className="block rounded-xl border bg-card px-5 py-3 text-sm transition-colors hover:bg-accent"
        >
          <span className="block label-mono text-muted-foreground">Prochaine livraison</span>
          <span className="font-semibold">{order.product.name}</span> · le{' '}
          {formatDate(order.expectedAt)}
        </Link>
      )}

      <Card className="py-0">
        <CardContent className="px-0 py-2">
          <div className="flex items-center justify-between px-5 py-2">
            <p className="label-mono text-muted-foreground">Dernières alertes</p>
            <Link href="/alertes" className="text-xs font-semibold text-primary">
              Toutes
            </Link>
          </div>
          {alerts.length === 0 ? (
            <p className="px-5 pb-3 text-sm text-muted-foreground">Aucune alerte.</p>
          ) : (
            <ul className="divide-y">
              {alerts.map((a) => (
                <li key={a.id}>
                  <Link
                    href={localPath(a.url, host)}
                    className="block px-5 py-2.5 transition-colors hover:bg-accent"
                  >
                    <p className={cn('truncate text-sm', !a.acknowledged && 'font-semibold')}>
                      {a.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {ALERT_STYLE[a.type]?.label ?? a.type} · {ago(a.createdAt)}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/** Lien interne d'une alerte (adresse complète du site → chemin), sinon la page Alertes. */
function localPath(url: string | null, host: string): string {
  if (!url) return '/alertes';
  if (url.startsWith('/')) return url;
  try {
    const u = new URL(url);
    return u.host === host ? u.pathname + u.search : '/alertes';
  } catch {
    return '/alertes';
  }
}
