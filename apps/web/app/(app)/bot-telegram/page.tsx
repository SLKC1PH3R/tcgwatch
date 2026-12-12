import type { Metadata } from 'next';
import Link from 'next/link';
import { prisma, type AlertType } from '@tcgwatch/db';
import {
  formatDateTime,
  parseNotifyTestResult,
  parsePausedUntil,
  parseTelegramInvite,
  parseTelegramQuiet,
  parseTelegramTypes,
  TELEGRAM_SETTINGS,
} from '@tcgwatch/shared';
import { BellOff, Eraser, ExternalLink, Pause, Play, Send } from 'lucide-react';
import { AutoRefresh } from '@/components/auto-refresh';
import { FormError } from '@/components/form-message';
import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ago, ALERT_STYLE, ALERT_TYPES } from '@/lib/alerts';
import { requireUser } from '@/lib/auth';
import { followsAll } from '@/lib/follows';
import { cn } from '@/lib/utils';
import {
  requestNotifyTestAction,
  requestTelegramPurgeAction,
  setGlobalTelegramPauseAction,
  setTelegramInviteAction,
  setTelegramQuietAction,
  setTelegramTypesAction,
} from './actions';

export const metadata: Metadata = { title: 'Bot Telegram' };

/** Heure de la requête (pause en cours, compteurs). */
const currentTime = () => new Date();

/** Durées de pause proposées (heures). */
const PAUSES = [
  { hours: 1, label: '1 h' },
  { hours: 8, label: '8 h' },
  { hours: 24, label: '24 h' },
  { hours: 24 * 7, label: '7 j' },
];

const DAY_MS = 86_400_000;

/** Résultat du dernier nettoyage (JSON { at, deleted }). */
function parsePurgeResult(value: string | null): { at: Date; deleted: number } | null {
  if (!value) return null;
  try {
    const r = JSON.parse(value) as { at?: string; deleted?: number };
    return r.at ? { at: new Date(r.at), deleted: r.deleted ?? 0 } : null;
  } catch {
    return null;
  }
}

/** Commandes du bot, tapées dans le groupe par un administrateur du groupe. */
const COMMANDS = [
  { cmd: '/purge', text: 'supprime les messages du bot des dernières 48 h' },
  { cmd: '/purge 50', text: 'supprime les 50 derniers messages du groupe, de tout le monde' },
  { cmd: '/purge tout', text: 'supprime tout ce qui peut l’être' },
  { cmd: '/aide', text: 'rappelle ces commandes' },
];

/** Minutes depuis minuit → « 22:30 ». */
const hhmm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

type Props = { searchParams: Promise<{ erreur?: string }> };

/**
 * Bot Telegram du groupe : état et pause, types d'alertes envoyés, heures silencieuses, lien
 * d'invitation, test et derniers messages. Réglages réservés aux administrateurs ; les autres
 * membres voient la page en lecture.
 */
export default async function TelegramBotPage({ searchParams }: Props) {
  const user = await requireUser();
  const admin = user.role === 'ADMIN';
  const { erreur } = await searchParams;
  const now = currentTime();
  const since = new Date(now.getTime() - 7 * DAY_MS);

  const [settings, perType, recent, adminScopes] = await Promise.all([
    prisma.appSetting.findMany({
      where: {
        key: {
          in: [
            TELEGRAM_SETTINGS.pausedUntil,
            TELEGRAM_SETTINGS.inviteUrl,
            TELEGRAM_SETTINGS.testRequestedAt,
            TELEGRAM_SETTINGS.testResult,
            TELEGRAM_SETTINGS.types,
            TELEGRAM_SETTINGS.quiet,
            TELEGRAM_SETTINGS.purgeRequestedAt,
            TELEGRAM_SETTINGS.purgeResult,
          ],
        },
      },
    }),
    prisma.alertEvent.groupBy({
      by: ['type'],
      where: { sentTelegram: true, createdAt: { gte: since } },
      _count: { _all: true },
    }),
    prisma.alertEvent.findMany({
      where: { sentTelegram: true },
      // Un message par alerte (journalisée pour chaque destinataire).
      distinct: ['dedupeKey'],
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: { id: true, type: true, title: true, url: true, createdAt: true },
    }),
    prisma.user.findMany({
      where: { role: 'ADMIN' },
      select: { role: true, alertSettings: { select: { followAll: true } } },
    }),
  ]);
  const setting = (key: string) => settings.find((s) => s.key === key)?.value ?? null;
  const pause = parsePausedUntil(setting(TELEGRAM_SETTINGS.pausedUntil));
  const paused = pause !== null && pause > now;
  const invite = parseTelegramInvite(setting(TELEGRAM_SETTINGS.inviteUrl));
  const testPending = setting(TELEGRAM_SETTINGS.testRequestedAt) !== null;
  const lastTest = parseNotifyTestResult(setting(TELEGRAM_SETTINGS.testResult));
  const types = parseTelegramTypes(setting(TELEGRAM_SETTINGS.types));
  const quiet = parseTelegramQuiet(setting(TELEGRAM_SETTINGS.quiet));
  const purgePending = setting(TELEGRAM_SETTINGS.purgeRequestedAt) !== null;
  const lastPurge = parsePurgeResult(setting(TELEGRAM_SETTINGS.purgeResult));
  const sent = new Map(perType.map((t) => [t.type, t._count._all]));
  const sentTotal = [...sent.values()].reduce((a, b) => a + b, 0);
  const enabled = (t: AlertType) => types === null || types.includes(t);
  const everything = adminScopes.some((u) => followsAll(u, u.alertSettings));
  const mark = (ok: boolean) => (ok ? '✓' : '✗');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bot Telegram"
        description="Le bot publie les alertes TCGWatch dans le groupe Telegram : choisissez ce qui part, quand, et mettez-le en pause au besoin."
        actions={
          invite && (
            <Button asChild variant="outline">
              <a href={invite} target="_blank" rel="noopener noreferrer">
                <Send /> Rejoindre le groupe <ExternalLink className="size-3.5" />
              </a>
            </Button>
          )
        }
      />
      <FormError message={erreur} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          {/* État et pause */}
          <Card className={cn(paused && 'border-warning/60')}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                État
                {paused ? (
                  <Badge variant="warning">En pause</Badge>
                ) : (
                  <Badge variant="success">Actif</Badge>
                )}
              </CardTitle>
              <CardDescription>
                {paused
                  ? `En pause jusqu’au ${formatDateTime(pause)} : rien n’est envoyé au groupe.`
                  : `${sentTotal} message${sentTotal > 1 ? 's' : ''} envoyé${sentTotal > 1 ? 's' : ''} au groupe ces 7 derniers jours.`}
              </CardDescription>
            </CardHeader>
            {admin && (
              <CardContent className="space-y-4">
                <form action={setGlobalTelegramPauseAction} className="flex flex-wrap gap-1.5">
                  {PAUSES.map((p) => (
                    <Button
                      key={p.hours}
                      type="submit"
                      name="heures"
                      value={p.hours}
                      size="sm"
                      variant="outline"
                    >
                      <Pause /> {p.label}
                    </Button>
                  ))}
                  {paused && (
                    <Button type="submit" name="heures" value={0} size="sm">
                      <Play /> Reprendre
                    </Button>
                  )}
                </form>
                <div className="flex flex-wrap items-center gap-3 border-t pt-4">
                  <form action={requestNotifyTestAction}>
                    <Button type="submit" size="sm" variant="secondary" disabled={testPending}>
                      <Send /> {testPending ? 'Test en cours…' : 'Envoyer un test'}
                    </Button>
                  </form>
                  <p className="text-xs text-muted-foreground" aria-live="polite">
                    {testPending ? (
                      <>
                        Le worker l’envoie dans la minute (ntfy et groupe Telegram).
                        <AutoRefresh seconds={8} />
                      </>
                    ) : lastTest ? (
                      <>
                        Dernier test {ago(new Date(lastTest.at))} :{' '}
                        <span className={lastTest.ntfy ? 'text-success' : 'text-destructive'}>
                          ntfy {mark(lastTest.ntfy)}
                        </span>{' '}
                        ·{' '}
                        <span
                          className={
                            lastTest.paused
                              ? 'text-warning'
                              : lastTest.telegram
                                ? 'text-success'
                                : 'text-destructive'
                          }
                        >
                          Telegram {lastTest.paused ? '(bot en pause)' : mark(lastTest.telegram)}
                        </span>
                      </>
                    ) : (
                      'Vérifie que le bot et ntfy répondent.'
                    )}
                  </p>
                </div>
              </CardContent>
            )}
          </Card>

          {/* Types d'alertes */}
          <Card>
            <CardHeader>
              <CardTitle>Ce qui part dans le groupe</CardTitle>
              <CardDescription>
                Le bot relaie les alertes du compte administrateur (
                {everything ? 'tous les produits du site' : 'ses produits suivis'}, réglage dans{' '}
                <Link href="/produits/mes-produits" className="underline underline-offset-2">
                  Mes suivis
                </Link>
                ). Décochez ce qui ne doit pas aller dans le groupe : les alertes restent dans la
                page Alertes et sur le navigateur.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form action={setTelegramTypesAction} className="space-y-3">
                <ul className="divide-y rounded-xl border">
                  {ALERT_TYPES.map((t) => (
                    <li key={t}>
                      <label
                        className={cn(
                          'flex items-center gap-3 px-3 py-2.5',
                          admin && 'cursor-pointer hover:bg-accent/40',
                        )}
                      >
                        <input
                          type="checkbox"
                          name="types"
                          value={t}
                          defaultChecked={enabled(t)}
                          disabled={!admin}
                          className="size-4 shrink-0 accent-primary"
                        />
                        <span className="min-w-0 flex-1">
                          <span
                            className={cn('block text-sm font-medium', ALERT_STYLE[t].className)}
                          >
                            {ALERT_STYLE[t].label}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {ALERT_STYLE[t].hint}
                          </span>
                        </span>
                        <span
                          className="shrink-0 text-xs text-muted-foreground tabular-nums"
                          title="Messages envoyés au groupe ces 7 derniers jours"
                        >
                          {sent.get(t) ?? 0} / 7 j
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
                {admin && (
                  <div className="flex justify-end">
                    <Button type="submit">Enregistrer</Button>
                  </div>
                )}
              </form>
              <p className="mt-3 text-xs text-muted-foreground">
                Les résumés et récapitulatifs de nuit partent toujours.
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          {/* Heures silencieuses */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                Heures silencieuses du groupe
                {quiet && <BellOff aria-hidden className="size-4 text-muted-foreground" />}
              </CardTitle>
              <CardDescription>
                {quiet
                  ? `De ${hhmm(quiet.start)} à ${hhmm(quiet.end)} (heure de Paris), les messages arrivent sans son.`
                  : 'Désactivées : chaque message fait sonner le téléphone des membres.'}
              </CardDescription>
            </CardHeader>
            {admin && (
              <CardContent>
                <form action={setTelegramQuietAction} className="flex flex-wrap items-end gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="tg-quiet-start">De</Label>
                    <Input
                      id="tg-quiet-start"
                      name="debut"
                      type="time"
                      defaultValue={hhmm(quiet?.start ?? 22 * 60)}
                      className="w-32"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="tg-quiet-end">À</Label>
                    <Input
                      id="tg-quiet-end"
                      name="fin"
                      type="time"
                      defaultValue={hhmm(quiet?.end ?? 8 * 60)}
                      className="w-32"
                    />
                  </div>
                  <Button type="submit">Enregistrer</Button>
                  {quiet && (
                    <Button type="submit" name="off" value="1" variant="ghost">
                      Désactiver
                    </Button>
                  )}
                </form>
              </CardContent>
            )}
          </Card>

          {/* Nettoyage */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Eraser aria-hidden className="size-5 text-muted-foreground" /> Nettoyer le groupe
              </CardTitle>
              <CardDescription>
                Telegram ne permet de supprimer que les messages de moins de 48 h. Pour supprimer
                les messages des membres, le bot doit être administrateur du groupe avec le droit «
                Supprimer des messages ».
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {admin && (
                <div className="flex flex-wrap items-center gap-3">
                  <form action={requestTelegramPurgeAction}>
                    <Button type="submit" size="sm" variant="outline" disabled={purgePending}>
                      <Eraser />{' '}
                      {purgePending ? 'Nettoyage en cours…' : 'Supprimer les messages du bot'}
                    </Button>
                  </form>
                  <p className="text-xs text-muted-foreground" aria-live="polite">
                    {purgePending ? (
                      <>
                        Le worker s’en charge dans la minute.
                        <AutoRefresh seconds={8} />
                      </>
                    ) : lastPurge ? (
                      `Dernier nettoyage ${ago(lastPurge.at)} : ${lastPurge.deleted} message${lastPurge.deleted > 1 ? 's' : ''} visé${lastPurge.deleted > 1 ? 's' : ''}.`
                    ) : (
                      'Messages du bot des dernières 48 h.'
                    )}
                  </p>
                </div>
              )}
              <div>
                <p className="mb-2 text-sm font-medium">Commandes dans le groupe</p>
                <ul className="space-y-1.5 text-sm">
                  {COMMANDS.map((c) => (
                    <li key={c.cmd} className="flex flex-wrap gap-x-2">
                      <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                        {c.cmd}
                      </code>
                      <span className="text-muted-foreground">{c.text}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-muted-foreground">
                  Réservées aux administrateurs du groupe Telegram ; le bot répond dans les 20
                  secondes.
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Lien d'invitation */}
          {admin && (
            <Card>
              <CardHeader>
                <CardTitle>Lien d’invitation</CardTitle>
                <CardDescription>
                  Affiché aux membres ici et dans la page Alertes (« Rejoindre le groupe »). Laissez
                  vide pour le masquer.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form action={setTelegramInviteAction} className="flex flex-wrap gap-2">
                  <Input
                    aria-label="Lien d’invitation du groupe"
                    name="lien"
                    defaultValue={invite ?? ''}
                    placeholder="https://t.me/+…"
                    className="min-w-0 flex-1"
                  />
                  <Button type="submit" variant="outline">
                    Enregistrer
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          {/* Derniers messages */}
          <Card>
            <CardHeader>
              <CardTitle>Derniers messages envoyés</CardTitle>
            </CardHeader>
            <CardContent>
              {recent.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Aucun message envoyé au groupe pour le moment.
                </p>
              ) : (
                <ul className="divide-y">
                  {recent.map((e) => (
                    <li key={e.id} className="flex items-start gap-3 py-2.5">
                      <span
                        className={cn(
                          'w-28 shrink-0 text-xs font-medium',
                          ALERT_STYLE[e.type].className,
                        )}
                      >
                        {ALERT_STYLE[e.type].label}
                      </span>
                      <span className="min-w-0 flex-1 text-sm">
                        {e.url ? (
                          <a href={e.url} className="hover:underline">
                            {e.title}
                          </a>
                        ) : (
                          e.title
                        )}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {ago(e.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
