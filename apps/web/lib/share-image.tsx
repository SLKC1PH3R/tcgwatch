import 'server-only';
import { getEnv } from '@tcgwatch/shared/env';
import { ogText } from '@/lib/og';

/** Visuels à partager : format portrait, lisible dans une conversation ou une story. */
export const SHARE_SIZE = { width: 1080, height: 1350 };

const GOLD = '#e8b923';

/** Tracé d'une courbe de prix (coordonnées dans un cadre w × h). */
export function sparkPath(values: number[], w: number, h: number): string | null {
  if (values.length < 2) return null;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  return values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - 8 - ((v - lo) / (hi - lo || 1)) * (h - 16);
      return `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

/** Courbe de prix dorée avec son aire. */
export function ShareChart({
  values,
  width,
  height,
}: {
  values: number[];
  width: number;
  height: number;
}) {
  const path = sparkPath(values, width, height);
  if (!path) return null;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <defs>
        <linearGradient id="a" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={GOLD} stopOpacity="0.38" />
          <stop offset="1" stopColor={GOLD} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${path} L${width},${height} L0,${height} Z`} fill="url(#a)" />
      <path d={path} fill="none" stroke={GOLD} strokeWidth="5" />
    </svg>
  );
}

/** Variation en % (« +8,9 % ») et sa couleur, ou null. */
export function shareChange(now: number | null, before: number | null) {
  if (now === null || before === null || before <= 0) return null;
  const pct = ((now - before) / before) * 100;
  return {
    text: `${pct >= 0 ? '+' : ''}${pct.toFixed(1).replace('.', ',')} %`,
    color: pct >= 0 ? '#4ade80' : '#f87171',
  };
}

/** Date du jour en toutes lettres, heure de Paris. */
export const shareDate = () =>
  new Date().toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Paris',
  });

/**
 * Cadre commun : fond noir chaud et halo doré, surtitre, titre, sous-titre, contenu, puis le
 * pied « TCGWatch · date ».
 */
export function ShareFrame({
  kicker,
  title,
  subtitle,
  children,
}: {
  kicker: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        padding: '64px 76px 52px',
        background:
          'radial-gradient(ellipse 80% 45% at 50% 0%, rgba(232,185,35,0.22), transparent 70%), #0b0a08',
        color: '#f6f1e6',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: 26,
          letterSpacing: 6,
          color: 'rgba(246,241,230,0.6)',
        }}
      >
        <span>{ogText(kicker.toUpperCase())}</span>
        <span style={{ color: GOLD, fontWeight: 800 }}>TCGWATCH</span>
      </div>
      <div
        style={{
          display: 'flex',
          marginTop: 26,
          fontSize: title.length > 28 ? 56 : 70,
          fontWeight: 800,
          lineHeight: 1.04,
          letterSpacing: -2,
        }}
      >
        {ogText(title)}
      </div>
      {subtitle && (
        <div
          style={{ display: 'flex', marginTop: 10, fontSize: 32, color: 'rgba(246,241,230,0.62)' }}
        >
          {ogText(subtitle)}
        </div>
      )}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          marginTop: 28,
          overflow: 'hidden',
        }}
      >
        {children}
      </div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          marginTop: 30,
          paddingTop: 24,
          borderTop: '2px solid rgba(232,196,96,0.2)',
          fontSize: 24,
          color: 'rgba(246,241,230,0.55)',
        }}
      >
        <span>{ogText(`Cote Cardmarket · ${shareDate()}`)}</span>
        <span>{new URL(getEnv().APP_URL).host}</span>
      </div>
    </div>
  );
}

export { GOLD as SHARE_GOLD };
