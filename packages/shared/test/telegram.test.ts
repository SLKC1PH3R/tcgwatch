import { describe, expect, it } from 'vitest';
import {
  parsePausedUntil,
  parseTelegramInvite,
  parseTelegramQuiet,
  parseTelegramTypes,
} from '../src/telegram';

describe('parsePausedUntil', () => {
  it('lit une date ISO', () => {
    const d = new Date('2026-11-27T12:00:00Z');
    expect(parsePausedUntil(d.toISOString())).toEqual(d);
    expect(parsePausedUntil('n’importe quoi')).toBeNull();
    expect(parsePausedUntil(null)).toBeNull();
  });
});

describe('parseTelegramInvite', () => {
  it('accepte seulement un lien Telegram', () => {
    expect(parseTelegramInvite(' https://t.me/+AbCdEf ')).toBe('https://t.me/+AbCdEf');
    expect(parseTelegramInvite('https://exemple.fr')).toBeNull();
    expect(parseTelegramInvite('')).toBeNull();
  });
});

describe('parseTelegramTypes', () => {
  it('liste des types, ou null (tous) si absent ou illisible', () => {
    expect(parseTelegramTypes('["BACK_IN_STOCK","PRICE_TARGET"]')).toEqual([
      'BACK_IN_STOCK',
      'PRICE_TARGET',
    ]);
    expect(parseTelegramTypes('[]')).toEqual([]);
    expect(parseTelegramTypes(null)).toBeNull();
    expect(parseTelegramTypes('pas du json')).toBeNull();
    expect(parseTelegramTypes('[1,2]')).toBeNull();
  });
});

describe('parseTelegramQuiet', () => {
  it('« début-fin » en minutes', () => {
    expect(parseTelegramQuiet('1320-480')).toEqual({ start: 1320, end: 480 });
    expect(parseTelegramQuiet('480-480')).toBeNull();
    expect(parseTelegramQuiet('2000-10')).toBeNull();
    expect(parseTelegramQuiet(undefined)).toBeNull();
  });
});
