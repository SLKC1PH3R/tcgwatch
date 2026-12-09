import type { Metadata } from 'next';
import { prisma } from '@tcgwatch/db';
import { getEnv } from '@tcgwatch/shared/env';
import { FitPage } from '@/components/fit-page';
import { FormError, FormSuccess } from '@/components/form-message';
import { PageHeader } from '@/components/page-header';
import { requireUser } from '@/lib/auth';
import { getAvatarChoices, getProfileSettings } from '@/lib/data/profile';
import { ProfileForm } from './profile-form';

export const metadata: Metadata = { title: 'Mon profil' };

type Props = { searchParams: Promise<{ erreur?: string; enregistre?: string }> };

/** Profil de collectionneur : personnalisation et page publique. */
export default async function ProfilePage({ searchParams }: Props) {
  const { erreur, enregistre } = await searchParams;
  const user = await requireUser();
  const profile = await getProfileSettings(user.id);
  const [avatars, showcases] = await Promise.all([
    getAvatarChoices(user.id, profile.profileAvatarCardId),
    prisma.showcase.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: 'desc' },
      select: { id: true, title: true, public: true, wanted: true },
    }),
  ]);
  const url = profile.profileSlug
    ? `${getEnv().APP_URL.replace(/\/$/, '')}/collectionneur/${profile.profileSlug}`
    : null;

  return (
    <FitPage>
      <PageHeader
        title="Mon profil"
        description="Personnalisez votre page de collectionneur : avatar, couleur, présentation, et ce que les visiteurs peuvent voir."
      />
      <FormError message={erreur} />
      <FormSuccess message={enregistre ? 'Profil enregistré.' : undefined} />

      {/* Remonté après un enregistrement : les valeurs enregistrées redeviennent la référence. */}
      <ProfileForm
        key={JSON.stringify(profile)}
        profile={profile}
        avatars={avatars}
        showcases={showcases}
        url={url}
      />
    </FitPage>
  );
}
