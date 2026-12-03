import { ExternalLink } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { formatPrice } from '@tcgwatch/shared';
import { getEnv } from '@tcgwatch/shared/env';
import { CopyButton } from '@/components/copy-button';
import { FitPage } from '@/components/fit-page';
import { PageHeader } from '@/components/page-header';
import { SafeImg } from '@/components/safe-img';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireUser } from '@/lib/auth';
import { getProfileSettings } from '@/lib/data/profile';
import { getDoubles, getWantedCards, tradeText } from '@/lib/data/trades';
import { fitCard, fitGrid, fitScroll } from '@/lib/fit';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Doublons à échanger' };

/**
 * Doubles et cartes cherchées, côte à côte : ce que vous pouvez proposer à l'échange, ce que
 * vous cherchez, et un lien public (ou une liste texte) à envoyer à vos amis.
 */
export default async function DoublesPage() {
  const user = await requireUser();
  const [doubles, wanted, profile] = await Promise.all([
    getDoubles(user.id),
    getWantedCards(user.id),
    getProfileSettings(user.id),
  ]);
  const spare = doubles.reduce((n, d) => n + d.spare, 0);
  const spareValue = doubles.reduce((n, d) => n + d.value, 0);
  const wantedValue = wanted.reduce((n, w) => n + (w.card.price ?? 0), 0);
  const shared =
    profile.profilePublic &&
    profile.profileSlug &&
    (profile.profileDoubles || profile.profileWanted);
  const publicUrl = shared
    ? `${getEnv().APP_URL.replace(/\/$/, '')}/collectionneur/${profile.profileSlug}/echanges`
    : null;
  const text = tradeText(doubles, wanted, true);

  return (
    <FitPage>
      <PageHeader
        title="Doublons à échanger"
        description="Vos cartes en plusieurs exemplaires (on en garde une) et celles de vos listes de recherche que vous n’avez pas encore : de quoi préparer un échange."
        actions={
          <>
            {text && <CopyButton text={text} label="Copier la liste" />}
            {publicUrl ? (
              <>
                <CopyButton text={publicUrl} />
                <Button asChild size="sm" variant="outline">
                  <a href={publicUrl} target="_blank" rel="noreferrer">
                    <ExternalLink /> Page d’échange
                  </a>
                </Button>
              </>
            ) : (
              <Button asChild size="sm" variant="outline">
                <Link href="/profil">Partager via ma page publique</Link>
              </Button>
            )}
          </>
        }
      />
      {publicUrl && !(profile.profileDoubles && profile.profileWanted) && (
        <p className="shrink-0 text-xs text-muted-foreground">
          La page d’échange ne montre que{' '}
          {profile.profileDoubles ? 'vos doubles' : 'vos listes de recherche publiques'} : activez
          l’autre partie dans{' '}
          <Link href="/profil" className="text-primary hover:underline">
            votre profil
          </Link>
          .
        </p>
      )}
      <div className={cn(fitGrid, 'lg:grid-cols-2')}>
        <Card className={cn(fitCard, 'pb-0')}>
          <CardHeader className="shrink-0">
            <CardTitle>
              Mes doubles <span className="font-sans text-sm text-muted-foreground">· {spare}</span>
            </CardTitle>
            <CardDescription>
              {doubles.length > 0
                ? `${formatPrice(spareValue)} à la cote Cardmarket, exemplaires en trop seulement.`
                : 'Aucune carte en plusieurs exemplaires.'}
            </CardDescription>
          </CardHeader>
          <CardContent className={cn('px-0', fitScroll)}>
            <ul className="divide-y">
              {doubles.map((d) => (
                <Row
                  key={d.key}
                  href={`/cartes/${encodeURIComponent(d.card.id)}`}
                  image={d.card.image}
                  name={d.card.name}
                  sub={`${d.card.release.name} · n° ${d.card.localId}${d.variant !== 'normal' ? ` · ${d.variantLabel}` : ''}`}
                  right={
                    <>
                      <p className="text-sm font-semibold">
                        {d.card.price !== null ? formatPrice(d.card.price) : '—'}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {d.spare} en trop sur {d.quantity}
                      </p>
                    </>
                  }
                />
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card className={cn(fitCard, 'pb-0')}>
          <CardHeader className="shrink-0">
            <CardTitle>
              Je cherche{' '}
              <span className="font-sans text-sm text-muted-foreground">· {wanted.length}</span>
            </CardTitle>
            <CardDescription>
              {wanted.length > 0 ? (
                `${formatPrice(wantedValue)} à la cote, d’après vos listes de recherche.`
              ) : (
                <>
                  Aucune carte cherchée : créez une liste de recherche dans{' '}
                  <Link href="/collection/cartes/vitrines" className="text-primary hover:underline">
                    Vitrines
                  </Link>
                  .
                </>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className={cn('px-0', fitScroll)}>
            <ul className="divide-y">
              {wanted.map((w) => (
                <Row
                  key={w.card.id}
                  href={`/cartes/${encodeURIComponent(w.card.id)}`}
                  image={w.card.image}
                  name={w.card.name}
                  sub={`${w.card.release.name} · n° ${w.card.localId} · ${w.list}`}
                  right={
                    <p className="text-sm font-semibold">
                      {w.card.price !== null ? formatPrice(w.card.price) : '—'}
                    </p>
                  }
                />
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </FitPage>
  );
}

function Row({
  href,
  image,
  name,
  sub,
  right,
}: {
  href: string;
  image: string | null;
  name: string;
  sub: string;
  right: React.ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex items-center gap-3 px-6 py-2 transition-colors hover:bg-accent"
      >
        <SafeImg src={image} alt="" className="h-14 w-10 shrink-0 rounded bg-muted object-cover" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{name}</p>
          <p className="truncate text-xs text-muted-foreground">{sub}</p>
        </div>
        <div className="shrink-0 text-right tabular-nums">{right}</div>
      </Link>
    </li>
  );
}
