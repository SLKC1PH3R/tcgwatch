import { prisma } from '@tcgwatch/db';
import { TELEGRAM_SETTINGS } from '@tcgwatch/shared';
import type { WorkerContext } from '../context';

/** Telegram refuse de supprimer un message de plus de 48 h. */
const DELETABLE_MS = 48 * 3600_000;
/** « /purge tout » : messages du groupe remontés au plus (identifiants consécutifs). */
const MAX_SWEEP = 1000;

export type PurgeMode =
  /** Messages du bot des 48 dernières heures. */
  | { kind: 'bot' }
  /** Les N derniers messages du groupe, de tout le monde. */
  | { kind: 'last'; count: number }
  /** Tout ce qui peut l'être (48 h), de tout le monde. */
  | { kind: 'all' };

/**
 * Lit une commande /purge (« /purge », « /purge@MonBot 50 », « /purge tout ») ; null si ce
 * n'est pas une commande /purge, `{ kind: 'aide' }` pour /aide.
 */
export function parseBotCommand(text: string): PurgeMode | { kind: 'aide' } | null {
  const m = text.trim().match(/^\/(purge|aide|help)(?:@\w+)?(?:\s+(.*))?$/i);
  if (!m) return null;
  if (m[1]!.toLowerCase() !== 'purge') return { kind: 'aide' };
  const arg = (m[2] ?? '').trim().toLowerCase();
  if (!arg) return { kind: 'bot' };
  if (['tout', 'all', 'tous'].includes(arg)) return { kind: 'all' };
  const n = Number(arg);
  if (Number.isInteger(n) && n > 0) return { kind: 'last', count: Math.min(n, MAX_SWEEP) };
  return { kind: 'aide' };
}

export const BOT_HELP = [
  'Commandes du bot TCGWatch (administrateurs du groupe) :',
  '/purge : supprime les messages du bot des dernières 48 h',
  '/purge 50 : supprime les 50 derniers messages du groupe',
  '/purge tout : supprime tout ce qui peut l’être (48 h au plus)',
  'Telegram ne permet pas de supprimer un message de plus de 48 h.',
].join('\n');

/**
 * Nettoie le groupe. `before` : identifiant du message de la commande (les N derniers messages
 * sont ceux qui le précèdent). Renvoie le nombre de messages visés.
 */
export async function purgeGroup(
  ctx: WorkerContext,
  chatId: string,
  mode: PurgeMode,
  before?: number,
): Promise<number> {
  let ids: number[];
  if (mode.kind === 'bot' || before === undefined) {
    const rows = await prisma.telegramMessage.findMany({
      where: { chatId, sentAt: { gte: new Date(Date.now() - DELETABLE_MS) } },
      select: { messageId: true },
    });
    ids = rows.map((r) => r.messageId);
  } else {
    // Les identifiants des messages d'un groupe se suivent : on remonte depuis la commande.
    const count = mode.kind === 'all' ? MAX_SWEEP : mode.count;
    ids = Array.from({ length: Math.min(count, before - 1) }, (_, i) => before - 1 - i);
  }
  if (ids.length > 0) await ctx.notifier.deleteTelegramMessages(chatId, ids);
  // Messages du bot oubliés : supprimés, ou trop anciens pour l'être un jour.
  await prisma.telegramMessage.deleteMany({
    where: {
      chatId,
      OR: [{ messageId: { in: ids } }, { sentAt: { lt: new Date(Date.now() - DELETABLE_MS) } }],
    },
  });
  ctx.logger.info({ mode: mode.kind, count: ids.length }, 'Groupe Telegram nettoyé');
  return ids.length;
}

async function saveSetting(key: string, value: string) {
  await prisma.appSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

/**
 * Toutes les 20 secondes : commandes reçues par le bot dans le groupe (/purge, /aide), et
 * nettoyage demandé depuis la page Bot Telegram.
 */
export async function runTelegramBot(ctx: WorkerContext): Promise<void> {
  const chatId = ctx.notifier.telegramGroup;
  if (!chatId) return;

  // Bouton « Nettoyer » de la page Bot Telegram.
  const request = await prisma.appSetting.findUnique({
    where: { key: TELEGRAM_SETTINGS.purgeRequestedAt },
  });
  if (request) {
    await prisma.appSetting.delete({ where: { key: TELEGRAM_SETTINGS.purgeRequestedAt } });
    const deleted = await purgeGroup(ctx, chatId, { kind: 'bot' });
    await saveSetting(
      TELEGRAM_SETTINGS.purgeResult,
      JSON.stringify({ at: new Date().toISOString(), deleted }),
    );
  }

  const offsetRow = await prisma.appSetting.findUnique({
    where: { key: TELEGRAM_SETTINGS.updateOffset },
  });
  const updates = await ctx.notifier.telegramUpdates(offsetRow ? Number(offsetRow.value) : null);
  if (updates.length === 0) return;
  await saveSetting(
    TELEGRAM_SETTINGS.updateOffset,
    String(Math.max(...updates.map((u) => u.updateId)) + 1),
  );

  for (const u of updates) {
    if (u.chatId !== chatId || !u.text.startsWith('/')) continue;
    const command = parseBotCommand(u.text);
    if (!command) continue;
    if (command.kind === 'aide') {
      await ctx.notifier.telegramReply(chatId, BOT_HELP);
      continue;
    }
    if (u.fromId === null || !(await ctx.notifier.isTelegramAdmin(chatId, u.fromId))) {
      await ctx.notifier.telegramReply(chatId, '/purge est réservé aux administrateurs du groupe.');
      continue;
    }
    const count = await purgeGroup(ctx, chatId, command, u.messageId);
    // La commande elle-même (le bot doit être administrateur du groupe pour cela).
    await ctx.notifier.deleteTelegramMessages(chatId, [u.messageId]);
    await ctx.notifier.telegramReply(
      chatId,
      count > 0
        ? `🧹 Nettoyage fait : ${count} message${count > 1 ? 's' : ''} visé${count > 1 ? 's' : ''}.`
        : '🧹 Rien à nettoyer (Telegram ne supprime pas les messages de plus de 48 h).',
    );
  }
}
