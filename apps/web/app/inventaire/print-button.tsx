'use client';

import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Ouvre la fenêtre d'impression du navigateur (« Enregistrer en PDF »). */
export function PrintButton() {
  return (
    <Button type="button" onClick={() => window.print()}>
      <Printer /> Enregistrer en PDF
    </Button>
  );
}
