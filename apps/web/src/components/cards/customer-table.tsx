"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  Gift,
  Plus,
  Search,
  Trash2,
  Undo2,
  Users,
  X,
} from "lucide-react";
import type { Customer } from "@sellio/domain";

import {
  addPointsAction,
  redeemRewardAction,
  undoPointsAction,
  type PointsResult,
} from "@/actions/cards/customer.actions";

import {
  UNDO_WINDOW_MS,
  firstName,
  isActive,
  SUFFIX_DIGITS,
  numericQuery,
  phoneMarkRange,
  n,
  pts,
  relativeDate,
  rewardStatus,
  searchCustomers,
  sortByRecentActivity,
  splitPhone,
  nameMatchRange,
  clockTime,
} from "./customer-ui";
import { DeleteCustomerDialog } from "./delete-customer-dialog";

interface CustomerWithMembership extends Customer {
  membership: {
    id: string;
    slug: string;
    points: number;
    joinedAt: Date;
    lastActivityAt: Date | null;
  };
}

interface CustomerTableProps {
  customers: CustomerWithMembership[];
  pointsPerCheckin?: number;
  pointsForReward: number;
  rewardDescription: string;
  /** Búsqueda con la que abre la pantalla (viene del buscador de caja del inicio). */
  initialSearch?: string;
  /**
   * 'till': versión del inicio. Sin búsqueda muestra los 3 que vinieron hace
   * poco; al buscar, hasta 5 resultados y un enlace a la lista completa.
   */
  variant?: "full" | "till";
  /** Lista completa de Clientes (solo en 'till'). */
  moreHref?: string;
  /**
   * Búsqueda pedida desde fuera (p. ej. al tocar un movimiento del inicio).
   * `n` cambia en cada pedido, aunque el texto sea el mismo.
   */
  searchRequest?: { q: string; n: number } | null;
  /** Zona horaria del negocio, para "Última visita". */
  timeZone?: string | null;
  /** Otras tarjetas del negocio: si nadie coincide, se ofrece buscar ahí. */
  otherCards?: {
    id: string;
    name: string;
    customers: CustomerWithMembership[];
  }[];
  onSearchOtherCard?: (cardId: string, query: string) => void;
  /** Nombre de la tarjeta, para el aviso cuando el negocio tiene varias. */
  cardName?: string;
  /** Póster QR de la tarjeta: lo que se ofrece cuando el cliente aún no está registrado. */
  posterHref?: string;
  /** Se vació el buscador (tras haber buscado algo). */
  onSearchCleared?: () => void;
  /** Dueño o admin: puede borrar clientes (solo en la lista completa). */
  canDelete?: boolean;
}

type Busy = "add" | "redeem" | "undo";

interface RowState {
  busy?: Busy;
  error?: { message: string; retry?: Busy; needsLogin?: boolean };
  confirmRedeem?: boolean;
  /**
   * Clave anti-duplicado del movimiento en curso. Se crea al tocar "+" o al
   * abrir la confirmación de canje y se reutiliza al reintentar: si la primera
   * llamada sí llegó al servidor, el reintento no suma ni canjea dos veces.
   */
  requestId?: { kind: "add" | "redeem"; id: string };
  /** Última suma o canje de esta fila, deshacible mientras dure la ventana. */
  lastAdd?: {
    txId: string;
    points: number;
    kind: "add" | "redeem";
    /** Hora del movimiento (ms). */
    at: number;
  };
  /** Momento del último cambio de puntos (anima la cifra solo entonces). */
  bumpedAt?: number;
}

interface Notice {
  id: number;
  kind: "add" | "redeem" | "undo" | "delete";
  membershipId: string;
  message: string;
  undoTxId?: string;
}

const NOTICE_MS = 8000;

/** "4:42 p. m.": la hora del movimiento, para que deshacer diga cuál es. */
const clock = (ms: number, timeZone?: string | null) =>
  clockTime(new Date(ms), timeZone);
/** localStorage puede fallar (ventana privada, bloqueado): entonces no se recuerda y ya. */
const readStore = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const writeStore = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* sin memoria, sin problema */
  }
};
const NUMERIC_KEY = "sellio_numeric_keyboard";
const TILL_RECENT = 3;
const TILL_RESULTS = 5;

// ─── Clases (paleta Sellio, DESIGN.md) ──────────────────────────────────────

const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2 focus-visible:ring-offset-bg";

/** Acción de fila: contorno neutro; el coral queda para el momento de canjear. */
const btnAdd = `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-border/25 px-4 min-h-11 md:min-h-10 text-sm font-bold text-fg transition-colors hover:border-border/50 hover:bg-surface-2 aria-disabled:opacity-50 aria-disabled:cursor-wait ${focusRing}`;

const btnSecondary = `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-border/15 px-4 min-h-11 md:min-h-10 text-sm font-semibold text-fg transition-colors hover:border-border/30 hover:bg-surface-2 disabled:opacity-50 disabled:pointer-events-none aria-disabled:opacity-50 aria-disabled:cursor-wait ${focusRing}`;

const btnPrimary = `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-coral-deep px-4 min-h-11 md:min-h-10 text-sm font-bold text-white transition-colors hover:bg-coral-deeper disabled:opacity-50 disabled:pointer-events-none aria-disabled:opacity-50 aria-disabled:cursor-wait ${focusRing}`;

const btnText = `aria-disabled:opacity-50 inline-flex items-center justify-center gap-1.5 rounded-lg px-2 min-h-11 md:min-h-9 text-sm font-semibold text-fg underline underline-offset-4 decoration-border/30 hover:decoration-fg ${focusRing}`;

const btnIcon = `flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg md:h-9 md:w-9 ${focusRing}`;

export function CustomerTable({
  customers: customersProp,
  pointsPerCheckin = 1,
  pointsForReward,
  rewardDescription,
  initialSearch = "",
  variant = "full",
  moreHref,
  searchRequest,
  timeZone,
  otherCards = [],
  onSearchOtherCard,
  cardName,
  posterHref,
  onSearchCleared,
  canDelete = false,
}: CustomerTableProps) {
  const pathname = usePathname();
  const router = useRouter();
  // Borrados en esta pantalla: salen de la lista sin esperar al servidor.
  const [removed, setRemoved] = useState<ReadonlySet<string>>(() => new Set());
  const [deleting, setDeleting] = useState<CustomerWithMembership | null>(null);
  const customers = useMemo(
    () => (removed.size ? customersProp.filter((c) => !removed.has(c.id)) : customersProp),
    [customersProp, removed],
  );
  // Tras cada movimiento, las cifras y los últimos movimientos del servidor se
  // ponen al día (agrupado: varias sumas seguidas piden una sola actualización).
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshSoon = () => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => router.refresh(), 1200);
  };
  const [search, setSearch] = useState(initialSearch);
  const [numericKeyboard, setNumericKeyboard] = useState(false);
  const [points, setPoints] = useState<Record<string, number>>({});
  const [rows, setRows] = useState<Record<string, RowState>>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const undoTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const searchRef = useRef<HTMLInputElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  /** Búsqueda en la que ya se usó Enter (para no sumar dos veces). */
  const [enteredFor, setEnteredFor] = useState<string | null>(null);
  /** Fila cuyo canje se abrió con Enter: al cerrarlo, el foco vuelve al buscador. */
  const returnToSearch = useRef<string | null>(null);
  const backToSearch = (id: string) => {
    if (returnToSearch.current !== id) return;
    returnToSearch.current = null;
    // Después de que la fila mueva su foco (efecto de Actions).
    setTimeout(() => {
      searchRef.current?.focus({ preventScroll: true });
      searchRef.current?.select();
    }, 60);
  };
  const listRef = useRef<HTMLDivElement>(null);

  // Pantalla táctil: ahí tiene sentido elegir teclado (123 / ABC), y no los atajos.
  const [touch, setTouch] = useState(false);
  // El teclado elegido se recuerda en este dispositivo (solo en pantallas táctiles).
  useEffect(() => {
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    setTouch(coarse);
    if (coarse && readStore(NUMERIC_KEY) === "1")
      setNumericKeyboard(true);
  }, []);
  const toggleKeyboard = () => {
    setNumericKeyboard((v) => {
      writeStore(NUMERIC_KEY, v ? "0" : "1");
      return !v;
    });
    searchRef.current?.focus();
  };

  // Búsqueda pedida desde fuera: se escribe en el buscador y se lleva a la vista.
  useEffect(() => {
    if (!searchRequest) return;
    setSearch(searchRequest.q);
    const box = searchBoxRef.current;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    // Se muestra la caja entera (con su título), no solo el buscador.
    (box?.closest("section") ?? box)?.scrollIntoView({
      block: "start",
      behavior: reduce ? "auto" : "smooth",
    });
    // En escritorio el foco queda en el buscador; en el celular no, para no abrir el teclado.
    if (window.matchMedia("(min-width: 768px)").matches)
      searchRef.current?.focus({ preventScroll: true });
  }, [searchRequest]);

  // "/" lleva al buscador desde cualquier parte de la pantalla (escritorio).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (
        t instanceof Element &&
        t.closest("input, textarea, select, [contenteditable='true']")
      )
        return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  /** Acciones principales visibles, una por fila (la tabla o las tarjetas, según el ancho). */
  const primaryActions = () =>
    Array.from(
      listRef.current?.querySelectorAll<HTMLButtonElement>(
        "[data-primary-action]",
      ) ?? [],
    ).filter((b) => b.offsetParent !== null);
  const focusFirstAction = () => primaryActions()[0]?.focus();

  // Flechas arriba/abajo: de fila en fila; arriba desde la primera vuelve al buscador.
  useEffect(() => {
    const list = listRef.current?.parentElement;
    if (!list) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const t = e.target as HTMLElement;
      const row = t.closest("li, tr");
      if (!row || !listRef.current?.contains(row)) return;
      const actions = primaryActions();
      const at = actions.findIndex((b) => row.contains(b));
      if (at < 0) return;
      e.preventDefault();
      const next = at + (e.key === "ArrowDown" ? 1 : -1);
      if (next < 0) searchRef.current?.focus();
      else actions[Math.min(next, actions.length - 1)]?.focus();
    };
    list.addEventListener("keydown", onKey);
    return () => list.removeEventListener("keydown", onKey);
  });

  // En el celular, al tocar el buscador se sube al borde de arriba: así los
  // resultados quedan entre el buscador y el teclado, no debajo del teclado.
  const revealResults = () => {
    if (!window.matchMedia("(max-width: 767px)").matches) return;
    // Si el buscador ya está arriba, no se mueve nada (evita que un toque caiga en otro lado).
    const top = searchBoxRef.current?.getBoundingClientRect().top ?? 0;
    if (top >= 0 && top < window.innerHeight / 3) return;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    // Espera a que el teclado termine de abrir; si no, el navegador reacomoda después.
    setTimeout(
      () =>
        searchBoxRef.current?.scrollIntoView({
          block: "start",
          behavior: reduce ? "auto" : "smooth",
        }),
      300,
    );
  };

  const sorted = useMemo(() => sortByRecentActivity(customers), [customers]);
  const filtered = useMemo(
    () => searchCustomers(sorted, search),
    [sorted, search],
  );
  const phoneQuery = numericQuery(search);
  const noResultsText = `Nadie coincide con “${search.trim()}”.`;
  // Coincidencias en las otras tarjetas del negocio (solo si aquí no hay ninguna).
  const otherHits = useMemo(
    () =>
      search.trim() && filtered.length === 0
        ? otherCards
            .map((o) => ({
              id: o.id,
              name: o.name,
              count: searchCustomers(o.customers, search).length,
            }))
            .filter((o) => o.count > 0)
        : [],
    [otherCards, search, filtered.length],
  );
  const till = variant === "till";
  // Recientes de la caja: primero los que ya pueden canjear, para no olvidar
  // ofrecerles el premio. Se ordena con los puntos que llegaron del servidor,
  // no con los locales: así una fila no salta bajo el dedo justo después de sumar.
  // El orden se fija al abrir la caja y cada vez que se vacía el buscador; no
  // cambia con la actualización que sigue a una suma, para que nadie salte de
  // lugar justo cuando se va a tocar "Deshacer" o la fila siguiente.
  const recentOrder = () => {
    const ready = (c: CustomerWithMembership) =>
      rewardStatus(c.membership.points, pointsForReward).canRedeem &&
      isActive(c.membership.lastActivityAt, c.membership.joinedAt);
    return [...sorted.filter(ready), ...sorted.filter((c) => !ready(c))]
      .slice(0, TILL_RECENT)
      .map((c) => c.membership.id);
  };
  const [recentIds, setRecentIds] = useState(recentOrder);
  const searchEmpty = !search;
  const hadSearch = useRef(false);
  useEffect(() => {
    if (!searchEmpty) hadSearch.current = true;
    else if (hadSearch.current) {
      hadSearch.current = false;
      onSearchCleared?.();
    }
    if (searchEmpty) setRecentIds(recentOrder());
    // Solo al vaciarse el buscador; los datos nuevos no reordenan la lista.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchEmpty]);
  const recents = recentIds
    .map((id) => customers.find((c) => c.membership.id === id))
    .filter((c): c is CustomerWithMembership => !!c);
  const shown = till
    ? search
      ? filtered.slice(0, TILL_RESULTS)
      : recents
    : filtered;
  const byMembership = useMemo(
    () => new Map(customers.map((c) => [c.membership.id, c])),
    [customers],
  );

  const patchRow = (id: string, patch: Partial<RowState> | null) =>
    setRows((prev) => {
      const next = { ...prev };
      if (patch === null) delete next[id];
      else next[id] = { ...prev[id], ...patch };
      return next;
    });

  // ── Aviso: se queda quieto mientras el cursor o el foco están encima ──
  const armNotice = () => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), NOTICE_MS);
  };
  const holdNotice = () => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
  };
  const showNotice = (n: Omit<Notice, "id">) => {
    // Con varias tarjetas, el aviso dice en cuál quedó el movimiento.
    const where = cardName && otherCards.length > 0 ? ` (${cardName})` : "";
    setNotice({ ...n, message: n.message + where, id: Date.now() });
    armNotice();
  };

  useEffect(() => {
    const timers = undoTimers.current;
    return () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      timers.forEach(clearTimeout);
    };
  }, []);

  /** Ejecuta un movimiento con estado de fila y un error que dice qué hacer. */
  const run = async (
    c: CustomerWithMembership,
    busy: Busy,
    action: () => Promise<PointsResult>,
    onOk: (newPoints: number, txId: string) => void,
  ) => {
    const id = c.membership.id;
    patchRow(id, { busy, error: undefined, confirmRedeem: false });
    let result: PointsResult;
    try {
      result = await action();
    } catch {
      result = {
        ok: false,
        error: "Sin conexión. Revisa el internet.",
        retryable: true,
      };
    }
    if (!result.ok) {
      patchRow(id, {
        busy: undefined,
        error: {
          message: result.error,
          retry: result.retryable ? busy : undefined,
          needsLogin: result.needsLogin,
        },
      });
      return;
    }
    setPoints((prev) => ({ ...prev, [id]: result.newPoints }));
    patchRow(id, {
      busy: undefined,
      error: undefined,
      requestId: undefined,
      bumpedAt: Date.now(),
    });
    onOk(result.newPoints, result.txId);
    refreshSoon();
  };

  /** Reutiliza la clave pendiente de este tipo o crea una nueva. */
  const requestIdFor = (id: string, kind: "add" | "redeem") => {
    const pending = rows[id]?.requestId;
    if (pending?.kind === kind) return pending.id;
    const fresh = crypto.randomUUID();
    patchRow(id, { requestId: { kind, id: fresh } });
    return fresh;
  };

  /** Deja deshacer el último movimiento de la fila mientras dure la ventana. */
  const armUndo = (
    id: string,
    move: Omit<NonNullable<RowState["lastAdd"]>, "at">,
  ) => {
    patchRow(id, { lastAdd: { ...move, at: Date.now() } });
    const prev = undoTimers.current.get(id);
    if (prev) clearTimeout(prev);
    undoTimers.current.set(
      id,
      setTimeout(() => {
        setRows((r) =>
          r[id]?.lastAdd?.txId === move.txId
            ? { ...r, [id]: { ...r[id], lastAdd: undefined } }
            : r,
        );
        undoTimers.current.delete(id);
      }, UNDO_WINDOW_MS),
    );
  };

  const addPoints = (c: CustomerWithMembership) => {
    const id = c.membership.id;
    const requestId = requestIdFor(id, "add");
    void run(
      c,
      "add",
      () => addPointsAction(id, pointsPerCheckin, requestId),
      (newPoints, txId) => {
        armUndo(id, { txId, points: pointsPerCheckin, kind: "add" });
        const status = rewardStatus(newPoints, pointsForReward);
        showNotice({
          kind: "add",
          membershipId: id,
          undoTxId: txId,
          message: `+${n(pointsPerCheckin)} a ${firstName(c.name)}. Ahora tiene ${pts(newPoints)}${
            status.canRedeem
              ? `: ya puede canjear ${rewardDescription}.`
              : `; le faltan ${n(status.missing)} para ${rewardDescription}.`
          }`,
        });
      },
    );
  };

  const askRedeem = (c: CustomerWithMembership) => {
    const id = c.membership.id;
    requestIdFor(id, "redeem");
    patchRow(id, { confirmRedeem: true, error: undefined });
  };

  const redeem = (c: CustomerWithMembership) => {
    const id = c.membership.id;
    const requestId = requestIdFor(id, "redeem");
    void run(
      c,
      "redeem",
      () => redeemRewardAction(id, requestId),
      (newPoints, txId) => {
        armUndo(id, { txId, points: pointsForReward, kind: "redeem" });
        showNotice({
          kind: "redeem",
          membershipId: id,
          undoTxId: txId,
          message: `Canje registrado: ${rewardDescription} para ${firstName(c.name)}. Le quedan ${pts(newPoints)}.`,
        });
      },
    );
  };

  const undo = (membershipId: string, txId: string) => {
    const c = byMembership.get(membershipId);
    if (!c) return;
    if (notice?.undoTxId === txId) setNotice(null);
    const wasRedeem = rows[membershipId]?.lastAdd?.kind === "redeem";
    void run(
      c,
      "undo",
      () => undoPointsAction(membershipId, txId),
      (newPoints) => {
        patchRow(membershipId, { lastAdd: undefined });
        showNotice({
          kind: "undo",
          membershipId,
          message: `${wasRedeem ? "Canje deshecho" : "Suma deshecha"}. ${firstName(c.name)} queda con ${pts(newPoints)}.`,
        });
      },
    );
  };

  const retry = (c: CustomerWithMembership, kind: Busy) => {
    if (kind === "add") addPoints(c);
    else if (kind === "redeem") redeem(c);
    else if (rows[c.membership.id]?.lastAdd)
      undo(c.membership.id, rows[c.membership.id]!.lastAdd!.txId);
  };

  if (customers.length === 0) {
    if (till) {
      return (
        <p className="text-pretty text-sm text-muted">
          Aún no hay clientes en esta tarjeta. Cuando alguien escanee el QR del
          mostrador, aparece aquí.
        </p>
      );
    }
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/15 bg-surface p-12 text-center">
        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-lg bg-surface-2">
          <Users size={26} className="text-muted" aria-hidden />
        </div>
        <h3 className="mb-3 font-display text-2xl font-extrabold tracking-tight text-fg">
          No hay clientes aún
        </h3>
        <p className="max-w-sm text-pretty font-medium leading-relaxed text-muted">
          Comparte el código QR de tu tarjeta para que tus clientes comiencen a
          registrarse.
        </p>
      </div>
    );
  }

  const loginHref = `/login?next=${encodeURIComponent(pathname)}`;
  const rowProps = (c: CustomerWithMembership): RowProps => {
    const id = c.membership.id;
    const state = rows[id] ?? {};
    return {
      customer: c,
      points: points[id] ?? c.membership.points,
      state,
      animate: !!state.bumpedAt && Date.now() - state.bumpedAt < 1200,
      pointsPerCheckin,
      pointsForReward,
      rewardDescription,
      loginHref,
      phoneQuery,
      nameQuery: phoneQuery ? null : search.trim() || null,
      timeZone,
      onAdd: () => addPoints(c),
      onAskRedeem: () => askRedeem(c),
      onCancelRedeem: () => {
        backToSearch(id);
        patchRow(id, { confirmRedeem: false, requestId: undefined });
      },
      onRedeem: () => {
        backToSearch(id);
        redeem(c);
      },
      onUndo: () => state.lastAdd && undo(id, state.lastAdd.txId),
      onRetry: (kind: Busy) => retry(c, kind),
      onDismissError: () => patchRow(id, { error: undefined }),
      onDelete: canDelete && !till ? () => setDeleting(c) : undefined,
    };
  };

  const onDeleted = (c: CustomerWithMembership) => {
    setDeleting(null);
    setRemoved((prev) => new Set(prev).add(c.id));
    showNotice({
      kind: "delete",
      membershipId: c.membership.id,
      message: `Borraste a ${c.name?.trim() || c.phone}. Su cupo quedó libre.`,
    });
    // Conteo del plan y lista al día.
    router.refresh();
  };

  return (
    // pb en móvil: que el aviso fijo de abajo no tape el último "+".
    <div className={`flex flex-col gap-4 ${till ? "" : "pb-24 md:pb-0"}`}>
      {/* Buscador: lo primero, porque en la caja se empieza buscando al cliente. */}
      <div
        ref={searchBoxRef}
        role="search"
        className="flex scroll-mt-3 flex-col gap-2"
      >
        <label htmlFor="customer-search" className="sr-only">
          Buscar cliente por nombre o teléfono
        </label>
        <div className="relative">
          <Search
            size={18}
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted"
            aria-hidden
          />
          <input
            ref={searchRef}
            id="customer-search"
            type="search"
            inputMode={numericKeyboard ? "numeric" : "search"}
            enterKeyHint="search"
            autoComplete="off"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setEnteredFor(null);
            }}
            onKeyDown={(e) => {
              // Enter con un solo resultado hace su acción principal: sumar (se puede
              // deshacer) o abrir la confirmación del canje. Una sola vez por búsqueda:
              // un Enter repetido o sostenido no vuelve a sumar.
              if (e.key === "Enter" && search && shown.length === 1) {
                e.preventDefault();
                const id = shown[0]!.membership.id;
                // Si la suma falló, Enter vuelve a intentar.
                if (e.repeat || (enteredFor === search && !rows[id]?.error))
                  return;
                // Sin sesión, reintentar fallaría igual: el aviso de la fila ya dice qué hacer.
                if (rows[id]?.error?.needsLogin) return;
                const action = primaryActions()[0];
                if (action?.hasAttribute("aria-disabled")) return;
                // El canje ya pide confirmación; solo la suma queda marcada como hecha.
                if (
                  rewardStatus(
                    points[id] ?? shown[0]!.membership.points,
                    pointsForReward,
                  ).canRedeem
                )
                  returnToSearch.current = id;
                else setEnteredFor(search);
                action?.click();
                // El texto queda elegido: el siguiente cliente se escribe encima.
                e.currentTarget.select();
              } else if (
                e.key === "Enter" &&
                filtered.length === 0 &&
                otherHits.length === 1 &&
                onSearchOtherCard
              ) {
                // Solo está en otra tarjeta: Enter lleva allá.
                e.preventDefault();
                onSearchOtherCard(otherHits[0]!.id, search.trim());
              } else if (e.key === "ArrowDown" && shown.length > 0) {
                e.preventDefault();
                focusFirstAction();
              } else if (e.key === "Escape" && search) {
                e.preventDefault();
                setSearch("");
              }
            }}
            // Al volver al buscador (siguiente cliente), escribir reemplaza lo anterior.
            onFocus={(e) => {
              e.currentTarget.select();
              revealResults();
            }}
            placeholder={
              numericKeyboard ? "Últimos 4 dígitos" : "Nombre o teléfono"
            }
            className="h-12 w-full rounded-[10px] border border-border/15 bg-surface-2 pl-11 pr-24 text-base text-fg placeholder:text-muted transition-colors focus:border-coral/60 focus:outline-none focus:ring-2 focus:ring-coral md:h-11 md:text-sm [&::-webkit-search-cancel-button]:hidden"
          />
          <div className="absolute right-1 top-1/2 flex -translate-y-1/2 items-center">
            {!search && !touch && (
              <kbd
                title="Atajo: / lleva al buscador"
                className="mr-2 rounded-md border border-border/20 px-1.5 font-sans text-xs font-semibold text-muted"
              >
                /
              </kbd>
            )}
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  searchRef.current?.focus();
                }}
                aria-label="Borrar búsqueda"
                className={btnIcon}
              >
                <X size={18} />
              </button>
            )}
            <button
              type="button"
              onClick={toggleKeyboard}
              aria-pressed={numericKeyboard}
              aria-label={
                numericKeyboard
                  ? "Usar teclado de letras"
                  : "Usar teclado numérico"
              }
              className={`${btnIcon} w-12 text-xs font-bold tabular-nums ${touch ? "" : "hidden"}`}
            >
              {numericKeyboard ? "ABC" : "123"}
            </button>
          </div>
        </div>
        {/* Región viva siempre presente: también anuncia "Nadie coincide" (que abajo se ve en grande). */}
        <p
          className={`text-pretty text-xs text-muted ${search.trim() && filtered.length === 0 ? "sr-only" : ""}`}
          aria-live="polite"
        >
          {till
            ? search
              ? filtered.length > TILL_RESULTS
                ? `${n(filtered.length)} coinciden; aquí van los primeros ${TILL_RESULTS}. Escribe más para afinar.`
                : filtered.length === 0
                  ? otherHits.length === 1
                    ? `${noResultsText.slice(0, -1)} en ${cardName ?? "esta tarjeta"}. Está en ${otherHits[0]!.name}${touch ? "" : ": Enter cambia de tarjeta"}.`
                    : noResultsText
                  : filtered.length === 1
                    ? rows[filtered[0]!.membership.id]?.error?.needsLogin
                      ? "Inicia sesión para seguir."
                      : touch || rows[filtered[0]!.membership.id]?.confirmRedeem
                      ? "1 cliente"
                      : enteredFor === search &&
                          !rows[filtered[0]!.membership.id]?.error
                        ? `Listo con ${firstName(filtered[0]!.name)}. Escribe el siguiente cliente.`
                        : `1 cliente · Enter: ${
                            rewardStatus(
                              points[filtered[0]!.membership.id] ??
                                filtered[0]!.membership.points,
                              pointsForReward,
                            ).canRedeem
                              ? `canjear para ${firstName(filtered[0]!.name)}`
                              : `sumar ${pts(pointsPerCheckin)} a ${firstName(filtered[0]!.name)}`
                          }`
                    : `${n(filtered.length)} clientes de ${n(customers.length)}`
              : recents.some(
                    (c) =>
                      rewardStatus(c.membership.points, pointsForReward)
                        .canRedeem,
                  )
                ? "Primero quien ya puede canjear, luego los últimos que vinieron."
                : "Los últimos que vinieron."
            : search
              ? filtered.length === 0
                ? noResultsText
                : `${filtered.length === 1 ? "1 cliente" : `${n(filtered.length)} clientes`} de ${n(customers.length)}`
              : `Cada suma da ${pts(pointsPerCheckin)}. Con ${pts(pointsForReward)} se canjea ${rewardDescription}. Primero, los que vinieron hace poco.`}
        </p>
      </div>

      {filtered.length === 0 ? (
        <div
          className={
            till
              ? // Dentro del panel del inicio: sin caja propia (nada de tarjeta dentro de tarjeta).
                "border-t border-border/10 px-2 pt-8 text-center max-sm:-mx-4"
              : "rounded-xl border border-border/10 bg-surface px-6 py-10 text-center"
          }
        >
          {phoneQuery && phoneQuery.length <= SUFFIX_DIGITS ? (
            // Puede estar escribiendo el número completo: desde el 5.º dígito se busca en todo el número.
            <>
              <p className="font-semibold text-fg">Sigue escribiendo…</p>
              <p className="mt-1 text-pretty text-sm text-muted">
                Ningún teléfono tiene “{phoneQuery}” en sus últimos 4 dígitos.
                Si es el número completo, desde el quinto dígito se busca en
                todo el número.
              </p>
            </>
          ) : (
            <>
              <p className="font-semibold text-fg">
                Nadie coincide con “{search.trim()}”
                {otherCards.length > 0 && cardName
                  ? otherHits.length > 0
                    ? ` en ${cardName}`
                    : ` en ninguna tarjeta`
                  : ""}
                .
              </p>
              <p
                className={`mt-1 text-pretty text-sm text-muted ${otherHits.length > 0 ? "hidden" : ""}`}
              >
                {phoneQuery
                  ? "Revisa el número o busca por el nombre."
                  : search.trim().includes(" ")
                    ? "Prueba con los últimos dígitos del teléfono o solo el nombre."
                    : "Prueba con los últimos dígitos del teléfono."}
              </p>
            </>
          )}
          {posterHref &&
            otherHits.length === 0 &&
            !(phoneQuery && phoneQuery.length <= SUFFIX_DIGITS) && (
              <p className="mt-2 text-pretty text-sm text-muted">
                ¿Es nuevo? Que escanee el{" "}
                <Link
                  href={posterHref}
                  className={`-mx-1 inline-flex min-h-11 items-center rounded px-1 font-semibold text-fg underline decoration-border/30 underline-offset-4 hover:decoration-fg md:min-h-0 ${focusRing}`}
                >
                  QR del mostrador
                </Link>{" "}
                y queda registrado.
              </p>
            )}
          {/* Con varias tarjetas se busca en las demás: solo se ofrece la que sí lo tiene. */}
          {onSearchOtherCard && otherHits.length > 0 && (
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {otherHits.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => onSearchOtherCard(o.id, search.trim())}
                  className={btnPrimary}
                >
                  {o.count === 1 ? "Está" : `${n(o.count)} están`} en {o.name}
                </button>
              ))}
              {otherHits.length === 1 && !touch && (
                <p className="w-full text-xs text-muted">
                  O pulsa Enter.
                </p>
              )}
            </div>
          )}
        </div>
      ) : (
        <div ref={listRef} className="contents">
          {/* Móvil: el mostrador. En la caja del inicio, filas sin marco dentro del panel; en Clientes, tarjetas. */}
          <ul
            className={
              till
                ? "-mx-4 flex flex-col divide-y divide-border/10 border-y border-border/10 sm:-mx-5 md:-mx-7 xl:hidden"
                : "flex flex-col gap-2 md:hidden"
            }
          >
            {shown.map((c) => (
              <CustomerCard key={c.id} {...rowProps(c)} flat={till} />
            ))}
          </ul>

          {/* Escritorio: tabla. */}
          <div
            className={
              till
                ? // En el inicio ya está dentro de un panel: sin marco propio, alineada con el buscador.
                  // Desde xl: en tabletas y portátiles chicos la tabla no deja espacio al nombre.
                  "hidden border-t border-border/10 xl:-mx-7 xl:block [&_td:first-child]:pl-7 [&_td:last-child]:pr-7 [&_th:first-child]:pl-7 [&_th:last-child]:pr-7"
                : "hidden overflow-hidden rounded-xl border border-border/10 bg-surface md:block"
            }
          >
            {/* Anchos fijos: las columnas no saltan al escribir en el buscador. */}
            <table className="w-full table-fixed text-sm">
              <thead className="border-b border-border/10 bg-surface-2/50">
                <tr>
                  <Th className="text-left">Cliente</Th>
                  <Th className="w-[13rem] text-right xl:w-[17rem]">Puntos</Th>
                  <Th className="hidden w-[9rem] text-right lg:table-cell">
                    Última visita
                  </Th>
                  <Th className={till ? "hidden" : "w-[8rem] text-left"}>
                    <abbr
                      title="Activo: vino en los últimos 30 días"
                      className="no-underline"
                    >
                      Estado
                    </abbr>
                  </Th>
                  <Th className={`${canDelete && !till ? "w-[19.5rem]" : "w-[16.5rem]"} text-right`}>
                    <span className="sr-only">Acciones</span>
                  </Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/10">
                {shown.map((c) => (
                  <CustomerRow key={c.id} {...rowProps(c)} showStatus={!till} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sin resultados no tiene sentido mandar a la lista completa con la misma búsqueda. */}
      {till && moreHref && (!search.trim() || filtered.length > 0) && (
        <Link
          href={
            search.trim()
              ? `${moreHref}?q=${encodeURIComponent(search.trim())}`
              : moreHref
          }
          className={`${btnText} self-start`}
        >
          {!search.trim()
            ? "Ver todos los clientes"
            : filtered.length > TILL_RESULTS
              ? `Ver los ${n(filtered.length)} en Clientes`
              : `Buscar “${search.trim()}” en Clientes`}
        </Link>
      )}

      {/* Aviso del último movimiento: región viva, abajo (zona del pulgar en móvil). */}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-center md:inset-x-auto md:bottom-6 md:right-6"
      >
        {notice && (
          <div
            key={notice.id}
            onMouseEnter={holdNotice}
            onMouseLeave={armNotice}
            onFocus={holdNotice}
            onBlur={armNotice}
            className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl border border-border/15 bg-surface-2 py-2 pl-4 pr-2 text-sm text-fg motion-safe:animate-fade-slide-up"
          >
            {notice.kind === "redeem" ? (
              <Gift size={18} className="shrink-0 text-fg" aria-hidden />
            ) : notice.kind === "delete" ? (
              <Trash2 size={18} className="shrink-0 text-muted" aria-hidden />
            ) : notice.kind === "undo" ? (
              <Undo2 size={18} className="shrink-0 text-muted" aria-hidden />
            ) : (
              <Plus size={18} className="shrink-0 text-fg" aria-hidden />
            )}
            <p className="min-w-0 flex-1 text-pretty py-1.5">
              {notice.message}
            </p>
            {notice.undoTxId && (
              <button
                type="button"
                onClick={() => undo(notice.membershipId, notice.undoTxId!)}
                className={`${btnText} shrink-0`}
              >
                Deshacer
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Cerrar aviso"
              className={btnIcon}
            >
              <X size={16} />
            </button>
          </div>
        )}
      </div>

      {deleting && (
        <DeleteCustomerDialog
          customer={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => onDeleted(deleting)}
        />
      )}
    </div>
  );
}

// ─── Piezas ─────────────────────────────────────────────────────────────────

interface RowProps {
  customer: CustomerWithMembership;
  points: number;
  state: RowState;
  animate: boolean;
  pointsPerCheckin: number;
  pointsForReward: number;
  rewardDescription: string;
  loginHref: string;
  /** Dígitos buscados, para resaltarlos en el teléfono. */
  phoneQuery: string | null;
  /** Texto buscado (no numérico), para marcarlo en el nombre. */
  nameQuery: string | null;
  timeZone?: string | null;
  onAdd: () => void;
  onAskRedeem: () => void;
  onCancelRedeem: () => void;
  onRedeem: () => void;
  onUndo: () => void;
  onRetry: (kind: Busy) => void;
  onDismissError: () => void;
  /** Solo dueño o admin, en la lista completa. */
  onDelete?: () => void;
}

function Th({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <th
      className={`px-5 py-3 text-xs font-semibold text-muted ${className}`}
    >
      {children}
    </th>
  );
}

function CustomerCard(p: RowProps & { flat?: boolean }) {
  const c = p.customer;
  const ready = rewardStatus(p.points, p.pointsForReward).canRedeem;
  return (
    <li
      className={
        p.flat
          ? `px-4 py-3 sm:px-5 md:px-7 ${ready ? "bg-coral/[0.06]" : ""}`
          : `rounded-xl border bg-surface px-4 pb-3 pt-3.5 ${ready ? "border-coral/50" : "border-border/10"}`
      }
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="truncate text-base font-semibold leading-tight text-fg">
            <NameText name={c.name} query={p.nameQuery} />
          </p>
          <PhoneText phone={c.phone} query={p.phoneQuery} className="mt-0.5" />
        </div>
        <PointsFigure points={p.points} animate={p.animate} size="lg" />
      </div>
      <RewardLine
        points={p.points}
        pointsForReward={p.pointsForReward}
        rewardDescription={p.rewardDescription}
      />
      <div className={p.flat ? "mt-2.5" : "mt-3"}>
        <Actions {...p} layout="stack" />
      </div>
    </li>
  );
}

function CustomerRow(p: RowProps & { showStatus: boolean }) {
  const c = p.customer;
  const active = isActive(c.membership.lastActivityAt, c.membership.joinedAt);
  return (
    <tr
      className={`align-top ${rewardStatus(p.points, p.pointsForReward).canRedeem ? "bg-coral/[0.06]" : ""}`}
    >
      <td className="px-5 py-4">
        <p className="truncate font-semibold text-fg">
          <NameText name={c.name} query={p.nameQuery} />
        </p>
        <PhoneText phone={c.phone} query={p.phoneQuery} />
      </td>
      <td className="px-5 py-4 text-right">
        <PointsFigure points={p.points} animate={p.animate} size="md" />
        <RewardLine
          points={p.points}
          pointsForReward={p.pointsForReward}
          rewardDescription={p.rewardDescription}
          align="right"
        />
      </td>
      <td className="hidden whitespace-nowrap px-5 py-4 text-right text-sm text-muted lg:table-cell">
        {relativeDate(
          c.membership.lastActivityAt ?? c.membership.joinedAt,
          new Date(),
          p.timeZone,
        )}
      </td>
      <td className={p.showStatus ? "px-5 py-4" : "hidden"}>
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-medium">
          <span
            aria-hidden
            className={`h-2 w-2 rounded-full ${active ? "bg-success" : "bg-muted"}`}
          />
          <span className={active ? "text-fg" : "text-muted"}>
            {active ? "Activo" : "Inactivo"}
          </span>
        </span>
      </td>
      <td className="px-5 py-3">
        <Actions {...p} layout="inline" />
      </td>
    </tr>
  );
}

/** Nombre con lo buscado marcado (sin distinguir tildes ni mayúsculas). */
function NameText({
  name,
  query,
}: {
  name: string | null;
  query: string | null;
}) {
  if (!name) return <>Sin nombre</>;
  const hit = query ? nameMatchRange(name, query) : null;
  if (!hit) return <>{name}</>;
  const [at, end] = hit;
  return (
    <>
      {name.slice(0, at)}
      <mark className="rounded-sm bg-fg/15 text-fg">{name.slice(at, end)}</mark>
      {name.slice(end)}
    </>
  );
}

/**
 * "300 123 4549": los últimos 4 dígitos, que son los que se dictan en la caja,
 * resaltados; si se buscó por esos dígitos, además marcados.
 */
function PhoneText({
  phone,
  query,
  className = "",
}: {
  phone: string;
  query: string | null;
  className?: string;
}) {
  const { lead, tail } = splitPhone(phone);
  const display = lead + tail;
  const mark = phoneMarkRange(display, query);
  // Tramos: lo de antes de los últimos 4 (apagado), los últimos 4 (en negrita) y lo marcado.
  const cuts = [0, lead.length, display.length, ...(mark ?? [])]
    .filter((v, i, a) => a.indexOf(v) === i)
    .sort((a, b) => a - b);
  return (
    <p className={`text-sm tabular-nums text-muted ${className}`}>
      {cuts.slice(0, -1).map((start, k) => {
        const end = cuts[k + 1]!;
        const text = display.slice(start, end);
        const strong = start >= lead.length;
        const marked = !!mark && start >= mark[0] && end <= mark[1];
        const cls = strong ? "font-semibold text-fg" : "";
        return marked ? (
          <mark key={start} className={`rounded-sm bg-fg/15 text-fg ${cls}`}>
            {text}
          </mark>
        ) : (
          <span key={start} className={cls}>
            {text}
          </span>
        );
      })}
    </p>
  );
}

function PointsFigure({
  points,
  animate,
  size,
}: {
  points: number;
  animate: boolean;
  size: "lg" | "md";
}) {
  return (
    <p className="shrink-0 text-right leading-none">
      {/* key: la cifra entra de nuevo solo cuando cambió por una acción (el momento de dar los puntos). */}
      <span
        key={animate ? points : "static"}
        className={`inline-block font-display font-extrabold tabular-nums tracking-tight text-fg ${
          animate ? "motion-safe:animate-fade-slide-up" : ""
        } ${size === "lg" ? "text-2xl" : "text-xl"}`}
      >
        {n(points)}
      </span>
      {size === "lg" && (
        <span className="mt-0.5 block text-xs text-muted">
          {points === 1 ? "punto" : "puntos"}
        </span>
      )}
    </p>
  );
}

function RewardLine({
  points,
  pointsForReward,
  rewardDescription,
  align = "left",
}: {
  points: number;
  pointsForReward: number;
  rewardDescription: string;
  align?: "left" | "right";
}) {
  const status = rewardStatus(points, pointsForReward);
  return (
    <div className={`mt-2 ${align === "right" ? "ml-auto max-w-[16rem]" : ""}`}>
      <div
        className="h-1.5 overflow-hidden rounded-full bg-border/10"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={pointsForReward}
        aria-valuenow={Math.min(points, pointsForReward)}
        aria-label={`Avance hacia ${rewardDescription}`}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 ease-out ${status.canRedeem ? "bg-fg" : "bg-fg/45"}`}
          style={{ width: `${status.percent}%` }}
        />
      </div>
      {status.canRedeem ? (
        // El momento coral de la fila: que no se olvide ofrecer el premio.
        // Ícono en línea con el texto: si el texto parte en dos, el regalo no queda suelto.
        <p
          className={`mt-1.5 text-pretty text-sm font-semibold text-fg ${
            align === "right" ? "text-right" : ""
          }`}
        >
          <Gift
            size={16}
            className="-mt-0.5 mr-1.5 inline-block text-coral"
            aria-hidden
          />
          {align === "right" ? (
            // En la columna angosta de la tabla, una sola línea; el premio va para el lector.
            <>
              Ya puede canjear
              <span className="sr-only"> {rewardDescription}</span>
            </>
          ) : (
            <>Ya puede canjear {rewardDescription}</>
          )}
        </p>
      ) : (
        <p
          className={`mt-1.5 text-pretty text-xs text-muted ${align === "right" ? "text-right" : ""}`}
        >
          {status.missing === 1
            ? "Falta 1 punto"
            : `Faltan ${pts(status.missing)}`}{" "}
          para {rewardDescription}
        </p>
      )}
    </div>
  );
}

function Actions(p: RowProps & { layout: "stack" | "inline" }) {
  const { state } = p;
  const canRedeem = rewardStatus(p.points, p.pointsForReward).canRedeem;
  const name = p.customer.name ?? "cliente sin nombre";
  const stack = p.layout === "stack";

  // Foco: al abrir la confirmación va a "Cancelar" (la opción segura); al
  // cerrarla vuelve a "Canjear" o, si ya no aplica, a "+puntos".
  const cancelRef = useRef<HTMLButtonElement>(null);
  const redeemRef = useRef<HTMLButtonElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);
  useEffect(() => {
    if (state.confirmRedeem) {
      cancelRef.current?.focus();
    } else if (wasConfirming.current) {
      (redeemRef.current ?? addRef.current)?.focus();
    }
    wasConfirming.current = !!state.confirmRedeem;
  }, [state.confirmRedeem]);

  // Esc dentro de la confirmación cancela el canje.
  const confirmRef = useRef<HTMLDivElement>(null);
  const { onCancelRedeem } = p;
  useEffect(() => {
    if (!state.confirmRedeem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (!confirmRef.current?.contains(document.activeElement)) return;
      e.preventDefault();
      onCancelRedeem();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [state.confirmRedeem, onCancelRedeem]);

  if (state.confirmRedeem) {
    return (
      // Esc cancela el canje (ver efecto de arriba), igual que "Cancelar".
      <div
        ref={confirmRef}
        className={`flex flex-col gap-2 ${stack ? "" : "items-end"}`}
      >
        <p
          className={`text-pretty text-sm text-fg ${stack ? "" : "max-w-[240px] text-right"}`}
        >
          ¿Canjear{" "}
          <strong className="font-semibold">{p.rewardDescription}</strong>? Se
          descuentan {pts(p.pointsForReward)}.
        </p>
        <div
          className={`flex gap-2 ${stack ? "md:justify-end" : "justify-end"}`}
        >
          <button
            ref={cancelRef}
            type="button"
            onClick={p.onCancelRedeem}
            className={`${btnSecondary} ${stack ? "flex-1 md:flex-none" : ""}`}
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={p.onRedeem}
            className={`${btnPrimary} ${stack ? "flex-1 md:flex-none" : ""}`}
          >
            Sí, canjear
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex flex-col gap-1 ${stack ? "" : "items-end"}`}>
      <div className={`flex gap-2 ${stack ? "md:justify-end" : "justify-end"}`}>
        {/* Si ya puede canjear, Canjear pasa a ser la acción principal y "+" queda secundaria. */}
        {canRedeem && (
          <button
            ref={redeemRef}
            data-primary-action
            type="button"
            // aria-disabled y no disabled: el botón conserva el foco mientras trabaja.
            onClick={() => !state.busy && p.onAskRedeem()}
            aria-disabled={!!state.busy || undefined}
            aria-label={`Canjear ${p.rewardDescription} para ${name}`}
            className={`${btnPrimary} ${stack ? "flex-1 md:flex-none" : ""}`}
          >
            <Gift size={16} aria-hidden />
            {state.busy === "redeem" ? "Canjeando…" : "Canjear"}
          </button>
        )}
        <button
          ref={addRef}
          data-primary-action={canRedeem ? undefined : true}
          type="button"
          onClick={() => !state.busy && p.onAdd()}
          aria-disabled={!!state.busy || undefined}
          aria-label={`Sumar ${pts(p.pointsPerCheckin)} a ${name}`}
          className={`${canRedeem ? btnSecondary : btnAdd} ${stack ? "flex-1 md:flex-none" : ""}`}
        >
          <Plus
            size={16}
            strokeWidth={2.5}
            className="text-muted"
            aria-hidden
          />
          {state.busy === "add" ? "Sumando…" : pts(p.pointsPerCheckin)}
        </button>
        {p.onDelete && (
          <button
            type="button"
            onClick={() => !state.busy && p.onDelete?.()}
            aria-disabled={!!state.busy || undefined}
            aria-label={`Borrar a ${name}`}
            title="Borrar cliente"
            className={btnIcon}
          >
            <Trash2 size={16} aria-hidden />
          </button>
        )}
      </div>

      {/* Deshacer visible en la fila mientras dure la ventana: responde "¿ya te sumé?". */}
      {state.lastAdd && !state.error && (
        <div
          className={`flex items-center gap-2 text-xs text-muted ${stack ? "md:justify-end" : "justify-end"}`}
        >
          <span>
            {state.lastAdd.kind === "redeem"
              ? `Canjeaste a las ${clock(state.lastAdd.at, p.timeZone)}.`
              : `Sumaste +${n(state.lastAdd.points)} a las ${clock(state.lastAdd.at, p.timeZone)}.`}
          </span>
          <button
            type="button"
            onClick={() => !state.busy && p.onUndo()}
            aria-disabled={!!state.busy || undefined}
            aria-label={
              state.lastAdd.kind === "redeem"
                ? `Deshacer el canje de ${name}`
                : `Deshacer la suma de ${pts(state.lastAdd.points)} a ${name}`
            }
            className={`${btnText} text-xs`}
          >
            {state.busy === "undo" ? "Deshaciendo…" : "Deshacer"}
          </button>
        </div>
      )}

      {state.error && (
        <div
          role="alert"
          className={`flex flex-wrap items-center gap-x-1 text-sm ${stack ? "" : "justify-end text-right"}`}
        >
          <span className="inline-flex items-start gap-1.5 py-2 font-medium text-fg">
            <AlertTriangle
              size={15}
              className="mt-0.5 shrink-0 text-error"
              aria-hidden
            />
            {state.error.message}
          </span>
          {state.error.needsLogin ? (
            <Link href={p.loginHref} className={btnText}>
              Iniciar sesión
            </Link>
          ) : (
            state.error.retry && (
              <button
                type="button"
                onClick={() => p.onRetry(state.error!.retry!)}
                className={btnText}
              >
                Reintentar
              </button>
            )
          )}
          <button
            type="button"
            onClick={p.onDismissError}
            aria-label="Cerrar el error"
            className={btnIcon}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
