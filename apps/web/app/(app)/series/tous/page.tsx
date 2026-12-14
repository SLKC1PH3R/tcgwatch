import type { Metadata } from 'next';
import Link from 'next/link';
import { formatPrice, PRODUCT_TYPE_LABELS, PRODUCT_TYPES } from '@tcgwatch/shared';
import { AutoSubmitForm, FilterList } from '@/components/auto-submit-form';
import { PageHeader } from '@/components/page-header';
import { SafeImg } from '@/components/safe-img';
import { Button } from '@/components/ui/button';
import {
  CATALOG_PAGE,
  CATALOG_SORTS,
  getProductCatalog,
  parseCatalogFilters,
} from '@/lib/data/catalog';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Catalogue global des produits' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Libellés courts des types, pour les fiches du catalogue. */
const SHORT: Record<string, string> = {
  ETB: 'ETB',
  UPC: 'Ultra Premium Collection',
  COFFRET: 'Coffret',
  CASE: 'Case',
};

/**
 * Catalogue des produits scellés : filtres à gauche (recherche, type, extension), grille de
 * fiches avec la cote du jour et sa variation sur 30 jours.
 */
export default async function ProductCatalogPage({ searchParams }: Props) {
  const params = await searchParams;
  const f = parseCatalogFilters(params);
  const { total, products, extensions } = await getProductCatalog(f);
  const filtered = Boolean(f.q || f.types.length || f.extensions.length);
  const more = new URLSearchParams();
  if (f.q) more.set('q', f.q);
  f.types.forEach((t) => more.append('type', t));
  f.extensions.forEach((e) => more.append('ext', e));
  if (f.sort !== 'recent') more.set('tri', f.sort);
  more.set('page', String(f.page + 1));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Produits scellés"
        description="Boosters, displays, ETB, coffrets et cases de toutes les extensions, avec leur cote Cardmarket du jour."
      />
      <AutoSubmitForm
        action="/series/tous"
        className="grid gap-6 pt-2 lg:grid-cols-[16rem_minmax(0,1fr)]"
      >
        {/* ---------- Filtres ---------- */}
        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start" aria-label="Filtres">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Filtres</h2>
            {filtered && (
              <Link href="/series/tous" className="text-sm font-medium hover:underline">
                Tout effacer
              </Link>
            )}
          </div>
          <div className="space-y-2 border-t pt-5">
            <label htmlFor="cat-q" className="text-sm font-semibold">
              Rechercher
            </label>
            <input
              id="cat-q"
              type="search"
              name="q"
              defaultValue={f.q}
              placeholder="Nom du produit…"
              className="h-10 w-full rounded-lg border bg-background px-3 text-sm"
            />
          </div>
          <div role="group" aria-labelledby="cat-types" className="space-y-1 border-t pt-5">
            <p id="cat-types" className="mb-2 text-sm font-semibold">
              Type de produit
            </p>
            {PRODUCT_TYPES.filter((t) => t !== 'AUTRE').map((t) => (
              <label
                key={t}
                className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-1.5 text-sm hover:bg-accent/50"
              >
                <input
                  type="checkbox"
                  name="type"
                  value={t}
                  defaultChecked={f.types.includes(t)}
                  className="size-4 accent-primary"
                />
                {SHORT[t] ?? PRODUCT_TYPE_LABELS[t]}
              </label>
            ))}
          </div>
          <div role="group" aria-labelledby="cat-ext" className="border-t pt-5">
            <p id="cat-ext" className="mb-2 text-sm font-semibold">
              Extension
            </p>
            <FilterList
              name="ext"
              placeholder="Rechercher…"
              checked={f.extensions}
              items={extensions.map((e) => ({ value: e.id, label: e.name, count: e.count }))}
            />
          </div>
          <noscript>
            <Button type="submit" className="w-full">
              Filtrer
            </Button>
          </noscript>
        </aside>

        {/* ---------- Grille ---------- */}
        <section aria-label="Produits" className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {new Intl.NumberFormat('fr-FR').format(total)} produit{total > 1 ? 's' : ''}
            </p>
            <label className="flex items-center gap-2 text-sm">
              <span className="sr-only">Trier par</span>
              <select
                name="tri"
                defaultValue={f.sort}
                className="h-10 rounded-lg border bg-background px-3 text-sm font-medium"
              >
                {CATALOG_SORTS.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {products.length === 0 ? (
            <p className="rounded-2xl border py-16 text-center text-sm text-muted-foreground">
              Aucun produit pour ces filtres.
            </p>
          ) : (
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
              {products.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/produits/${p.id}`}
                    className="group flex h-full flex-col overflow-hidden rounded-2xl border bg-card transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-lg"
                  >
                    <span className="grid aspect-square place-items-center bg-[radial-gradient(circle_at_50%_40%,color-mix(in_oklab,var(--muted)_70%,transparent),transparent_75%)] p-4">
                      {p.image ? (
                        <SafeImg
                          src={p.image}
                          alt=""
                          className="max-h-full max-w-full object-contain drop-shadow-xl transition-transform group-hover:scale-[1.04]"
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground">Pas de photo</span>
                      )}
                    </span>
                    <span className="flex flex-1 flex-col gap-0.5 p-3.5">
                      <span className="line-clamp-2 text-sm leading-snug font-semibold">
                        {p.name}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {SHORT[p.type] ?? PRODUCT_TYPE_LABELS[p.type]}
                      </span>
                      {p.extension && (
                        <span className="truncate text-xs text-muted-foreground">
                          {p.extension}
                        </span>
                      )}
                      <span className="mt-auto flex items-center justify-between gap-2 pt-3">
                        <span
                          className={cn(
                            'font-semibold tabular-nums',
                            p.price !== null ? 'text-primary' : 'text-sm text-muted-foreground',
                          )}
                        >
                          {p.price !== null ? formatPrice(p.price) : 'Prix N/A'}
                        </span>
                        <ChangeBadge value={p.change} />
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {products.length < total && (
            <div className="flex justify-center pt-2">
              <Button asChild variant="outline">
                <Link href={`/series/tous?${more}`} scroll={false}>
                  Voir plus ({Math.min(CATALOG_PAGE, total - products.length)})
                </Link>
              </Button>
            </div>
          )}
        </section>
      </AutoSubmitForm>
    </div>
  );
}

/** Pastille de variation sur 30 jours (« +1,3 % » vert, « -8,9 % » rouge, « — »). */
function ChangeBadge({ value }: { value: number | null }) {
  if (value === null) {
    return (
      <span
        className="rounded-md border px-2 py-0.5 text-xs text-muted-foreground"
        title="Pas assez d’historique"
      >
        —
      </span>
    );
  }
  const up = value >= 0;
  return (
    <span
      title="Variation sur 30 jours"
      className={cn(
        'rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums',
        up ? 'bg-success/15 text-success' : 'bg-destructive/15 text-destructive',
      )}
    >
      {up ? '+' : ''}
      {value.toFixed(1).replace('.', ',')} %
    </span>
  );
}
