import { ImageResponse } from 'next/og';
import { prisma } from '@tcgwatch/db';
import { formatPrice, toNumber } from '@tcgwatch/shared';
import { ogEmbed, ogText } from '@/lib/og';
import { SHARE_GOLD, SHARE_SIZE, ShareChart, ShareFrame, shareChange } from '@/lib/share-image';

const DAY_MS = 86_400_000;

/** Visuel « évolution du prix » d'un scellé : photo, cote du jour et courbe sur 90 jours. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const product = await prisma.product.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      imageUrl: true,
      extension: { select: { nameFr: true } },
      marketPrices: {
        where: { date: { gte: new Date(Date.now() - 90 * DAY_MS) } },
        orderBy: { date: 'asc' },
        select: { date: true, price: true, trend: true },
      },
    },
  });
  if (!product) return new Response('Produit introuvable', { status: 404 });
  // Une valeur par jour (plusieurs sources possibles) : la tendance si connue, sinon le prix.
  const byDay = new Map<string, number>();
  for (const m of product.marketPrices) {
    byDay.set(m.date.toISOString().slice(0, 10), toNumber(m.trend) ?? toNumber(m.price)!);
  }
  const values = [...byDay.values()];
  const price = values.at(-1) ?? null;
  const change = shareChange(price, values[0] ?? null);
  const image = product.imageUrl?.startsWith('http') ? await ogEmbed(product.imageUrl) : null;

  return new ImageResponse(
    <ShareFrame
      kicker="Évolution du prix"
      title={product.name}
      subtitle={product.extension?.nameFr ?? undefined}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 40 }}>
        {image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" width={330} height={330} style={{ objectFit: 'contain' }} />
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span style={{ fontSize: 26, letterSpacing: 4, color: 'rgba(246,241,230,0.6)' }}>
            COTE DU JOUR
          </span>
          <span style={{ fontSize: 96, fontWeight: 800, color: SHARE_GOLD, letterSpacing: -2 }}>
            {price !== null ? ogText(formatPrice(price)) : '—'}
          </span>
          {change && (
            <span style={{ fontSize: 38, fontWeight: 700, color: change.color }}>
              {ogText(`${change.text} sur 90 jours`)}
            </span>
          )}
        </div>
      </div>
      <div style={{ display: 'flex', marginTop: 'auto' }}>
        <ShareChart values={values} width={928} height={360} />
      </div>
    </ShareFrame>,
    SHARE_SIZE,
  );
}
