import { Search } from 'lucide-react';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { fold, formatPrice } from '@tcgwatch/shared';
import { PageHeader } from '@/components/page-header';
import { PriceSourceToggle } from '@/components/price-source-toggle';
import { SafeImg } from '@/components/safe-img';
import { Button } from '@/components/ui/button';
import { getSeries, type SerieWithSets } from '@/lib/data/encyclopedia';
import { parsePriceSource, PRICE_COOKIE, type PriceSource } from '@/lib/price-source';

/**
 * Catalogue par extension : toutes les extensions, série par série (de la plus récente à la
 * plus ancienne), chacune par son logo. `cartes` : un clic ouvre ses cartes (avec la valeur de
 * l'extension) ; `produits` : ses produits scellés (avec leur nombre).
 */
export async function ExtensionCatalog({ mode, q }: { mode: 'cartes' | 'produits'; q?: string }) {
  const [{ main, side }, jar] = await Promise.all([getSeries(), cookies()]);
  const priceSource = parsePriceSource(jar.get(PRICE_COOKIE)?.value);
  const needle = q?.trim() ? fold(q.trim()) : null;
  const keep = (s: SerieWithSets) =>
    needle
      ? {
          ...s,
          releases: s.releases.filter(
            (r) =>
              fold(r.nameFr).includes(needle) ||
              (r.setCode && fold(r.setCode).includes(needle)) ||
              fold(s.name).includes(needle),
          ),
        }
      : s;
  const series = [...main, ...side].map(keep).filter((s) => s.releases.length > 0);
  const sets = series.reduce((n, s) => n + s.releases.length, 0);

  return (
    <div className="space-y-8">
      <PageHeader
        title={mode === 'cartes' ? 'Catalogue des cartes' : 'Catalogue des produits'}
        description={
          mode === 'cartes'
            ? 'Toutes les extensions Pokémon JCC en français, du Set de Base aux dernières sorties : un clic ouvre leurs cartes.'
            : 'Les produits scellés rangés par extension : un clic ouvre les displays, ETB, coffrets et cases de l’extension.'
        }
        actions={mode === 'cartes' ? <PriceSourceToggle current={priceSource} /> : undefined}
      />
      <div className="flex flex-wrap items-center gap-3">
        <form
          action={mode === 'cartes' ? '/series/cartes' : '/series'}
          className="relative w-full max-w-md"
        >
          <Search
            aria-hidden
            className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Rechercher une extension…"
            aria-label="Rechercher une extension"
            className="h-11 w-full rounded-xl border bg-background pr-3 pl-10 text-sm"
          />
        </form>
        {mode === 'cartes' && (
          <form action="/cartes" className="flex gap-2">
            <input
              name="q"
              placeholder="Ou un Pokémon : Dracaufeu…"
              aria-label="Rechercher les cartes d’un Pokémon"
              className="h-11 w-56 rounded-xl border bg-background px-3 text-sm"
            />
            <Button type="submit" variant="outline" className="h-11">
              Cartes
            </Button>
          </form>
        )}
        {needle && (
          <p className="text-sm text-muted-foreground">
            {sets} extension{sets > 1 ? 's' : ''}
          </p>
        )}
      </div>

      {series.length === 0 ? (
        <p className="rounded-2xl border py-16 text-center text-sm text-muted-foreground">
          {needle ? 'Aucune extension trouvée.' : 'Encyclopédie en cours d’import (TCGdex).'}
        </p>
      ) : (
        series.map((s) => (
          <SerieSection key={s.id} serie={s} priceSource={priceSource} mode={mode} />
        ))
      )}
    </div>
  );
}

function SerieSection({
  serie,
  priceSource,
  mode,
}: {
  serie: SerieWithSets;
  priceSource: PriceSource;
  mode: 'cartes' | 'produits';
}) {
  const years = serie.releases
    .map((r) => r.releaseDate?.getUTCFullYear())
    .filter((y): y is number => !!y);
  const span = years.length
    ? Math.min(...years) === Math.max(...years)
      ? `${years[0]}`
      : `${Math.min(...years)}-${Math.max(...years)}`
    : null;
  return (
    <section
      aria-labelledby={`serie-${serie.id}`}
      className="rounded-3xl border bg-card/60 p-5 sm:p-7"
    >
      <h2 id={`serie-${serie.id}`} className="mb-5 font-display text-xl font-bold">
        {serie.name}{' '}
        {span && <span className="text-base font-normal text-muted-foreground">({span})</span>}
      </h2>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
        {serie.releases.map((r) => {
          const value = priceSource === 'ebay' ? r.cardsValueFr : r.cardsValue;
          const products = r._count.extensionProducts;
          return (
            <li key={r.id}>
              <Link
                href={`/extensions/${encodeURIComponent(r.tcgdexId!)}${mode === 'cartes' ? '?onglet=cartes' : ''}`}
                className="group relative flex h-36 flex-col items-center justify-center gap-2 rounded-2xl border bg-background/60 p-4 transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-lg"
                title={r.nameFr}
              >
                {r.setCode && (
                  <span className="absolute top-3 left-3 rounded border px-1.5 text-[11px] font-bold tracking-wide">
                    {r.setCode}
                  </span>
                )}
                {r.imageUrl ? (
                  <SafeImg
                    src={r.imageUrl}
                    alt={r.nameFr}
                    className="max-h-20 max-w-[85%] object-contain transition-transform group-hover:scale-105"
                  />
                ) : r.symbolUrl ? (
                  <SafeImg src={r.symbolUrl} alt="" className="size-12 object-contain" />
                ) : null}
                <span
                  className={
                    r.imageUrl ? 'sr-only' : 'line-clamp-2 text-center text-sm font-semibold'
                  }
                >
                  {r.nameFr}
                </span>
                {mode === 'cartes' && value ? (
                  <span className="absolute right-3 bottom-2.5 text-[11px] text-muted-foreground">
                    {priceSource === 'ebay' ? 'eBay FR ' : ''}
                    {formatPrice(value)}
                  </span>
                ) : null}
                {mode === 'produits' && products > 0 && (
                  <span className="absolute right-3 bottom-2.5 text-[11px] text-muted-foreground">
                    {products} produit{products > 1 ? 's' : ''}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
