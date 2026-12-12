/** Clés des réglages globaux (AppSetting) liés à Telegram. */
export const TELEGRAM_SETTINGS = {
  /** Pause du bot (groupe Telegram) jusqu'à cette date (ISO). */
  pausedUntil: 'telegram.pausedUntil',
  /** Lien d'invitation du groupe Telegram, affiché dans la page Alertes. */
  inviteUrl: 'telegram.inviteUrl',
  /** Test demandé depuis la page Membres (ISO) : le worker l'envoie dans la minute. */
  testRequestedAt: 'notify.testRequestedAt',
  /** Résultat du dernier test : { at, ntfy, telegram } en JSON. */
  testResult: 'notify.testResult',
  /** Types d'alertes envoyés au groupe (JSON, liste) ; absent : tous. */
  types: 'telegram.types',
  /** Heures silencieuses du groupe (« début-fin » en minutes, heure de Paris) : sans son. */
  quiet: 'telegram.quiet',
  /** Nettoyage demandé depuis la page Bot Telegram (ISO) : le worker le fait dans la minute. */
  purgeRequestedAt: 'telegram.purgeRequestedAt',
  /** Résultat du dernier nettoyage : { at, deleted } en JSON. */
  purgeResult: 'telegram.purgeResult',
  /** Prochain update_id à lire (getUpdates) : commandes du bot déjà traitées. */
  updateOffset: 'telegram.updateOffset',
} as const;

/** Types d'alertes envoyés au groupe ; null = tous (réglage absent ou illisible). */
export function parseTelegramTypes(value: string | null | undefined): string[] | null {
  if (!value) return null;
  try {
    const v = JSON.parse(value) as unknown;
    return Array.isArray(v) && v.every((t) => typeof t === 'string') ? v : null;
  } catch {
    return null;
  }
}

/** Heures silencieuses du groupe : minutes de début et de fin, ou null. */
export function parseTelegramQuiet(
  value: string | null | undefined,
): { start: number; end: number } | null {
  const m = value?.match(/^(\d{1,4})-(\d{1,4})$/);
  if (!m) return null;
  const start = Number(m[1]);
  const end = Number(m[2]);
  return start < 1440 && end < 1440 && start !== end ? { start, end } : null;
}

export interface NotifyTestResult {
  at: string;
  ntfy: boolean;
  telegram: boolean;
  /** Bot en pause : Telegram non essayé. */
  paused?: boolean;
}

export function parseNotifyTestResult(value: string | null | undefined): NotifyTestResult | null {
  if (!value) return null;
  try {
    const r = JSON.parse(value) as NotifyTestResult;
    return typeof r.at === 'string' ? r : null;
  } catch {
    return null;
  }
}

/** Date d'une pause enregistrée (ISO), ou null si absente ou illisible. */
export function parsePausedUntil(value: string | null | undefined): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Lien d'invitation Telegram valide (https://t.me/…), sinon null. */
export function parseTelegramInvite(value: string | null | undefined): string | null {
  const v = value?.trim();
  return v && /^https:\/\/(t\.me|telegram\.me)\/\S+$/.test(v) ? v : null;
}
