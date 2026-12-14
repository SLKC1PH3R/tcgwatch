import type { Metadata } from 'next';
import { ExtensionCatalog } from '@/components/extension-catalog';

export const metadata: Metadata = { title: 'Catalogue des produits' };

type Props = { searchParams: Promise<{ q?: string }> };

/**
 * Catalogue des produits, par extension : les extensions par série, un clic ouvre leurs
 * produits scellés. Le catalogue global (tous les produits filtrés) est sur /series/tous.
 */
export default async function ProductCatalogPage({ searchParams }: Props) {
  const { q } = await searchParams;
  return <ExtensionCatalog mode="produits" q={q} />;
}
