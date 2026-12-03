import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate, formatDateTime, formatPrice, PRODUCT_TYPE_LABELS } from '@tcgwatch/shared';
import { requireUser } from '@/lib/auth';
import { getInventory } from '@/lib/data/inventory';
import { cn } from '@/lib/utils';
import { PrintButton } from './print-button';

export const metadata: Metadata = { title: 'Inventaire de la collection' };

/** Seuils proposés pour le détail carte par carte (cote unitaire). */
const THRESHOLDS = [5, 10, 20, 50] as const;

const CONDITIONS: Record<string, string> = {
  MINT: 'Scellé parfait',
  NEAR_MINT: 'Scellé, légers défauts',
  DAMAGED: 'Abîmé',
  OPENED: 'Ouvert',
};

type Props = { searchParams: Promise<{ seuil?: string }> };

/** Heure de la requête : date d'arrêté de l'inventaire. */
const currentTime = () => new Date();

/**
 * Inventaire daté de la collection, mis en page pour l'impression (assurance habitation, suivi
 * patrimonial) : « Enregistrer en PDF » depuis la fenêtre d'impression du navigateur.
 */
export default async function InventoryPage({ searchParams }: Props) {
  const user = await requireUser();
  const { seuil } = await searchParams;
  const threshold = THRESHOLDS.find((t) => String(t) === seuil) ?? 10;
  const inv = await getInventory(user.id, threshold);
  const now = currentTime();
  const t = inv.totals;
  const gain = t.value - t.cost;

  return (
    <div className="inventory min-h-screen bg-white text-zinc-900 [color-scheme:light]">
      <style>{`
        @page { size: A4; margin: 14mm 12mm; }
        @media print {
          html, body { background: #fff !important; color-scheme: light !important; }
          .inventory { font-size: 10.5px; min-height: 0; }
          .inventory table { break-inside: auto; }
          .inventory tr { break-inside: avoid; }
          .inventory thead { display: table-header-group; }
        }
      `}</style>
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-8 print:max-w-none print:p-0">
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3 print:hidden">
          <Link
            href="/collection"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-700 hover:underline"
          >
            <ArrowLeft className="size-4" /> Retour
          </Link>
          <div className="flex flex-wrap items-center gap-1.5 text-sm sm:ml-auto">
            <span className="text-zinc-600">Détailler les cartes à partir de</span>
            {THRESHOLDS.map((v) => (
              <Link
                key={v}
                href={`/inventaire?seuil=${v}`}
                aria-current={v === threshold ? 'page' : undefined}
                className={cn(
                  'rounded-full border border-zinc-300 px-2.5 py-0.5 font-medium hover:bg-zinc-100',
                  v === threshold && 'border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-900',
                )}
              >
                {v} €
              </Link>
            ))}
          </div>
          <PrintButton />
        </div>

        <header className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-zinc-900 pb-4">
          <div>
            <p className="text-xs font-semibold tracking-widest text-zinc-500 uppercase">
              Inventaire de collection · Pokémon JCC
            </p>
            <h1 className="mt-1 text-2xl font-bold">{user.name?.trim() || user.email}</h1>
            <p className="text-sm text-zinc-600">Arrêté au {formatDateTime(now)}</p>
          </div>
          <dl className="grid grid-cols-3 gap-6 text-right">
            <div>
              <dt className="text-xs text-zinc-500">Valeur estimée</dt>
              <dd className="text-xl font-bold tabular-nums">{formatPrice(t.value)}</dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-500">Prix payé</dt>
              <dd className="text-xl font-bold tabular-nums">{formatPrice(t.cost)}</dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-500">Écart</dt>
              <dd
                className={cn(
                  'text-xl font-bold tabular-nums',
                  gain >= 0 ? 'text-emerald-700' : 'text-red-700',
                )}
              >
                {gain >= 0 ? '+' : ''}
                {formatPrice(gain)}
              </dd>
            </div>
          </dl>
        </header>

        <p className="mt-3 text-xs leading-relaxed text-zinc-600">
          Valeurs estimées au jour de l’arrêté : scellé à la cote du marché de l’occasion (à défaut,
          le meilleur prix constaté en boutique), cartes à la cote Cardmarket (tendance, toutes
          langues). Prix payé : prix d’achat saisi, frais de port compris, et lots d’achat (master
          set, display ouvert…). Ces montants sont des estimations, pas une expertise.
        </p>

        <Section
          title="Produits scellés"
          summary={`${t.sealedCount} produit${t.sealedCount > 1 ? 's' : ''} · ${formatPrice(t.sealedValue)} (payé ${formatPrice(t.sealedCost)})`}
        >
          {inv.sealed.length === 0 ? (
            <Empty>Aucun produit scellé.</Empty>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <Tr head>
                  <Th>Produit</Th>
                  <Th>Achat</Th>
                  <Th right>Qté</Th>
                  <Th right>Payé</Th>
                  <Th right>Valeur</Th>
                </Tr>
              </thead>
              <tbody>
                {inv.sealed.map((s) => (
                  <Tr key={s.id}>
                    <Td>
                      <span className="font-medium">{s.name}</span>
                      <span className="block text-xs text-zinc-500">
                        {PRODUCT_TYPE_LABELS[s.type as keyof typeof PRODUCT_TYPE_LABELS] ?? s.type}{' '}
                        · {CONDITIONS[s.condition] ?? s.condition}
                      </span>
                    </Td>
                    <Td>
                      {formatDate(s.purchaseDate)}
                      {s.store && <span className="block text-xs text-zinc-500">{s.store}</span>}
                    </Td>
                    <Td right>{s.quantity}</Td>
                    <Td right>{formatPrice(s.paid)}</Td>
                    <Td right>
                      {s.value !== null ? formatPrice(s.value) : '—'}
                      {s.valueSource === 'boutique' && (
                        <span className="block text-xs text-zinc-500">prix boutique</span>
                      )}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>

        <Section
          title="Cartes par extension"
          summary={`${t.cardsCount} carte${t.cardsCount > 1 ? 's' : ''} (${t.cardsDistinct} différentes) · ${formatPrice(t.cardsValue)} (payé ${formatPrice(t.cardsCost)})`}
        >
          {inv.releases.length === 0 ? (
            <Empty>Aucune carte.</Empty>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <Tr head>
                  <Th>Extension</Th>
                  <Th right>Cartes</Th>
                  <Th right>Valeur</Th>
                </Tr>
              </thead>
              <tbody>
                {inv.releases.map((r) => (
                  <Tr key={r.code}>
                    <Td>
                      <span className="font-medium">{r.name}</span>
                      {r.date && (
                        <span className="text-xs text-zinc-500"> · {formatDate(r.date)}</span>
                      )}
                    </Td>
                    <Td right>{r.copies}</Td>
                    <Td right>{formatPrice(r.value)}</Td>
                  </Tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>

        {inv.lots.length > 0 && (
          <Section title="Lots d’achat" summary="Achats groupés couvrant des extensions">
            <table className="w-full text-sm">
              <thead>
                <Tr head>
                  <Th>Lot</Th>
                  <Th>Date</Th>
                  <Th right>Payé</Th>
                  <Th right>Valeur</Th>
                </Tr>
              </thead>
              <tbody>
                {inv.lots.map((l) => (
                  <Tr key={l.id}>
                    <Td className="font-medium">{l.name}</Td>
                    <Td>{formatDate(l.purchasedAt)}</Td>
                    <Td right>{formatPrice(l.paid)}</Td>
                    <Td right>{formatPrice(l.value)}</Td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </Section>
        )}

        <Section
          title={`Cartes de ${formatPrice(threshold)} ou plus`}
          summary={`${inv.detailed.length} ligne${inv.detailed.length > 1 ? 's' : ''} · ${formatPrice(inv.detailedValue)}`}
        >
          {inv.detailed.length === 0 ? (
            <Empty>Aucune carte cotée {formatPrice(threshold)} ou plus.</Empty>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <Tr head>
                  <Th>Carte</Th>
                  <Th>Extension</Th>
                  <Th right>Qté</Th>
                  <Th right>Cote</Th>
                  <Th right>Payé</Th>
                  <Th right>Valeur</Th>
                </Tr>
              </thead>
              <tbody>
                {inv.detailed.map((d) => (
                  <Tr key={d.id}>
                    <Td>
                      <span className="font-medium">{d.name}</span>
                      <span className="block text-xs text-zinc-500">
                        {d.variant}
                        {d.rarity ? ` · ${d.rarity}` : ''}
                      </span>
                    </Td>
                    <Td>
                      {d.release}
                      <span className="text-xs text-zinc-500"> · n° {d.localId}</span>
                    </Td>
                    <Td right>{d.quantity}</Td>
                    <Td right>{formatPrice(d.unit)}</Td>
                    <Td right>{d.paid !== null ? formatPrice(d.paid * d.quantity) : '—'}</Td>
                    <Td right className="font-medium">
                      {formatPrice(d.value)}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>

        <footer className="mt-10 border-t border-zinc-300 pt-3 text-xs text-zinc-500">
          Document généré par TCGWatch le {formatDateTime(now)}. Conservez des photos des produits
          et des cartes de valeur avec cet inventaire.
        </footer>
      </div>
    </div>
  );
}

function Section({
  title,
  summary,
  children,
}: {
  title: string;
  summary: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 border-b border-zinc-300 pb-1.5">
        <h2 className="text-lg font-bold">{title}</h2>
        <p className="text-sm text-zinc-600 tabular-nums">{summary}</p>
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-3 text-sm text-zinc-500">{children}</p>;
}

function Tr({ head, children }: { head?: boolean; children: React.ReactNode }) {
  return (
    <tr
      className={cn(
        'border-b border-zinc-200 align-top',
        head && 'border-zinc-300 text-xs text-zinc-500',
      )}
    >
      {children}
    </tr>
  );
}

function Th({ right, children }: { right?: boolean; children: React.ReactNode }) {
  return (
    <th className={cn('py-1.5 pr-3 font-semibold last:pr-0', right ? 'text-right' : 'text-left')}>
      {children}
    </th>
  );
}

function Td({
  right,
  className,
  children,
}: {
  right?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <td
      className={cn(
        'py-1.5 pr-3 last:pr-0',
        right && 'text-right whitespace-nowrap tabular-nums',
        className,
      )}
    >
      {children}
    </td>
  );
}
