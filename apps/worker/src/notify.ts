import type { Logger } from '@tcgwatch/shared/logger';

export interface Notification {
  title: string;
  message: string;
  /** Lien ouvert au clic (fiche produit). */
  url?: string;
  /** Repères de prix affichés sous le message (« Prix conseillé : 29,99 € »…). */
  details?: string[];
  /** Texte du lien sur Telegram (« Voir la fiche » par défaut). */
  linkLabel?: string;
  priority?: 'min' | 'low' | 'default' | 'high' | 'urgent';
  /** Heures silencieuses : notification sans son (ntfy priorité basse, Telegram muet). */
  silent?: boolean;
  tags?: string[];
}

interface TelegramChat {
  id: number;
  type: string;
  title?: string;
  first_name?: string;
  last_name?: string;
}

export interface NotifierConfig {
  ntfyUrl?: string;
  ntfyToken?: string;
  telegramBotToken?: string;
  telegramChatId?: string;
  /** Appelé après chaque message envoyé au groupe (identifiant gardé pour /purge). */
  onTelegramSent?: (chatId: string, messageId: number) => Promise<void> | void;
}

/** Message reçu par le bot (getUpdates), réduit à ce dont les commandes ont besoin. */
export interface TelegramIncoming {
  updateId: number;
  chatId: string;
  messageId: number;
  fromId: number | null;
  text: string;
}

export interface DeliveryResult {
  ntfy: boolean;
  telegram: boolean;
}

const PRIORITY: Record<NonNullable<Notification['priority']>, string> = {
  min: '1',
  low: '2',
  default: '3',
  high: '4',
  urgent: '5',
};

/** En-têtes HTTP : ntfy n'accepte que l'ASCII, on encode en RFC 2047 si besoin. */
function headerSafe(value: string): string {
  // eslint-disable-next-line no-control-regex
  return /^[\x00-\x7f]*$/.test(value)
    ? value
    : `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;
}

export class Notifier {
  constructor(
    private readonly config: NotifierConfig,
    private readonly logger: Logger,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  get enabled() {
    return { ntfy: Boolean(this.config.ntfyUrl), telegram: this.telegramEnabled };
  }

  private get telegramEnabled() {
    return Boolean(this.config.telegramBotToken && this.config.telegramChatId);
  }

  /** Envoi sur les canaux du serveur (ntfy, groupe Telegram) ; `telegram: false` = bot en pause. */
  async send(
    n: Notification,
    opts: { telegram?: boolean; telegramSilent?: boolean } = {},
  ): Promise<DeliveryResult> {
    const [ntfy, telegram] = await Promise.all([
      this.sendNtfy(n),
      opts.telegram === false || !this.telegramEnabled
        ? false
        : this.sendTelegram(
            opts.telegramSilent === undefined ? n : { ...n, silent: opts.telegramSilent },
            this.config.telegramChatId!,
          ),
    ]);
    return { ntfy, telegram };
  }

  private async sendNtfy(n: Notification): Promise<boolean> {
    if (!this.config.ntfyUrl) return false;
    const headers: Record<string, string> = {
      Title: headerSafe(n.title),
      Priority: n.silent ? PRIORITY.low : PRIORITY[n.priority ?? 'default'],
      'Content-Type': 'text/plain; charset=utf-8',
    };
    if (n.tags?.length) headers.Tags = n.tags.join(',');
    if (n.url) {
      headers.Click = n.url;
      headers.Actions = `view, ${headerSafe('Voir la fiche')}, ${n.url}`;
    }
    if (this.config.ntfyToken) headers.Authorization = `Bearer ${this.config.ntfyToken}`;
    try {
      const res = await this.fetchImpl(this.config.ntfyUrl, {
        method: 'POST',
        headers,
        body: [n.message, ...(n.details ?? [])].join('\n'),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return true;
    } catch (err) {
      this.logger.error({ err, channel: 'ntfy' }, 'Échec d’envoi de la notification');
      return false;
    }
  }

  /**
   * Conversations récentes du bot (Telegram getUpdates) : retrouver l'identifiant du chat
   * après avoir écrit au bot. Ne marche que si le bot n'a pas de webhook.
   */
  async telegramChats(): Promise<{ id: string; name: string; type: string }[]> {
    if (!this.config.telegramBotToken) return [];
    const res = await this.fetchImpl(
      `https://api.telegram.org/bot${this.config.telegramBotToken}/getUpdates`,
      { signal: AbortSignal.timeout(10_000) },
    );
    if (!res.ok) throw new Error(`Telegram getUpdates : HTTP ${res.status}`);
    const data = (await res.json()) as {
      result?: {
        message?: { chat?: TelegramChat };
        channel_post?: { chat?: TelegramChat };
        my_chat_member?: { chat?: TelegramChat };
      }[];
    };
    const chats = new Map<string, { id: string; name: string; type: string }>();
    for (const u of data.result ?? []) {
      const chat = u.message?.chat ?? u.channel_post?.chat ?? u.my_chat_member?.chat;
      if (!chat) continue;
      const name =
        chat.title ?? ([chat.first_name, chat.last_name].filter(Boolean).join(' ') || '?');
      chats.set(String(chat.id), { id: String(chat.id), name, type: chat.type });
    }
    return [...chats.values()];
  }

  private async sendTelegram(n: Notification, chatId: string): Promise<boolean> {
    if (!this.telegramEnabled) return false;
    const escape = (s: string) =>
      s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
    const text = [
      `<b>${escape(n.title)}</b>`,
      escape(n.message),
      ...(n.details ?? []).map((d) => {
        const i = d.indexOf(' : ');
        if (i < 0) return escape(d);
        // Valeur en gras, précisions (source, écart) en texte normal.
        const value = d.slice(i + 3);
        const cut = value.search(/ · | \(/);
        const main = cut < 0 ? value : value.slice(0, cut);
        const rest = cut < 0 ? '' : value.slice(cut);
        return `${escape(d.slice(0, i))} : <b>${escape(main)}</b>${escape(rest)}`;
      }),
      n.url ? `<a href="${escape(n.url)}">${escape(n.linkLabel ?? 'Voir la fiche')}</a>` : '',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      const res = await this.fetchImpl(
        `https://api.telegram.org/bot${this.config.telegramBotToken}/sendMessage`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text,
            parse_mode: 'HTML',
            disable_notification: Boolean(n.silent),
            disable_web_page_preview: false,
          }),
          signal: AbortSignal.timeout(10_000),
        },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await this.remember(chatId, res);
      return true;
    } catch (err) {
      this.logger.error(
        { err: String(err), channel: 'telegram' },
        'Échec d’envoi de la notification',
      );
      return false;
    }
  }

  /** Garde l'identifiant d'un message envoyé (réponse sendMessage), sans jamais faire échouer l'envoi. */
  private async remember(chatId: string, res: Response) {
    if (!this.config.onTelegramSent) return;
    try {
      const data = (await res.json()) as { result?: { message_id?: number } };
      const id = data.result?.message_id;
      if (typeof id === 'number') await this.config.onTelegramSent(chatId, id);
    } catch (err) {
      this.logger.warn({ err: String(err) }, 'Identifiant du message Telegram non gardé');
    }
  }

  /** Appel de l'API du bot ; null si le bot n'est pas configuré ou si l'appel échoue. */
  private async telegramCall<T>(
    method: string,
    body: Record<string, unknown>,
    /** Échec sans avertissement (appel répété toutes les 20 s). */
    quiet = false,
  ): Promise<T | null> {
    if (!this.config.telegramBotToken) return null;
    try {
      const res = await this.fetchImpl(
        `https://api.telegram.org/bot${this.config.telegramBotToken}/${method}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(15_000),
        },
      );
      const data = (await res.json()) as { ok?: boolean; result?: T; description?: string };
      if (!data.ok) {
        this.logger[quiet ? 'debug' : 'warn'](
          { method, error: data.description },
          'Appel Telegram refusé',
        );
        return null;
      }
      return data.result ?? null;
    } catch (err) {
      this.logger[quiet ? 'debug' : 'warn'](
        { method, err: String(err) },
        'Appel Telegram impossible',
      );
      return null;
    }
  }

  /** Groupe configuré (TELEGRAM_CHAT_ID), ou null. */
  get telegramGroup(): string | null {
    return this.telegramEnabled ? this.config.telegramChatId! : null;
  }

  /**
   * Supprime des messages du groupe, par paquets de 100 (deleteMessages). Telegram ignore ceux
   * qu'il ne peut pas supprimer (plus de 48 h, déjà supprimés, pas les droits).
   */
  async deleteTelegramMessages(chatId: string, ids: number[]): Promise<number> {
    let done = 0;
    for (let i = 0; i < ids.length; i += 100) {
      const batch = ids.slice(i, i + 100);
      const ok = await this.telegramCall<boolean>('deleteMessages', {
        chat_id: chatId,
        message_ids: batch,
      });
      if (ok) done += batch.length;
    }
    return done;
  }

  /** Nouveaux messages reçus par le bot depuis `offset` (commandes). */
  async telegramUpdates(offset: number | null): Promise<TelegramIncoming[]> {
    const updates = await this.telegramCall<
      {
        update_id: number;
        message?: {
          message_id: number;
          chat: { id: number };
          from?: { id: number };
          text?: string;
        };
      }[]
    >(
      'getUpdates',
      {
        offset: offset ?? undefined,
        timeout: 0,
        allowed_updates: ['message'],
      },
      true,
    );
    return (updates ?? []).map((u) => ({
      updateId: u.update_id,
      chatId: String(u.message?.chat.id ?? ''),
      messageId: u.message?.message_id ?? 0,
      fromId: u.message?.from?.id ?? null,
      text: u.message?.text ?? '',
    }));
  }

  /** L'auteur est-il administrateur (ou créateur) du groupe ? */
  async isTelegramAdmin(chatId: string, userId: number): Promise<boolean> {
    const member = await this.telegramCall<{ status: string }>('getChatMember', {
      chat_id: chatId,
      user_id: userId,
    });
    return member?.status === 'administrator' || member?.status === 'creator';
  }

  /** Message court du bot dans le groupe (réponse à une commande), sans son. */
  async telegramReply(chatId: string, text: string): Promise<void> {
    const sent = await this.telegramCall<{ message_id: number }>('sendMessage', {
      chat_id: chatId,
      text,
      disable_notification: true,
    });
    if (sent && this.config.onTelegramSent) {
      await Promise.resolve(this.config.onTelegramSent(chatId, sent.message_id)).catch(() => {});
    }
  }

  /** Menu « / » de Telegram : commandes proposées dans le groupe. */
  async setTelegramCommands(): Promise<void> {
    await this.telegramCall('setMyCommands', {
      commands: [
        {
          command: 'purge',
          description: 'Supprimer les messages du bot (48 h) ; « 50 » ou « tout »',
        },
        { command: 'aide', description: 'Commandes du bot' },
      ],
    });
  }
}
