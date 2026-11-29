import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

export const alt = 'TCGWatch — le tout-en-1 de l’univers Pokémon';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const FEATURES = ['Retours en stock', 'Prix comparés', 'Alertes Telegram', 'Collection'];

/**
 * Image d'aperçu par défaut des liens du site (accueil, pages sans aperçu propre) : le logo
 * TCGWatch dans l'identité « scanner », au lieu d'une image prise au hasard dans la page.
 */
/** Police du logo (Inter Tight Black), lue une fois ; absente, la police par défaut sert. */
let font: Promise<Buffer | null> | null = null;
const logoFont = () =>
  (font ??= readFile(join(process.cwd(), 'public/fonts/inter-tight-900.woff')).catch(() => null));

export default async function Image() {
  const data = await logoFont();
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 34,
        background:
          'radial-gradient(ellipse 70% 55% at 50% 45%, rgba(124,58,237,0.42), transparent 70%), #050508',
        color: '#ece9ff',
        position: 'relative',
      }}
    >
      {/* Anneau incliné derrière le logo, comme sur la page d'accueil. */}
      <div
        style={{
          position: 'absolute',
          width: 980,
          height: 250,
          borderRadius: '50%',
          border: '2px solid rgba(196,181,253,0.45)',
          transform: 'rotate(-8deg)',
        }}
      />
      <div style={{ display: 'flex', alignItems: 'center', gap: 30 }}>
        <div
          style={{
            width: 46,
            height: 46,
            borderRadius: 23,
            background: '#ffd43b',
            boxShadow: '0 0 60px #ffd43b, 0 0 20px #ffd43b',
          }}
        />
        <div
          style={{
            display: 'flex',
            fontFamily: data ? 'Inter Tight' : undefined,
            fontSize: 136,
            fontWeight: 900,
            letterSpacing: 10,
            backgroundImage: 'linear-gradient(180deg, #fbf7ff 10%, #c4b5fd 60%, #8f6bf5 100%)',
            backgroundClip: 'text',
            color: 'transparent',
          }}
        >
          TCGWATCH
        </div>
      </div>
      <div style={{ display: 'flex', fontSize: 34, letterSpacing: 8, color: '#c4b5fd' }}>
        LE TOUT-EN-1 DE L’UNIVERS POKÉMON
      </div>
      <div style={{ display: 'flex', gap: 14, marginTop: 10 }}>
        {FEATURES.map((f) => (
          <div
            key={f}
            style={{
              display: 'flex',
              padding: '10px 22px',
              borderRadius: 999,
              border: '1px solid rgba(196,181,253,0.35)',
              background: 'rgba(14,12,25,0.8)',
              fontSize: 24,
              color: 'rgba(236,233,255,0.85)',
            }}
          >
            {f}
          </div>
        ))}
      </div>
    </div>,
    {
      ...size,
      fonts: data ? [{ name: 'Inter Tight', data, weight: 900, style: 'normal' }] : undefined,
    },
  );
}
