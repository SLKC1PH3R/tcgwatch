import { prisma } from '@tcgwatch/db';
import {
  parsePausedUntil,
  parseTelegramQuiet,
  parseTelegramTypes,
  TELEGRAM_SETTINGS,
} from '@tcgwatch/shared';
import { inQuietHours } from './quiet-hours';
import type { WorkerContext } from './context';
import type { Notification } from './notify';

export interface UserDelivery {
  ntfy: boolean;
  telegram: boolean;
  push: boolean;
}

/** Bot Telegram en pause (réglage administrateur) ? */
export async function telegramPaused(now = new Date()): Promise<boolean> {
  const row = await prisma.appSetting.findUnique({
    where: { key: TELEGRAM_SETTINGS.pausedUntil },
  });
  const until = parsePausedUntil(row?.value);
  return until !== null && until > now;
}

/** Réglages du groupe Telegram : types envoyés (null = tous) et heures silencieuses. */
export async function telegramGroupSettings() {
  const rows = await prisma.appSetting.findMany({
    where: { key: { in: [TELEGRAM_SETTINGS.types, TELEGRAM_SETTINGS.quiet] } },
  });
  const get = (k: string) => rows.find((r) => r.key === k)?.value;
  return {
    types: parseTelegramTypes(get(TELEGRAM_SETTINGS.types)),
    quiet: parseTelegramQuiet(get(TELEGRAM_SETTINGS.quiet)),
  };
}

/**
 * Envoie une notification à un utilisateur : canaux du serveur (ntfy, groupe Telegram) pour
 * les administrateurs, sauf bot en pause ; notifications du navigateur pour chacun. Le groupe
 * Telegram ne reçoit que les types choisis dans la page Bot Telegram (`type` absent : résumés et
 * récapitulatifs, toujours envoyés), sans son pendant ses heures silencieuses.
 */
export async function deliverToUser(
  ctx: WorkerContext,
  userId: string,
  admin: boolean,
  n: Notification,
  type?: string,
): Promise<UserDelivery> {
  let server = { ntfy: false, telegram: false };
  if (admin) {
    // Une base injoignable ne doit pas bloquer l'envoi : la pause est alors ignorée.
    const paused = await telegramPaused().catch(() => false);
    const group = await telegramGroupSettings().catch(() => ({ types: null, quiet: null }));
    const wanted = !type || group.types === null || group.types.includes(type);
    const quiet =
      group.quiet !== null && inQuietHours(new Date(), group.quiet.start, group.quiet.end);
    server = await ctx.notifier.send(n, {
      telegram: !paused && wanted,
      telegramSilent: quiet || Boolean(n.silent),
    });
  }
  const push = ctx.push ? (await ctx.push.sendToUser(userId, n)) > 0 : false;
  return { ...server, push };
}
