'use client';

import { WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';

type BadgeNavigator = Navigator & {
  setAppBadge?: (n?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

/**
 * Pastille de l'appli installée (nombre d'alertes pas encore vues) et bandeau « hors ligne »
 * quand le réseau tombe : la page affichée est alors la dernière version gardée.
 */
export function AppBadge({ unread }: { unread: number }) {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const nav = navigator as BadgeNavigator;
    if (unread > 0) nav.setAppBadge?.(unread).catch(() => undefined);
    else nav.clearAppBadge?.().catch(() => undefined);
  }, [unread]);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  if (!offline) return null;
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 bg-warning/15 px-4 py-1.5 text-xs font-medium text-warning"
    >
      <WifiOff className="size-3.5" /> Hors ligne : vous consultez la dernière version gardée de
      cette page.
    </div>
  );
}
