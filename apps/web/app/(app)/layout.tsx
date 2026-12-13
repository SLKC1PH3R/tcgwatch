import { Bell, Flag, LogOut, ServerCog } from 'lucide-react';
import Link from 'next/link';
import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { prisma } from '@tcgwatch/db';
import { Button } from '@/components/ui/button';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { AppBadge } from '@/components/app-badge';
import { BrandLogo } from '@/components/brand-logo';
import { BottomTabs } from '@/components/bottom-tabs';
import { InstallAppButton } from '@/components/install-app';
import { MainNav } from '@/components/main-nav';
import { MenuLayoutSwitch } from '@/components/menu-layout-switch';
import { MobileNav } from '@/components/mobile-nav';
import { ThemeToggle } from '@/components/theme-toggle';
import { VerifyBanner } from '@/components/verify-banner';
import { parseTheme } from '@/lib/theme';
import { PageFlip } from '@/components/page-flip';
import { SpaceTabs } from '@/components/space-tabs';
import { AccountMenu } from '@/components/account-menu';
import { PaletteToggle } from '@/components/palette-toggle';
import { ACCOUNT_LINKS } from '@/lib/navigation';
import { SearchBox } from '@/components/search-box';
import { SideNav } from '@/components/side-nav';
import { MENU_COOKIE, MENU_RAIL_COOKIE, parseMenuLayout } from '@/lib/menu-layout';
import { cn } from '@/lib/utils';
import { logoutAction } from '../(auth)/actions';

/** Début des dernières 24 heures (erreurs du worker signalées dans l'en-tête). */
const lastDay = () => new Date(Date.now() - 86_400_000);

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  // Nouveau compte : premiers pas (profil, ce qu'on collectionne, première carte et scellé).
  if (!user.onboarded) redirect('/premiers-pas');
  const admin = user.role === 'ADMIN';
  const [unread, reports, workerErrors] = await Promise.all([
    prisma.alertEvent.count({ where: { userId: user.id, acknowledged: false } }),
    admin ? prisma.errorReport.count({ where: { status: 'OPEN' } }) : 0,
    admin ? prisma.workerError.count({ where: { lastAt: { gte: lastDay() } } }) : 0,
  ]);
  const jar = await cookies();
  const theme = parseTheme(jar.get('theme')?.value);
  // Menu en haut (méga-menu) ou en barre latérale, au choix (ordinateur seulement).
  const menu = parseMenuLayout(jar.get(MENU_COOKIE)?.value);
  const side = menu === 'side';
  return (
    <div className={cn(side && 'lg:flex')}>
      {side && (
        <Suspense>
          <SideNav
            className="hidden lg:flex"
            initialCollapsed={jar.get(MENU_RAIL_COOKIE)?.value === '1'}
          />
        </Suspense>
      )}
      {/* Une page qui porte data-fit-screen (l'accueil) occupe exactement la hauteur de l'écran
        sur un écran assez grand : en-tête + contenu, sans défilement de la page. */}
      <div className="flex min-h-dvh min-w-0 flex-1 flex-col fit:has-[[data-fit-screen]]:h-dvh">
        <header className="sticky top-0 z-20 border-b border-border/60 bg-background/80 backdrop-blur-md">
          <AppBadge unread={unread} />
          {/* Pleine largeur : logo à gauche, menu centré, recherche et compte à droite.
            Les colonnes latérales ne descendent jamais sous leur contenu : faute de place,
            le menu se décale un peu plutôt que de déborder. */}
          <div
            className={cn(
              'flex w-full flex-wrap items-center gap-x-3 gap-y-3 px-4 py-3 sm:gap-x-5 md:px-8 md:py-4',
              !side &&
                'min-[1900px]:grid min-[1900px]:grid-cols-[minmax(max-content,1fr)_auto_minmax(max-content,1fr)]',
            )}
          >
            <Link
              href="/"
              aria-label="TCGWatch, accueil"
              className={cn('min-[1900px]:justify-self-start', side && 'lg:hidden')}
            >
              <BrandLogo compact />
            </Link>
            {/* Menu ordinateur ; sur mobile, il s'ouvre en plein écran depuis le bouton Menu. */}
            {!side && (
              <div className="order-last hidden w-full min-[1900px]:order-none min-[1900px]:w-auto lg:block">
                <Suspense>
                  <MainNav />
                </Suspense>
              </div>
            )}
            <div className="ml-auto flex min-w-0 items-center gap-1.5 min-[1900px]:justify-self-end sm:gap-2">
              <Suspense>
                <SearchBox className="w-32 sm:w-56 xl:w-48 2xl:w-56" />
              </Suspense>
              <InstallAppButton
                variant="ghost"
                className="hidden xl:inline-flex"
                label="Installer"
              />
              <MenuLayoutSwitch current={menu} className="hidden lg:flex" />
              <ThemeToggle initial={theme} />
              {admin && (
                <Link
                  href="/sources/erreurs"
                  title="Administration : erreurs du worker et sources de données"
                  aria-label={
                    workerErrors > 0
                      ? `Erreurs du worker, ${workerErrors} groupe${workerErrors > 1 ? 's' : ''} en 24 h`
                      : 'Erreurs du worker'
                  }
                  className="relative flex size-9 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-accent"
                >
                  <ServerCog className="size-4.5" />
                  {workerErrors > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-warning px-1 text-[10px] font-bold text-background tabular-nums">
                      {workerErrors > 99 ? '99+' : workerErrors}
                    </span>
                  )}
                </Link>
              )}
              {reports > 0 && (
                <Link
                  href="/signalements"
                  title="Signalements à traiter"
                  aria-label={`${reports} signalement${reports > 1 ? 's' : ''} à traiter`}
                  className="relative flex size-9 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-accent"
                >
                  <Flag className="size-4" />
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-background tabular-nums">
                    {reports}
                  </span>
                </Link>
              )}
              <Link
                href="/alertes"
                aria-label={unread > 0 ? `Alertes, ${unread} pas encore vues` : 'Alertes'}
                title="Alertes"
                className="relative flex size-9 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-accent"
              >
                <Bell className="size-4.5" />
                {unread > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground tabular-nums">
                    {unread > 99 ? '99+' : unread}
                  </span>
                )}
              </Link>
              {/* Profil, compte, aide et déconnexion derrière l'avatar ; sur mobile, en bas du
                menu plein écran. */}
              <AccountMenu name={user.name ?? user.email} className="hidden lg:block" />
              <Suspense>
                <MobileNav
                  footer={
                    <>
                      <nav
                        aria-label="Compte et aide"
                        className="flex flex-wrap gap-2 border-t border-border/60 px-4 pt-3"
                      >
                        {ACCOUNT_LINKS.filter((l) => l.href !== '/compte').map((l) => (
                          <Link
                            key={l.href}
                            href={l.href}
                            className="flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-sm font-medium hover:bg-accent"
                          >
                            <l.icon aria-hidden className="size-4 text-muted-foreground" />
                            {l.label}
                          </Link>
                        ))}
                      </nav>
                      <PaletteToggle className="border-t border-border/60 px-4" />
                      <div className="border-t border-border/60 px-4 pt-3 empty:hidden">
                        <InstallAppButton variant="secondary" className="w-full" />
                      </div>
                      <form
                        action={logoutAction}
                        className="flex items-center justify-between gap-3 border-t border-border/60 px-4 py-3"
                      >
                        <Link
                          href="/compte"
                          className="min-w-0 truncate text-sm text-muted-foreground hover:text-foreground"
                        >
                          {user.name ?? user.email} · Mon compte
                        </Link>
                        <Button type="submit" variant="outline" size="sm">
                          <LogOut />
                          Se déconnecter
                        </Button>
                      </form>
                    </>
                  }
                />
              </Suspense>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl px-4 pt-6 pb-24 md:px-8 md:pt-10 lg:pb-10 fit:has-[[data-fit-screen]]:flex fit:has-[[data-fit-screen]]:min-h-0 fit:has-[[data-fit-screen]]:max-w-[1680px] fit:has-[[data-fit-screen]]:flex-1 fit:has-[[data-fit-screen]]:flex-col fit:has-[[data-fit-screen]]:pt-5 fit:has-[[data-fit-screen]]:pb-5">
          {!user.emailVerified && (
            <div className="mb-3 shrink-0">
              <VerifyBanner email={user.email} />
            </div>
          )}
          <Suspense>
            <SpaceTabs />
          </Suspense>
          <PageFlip>{children}</PageFlip>
        </main>
        <BottomTabs />
      </div>
    </div>
  );
}
