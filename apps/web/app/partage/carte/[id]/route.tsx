import { ImageResponse } from 'next/og';
import { prisma } from '@tcgwatch/db';
import { formatPrice, toNumber } from '@tcgwatch/shared';
import { ogCards, ogText } from '@/lib/og';
import { SHARE_GOLD, SHARE_SIZE, ShareChart, ShareFrame, shareChange } from '@/lib/share-image';

/** Visuel « cote du jour » d'une carte : illustration, cote, variation sur 30 jours, courbe. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const card = await prisma.card.findUnique({
    where: { id: decodeURIComponent(id) },
    select: {
      id: true,
      name: true,
      localId: true,
      imageUrl: true,
      rarity: true,
      priceTrend: true,
      priceAvg30: true,
      release: { select: { nameFr: true, cardCountOfficial: true } },
    },
  });
  if (!card) return new Response('Carte introuvable', { status: 404 });
  const [daily, [image]] = await Promise.all([
    prisma.cardPriceDaily.findMany({
      where: { cardId: card.id, trend: { not: null } },
      orderBy: { date: 'desc' },
      take: 30,
      select: { trend: true },
    }),
    ogCards([card.imageUrl], 1),
  ]);
  const values = daily.map((d) => toNumber(d.trend)!).reverse();
  const price = toNumber(card.priceTrend);
  const change = shareChange(price, values[0] ?? toNumber(card.priceAvg30));
  const number = card.release.cardCountOfficial
    ? `${card.localId}/${card.release.cardCountOfficial}`
    : card.localId;

  return new ImageResponse(
    <ShareFrame
      kicker="Cote du jour"
      title={card.name}
      subtitle={`${card.release.nameFr} · ${number}${card.rarity ? ` · ${card.rarity}` : ''}`}
    >
      <div style={{ display: 'flex', gap: 44, flex: 1 }}>
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt=""
            width={470}
            height={656}
            style={{ borderRadius: 24, boxShadow: '0 30px 60px rgba(0,0,0,.6)' }}
          />
        ) : (
          <div
            style={{
              display: 'flex',
              width: 470,
              height: 656,
              borderRadius: 24,
              background: '#1c180f',
            }}
          />
        )}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            flex: 1,
            justifyContent: 'center',
            gap: 14,
          }}
        >
          <span style={{ fontSize: 26, letterSpacing: 4, color: 'rgba(246,241,230,0.6)' }}>
            COTE
          </span>
          <span style={{ fontSize: 92, fontWeight: 800, color: SHARE_GOLD, letterSpacing: -2 }}>
            {price !== null ? ogText(formatPrice(price)) : '—'}
          </span>
          {change && (
            <span style={{ fontSize: 38, fontWeight: 700, color: change.color }}>
              {ogText(`${change.text} sur 30 jours`)}
            </span>
          )}
          <div style={{ display: 'flex', marginTop: 30 }}>
            <ShareChart values={values} width={400} height={200} />
          </div>
        </div>
      </div>
    </ShareFrame>,
    SHARE_SIZE,
  );
}
