import { pino } from 'pino';
import { describe, expect, it, vi } from 'vitest';
import { parseBotCommand } from '../src/jobs/telegram-bot';
import { Notifier } from '../src/notify';

const logger = pino({ level: 'silent' });

describe('parseBotCommand', () => {
  it('lit /purge et ses variantes', () => {
    expect(parseBotCommand('/purge')).toEqual({ kind: 'bot' });
    expect(parseBotCommand('/purge@TcgWatchBot')).toEqual({ kind: 'bot' });
    expect(parseBotCommand('/purge 50')).toEqual({ kind: 'last', count: 50 });
    expect(parseBotCommand('/purge@TcgWatchBot 5000')).toEqual({ kind: 'last', count: 1000 });
    expect(parseBotCommand('/PURGE tout')).toEqual({ kind: 'all' });
    expect(parseBotCommand('/purge n’importe quoi')).toEqual({ kind: 'aide' });
    expect(parseBotCommand('/aide')).toEqual({ kind: 'aide' });
    expect(parseBotCommand('bonjour /purge')).toBeNull();
    expect(parseBotCommand('/purgeons')).toBeNull();
  });
});

describe('Notifier : messages du bot', () => {
  it('garde l’identifiant de chaque message envoyé au groupe', async () => {
    const fetchImpl = vi.fn(
      async () => new Response(JSON.stringify({ ok: true, result: { message_id: 42 } })),
    ) as unknown as typeof fetch;
    const seen: [string, number][] = [];
    const n = new Notifier(
      {
        telegramBotToken: 'tok',
        telegramChatId: '-100',
        onTelegramSent: (chat, id) => {
          seen.push([chat, id]);
        },
      },
      logger,
      fetchImpl,
    );
    await n.send({ title: 't', message: 'm' });
    expect(seen).toEqual([['-100', 42]]);
  });

  it('supprime par paquets de 100', async () => {
    const bodies: { message_ids: number[] }[] = [];
    const fetchImpl = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ ok: true, result: true }));
    }) as unknown as typeof fetch;
    const n = new Notifier({ telegramBotToken: 'tok', telegramChatId: '-100' }, logger, fetchImpl);
    const ids = Array.from({ length: 250 }, (_, i) => i + 1);
    await expect(n.deleteTelegramMessages('-100', ids)).resolves.toBe(250);
    expect(bodies.map((b) => b.message_ids.length)).toEqual([100, 100, 50]);
  });
});
