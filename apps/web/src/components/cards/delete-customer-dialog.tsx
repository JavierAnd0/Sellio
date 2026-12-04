"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { AlertTriangle, Trash2 } from "lucide-react";

import {
  deleteCustomerAction,
  type DeleteCustomerActionResult,
} from "@/actions/cards/customer.actions";

interface DeleteCustomerDialogProps {
  customer: { id: string; name: string | null; phone: string };
  onClose: () => void;
  onDeleted: (outcome: Extract<DeleteCustomerActionResult, { ok: true }>["outcome"]) => void;
  /** Acción del servidor; se puede cambiar en pruebas. */
  action?: (customerId: string) => Promise<DeleteCustomerActionResult>;
}

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2 focus-visible:ring-offset-bg";

/**
 * Confirmación para borrar un cliente del negocio. La opción segura
 * (Cancelar) recibe el foco; Esc y el fondo cierran mientras no esté borrando.
 */
export function DeleteCustomerDialog({
  customer,
  onClose,
  onDeleted,
  action = deleteCustomerAction,
}: DeleteCustomerDialogProps) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const label = customer.name?.trim() || customer.phone;

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !pending) {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [pending, onClose]);

  const confirm = () => {
    if (pending) return;
    setError(null);
    startTransition(async () => {
      let res: DeleteCustomerActionResult;
      try {
        res = await action(customer.id);
      } catch {
        res = { ok: false, error: "No pudimos borrar al cliente. Revisa tu conexión e intenta de nuevo." };
      }
      if (res.ok) onDeleted(res.outcome);
      else setError(res.error);
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <button
        type="button"
        aria-label="Cerrar"
        tabIndex={-1}
        className="absolute inset-0 bg-black/60"
        onClick={() => !pending && onClose()}
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-customer-title"
        aria-describedby="delete-customer-desc"
        className="relative w-full max-w-md rounded-2xl border border-border/15 bg-surface p-6 motion-safe:animate-fade-slide-up"
      >
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-error/10">
          <Trash2 size={20} className="text-error" aria-hidden />
        </div>
        <h2
          id="delete-customer-title"
          className="text-pretty font-display text-xl font-extrabold tracking-tight text-fg"
        >
          ¿Borrar a {label}?
        </h2>
        <div id="delete-customer-desc" className="mt-2 space-y-2 text-pretty text-sm text-muted">
          {customer.name && <p className="font-medium text-fg tabular-nums">{customer.phone}</p>}
          <p>
            Sale de todas las tarjetas de tu negocio y libera su cupo en tu plan.
            Si tenía puntos, el historial se conserva sin sus datos.
          </p>
          <p className="font-semibold text-fg">No se puede deshacer.</p>
        </div>

        {error && (
          <p role="alert" className="mt-4 flex items-start gap-1.5 text-sm font-medium text-fg">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-error" aria-hidden />
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelRef}
            type="button"
            onClick={onClose}
            disabled={pending}
            className={`inline-flex min-h-11 items-center justify-center rounded-xl border border-border/15 px-4 text-sm font-semibold text-fg transition-colors hover:border-border/30 hover:bg-surface-2 disabled:opacity-50 md:min-h-10 ${focusRing}`}
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={confirm}
            aria-disabled={pending || undefined}
            className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-coral-deep px-4 text-sm font-bold text-white transition-colors hover:bg-coral-deeper aria-disabled:cursor-wait aria-disabled:opacity-60 md:min-h-10 ${focusRing}`}
          >
            <Trash2 size={16} aria-hidden />
            {pending ? "Borrando…" : "Sí, borrar"}
          </button>
        </div>
      </div>
    </div>
  );
}
