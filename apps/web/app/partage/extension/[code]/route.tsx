import { ImageResponse } from 'next/og';
import { prisma } from '@tcgwatch/db';
import { formatPrice, toNumber } from '@tcgwatch/shared';
import { ogText } from '@/lib/og';
import { SHARE_GOLD, SHARE_SIZE, ShareFrame } from '@/lib/share-image';

/** Visuel « Top 10 » d'une extension : ses dix cartes les mieux cotées. */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const release = await prisma.release.findUnique({
    where: { tcgdexId: decodeURIComponent(code) },
    select: {
      id: true,
      nameFr: true,
      serie: true,
      cardCountOfficial: true,
      cards: {
        where: { priceTrend: { not: null } },
        orderBy: { priceTrend: 'desc' },
        take: 10,
        select: { id: true, name: true, localId: true, rarity: true, priceTrend: true },
      },
    },
  });
  if (!release) return new Response('Extension introuvable', { status: 404 });

  return new ImageResponse(
    <ShareFrame
      kicker="Top 10 de l’extension"
      title={release.nameFr}
      subtitle={release.serie ?? undefined}
    >
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {release.cards.map((c, i) => (
          <div
            key={c.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 26,
              padding: '11px 0',
              borderBottom: '2px solid rgba(232,196,96,0.14)',
            }}
          >
            <span
              style={{
                display: 'flex',
                width: 64,
                fontSize: 36,
                fontWeight: 800,
                color: i < 3 ? SHARE_GOLD : 'rgba(246,241,230,0.45)',
              }}
            >
              {i + 1}
            </span>
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
              <span style={{ fontSize: 31, fontWeight: 700 }}>{ogText(c.name)}</span>
              <span style={{ fontSize: 20, color: 'rgba(246,241,230,0.55)' }}>
                {ogText(
                  `${c.localId}${release.cardCountOfficial ? `/${release.cardCountOfficial}` : ''}${c.rarity ? ` · ${c.rarity}` : ''}`,
                )}
              </span>
            </div>
            <span style={{ fontSize: 34, fontWeight: 800, color: SHARE_GOLD }}>
              {ogText(formatPrice(toNumber(c.priceTrend)!))}
            </span>
          </div>
        ))}
        {release.cards.length === 0 && (
          <span style={{ fontSize: 34, color: 'rgba(246,241,230,0.6)' }}>
            Pas encore de cote pour cette extension.
          </span>
        )}
      </div>
    </ShareFrame>,
    SHARE_SIZE,
  );
}
