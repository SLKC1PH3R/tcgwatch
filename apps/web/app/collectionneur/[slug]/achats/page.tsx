import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { formatDate, formatPercent, formatPrice } from '@tcgwatch/shared';
import { BrandLogo } from '@/components/brand-logo';
import { SafeImg } from '@/components/safe-img';
import { getPublicPurchases } from '@/lib/data/profile';
import { accentColor } from '@/lib/profile-accents';
import { cn } from '@/lib/utils';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ tri?: string }> };

const load = cache((slug: string) => getPublicPurchases(slug));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = await load(slug);
  if (!p) return { title: 'Page introuvable' };
  return {
    title: `Achats de cartes de ${p.name}`,
    description: `${p.singles.length} cartes achetées à l’unité : prix payé, valeur du jour et plus-value.`,
  };
}

const SORTS = {
  gain: 'Plus-value',
  pct: 'Rendement',
  value: 'Valeur',
  date: 'Date d’achat',
} as const;
type Sort = keyof typeof SORTS;

/**
 * Page publique des cartes achetées à l'unité d'un collectionneur (activée dans « Mon profil ») :
 * prix payé, cote Cardmarket du jour et plus-value, carte par carte et au total.
 */
export default async function PublicPurchasesPage({ params, searchParams }: Props) {
  const [{ slug }, { tri }] = await Promise.all([params, searchParams]);
  const p = await load(slug);
  if (!p) notFound();
  const sort: Sort = tri && tri in SORTS ? (tri as Sort) : 'gain';
  const rows = [...p.singles].sort((a, b) => {
    if (sort === 'pct') return b.cm / b.paid - a.cm / a.paid;
    if (sort === 'value') return b.cm - a.cm;
    if (sort === 'date') return (b.purchasedAt?.getTime() ?? 0) - (a.purchasedAt?.getTime() ?? 0);
    return b.cm - b.paid - (a.cm - a.paid);
  });
  const gain = p.total.cm - p.total.paid;
  const accent = accentColor(p.accent);
  const copies = p.singles.reduce((n, s) => n + s.quantity, 0);

  return (
    <main className="mx-auto min-h-dvh max-w-5xl space-y-8 px-4 py-8 sm:px-6">
      <header className="space-y-5">
        <BrandLogo />
        <div className="space-y-2">
          <Link
            href={`/collectionneur/${slug}`}
            className="label-mono hover:underline"
            style={{ color: accent }}
          >
            ← Collection de {p.name}
          </Link>
          <h1 className="w-fit text-grad font-display text-3xl leading-[1.05] font-black tracking-[-0.035em] md:text-[2.75rem]">
            Cartes achetées à l’unité
          </h1>
          <p className="text-muted-foreground">
            Prix payé face à la cote Cardmarket du jour (toutes langues), carte par carte.
          </p>
        </div>
        <div className="card-frame grid gap-px overflow-hidden rounded-[1.375rem] border bg-border sm:grid-cols-4">
          {[
            { label: 'Cartes', value: String(copies) },
            { label: 'Prix payé', value: formatPrice(p.total.paid) },
            { label: 'Valeur du jour', value: formatPrice(p.total.cm) },
            {
              label: 'Plus-value',
              value: `${gain >= 0 ? '+' : ''}${formatPrice(gain)}`,
              hint: p.total.paid ? formatPercent(gain / p.total.paid) : undefined,
              tone: gain >= 0 ? 'text-success' : 'text-destructive',
            },
          ].map((k) => (
            <div key={k.label} className="bg-card px-5 py-4">
              <p className="label-mono text-muted-foreground">{k.label}</p>
              <p className={cn('mt-1.5 font-display text-2xl font-bold tabular-nums', k.tone)}>
                {k.value}
              </p>
              {k.hint && <p className={cn('text-xs', k.tone)}>{k.hint}</p>}
            </div>
          ))}
        </div>
      </header>

      <nav aria-label="Trier" className="flex flex-wrap items-center gap-1.5 text-sm">
        <span className="mr-1 text-muted-foreground">Trier par</span>
        {(Object.keys(SORTS) as Sort[]).map((k) => (
          <Link
            key={k}
            href={k === 'gain' ? `/collectionneur/${slug}/achats` : `?tri=${k}`}
            aria-current={sort === k ? 'page' : undefined}
            className={cn(
              'rounded-full border px-3 py-1.5 font-medium transition-colors hover:bg-accent',
              sort === k && 'border-ink bg-ink text-ink-foreground hover:bg-ink',
            )}
          >
            {SORTS[k]}
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <p className="rounded-2xl border p-10 text-center text-muted-foreground">
          Aucune carte achetée à l’unité pour l’instant.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {rows.map((s) => {
            const g = s.cm - s.paid;
            return (
              <li
                key={s.id}
                className="flex items-center gap-4 rounded-2xl border bg-card p-3 shadow-(--card-shadow)"
              >
                <SafeImg
                  src={s.image}
                  alt=""
                  className="aspect-[63/88] w-16 shrink-0 rounded-lg bg-muted object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {s.name}{' '}
                    <span className="font-normal text-muted-foreground">· {s.localId}</span>
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {s.release}
                    {s.purchasedAt && ` · acheté le ${formatDate(s.purchasedAt)}`}
                  </p>
                  <p className="mt-1 text-sm tabular-nums">
                    <b>{formatPrice(s.cm)}</b>
                    <span className="text-muted-foreground">
                      {' '}
                      / payé {s.quantity > 1 ? `${s.quantity} × ` : ''}
                      {formatPrice(s.unitPrice)}
                    </span>
                  </p>
                </div>
                <div
                  className={cn(
                    'shrink-0 text-right font-display font-bold tabular-nums',
                    g >= 0 ? 'text-success' : 'text-destructive',
                  )}
                >
                  {g >= 0 ? '+' : ''}
                  {formatPrice(g)}
                  <span className="block text-xs font-normal">
                    {s.paid ? formatPercent(g / s.paid) : '—'}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-center text-xs text-muted-foreground">
        Page partagée depuis TCGWatch. Les cotes changent chaque jour.
      </p>
    </main>
  );
}
