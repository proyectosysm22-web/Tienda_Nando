"use client";

import { useEffect, useEffectEvent, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { DashboardShell } from "@/components/dashboard-shell";
import { getSupabaseClient, hasSupabaseClientEnv } from "@/lib/supabase";
import type { DashboardData, DashboardResponse, Payment, Teacher, UserRole } from "@/lib/types";

type ClosedTeacherAccount = {
  id: string;
  closedAt: string;
  totalDue: number;
  paid: number;
  pending: number;
};

type ClosureTeacherPaymentRow = {
  closure_account_id: string;
  amount: number | string;
};

export function AuthenticatedDashboard() {
  const supabase = useMemo(() => {
    if (!hasSupabaseClientEnv()) {
      return null;
    }

    try {
      return getSupabaseClient();
    } catch {
      return null;
    }
  }, []);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(() => hasSupabaseClientEnv());
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);

  const loadDashboard = useEffectEvent(async (accessToken: string) => {
    const response = await fetch("/api/dashboard", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    const payload = (await response.json()) as
      | DashboardResponse
      | { error?: string; detail?: string | null };

    if (!response.ok || !("role" in payload)) {
      const errorPayload = payload as { error?: string; detail?: string | null };
      const parts = [errorPayload.error ?? "No se pudo cargar tu dashboard."];
      if (errorPayload.detail) {
        parts.push(errorPayload.detail);
      }
      throw new Error(parts.join(" "));
    }

    setDashboardData(payload.data);
    setUserRole(payload.role);
    setMessage(null);
  });

  useEffect(() => {
    if (!supabase) {
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(({ data: authData }) => {
      if (!mounted) {
        return;
      }

      setSession(authData.session);
      setDashboardLoading(Boolean(authData.session));
      if (!authData.session) {
        setDashboardData(null);
        setUserRole(null);
        setDashboardLoading(false);
      }
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setDashboardLoading(Boolean(nextSession));
      if (!nextSession) {
        setDashboardData(null);
        setUserRole(null);
        setDashboardLoading(false);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  useEffect(() => {
    if (!session) {
      return;
    }

    let cancelled = false;

    loadDashboard(session.access_token)
      .then(() => {
        if (cancelled) {
          return;
        }
      })
      .catch((error: unknown) => {
        if (cancelled) {
          return;
        }

        setDashboardData(null);
        setUserRole(null);
        setMessage(error instanceof Error ? error.message : "No se pudo cargar tu acceso.");
      })
      .finally(() => {
        if (!cancelled) {
          setDashboardLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [session]);

  useEffect(() => {
    if (!supabase || !session || userRole !== "teacher" || !dashboardData?.teachers[0]) {
      return;
    }

    const teacherId = dashboardData.teachers[0].id;
    const channel = supabase
      .channel(`teacher-live-${teacherId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "sales",
          filter: `teacher_id=eq.${teacherId}`,
        },
        () => {
          void loadDashboard(session.access_token);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "payments",
          filter: `teacher_id=eq.${teacherId}`,
        },
        () => {
          void loadDashboard(session.access_token);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "closure_accounts",
          filter: `teacher_id=eq.${teacherId}`,
        },
        () => {
          void loadDashboard(session.access_token);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "closure_account_payments",
        },
        () => {
          void loadDashboard(session.access_token);
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [dashboardData, session, supabase, userRole]);

  async function handleAuthSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);

    if (!supabase) {
      setMessage(
        "Falta configurar Supabase en el entorno. Revisa las variables publicas.",
      );
      return;
    }

    if (!email.trim() || !password.trim()) {
      setMessage("Ingresa correo y contrasena.");
      return;
    }

    setSubmitting(true);

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setSubmitting(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    setMessage(null);
  }

  async function handleSignOut() {
    if (!supabase) {
      return;
    }

    await supabase.auth.signOut();
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--background)] px-4">
        <div className="panel-surface rounded-[1.8rem] px-6 py-8 text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.28em] text-[var(--accent-strong)]">
            Tienda Nando
          </p>
          <h1 className="section-title mt-3 text-3xl font-semibold">
            Cargando acceso
          </h1>
        </div>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--background)] px-4 py-8">
        <section className="panel-surface w-full max-w-md rounded-[2rem] p-6 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.34em] text-[var(--accent-strong)]">
            Tienda Nando
          </p>
          <h1 className="section-title mt-3 text-4xl font-semibold tracking-[-0.05em]">
            Iniciar sesion
          </h1>

          <form className="mt-6 space-y-4" onSubmit={handleAuthSubmit}>
            <label className="flex flex-col gap-2 text-sm font-semibold">
              Correo
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="correo@ejemplo.com"
                className="rounded-2xl border border-[var(--card-border)] bg-white px-4 py-3 font-medium outline-none transition focus:border-[var(--accent)]"
              />
            </label>
            <label className="flex flex-col gap-2 text-sm font-semibold">
              Contrasena
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Tu contrasena"
                className="rounded-2xl border border-[var(--card-border)] bg-white px-4 py-3 font-medium outline-none transition focus:border-[var(--accent)]"
              />
            </label>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-2xl bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[var(--accent-strong)]"
            >
              {submitting ? "Procesando..." : "Entrar"}
            </button>
            {message ? (
              <p className="text-sm text-[var(--muted)]">{message}</p>
            ) : null}
          </form>
        </section>
      </main>
    );
  }

  if (dashboardLoading || !dashboardData || !userRole) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--background)] px-4">
        <div className="panel-surface max-w-lg rounded-[1.8rem] px-6 py-8 text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.28em] text-[var(--accent-strong)]">
            Tienda Nando
          </p>
          <h1 className="section-title mt-3 text-3xl font-semibold">
            Cargando panel
          </h1>
          {message ? (
            <p className="mt-3 text-sm leading-6 text-[var(--muted)]">{message}</p>
          ) : null}
        </div>
      </main>
    );
  }

  const emailLower = session.user.email?.toLowerCase() ?? "";
  const teacherUser =
    dashboardData.teachers.find((teacher) => {
      if (teacher.authUserId && teacher.authUserId === session.user.id) {
        return true;
      }

      return teacher.email.toLowerCase() === emailLower;
    }) ?? null;

  if (userRole === "teacher" && !teacherUser) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--background)] px-4 py-8">
        <section className="panel-surface w-full max-w-lg rounded-[2rem] p-6 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.34em] text-[var(--accent-strong)]">
            Tienda Nando
          </p>
          <h1 className="section-title mt-3 text-3xl font-semibold">
            Acceso no asignado
          </h1>
          <button
            type="button"
            onClick={handleSignOut}
            className="mt-6 rounded-2xl bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-white"
          >
            Salir
          </button>
        </section>
      </main>
    );
  }

  return (
    <div className="relative">
      <div className="sticky top-0 z-20 px-3 pt-3 sm:absolute sm:right-6 sm:top-4 sm:px-0 sm:pt-0">
        <div className="ml-auto flex w-fit max-w-full items-center gap-2 rounded-full border border-[var(--card-border)] bg-white/90 px-3 py-2 shadow-sm backdrop-blur">
          <span className="max-w-[180px] truncate text-xs font-semibold text-[var(--muted)] sm:text-sm">
            {session.user.email}
          </span>
          <button
            type="button"
            onClick={handleSignOut}
            className="rounded-full bg-[var(--accent)] px-3 py-1 text-xs font-semibold text-white"
          >
            Salir
          </button>
        </div>
      </div>
      {userRole === "admin" ? (
        <DashboardShell data={dashboardData} accessToken={session.access_token} />
      ) : (
        <TeacherDashboard data={dashboardData} teacher={teacherUser!} />
      )}
    </div>
  );
}

function TeacherDashboard({
  data,
  teacher,
}: {
  data: DashboardData;
  teacher: Teacher;
}) {
  const supabase = useMemo(() => {
    if (!hasSupabaseClientEnv()) {
      return null;
    }

    try {
      return getSupabaseClient();
    } catch {
      return null;
    }
  }, []);
  const [closedAccounts, setClosedAccounts] = useState<ClosedTeacherAccount[]>([]);

  const loadTeacherAccounts = useEffectEvent(async (client: NonNullable<typeof supabase>) => {
    const { data: accountsRows } = await client
      .from("closure_accounts")
      .select("id, created_at, total_due")
      .eq("teacher_id", teacher.id)
      .order("created_at", { ascending: false });

    const { data: paymentRows } = await client
      .from("closure_account_payments")
      .select("closure_account_id, amount");

    const paidByAccount = new Map<string, number>();

    ((paymentRows ?? []) as ClosureTeacherPaymentRow[]).forEach((payment) => {
      paidByAccount.set(
        payment.closure_account_id,
        (paidByAccount.get(payment.closure_account_id) ?? 0) +
          Number(payment.amount ?? 0),
      );
    });

    setClosedAccounts(
      ((accountsRows ?? []) as Array<{
        id: string;
        created_at: string;
        total_due: number | string;
      }>).map((row) => {
        const paid = paidByAccount.get(row.id) ?? 0;

        return {
          id: row.id,
          closedAt: row.created_at,
          totalDue: Number(row.total_due ?? 0),
          paid,
          pending: Number(row.total_due ?? 0) - paid,
        };
      }),
    );
  });

  useEffect(() => {
    if (!supabase) {
      return;
    }

    const client = supabase;
    let cancelled = false;

    loadTeacherAccounts(client).then(() => {
      if (cancelled) {
        return;
      }
    });

    const channel = client
      .channel(`teacher-closure-${teacher.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "closure_accounts",
          filter: `teacher_id=eq.${teacher.id}`,
        },
        () => {
          void loadTeacherAccounts(client);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "closure_account_payments",
        },
        () => {
          void loadTeacherAccounts(client);
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      void client.removeChannel(channel);
    };
  }, [supabase, teacher.id]);

  const closureCutoff = getTeacherClosureCutoff(data.payments, teacher.id);
  const currentSales = data.sales.filter((sale) => {
    if (sale.teacherId !== teacher.id) {
      return false;
    }

    if (!closureCutoff) {
      return true;
    }

    return sale.date > closureCutoff;
  });
  const currentRows = currentSales.flatMap((sale) =>
    sale.items.map((item, index) => ({
      id: `${sale.id}-${index}`,
      dateLabel: sale.dateLabel,
      productName: item.productName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      total: item.subtotal,
    })),
  );
  const currentTotal = currentRows.reduce((sum, row) => sum + row.total, 0);
  const pendingFromClosures = closedAccounts
    .filter((account) => account.pending > 0.99)
    .reduce((sum, account) => sum + account.pending, 0);

  return (
    <main className="min-h-screen bg-[var(--background)] px-3 py-6 sm:px-6">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
        <section className="panel-surface rounded-[1.6rem] p-4 sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.34em] text-[var(--accent-strong)]">
            Tienda Nando
          </p>
          <h1 className="section-title mt-3 text-3xl font-semibold">
            {teacher.name}
          </h1>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <TeacherStat label="Total del mes" value={currency(currentTotal)} />
            <TeacherStat
              label="Registros del mes"
              value={String(currentSales.length)}
            />
            <TeacherStat
              label="Saldo pendiente anterior"
              value={currency(pendingFromClosures)}
            />
          </div>
        </section>

        <section className="panel-surface rounded-[1.6rem] p-4 sm:p-6">
          <h2 className="section-title text-2xl font-semibold">
            Historial del mes
          </h2>
          <div className="mt-5 overflow-hidden rounded-[1.4rem] border border-[var(--card-border)] bg-white">
            <div className="overflow-x-auto">
              <table className="min-w-full border-separate border-spacing-0 text-sm">
                <thead className="bg-[var(--table-head)] text-left text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
                  <tr>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Producto</TableHead>
                    <TableHead align="right">Cantidad</TableHead>
                    <TableHead align="right">Valor unitario</TableHead>
                    <TableHead align="right">Total</TableHead>
                  </tr>
                </thead>
                <tbody>
                  {currentRows.length > 0 ? (
                    currentRows.map((row) => (
                      <tr key={row.id} className="border-t border-[var(--card-border)]">
                        <TableCell>{row.dateLabel}</TableCell>
                        <TableCell>{row.productName}</TableCell>
                        <TableCell align="right">{row.quantity}</TableCell>
                        <TableCell align="right">{currency(row.unitPrice)}</TableCell>
                        <TableCell align="right">{currency(row.total)}</TableCell>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="px-4 py-10">
                        <div className="rounded-2xl border border-dashed border-[var(--card-border)] bg-[var(--background-soft)] px-4 py-5">
                          <p className="font-semibold">Sin fiados en este ciclo</p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

function TeacherStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[1.35rem] border border-[var(--card-border)] bg-white px-4 py-4">
      <p className="text-sm text-[var(--muted)]">{label}</p>
      <p className="section-title mt-2 text-2xl font-semibold">{value}</p>
    </div>
  );
}

function TableHead({
  children,
  align = "left",
}: Readonly<{
  children: React.ReactNode;
  align?: "left" | "right";
}>) {
  return (
    <th className={`px-4 py-4 font-semibold ${align === "right" ? "text-right" : ""}`}>
      {children}
    </th>
  );
}

function TableCell({
  children,
  align = "left",
}: Readonly<{
  children: React.ReactNode;
  align?: "left" | "right";
}>) {
  return (
    <td className={`px-4 py-4 align-top ${align === "right" ? "text-right" : ""}`}>
      {children}
    </td>
  );
}

function getTeacherClosureCutoff(payments: Payment[], teacherId: string) {
  return payments
    .filter(
      (payment) =>
        payment.teacherId === teacherId &&
        payment.note.toLowerCase().startsWith("cierre de mes"),
    )
    .sort((left, right) => right.date.localeCompare(left.date))[0]?.date;
}

function currency(value: number) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(value);
}
