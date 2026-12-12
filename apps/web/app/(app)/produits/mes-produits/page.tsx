import { ExternalLink, MapPin, Trash2 } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { formatPercent, formatPrice } from '@tcgwatch/shared';
import { FitPage } from '@/components/fit-page';
import { FormError } from '@/components/form-message';
import { PageHeader } from '@/components/page-header';
import { Thumb } from '@/components/thumb';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  getFollowChoices,
  getMyProducts,
  getRestockFollows,
  type MyListing,
  type RestockFollow,
  type MyProduct,
  type Verdict,
} from '@/lib/data/my-products';
import { fitCard, fitColumn, fitGrid, fitScroll } from '@/lib/fit';
import { ago } from '@/lib/time';
import { cn } from '@/lib/utils';
import { removeMyProductAction, saveMyProductAction } from './actions';
import { AddMyProduct } from './add-product';
import { requireUser } from '@/lib/auth';
import { getFollowScope } from '@/lib/follows';
import { FollowScope } from '@/components/follow-scope';

export const metadata: Metadata = { title: 'Mes produits suivis' };

const VERDICT: Record<Verdict, { label: string; variant: 'success' | 'warning' | 'secondary' }> = {
  shop: { label: 'Bon prix en boutique', variant: 'success' },
  cardmarket: { label: 'Bon prix sur Cardmarket', variant: 'success' },
  close: { label: 'Proche du bon prix', variant: 'warning' },
  above: { label: 'Au-dessus du bon prix', variant: 'secondary' },
  unknown: { label: 'Pas encore de prix', variant: 'secondary' },
};

const fmtInput = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));

type Props = { searchParams: Promise<{ erreur?: string; ajouter?: string; ebay?: string }> };

/**
 * Mes produits : les produits à acheter au « bon prix » choisi (ex. ETB à 55 € de prix public,
 * bon prix sous 130 €). Pour chacun : meilleure offre en boutique, cote Cardmarket, annonces
 * eBay récentes (API officielle) et recherches préremplies Leboncoin / Vinted / eBay /
 * Cardmarket. Alertes dès qu'une source passe sous le bon prix.
 */
export default async function MyProductsPage({ searchParams }: Props) {
  const { erreur, ajouter, ebay: ebayFilter } = await searchParams;
  const user = await requireUser();
  const [{ products, listings }, restocks, scope, choices] = await Promise.all([
    getMyProducts(user.id),
    getRestockFollows(user.id),
    getFollowScope(user),
    getFollowChoices(user.id),
  ]);
  // Venu du bouton « Ajouter aux suivis » d'une fiche : produit présélectionné, nom de
  // recherche prérempli (modifiable), curseur sur le bon prix.
  const preselected = ajouter && choices.some((o) => o.id === ajouter) ? ajouter : undefined;
  const ebay = Boolean(process.env.EBAY_CLIENT_ID && process.env.EBAY_CLIENT_SECRET);
  const good = products.filter((p) => p.verdict === 'shop' || p.verdict === 'cardmarket');
  const fresh = listings.filter((l) => !l.auction && l.total <= l.target);
  const underOnly = ebayFilter === 'sous';
  const below = listings.filter((l) => l.total <= l.target);
  const shownListings = underOnly ? below : listings;

  return (
    <FitPage>
      <PageHeader
        title="Mes produits suivis"
        description="Les produits que vous voulez acheter : une alerte dès leur retour en stock, ou dès qu’une boutique, Cardmarket ou une annonce eBay passe sous votre « bon prix »."
        actions={<AddMyProduct products={choices} preselected={preselected} />}
      />
      <FormError message={erreur} />
      <FollowScope followAll={scope.followAll} mine={scope.mine} className="shrink-0" />

      <div className="grid shrink-0 gap-3 sm:grid-cols-3">
        <Tile
          label="Produits suivis"
          value={String(products.length + restocks.length)}
          hint={`${products.length} à un bon prix · ${restocks.length} en retour en stock`}
        />
        <Tile
          label="Sous votre bon prix maintenant"
          value={String(good.length)}
          valueClass={good.length ? 'text-success' : undefined}
          hint={good.map((p) => p.name).join(' · ') || 'aucun pour le moment'}
        />
        <Tile
          label="Annonces eBay sous le bon prix"
          value={ebay ? String(fresh.length) : '—'}
          hint={ebay ? 'achat immédiat, port compris' : 'clés eBay non configurées'}
        />
      </div>

      <div className={cn(fitGrid, 'lg:grid-cols-[minmax(0,1fr)_26rem]')}>
        {/* Ma liste : ajout en haut, produits qui défilent dessous */}
        <Card
          id="ajouter"
          className={cn(
            fitCard,
            'scroll-mt-24',
            preselected && 'border-primary ring-1 ring-primary',
          )}
        >
          <CardHeader>
            <CardTitle>
              Ma liste{' '}
              <span className="font-sans text-sm text-muted-foreground">
                · {products.length + restocks.length}
              </span>
            </CardTitle>
            <CardDescription className="w-full">
              Exemple : un ETB à 55 € de prix public est un bon achat sous 130 €. Sans bon prix,
              vous êtes simplement alerté de son retour en stock.
            </CardDescription>
          </CardHeader>
          <CardContent className={cn('space-y-6', fitScroll)}>
            {products.length === 0 && restocks.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-10 text-center">
                <p className="text-sm text-muted-foreground">
                  Aucun produit pour l’instant : choisissez une extension, puis un produit, et dites
                  si vous voulez son retour en stock ou un bon prix.
                </p>
                <AddMyProduct products={choices} />
              </div>
            ) : (
              <>
                {products.length > 0 && (
                  <section aria-label="À un bon prix" className="space-y-3">
                    <h3 className="text-sm font-semibold text-muted-foreground">
                      À un bon prix · {products.length}
                    </h3>
                    <ul className="space-y-3">
                      {products.map((p) => (
                        <ProductRow key={p.id} p={p} />
                      ))}
                    </ul>
                  </section>
                )}
                {restocks.length > 0 && (
                  <section aria-label="Retour en stock" className="space-y-3">
                    <h3 className="text-sm font-semibold text-muted-foreground">
                      Alerte de retour en stock · {restocks.length}
                    </h3>
                    <ul className="space-y-2">
                      {restocks.map((r) => (
                        <RestockRow key={r.id} r={r} />
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}
          </CardContent>
        </Card>

        {/* Annonces eBay */}
        <div className={fitColumn}>
          <Card className={cn(fitCard, 'fit:flex-1')}>
            <CardHeader>
              <CardTitle>Dernières annonces eBay</CardTitle>
              <CardDescription className="w-full">
                Annonces neuves en France, jusqu’à 25 % au-dessus du bon prix, relevées toutes les
                20 minutes par l’API officielle d’eBay{ebay ? '' : ' (pas encore active)'}.
              </CardDescription>
              {ebay && listings.length > 0 && (
                <nav aria-label="Filtrer les annonces" className="flex flex-wrap gap-1.5 pt-1">
                  {[
                    { label: 'Tous', count: listings.length, on: !underOnly, to: '' },
                    { label: 'Sous le prix', count: below.length, on: underOnly, to: '?ebay=sous' },
                  ].map((f) => (
                    <Link
                      key={f.label}
                      href={`/produits/mes-produits${f.to}`}
                      scroll={false}
                      aria-current={f.on ? 'true' : undefined}
                      className={cn(
                        'inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors hover:bg-accent',
                        f.on &&
                          'border-primary bg-primary text-primary-foreground hover:bg-primary/90',
                      )}
                    >
                      {f.label}
                      <span className="tabular-nums opacity-70">{f.count}</span>
                    </Link>
                  ))}
                </nav>
              )}
            </CardHeader>
            <CardContent className={cn('space-y-4', fitScroll)}>
              {!ebay ? (
                <p className="text-sm text-muted-foreground">
                  Pour l’activer : créez une application gratuite sur{' '}
                  <a
                    href="https://developer.ebay.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline"
                  >
                    developer.ebay.com
                  </a>
                  , puis renseignez <code>EBAY_CLIENT_ID</code> et <code>EBAY_CLIENT_SECRET</code>{' '}
                  (clés « Production ») dans les variables d’environnement du web et du worker.
                  Facultatif : <code>EBAY_PICKUP_POSTCODE</code> pour les remises en main propre
                  autour de chez vous.
                </p>
              ) : shownListings.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  {underOnly
                    ? 'Aucune annonce sous votre bon prix pour l’instant.'
                    : 'Aucune annonce trouvée pour l’instant.'}
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {shownListings.map((l) => (
                    <ListingRow key={l.id} l={l} />
                  ))}
                </ul>
              )}
              <p className="text-xs leading-relaxed text-muted-foreground">
                Leboncoin et Vinted n’ont pas d’accès ouvert et interdisent la lecture automatique
                de leurs annonces : TCGWatch ouvre leurs recherches préremplies (les plus récentes
                d’abord, jusqu’à votre bon prix). Pour être prévenu en quelques minutes, ouvrez le
                lien puis « Sauvegarder la recherche » (Leboncoin) ou « Sauvegarder » (Vinted) avec
                les notifications activées. La cote Cardmarket vient du guide des prix quotidien («
                à partir de », toutes langues).
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </FitPage>
  );
}

function ProductRow({ p }: { p: MyProduct }) {
  const v = VERDICT[p.verdict];
  const gap = (price: number | null) =>
    price === null ? null : (
      <span className={cn('text-xs', price <= p.target ? 'text-success' : 'text-muted-foreground')}>
        {formatPercent(price / p.target - 1)} vs bon prix
      </span>
    );
  return (
    <li id={`p-${p.id}`} className="scroll-mt-24 rounded-xl border bg-popover/40 p-4">
      <div className="flex flex-wrap gap-4">
        <Thumb src={p.image} className="size-16 shrink-0" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={v.variant}>{v.label}</Badge>
            {p.category && <Badge variant="outline">{p.category.label}</Badge>}
          </div>
          <Link href={`/produits/${p.id}`} className="block font-semibold hover:underline">
            {p.name}
          </Link>
          <p className="text-xs text-muted-foreground">Recherche d’annonces : « {p.query} »</p>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm xl:grid-cols-4">
        <Stat label="Votre bon prix">
          <span className="font-display text-lg font-bold text-primary">
            {formatPrice(p.target)}
          </span>
          <span className="text-xs text-muted-foreground">
            {p.msrp !== null
              ? `prix public ${formatPrice(p.msrp)} · ×${p.targetVsMsrp!.toLocaleString('fr-FR', { maximumFractionDigits: 2 })}`
              : 'prix public inconnu'}
          </span>
        </Stat>
        <Stat label="Meilleure boutique">
          <span className="font-display text-lg font-bold">{formatPrice(p.bestOffer)}</span>
          <span className="text-xs text-muted-foreground">
            {p.bestRetailer ? (
              <a
                href={p.bestUrl!}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline"
              >
                {p.bestRetailer}
              </a>
            ) : (
              'pas en vente'
            )}
          </span>
          {gap(p.bestOffer)}
        </Stat>
        <Stat label="Cardmarket, à partir de">
          <span className="font-display text-lg font-bold">{formatPrice(p.cardmarketLow)}</span>
          <span className="text-xs text-muted-foreground">
            {p.market !== null ? `tendance ${formatPrice(p.market)}` : 'pas de cote'}
          </span>
          {gap(p.cardmarketLow)}
        </Stat>
        <Stat label="Annonces eBay">
          <span className="font-display text-lg font-bold">{p.listings}</span>
          <span className="text-xs text-muted-foreground">relevées récemment</span>
        </Stat>
      </dl>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {p.links.map((l) => (
          <Button key={l.key} asChild variant="secondary" size="sm">
            <a href={l.url} target="_blank" rel="noopener noreferrer">
              {l.label} <ExternalLink />
            </a>
          </Button>
        ))}
      </div>

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
          Modifier le bon prix ou les mots-clés
        </summary>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <form action={saveMyProductAction} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="productId" value={p.id} />
            <input type="hidden" name="mode" value="prix" />
            <div className="space-y-1.5">
              <Label htmlFor={`t-${p.id}`}>Bon prix (€)</Label>
              <Input
                id={`t-${p.id}`}
                name="targetPrice"
                inputMode="decimal"
                defaultValue={fmtInput(p.target)}
                className="w-28"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`q-${p.id}`}>Mots-clés</Label>
              <Input
                id={`q-${p.id}`}
                name="marketQuery"
                defaultValue={p.customQuery ?? ''}
                placeholder={p.query}
                className="w-64 max-w-full"
              />
            </div>
            <Button type="submit" size="sm">
              Enregistrer
            </Button>
          </form>
          <form action={removeMyProductAction.bind(null, p.id)}>
            <Button type="submit" size="sm" variant="ghost" className="text-destructive">
              <Trash2 /> Retirer
            </Button>
          </form>
        </div>
      </details>
    </li>
  );
}

function RestockRow({ r }: { r: RestockFollow }) {
  return (
    <li id={`p-${r.id}`} className="scroll-mt-24 rounded-xl border bg-popover/40 p-3">
      <div className="flex flex-wrap items-center gap-3">
        <Thumb src={r.image} className="size-12 shrink-0" />
        <div className="min-w-0 flex-1">
          <Link href={`/produits/${r.id}`} className="block truncate font-semibold hover:underline">
            {r.name}
          </Link>
          <p className="text-xs text-muted-foreground">
            {r.available && r.bestRetailer ? (
              <>
                <Badge variant="success" className="mr-1.5">
                  En vente
                </Badge>
                {r.bestUrl ? (
                  <a
                    href={r.bestUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline"
                  >
                    {r.bestRetailer}
                  </a>
                ) : (
                  r.bestRetailer
                )}{' '}
                à {formatPrice(r.bestOffer)}
              </>
            ) : (
              <>
                <Badge variant="secondary" className="mr-1.5">
                  En rupture
                </Badge>
                alerte dès son retour en stock
              </>
            )}
          </p>
        </div>
        <form action={removeMyProductAction.bind(null, r.id)}>
          <Button
            type="submit"
            size="icon"
            variant="ghost"
            aria-label={`Ne plus suivre ${r.name}`}
            title="Ne plus suivre"
            className="text-muted-foreground hover:text-destructive"
          >
            <Trash2 />
          </Button>
        </form>
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
          Définir un bon prix
        </summary>
        <form action={saveMyProductAction} className="mt-2 flex flex-wrap items-end gap-3">
          <input type="hidden" name="productId" value={r.id} />
          <input type="hidden" name="mode" value="prix" />
          <div className="space-y-1.5">
            <Label htmlFor={`rt-${r.id}`}>Bon prix (€)</Label>
            <Input
              id={`rt-${r.id}`}
              name="targetPrice"
              inputMode="decimal"
              required
              placeholder={r.msrp !== null ? String(Math.round(r.msrp * 2)) : '130'}
              className="w-28"
            />
          </div>
          <Button type="submit" size="sm">
            Enregistrer
          </Button>
        </form>
      </details>
    </li>
  );
}

function ListingRow({ l }: { l: MyListing }) {
  const under = !l.auction && l.total <= l.target;
  return (
    <li
      className={cn('flex gap-3 rounded-xl border bg-popover/40 p-3', under && 'border-success/50')}
    >
      <Thumb src={l.imageUrl} className="size-14 shrink-0" />
      <div className="min-w-0 flex-1 space-y-1">
        <a
          href={l.url}
          target="_blank"
          rel="noopener noreferrer"
          className="line-clamp-2 text-sm font-medium hover:underline"
        >
          {l.title}
        </a>
        <p className="truncate text-xs text-muted-foreground">
          {l.productName} · bon prix {formatPrice(l.target)}
        </p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <span className="font-display text-base font-bold tabular-nums">
            {formatPrice(l.price)}
          </span>
          {l.auction ? (
            <Badge variant="info">Enchère</Badge>
          ) : l.localPickup ? (
            <Badge variant="info">Main propre</Badge>
          ) : (
            l.shipping !== null && (
              <span className="text-muted-foreground">+ {formatPrice(l.shipping)} port</span>
            )
          )}
          {under && <Badge variant="success">Sous le bon prix</Badge>}
          {l.location && (
            <span className="inline-flex items-center gap-0.5 text-muted-foreground">
              <MapPin className="size-3" /> {l.location}
            </span>
          )}
          <span className="text-muted-foreground">{ago(l.listedAt ?? l.firstSeenAt)}</span>
        </div>
      </div>
    </li>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-lg bg-muted/40 p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="flex flex-col gap-0.5">{children}</dd>
    </div>
  );
}

function Tile({
  label,
  value,
  hint,
  valueClass,
}: {
  label: string;
  value: string;
  hint?: string;
  valueClass?: string;
}) {
  return (
    <div className="min-w-0 rounded-xl border bg-card px-4 py-3">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className={cn('font-display text-2xl font-bold tabular-nums', valueClass)}>{value}</p>
      {hint && <p className="line-clamp-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
