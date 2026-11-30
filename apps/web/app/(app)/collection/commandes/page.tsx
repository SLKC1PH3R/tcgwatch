import { Check, ExternalLink, PackageCheck, Trash2, Truck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { prisma } from '@tcgwatch/db';
import { formatDate, formatPrice, todayUtc, toNumber } from '@tcgwatch/shared';
import { FitPage } from '@/components/fit-page';
import { FormSuccess } from '@/components/form-message';
import { KeyStrip } from '@/components/key-strip';
import { PageHeader } from '@/components/page-header';
import { SafeImg } from '@/components/safe-img';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { requireUser } from '@/lib/auth';
import { latestMarketPrices } from '@/lib/data/collection';
import { getProductOptions } from '@/lib/data/products';
import { fitCard, fitScroll } from '@/lib/fit';
import { cn } from '@/lib/utils';
import {
  deleteOrderAction,
  receiveOrderAction,
  setOrderExpectedAction,
  setOrderShippedAction,
} from './actions';
import { OrderDialog } from './order-dialog';

export const metadata: Metadata = { title: 'Commandes en cours' };

const DAY_MS = 86_400_000;

type Props = { searchParams: Promise<{ recue?: string }> };

/** « Dans 3 jours », « aujourd'hui », « en retard de 2 jours ». */
function due(days: number): string {
  if (days === 0) return 'aujourd’hui';
  if (days === 1) return 'demain';
  if (days > 1) return `dans ${days} jours`;
  return `en retard de ${-days} jour${days < -1 ? 's' : ''}`;
}

/**
 * Commandes et précommandes de scellé pas encore reçues : montant engagé, livraisons attendues,
 * cote actuelle du produit, et réception en un clic (la commande passe dans « Mon scellé »).
 */
export default async function OrdersPage({ searchParams }: Props) {
  const user = await requireUser();
  const { recue } = await searchParams;
  const today = todayUtc();
  const todayKey = today.toISOString().slice(0, 10);
  const [orders, received, market, products] = await Promise.all([
    prisma.productOrder.findMany({
      where: { userId: user.id, receivedAt: null },
      include: { product: { select: { id: true, name: true, imageUrl: true, msrp: true } } },
      orderBy: [{ expectedAt: { sort: 'asc', nulls: 'last' } }, { orderedAt: 'asc' }],
    }),
    recue
      ? prisma.productOrder.findFirst({
          where: { id: recue, userId: user.id, receivedAt: { not: null } },
          select: { product: { select: { name: true } } },
        })
      : null,
    latestMarketPrices(),
    getProductOptions(),
  ]);

  const rows = orders.map((o) => {
    const unit = toNumber(o.unitPrice)!;
    const shipping = toNumber(o.shipping) ?? 0;
    const total = unit * o.quantity + shipping;
    const value = market.get(o.productId)?.price ?? null;
    const days = o.expectedAt
      ? Math.round((o.expectedAt.getTime() - today.getTime()) / DAY_MS)
      : null;
    return {
      ...o,
      unit,
      total,
      value,
      days,
      gain: value !== null ? value * o.quantity - total : null,
    };
  });
  const committed = rows.reduce((n, r) => n + r.total, 0);
  const valued = rows.filter((r) => r.gain !== null);
  const gain = valued.reduce((n, r) => n + r.gain!, 0);
  const late = rows.filter((r) => r.days !== null && r.days < 0 && !r.shippedAt).length;
  const next = rows.find((r) => r.days !== null && r.days >= 0);

  return (
    <FitPage>
      <PageHeader
        title="Commandes en cours"
        description="Vos commandes et précommandes de scellé pas encore reçues. À la réception, un clic les ajoute à « Mon scellé » avec leur prix."
        actions={<OrderDialog products={products} today={todayKey} />}
      />
      {received && (
        <div className="shrink-0">
          <FormSuccess message={`« ${received.product.name} » est maintenant dans Mon scellé.`} />
        </div>
      )}
      {rows.length > 0 && (
        <KeyStrip
          items={[
            {
              label: 'En cours',
              value: `${rows.length} commande${rows.length > 1 ? 's' : ''}`,
              hint: late > 0 ? `${late} en retard` : 'Aucune en retard',
              hintClass: late > 0 ? 'text-destructive' : undefined,
            },
            {
              label: 'Montant engagé',
              value: formatPrice(committed),
              hint: 'Port compris',
            },
            {
              label: 'Cote actuelle',
              value: valued.length > 0 ? `${gain >= 0 ? '+' : ''}${formatPrice(gain)}` : '—',
              valueClass:
                valued.length > 0 ? (gain >= 0 ? 'text-success' : 'text-destructive') : undefined,
              hint:
                valued.length > 0
                  ? `Sur ${valued.length} produit${valued.length > 1 ? 's' : ''} déjà coté${valued.length > 1 ? 's' : ''}`
                  : 'Pas encore de cote',
            },
            {
              label: 'Prochaine livraison',
              value: next ? formatDate(next.expectedAt) : '—',
              hint: next ? `${next.product.name} · ${due(next.days!)}` : 'Aucune date prévue',
            },
          ]}
        />
      )}
      <Card className={cn(fitCard, 'pb-0')}>
        <CardHeader className="shrink-0">
          <CardTitle>À recevoir</CardTitle>
          <CardDescription>Triées par date de livraison attendue.</CardDescription>
        </CardHeader>
        <CardContent className={cn('px-0', fitScroll)}>
          {rows.length === 0 ? (
            <p className="px-6 py-8 text-sm text-muted-foreground">
              Aucune commande en cours. Ajoutez une précommande pour suivre sa date de sortie et ce
              qu’elle vaut déjà.
            </p>
          ) : (
            <ul className="divide-y">
              {rows.map((r) => {
                const isLate = r.days !== null && r.days < 0 && !r.shippedAt;
                return (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-6 py-3">
                    <Link
                      href={`/produits/${r.product.id}`}
                      className="flex min-w-0 flex-1 basis-72 items-center gap-3"
                    >
                      <SafeImg
                        src={r.product.imageUrl}
                        alt=""
                        className="size-14 shrink-0 rounded-lg bg-muted object-contain"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold hover:underline">
                          {r.product.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {r.preorder ? 'Précommande' : 'Commande'}
                          {r.store ? ` chez ${r.store}` : ''} le {formatDate(r.orderedAt)}
                          {r.notes ? ` · ${r.notes}` : ''}
                        </p>
                        <p className="flex flex-wrap items-center gap-x-2 text-xs">
                          {r.shippedAt ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-info">
                              <Truck className="size-3.5" /> Expédiée le {formatDate(r.shippedAt)}
                            </span>
                          ) : r.expectedAt ? (
                            <span
                              className={cn(
                                'font-semibold',
                                isLate ? 'text-destructive' : 'text-foreground',
                              )}
                            >
                              Attendue le {formatDate(r.expectedAt)} ({due(r.days!)})
                            </span>
                          ) : (
                            <span className="text-muted-foreground">Livraison non datée</span>
                          )}
                        </p>
                      </div>
                    </Link>
                    <div className="w-32 text-right tabular-nums">
                      <p className="text-sm font-semibold">{formatPrice(r.total)}</p>
                      <p className="text-xs text-muted-foreground">
                        {r.quantity > 1 ? `${r.quantity} × ${formatPrice(r.unit)}` : 'port compris'}
                      </p>
                      {r.value !== null && (
                        <p
                          className={cn(
                            'text-xs font-semibold',
                            r.gain! >= 0 ? 'text-success' : 'text-destructive',
                          )}
                          title="Cote actuelle du produit face au prix payé"
                        >
                          cote {formatPrice(r.value)}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <form action={receiveOrderAction.bind(null, r.id)}>
                        <Button type="submit" size="sm">
                          <PackageCheck /> Reçue
                        </Button>
                      </form>
                      {r.shippedAt ? (
                        <>
                          {r.trackingUrl && (
                            <Button asChild size="sm" variant="outline">
                              <a href={r.trackingUrl} target="_blank" rel="noreferrer">
                                <ExternalLink /> Suivi
                              </a>
                            </Button>
                          )}
                          <form action={setOrderShippedAction.bind(null, r.id)}>
                            <input type="hidden" name="annuler" value="1" />
                            <Button type="submit" size="sm" variant="ghost">
                              Pas expédiée
                            </Button>
                          </form>
                        </>
                      ) : (
                        <details className="group relative">
                          <summary className="inline-flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-md border px-3 text-sm font-medium hover:bg-accent">
                            <Truck className="size-4" /> Expédiée…
                          </summary>
                          <div className="absolute right-0 z-20 mt-1 w-72 space-y-2 rounded-xl border bg-popover p-3 shadow-lg">
                            <form
                              action={setOrderShippedAction.bind(null, r.id)}
                              className="space-y-2"
                            >
                              <Input
                                name="suivi"
                                placeholder="Lien de suivi (facultatif)"
                                aria-label="Lien de suivi"
                                className="h-8"
                              />
                              <Button type="submit" size="sm" className="w-full">
                                <Check /> Marquer expédiée
                              </Button>
                            </form>
                            <form
                              action={setOrderExpectedAction.bind(null, r.id)}
                              className="flex gap-2 border-t pt-2"
                            >
                              <Input
                                name="date"
                                type="date"
                                defaultValue={r.expectedAt?.toISOString().slice(0, 10)}
                                aria-label="Nouvelle date de livraison"
                                className="h-8"
                              />
                              <Button type="submit" size="sm" variant="outline">
                                Reporter
                              </Button>
                            </form>
                          </div>
                        </details>
                      )}
                      <form action={deleteOrderAction.bind(null, r.id)}>
                        <Button
                          type="submit"
                          size="icon"
                          variant="ghost"
                          aria-label="Supprimer la commande (annulée)"
                          title="Supprimer (commande annulée)"
                          className="size-8 text-muted-foreground"
                        >
                          <Trash2 />
                        </Button>
                      </form>
                    </div>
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
