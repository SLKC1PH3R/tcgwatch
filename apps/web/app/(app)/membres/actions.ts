'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@tcgwatch/db';
import { requireAdmin } from '@/lib/auth';

const PAGE = '/membres';

/** Nomme ou retire un administrateur (jamais le dernier). */
export async function setRoleAction(userId: string, admin: boolean) {
  await requireAdmin();
  if (!admin) {
    const admins = await prisma.user.count({ where: { role: 'ADMIN' } });
    const target = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (target?.role === 'ADMIN' && admins <= 1) {
      redirect(
        `${PAGE}?erreur=${encodeURIComponent('Il faut garder au moins un administrateur.')}`,
      );
    }
  }
  await prisma.user.update({ where: { id: userId }, data: { role: admin ? 'ADMIN' : 'USER' } });
  revalidatePath('/', 'layout');
}
