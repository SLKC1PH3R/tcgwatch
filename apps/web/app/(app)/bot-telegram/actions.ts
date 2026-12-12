'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { AlertType, prisma } from '@tcgwatch/db';
import { parseTelegramInvite, TELEGRAM_SETTINGS } from '@tcgwatch/shared';
import { requireAdmin } from '@/lib/auth';

const PAGE = '/bot-telegram';
const HOUR_MS = 3_600_000;

/** Durée de pause (heures) lue dans le formulaire ; 0 = reprendre. */
function pauseEnd(formData: FormData): Date | null {
  const hours = Number(formData.get('heures'));
  return Number.isFinite(hours) && hours > 0 ? new Date(Date.now() + hours * HOUR_MS) : null;
}

async function saveSetting(key: string, value: string | null) {
  if (value === null) {
    await prisma.appSetting.deleteMany({ where: { key } });
  } else {
    await prisma.appSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
  }
}

/** Met le bot Telegram en pause (ou le reprend) : plus rien n'est envoyé au groupe. */
export async function setGlobalTelegramPauseAction(formData: FormData) {
  await requireAdmin();
  const until = pauseEnd(formData);
  if (until) {
    await prisma.appSetting.upsert({
      where: { key: TELEGRAM_SETTINGS.pausedUntil },
      create: { key: TELEGRAM_SETTINGS.pausedUntil, value: until.toISOString() },
      update: { value: until.toISOString() },
    });
  } else {
    await prisma.appSetting.deleteMany({ where: { key: TELEGRAM_SETTINGS.pausedUntil } });
  }
  revalidatePath('/', 'layout');
}

/** Lien d'invitation du groupe Telegram, affiché dans la page Alertes (vide : masqué). */
export async function setTelegramInviteAction(formData: FormData) {
  await requireAdmin();
  const raw = String(formData.get('lien') ?? '').trim();
  const url = parseTelegramInvite(raw);
  if (raw && !url) {
    redirect(`${PAGE}?erreur=${encodeURIComponent('Le lien doit commencer par https://t.me/')}`);
  }
  if (url) {
    await prisma.appSetting.upsert({
      where: { key: TELEGRAM_SETTINGS.inviteUrl },
      create: { key: TELEGRAM_SETTINGS.inviteUrl, value: url },
      update: { value: url },
    });
  } else {
    await prisma.appSetting.deleteMany({ where: { key: TELEGRAM_SETTINGS.inviteUrl } });
  }
  revalidatePath('/', 'layout');
}

/** Demande un message de test (ntfy et groupe Telegram), envoyé par le worker dans la minute. */
export async function requestNotifyTestAction() {
  await requireAdmin();
  const now = new Date().toISOString();
  await prisma.appSetting.upsert({
    where: { key: TELEGRAM_SETTINGS.testRequestedAt },
    create: { key: TELEGRAM_SETTINGS.testRequestedAt, value: now },
    update: { value: now },
  });
  revalidatePath(PAGE);
}

/** Types d'alertes envoyés au groupe (tous cochés : réglage effacé, tout part). */
export async function setTelegramTypesAction(formData: FormData) {
  await requireAdmin();
  const all = Object.values(AlertType) as string[];
  const picked = formData
    .getAll('types')
    .map(String)
    .filter((t) => all.includes(t));
  await saveSetting(
    TELEGRAM_SETTINGS.types,
    picked.length === all.length ? null : JSON.stringify(picked),
  );
  revalidatePath(PAGE);
}

/** « 22:30 » → minutes depuis minuit, sinon null. */
function minutes(value: FormDataEntryValue | null): number | null {
  const m = String(value ?? '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/** Heures silencieuses du groupe : messages sans son entre deux heures (vide : désactivées). */
export async function setTelegramQuietAction(formData: FormData) {
  await requireAdmin();
  const start = minutes(formData.get('debut'));
  const end = minutes(formData.get('fin'));
  const off = formData.get('off') !== null || start === null || end === null || start === end;
  await saveSetting(TELEGRAM_SETTINGS.quiet, off ? null : `${start}-${end}`);
  revalidatePath(PAGE);
}

/** Supprime les messages du bot des dernières 48 h : fait par le worker dans la minute. */
export async function requestTelegramPurgeAction() {
  await requireAdmin();
  await saveSetting(TELEGRAM_SETTINGS.purgeRequestedAt, new Date().toISOString());
  revalidatePath(PAGE);
}
