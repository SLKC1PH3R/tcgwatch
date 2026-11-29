import { NextResponse, type NextRequest } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { getBinder, getReleaseCards, searchCards } from '@/lib/data/card-collection';

/**
 * Cartes pour les fenêtres de choix : d'une extension (?ext=), d'un classeur (?classeur=) ou
 * d'une recherche par nom (?q=), avec les exemplaires possédés.
 */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Non connecté' }, { status: 401 });
  const p = req.nextUrl.searchParams;
  const ext = p.get('ext');
  const binder = p.get('classeur');
  const q = p.get('q')?.trim();
  const cards = ext
    ? ((await getReleaseCards(user.id, ext))?.cards ?? [])
    : binder
      ? ((await getBinder(user.id, binder))?.cards ?? [])
      : q && q.length >= 2
        ? await searchCards(user.id, q, p.get('possedees') === '1', 60)
        : [];
  return NextResponse.json({ cards }, { headers: { 'cache-control': 'private, no-store' } });
}
