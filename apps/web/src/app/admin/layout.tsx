import { requireFounder } from '@/lib/founder';

// Primera barrera. Cada página de /admin llama también a requireFounder(),
// porque el layout no siempre se vuelve a ejecutar al renderizar una página.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireFounder();
  return <>{children}</>;
}
