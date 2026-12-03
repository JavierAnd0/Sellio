/**
 * Mientras carga una pantalla del panel: el menú ya está, y aquí va la forma
 * de la página (título y bloques) en superficies quietas, sin parpadeo infinito.
 */
export default function DashboardLoading() {
  return (
    <div aria-busy="true" aria-live="polite" className="mx-auto w-full max-w-3xl">
      <span className="sr-only">Cargando…</span>
      <div aria-hidden className="space-y-3">
        <div className="h-9 w-48 rounded-lg bg-surface-2" />
        <div className="h-4 w-72 max-w-full rounded bg-surface-2/70" />
        <div className="mt-10 h-40 rounded-xl border border-border/10 bg-surface" />
        <div className="h-24 rounded-xl border border-border/10 bg-surface" />
        <div className="h-24 rounded-xl border border-border/10 bg-surface" />
      </div>
    </div>
  );
}
