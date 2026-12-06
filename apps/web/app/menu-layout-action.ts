'use server';

import { cookies } from 'next/headers';
import { MENU_COOKIE, parseMenuLayout } from '@/lib/menu-layout';

/** Retient la disposition du menu (en haut ou en barre latérale) pour tout le site. */
export async function setMenuLayoutAction(layout: string) {
  (await cookies()).set(MENU_COOKIE, parseMenuLayout(layout), {
    path: '/',
    maxAge: 365 * 86_400,
    sameSite: 'lax',
  });
}
