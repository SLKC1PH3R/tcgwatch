import type { Metadata } from 'next';
import { ExtensionCatalog } from '@/components/extension-catalog';

export const metadata: Metadata = { title: 'Catalogue des cartes' };

type Props = { searchParams: Promise<{ q?: string }> };

/** Catalogue des cartes : les extensions par série, un clic ouvre leurs cartes. */
export default async function CardCatalogPage({ searchParams }: Props) {
  const { q } = await searchParams;
  return <ExtensionCatalog mode="cartes" q={q} />;
}
