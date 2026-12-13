import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { prisma } from '@tcgwatch/db';
import { tcgdexAsset } from '@tcgwatch/market';
import { requireUser } from '@/lib/auth';
import { Onboarding } from './onboarding';

export const metadata: Metadata = { title: 'Premiers pas' };

/** Premiers pas d'un nouveau compte : profil, ce qu'il collectionne, première carte et scellé. */
export default async function FirstStepsPage() {
  const user = await requireUser();
  if (user.onboarded) redirect('/');
  const me = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      name: true,
      profileName: true,
      profileAccent: true,
      profileAvatarCardId: true,
      collects: true,
    },
  });
  const avatar = me?.profileAvatarCardId
    ? await prisma.card.findUnique({
        where: { id: me.profileAvatarCardId },
        select: { id: true, name: true, imageUrl: true },
      })
    : null;
  const fallbackName = me?.profileName ?? me?.name ?? user.email.split('@')[0] ?? '';
  return (
    <Onboarding
      initial={{
        name: fallbackName,
        accent: me?.profileAccent ?? null,
        collects: (me?.collects as 'cartes' | 'scelles' | 'les-deux' | null) ?? null,
        avatar: avatar
          ? {
              id: avatar.id,
              name: avatar.name,
              image: tcgdexAsset(avatar.imageUrl ?? undefined, '/low.webp') ?? avatar.imageUrl,
            }
          : null,
      }}
    />
  );
}
