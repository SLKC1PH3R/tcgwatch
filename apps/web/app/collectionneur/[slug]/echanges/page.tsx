import { MessageCircle } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { formatPrice } from '@tcgwatch/shared';
import { BrandLogo } from '@/components/brand-logo';
import { CollectionCardTile } from '@/components/collection-card';
import { CopyButton } from '@/components/copy-button';
import { getPublicTrades } from '@/lib/data/trades';
import { accentColor, contactHref } from '@/lib/profile-accents';

type Props = { params: Promise<{ slug: string }> };

const load = cache((slug: string) => getPublicTrades(slug));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load((await params).slug);
  if (!p) return { title: 'Page introuvable' };
  const spare = p.doubles.reduce((n, d) => n + d.spare, 0);
  return {
    title: `Échanges avec ${p.name}`,
    description: `${spare} double${spare > 1 ? 's' : ''} à l’échange, ${p.wanted.length} carte${p.wanted.length > 1 ? 's' : ''} cherchée${p.wanted.length > 1 ? 's' : ''}.`,
    robots: { index: false, follow: false },
  };
}

/**
 * Page publique d'échange d'un collectionneur : ses doubles et les cartes qu'il cherche, à
 * envoyer à ses amis (activée par « Doubles à l'échange » ou « Listes de recherche publiques »).
 */
export default async function PublicTradesPage({ params }: Props) {
  const { slug } = await params;
  const p = await load(slug);
  if (!p) notFound();
  const accent = accentColor(p.accent);
  const spare = p.doubles.reduce((n, d) => n + d.spare, 0);
  const contact = p.contact ? contactHref(p.contact) : null;

  return (
    <main className="mx-auto min-h-dvh max-w-6xl space-y-10 px-4 py-8 sm:px-6">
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
            Échanges
          </h1>
          <p className="text-muted-foreground">
            Les doubles de {p.name} et les cartes qu’il ou elle cherche. Une carte vous intéresse ?
            {p.contact ? ' Écrivez-lui :' : ' Contactez la personne qui vous a envoyé ce lien.'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {p.contact &&
              (contact ? (
                <a
                  href={contact}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium hover:bg-accent"
                >
                  <MessageCircle className="size-4" /> Contacter
                </a>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm">
                  <MessageCircle className="size-4" /> {p.contact}
                </span>
              ))}
            {p.text && <CopyButton text={p.text} label="Copier la liste en texte" />}
          </div>
        </div>
      </header>

      {p.wanted.length > 0 && (
        <Section title="Je cherche" count={p.wanted.length}>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
            {p.wanted.map((w) => (
              <CollectionCardTile
                key={w.card.id}
                card={w.card}
                link={false}
                showPrice={p.showPrices}
              />
            ))}
          </div>
        </Section>
      )}

      {p.doubles.length > 0 && (
        <Section
          title="Doubles à l’échange"
          count={spare}
          hint={
            p.showPrices
              ? `${formatPrice(p.doubles.reduce((n, d) => n + d.value, 0))} à la cote`
              : undefined
          }
        >
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
            {p.doubles.map((d) => (
              <CollectionCardTile
                key={d.key}
                card={{ ...d.card, owned: d.spare }}
                link={false}
                reverse={d.variant === 'reverse'}
                showPrice={p.showPrices}
              />
            ))}
          </div>
        </Section>
      )}

      {p.wanted.length + p.doubles.length === 0 && (
        <p className="text-muted-foreground">Rien à échanger pour l’instant.</p>
      )}

      <footer className="text-xs text-muted-foreground">
        Page d’échange partagée depuis TCGWatch
        {p.showPrices && ' · cote Cardmarket (tendance) du jour'}.
      </footer>
    </main>
  );
}

function Section({
  title,
  count,
  hint,
  children,
}: {
  title: string;
  count: number;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4">
      <h2 className="font-display text-xl font-bold tracking-tight">
        {title}
        <span className="ml-2 font-sans text-sm font-normal text-muted-foreground">
          {count}
          {hint ? ` · ${hint}` : ''}
        </span>
      </h2>
      {children}
    </section>
  );
}
