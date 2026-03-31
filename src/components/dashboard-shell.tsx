"use client";

import { useEffect, useMemo, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import type { DashboardData, Payment, Product, Sale, Teacher } from "@/lib/types";

type DashboardShellProps = {
  data: DashboardData;
  accessToken?: string;
};

type ActiveView =
  | "resumen"
  | "fiados"
  | "pagos"
  | "historial"
  | "accesos"
  | "profesores"
  | "productos";

type MovementRow = {
  id: string;
  date: string;
  dateLabel: string;
  detail: string;
  quantity: number;
  unitPrice: number;
  total: number;
};

type ClosedAccount = {
  id: string;
  teacherId: string;
  teacherName: string;
  closedAt: string;
  totalDue: number;
};

type ClosedAccountPayment = {
  id: string;
  accountId: string;
  teacherName: string;
  paymentDate: string;
  amount: number;
  note: string;
};

type ClosureAccountRow = {
  id: string;
  teacher_id: string;
  teacher_name_snapshot: string;
  total_due: number | string;
  created_at: string;
};

type ClosureAccountPaymentRow = {
  id: string;
  closure_account_id: string;
  teacher_name_snapshot: string;
  payment_date: string;
  amount: number | string;
  note: string | null;
};

type TeacherAccessResponse = {
  error?: string;
  mode?: "created" | "updated";
  userId?: string;
  teacherId?: string;
  detail?: string | null;
  adminEmail?: string;
  teacherEmail?: string;
};

const navigationItems: { label: string; view: ActiveView }[] = [
  { label: "Resumen", view: "resumen" },
  { label: "Fiados", view: "fiados" },
  { label: "Pagos", view: "pagos" },
  { label: "Historial", view: "historial" },
  { label: "Accesos", view: "accesos" },
  { label: "Profesores", view: "profesores" },
  { label: "Productos", view: "productos" },
];

export function DashboardShell({
  data,
  accessToken = "",
}: DashboardShellProps) {
  const supabase = useMemo(() => {
    try {
      return getSupabaseClient();
    } catch {
      return null;
    }
  }, []);
  const [activeView, setActiveView] = useState<ActiveView>("fiados");
  const [teachers, setTeachers] = useState(data.teachers);
  const [products, setProducts] = useState(data.products);
  const [sales, setSales] = useState(data.sales);
  const [payments, setPayments] = useState(data.payments);
  const [selectedTeacherId, setSelectedTeacherId] = useState(data.teachers[0]?.id ?? "");
  const [teacherForm, setTeacherForm] = useState({
    name: "",
    grade: "",
    phone: "",
    email: "",
  });
  const [accessForm, setAccessForm] = useState({
    teacherId: data.teachers[0]?.id ?? "",
    email: data.teachers[0]?.email ?? "",
    password: "",
  });
  const [productForm, setProductForm] = useState({
    name: "",
    suggestedPrice: "",
  });
  const [fiadoForm, setFiadoForm] = useState(() => ({
    date: getDefaultDateTimeValue(),
    productId: "",
    quantity: "1",
    unitPrice: "",
  }));
  const [productSearch, setProductSearch] = useState("");
  const [paymentForm, setPaymentForm] = useState({
    date: getDefaultDateTimeValue(),
    amount: "",
    note: "",
  });
  const [historyFilters, setHistoryFilters] = useState({
    teacherId: "all",
    from: getDefaultMonthStartValue(),
    to: getDefaultMonthEndValue(),
  });
  const [draftItems, setDraftItems] = useState<Sale["items"]>([]);
  const [closedAccounts, setClosedAccounts] = useState<ClosedAccount[]>([]);
  const [closedAccountPayments, setClosedAccountPayments] = useState<
    ClosedAccountPayment[]
  >([]);
  const [selectedClosedAccountId, setSelectedClosedAccountId] = useState("");
  const [teacherMessage, setTeacherMessage] = useState<string | null>(null);
  const [productMessage, setProductMessage] = useState<string | null>(null);
  const [fiadoMessage, setFiadoMessage] = useState<string | null>(null);
  const [monthMessage, setMonthMessage] = useState<string | null>(null);
  const [accessMessage, setAccessMessage] = useState<string | null>(null);
  const [isSavingTeacher, setIsSavingTeacher] = useState(false);
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [isSavingFiado, setIsSavingFiado] = useState(false);
  const [isClosingMonth, setIsClosingMonth] = useState(false);
  const [isSavingAccess, setIsSavingAccess] = useState(false);

  const derivedOutstandingByTeacher = useMemo(
    () => buildTeacherBalances(teachers, sales, payments),
    [payments, sales, teachers],
  );

  const totalOutstanding = useMemo(
    () =>
      derivedOutstandingByTeacher.reduce(
        (total, teacher) => total + teacher.balance,
        0,
      ),
    [derivedOutstandingByTeacher],
  );

  const topProducts = useMemo(() => buildTopProducts(sales), [sales]);
  const activeTeachers = useMemo(
    () => teachers.filter((teacher) => teacher.active),
    [teachers],
  );
  const activeProducts = useMemo(
    () => products.filter((product) => product.active),
    [products],
  );

  const selectedTeacher = useMemo(
    () => teachers.find((teacher) => teacher.id === selectedTeacherId) ?? null,
    [selectedTeacherId, teachers],
  );
  const effectiveAccessTeacherId = teachers.some(
    (teacher) => teacher.id === accessForm.teacherId,
  )
    ? accessForm.teacherId
    : (teachers[0]?.id ?? "");
  const selectedAccessTeacher =
    teachers.find((teacher) => teacher.id === effectiveAccessTeacherId) ?? null;
  const effectiveAccessEmail =
    effectiveAccessTeacherId === accessForm.teacherId
      ? accessForm.email
      : (selectedAccessTeacher?.email ?? "");

  const selectedTeacherSales = useMemo(
    () => {
      const closureCutoff = getTeacherClosureCutoff(payments, selectedTeacherId);

      return sales.filter((sale) => {
        if (sale.teacherId !== selectedTeacherId) {
          return false;
        }

        if (!closureCutoff) {
          return true;
        }

        return sale.date > closureCutoff;
      });
    },
    [payments, sales, selectedTeacherId],
  );

  const selectedTeacherPayments = useMemo(
    () => payments.filter((payment) => payment.teacherId === selectedTeacherId),
    [payments, selectedTeacherId],
  );

  const selectedTeacherBalance = useMemo(() => {
    const existingBalance = derivedOutstandingByTeacher.find(
      (teacher) => teacher.id === selectedTeacherId,
    );

    if (existingBalance) {
      return existingBalance;
    }

    if (!selectedTeacher) {
      return null;
    }

    return {
      id: selectedTeacher.id,
      name: selectedTeacher.name,
      balance: 0,
      lastActivity: "Sin movimientos",
    };
  }, [derivedOutstandingByTeacher, selectedTeacher, selectedTeacherId]);

  const fiadoRows = useMemo(
    () => buildMovementRows(selectedTeacherSales, selectedTeacherPayments),
    [selectedTeacherPayments, selectedTeacherSales],
  );

  const teachersWithDebt = derivedOutstandingByTeacher.filter(
    (teacher) => teacher.balance > 0,
  );

  const todayIso = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Bogota",
  }).format(new Date());
  const todaySales = sales.filter((sale) => sale.date.startsWith(todayIso));
  const draftTotal = draftItems.reduce((total, item) => total + item.subtotal, 0);
  const filteredProducts = useMemo(() => {
    const query = productSearch.trim().toLowerCase();

    if (!query) {
      return activeProducts;
    }

    return activeProducts.filter((product) =>
      product.name.toLowerCase().includes(query),
    );
  }, [activeProducts, productSearch]);
  const historyEntries = useMemo(
    () =>
      buildFilteredSaleItems(
        teachers,
        sales,
        historyFilters.from,
        historyFilters.to,
        historyFilters.teacherId,
      ),
    [historyFilters.from, historyFilters.teacherId, historyFilters.to, sales, teachers],
  );
  const historyTotals = useMemo(
    () =>
      historyEntries.reduce(
        (accumulator, entry) => ({
          charged: accumulator.charged + entry.total,
          count: accumulator.count + entry.quantity,
        }),
        { charged: 0, count: 0 },
      ),
    [historyEntries],
  );
  const openClosedAccounts = useMemo(
    () =>
      closedAccounts
        .map((account) => {
          const paid = closedAccountPayments
            .filter((payment) => payment.accountId === account.id)
            .reduce((sum, payment) => sum + payment.amount, 0);

          return {
            ...account,
            paid,
            pending: account.totalDue - paid,
          };
        })
        .filter((account) => account.pending > 0.99)
        .sort((left, right) => right.closedAt.localeCompare(left.closedAt)),
    [closedAccountPayments, closedAccounts],
  );
  const effectiveClosedAccountId = openClosedAccounts.some(
    (account) => account.id === selectedClosedAccountId,
  )
    ? selectedClosedAccountId
    : (openClosedAccounts[0]?.id ?? "");
  const selectedClosedAccount =
    openClosedAccounts.find((account) => account.id === effectiveClosedAccountId) ?? null;

  useEffect(() => {
    if (!supabase) {
      return;
    }

    const client = supabase;

    let cancelled = false;

    async function loadClosingData() {
      const accountsResponse = await client
        .from("closure_accounts")
        .select("id, teacher_id, teacher_name_snapshot, total_due, created_at")
        .order("created_at", { ascending: false });
      const paymentsResponse = await client
        .from("closure_account_payments")
        .select("id, closure_account_id, teacher_name_snapshot, payment_date, amount, note")
        .order("payment_date", { ascending: false });

      if (cancelled) {
        return;
      }

      if (!accountsResponse.error) {
        setClosedAccounts(
          ((accountsResponse.data ?? []) as ClosureAccountRow[]).map((row) => ({
            id: row.id,
            teacherId: row.teacher_id,
            teacherName: row.teacher_name_snapshot,
            closedAt: row.created_at,
            totalDue: Number(row.total_due ?? 0),
          })),
        );
      }

      if (!paymentsResponse.error) {
        setClosedAccountPayments(
          ((paymentsResponse.data ?? []) as ClosureAccountPaymentRow[]).map((row) => ({
            id: row.id,
            accountId: row.closure_account_id,
            teacherName: row.teacher_name_snapshot,
            paymentDate: row.payment_date,
            amount: Number(row.amount ?? 0),
            note: row.note?.trim() || "Pago registrado",
          })),
        );
      }
    }

    loadClosingData();

    return () => {
      cancelled = true;
    };
  }, [supabase]);

  async function handleTeacherSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTeacherMessage(null);

    if (!teacherForm.name.trim()) {
      setTeacherMessage("Escribe al menos el nombre del profesor.");
      return;
    }

    if (!supabase) {
      setTeacherMessage("No hay conexion con Supabase en este entorno.");
      return;
    }

    setIsSavingTeacher(true);

    const { data: insertedTeacher, error } = await supabase
      .from("teachers")
      .insert({
        name: teacherForm.name.trim(),
        grade: teacherForm.grade.trim() || null,
        phone: teacherForm.phone.trim() || null,
        email: teacherForm.email.trim() || null,
        active: true,
      })
      .select("id, name, grade, phone, email, auth_user_id, active")
      .single();

    setIsSavingTeacher(false);

    if (error || !insertedTeacher) {
      setTeacherMessage(
        error?.message ?? "No se pudo guardar el profesor en Supabase.",
      );
      return;
    }

    const newTeacher: Teacher = {
      id: insertedTeacher.id,
      name: insertedTeacher.name,
      grade: insertedTeacher.grade ?? "Sin grado",
      phone: insertedTeacher.phone ?? "",
      email: insertedTeacher.email ?? "",
      authUserId: insertedTeacher.auth_user_id ?? "",
      active: insertedTeacher.active,
    };

    setTeachers((current) => [...current, newTeacher]);
    setSelectedTeacherId(insertedTeacher.id);
    setActiveView("fiados");
    setTeacherForm({ name: "", grade: "", phone: "", email: "" });
    setTeacherMessage("Profesor guardado correctamente.");
  }

  async function handleProductSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProductMessage(null);

    if (!productForm.name.trim()) {
      setProductMessage("Escribe al menos el nombre del producto.");
      return;
    }

    if (!supabase) {
      setProductMessage("No hay conexion con Supabase en este entorno.");
      return;
    }

    setIsSavingProduct(true);

    const { data: insertedProduct, error } = await supabase
      .from("products")
      .insert({
        name: productForm.name.trim(),
        suggested_price: Number(productForm.suggestedPrice) || 0,
        active: true,
      })
      .select("id, name, category, suggested_price, active")
      .single();

    setIsSavingProduct(false);

    if (error || !insertedProduct) {
      setProductMessage(
        error?.message ?? "No se pudo guardar el producto en Supabase.",
      );
      return;
    }

    const newProduct: Product = {
      id: insertedProduct.id,
      name: insertedProduct.name,
      category: insertedProduct.category ?? "General",
      suggestedPrice: Number(insertedProduct.suggested_price ?? 0),
      active: insertedProduct.active,
    };

    setProducts((current) => [...current, newProduct]);
    setFiadoForm((current) => ({
      ...current,
      productId: current.productId || newProduct.id,
    }));
    if (!fiadoForm.productId) {
      setProductSearch(newProduct.name);
    }
    setActiveView("productos");
    setProductForm({ name: "", suggestedPrice: "" });
    setProductMessage("Producto guardado correctamente.");
  }

  async function handleToggleTeacherActive(teacherId: string, active: boolean) {
    setTeacherMessage(null);

    if (!supabase) {
      setTeacherMessage("No hay conexion con Supabase en este entorno.");
      return;
    }

    const { error } = await supabase
      .from("teachers")
      .update({ active: !active })
      .eq("id", teacherId);

    if (error) {
      setTeacherMessage(error.message ?? "No se pudo actualizar el profesor.");
      return;
    }

    setTeachers((current) =>
      current.map((teacher) =>
        teacher.id === teacherId ? { ...teacher, active: !active } : teacher,
      ),
    );

    if (active && selectedTeacherId === teacherId) {
      const nextActiveTeacher = teachers.find(
        (teacher) => teacher.id !== teacherId && teacher.active,
      );
      setSelectedTeacherId(nextActiveTeacher?.id ?? "");
      setDraftItems([]);
    }
  }

  async function handleToggleProductActive(productId: string, active: boolean) {
    setProductMessage(null);

    if (!supabase) {
      setProductMessage("No hay conexion con Supabase en este entorno.");
      return;
    }

    const { error } = await supabase
      .from("products")
      .update({ active: !active })
      .eq("id", productId);

    if (error) {
      setProductMessage(error.message ?? "No se pudo actualizar el producto.");
      return;
    }

    setProducts((current) =>
      current.map((product) =>
        product.id === productId ? { ...product, active: !active } : product,
      ),
    );

    if (active && fiadoForm.productId === productId) {
      const nextActiveProduct = products.find(
        (product) => product.id !== productId && product.active,
      );
      setFiadoForm((current) => ({
        ...current,
        productId: nextActiveProduct?.id ?? "",
        unitPrice: nextActiveProduct
          ? String(nextActiveProduct.suggestedPrice)
          : "",
      }));
      setProductSearch(nextActiveProduct?.name ?? "");
    }
  }

  async function handleSaveTeacherAccess(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAccessMessage(null);

    if (
      !effectiveAccessTeacherId ||
      !effectiveAccessEmail.trim() ||
      !accessForm.password.trim()
    ) {
      setAccessMessage("Selecciona profesor, correo y contrasena.");
      return;
    }

    if (!accessToken) {
      setAccessMessage("No hay sesion admin valida para gestionar accesos.");
      return;
    }

    setIsSavingAccess(true);

    const response = await fetch("/api/admin/teacher-access", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        teacherId: effectiveAccessTeacherId,
        email: effectiveAccessEmail.trim(),
        password: accessForm.password,
      }),
    });

    let payload: TeacherAccessResponse = {};

    try {
      payload = (await response.json()) as TeacherAccessResponse;
    } catch {
      payload = {
        error: "La API respondio con un formato invalido.",
      };
    }

    setIsSavingAccess(false);

    if (!response.ok) {
      const parts = [payload.error ?? "No se pudo gestionar el acceso."];
      if (payload.teacherId) {
        parts.push(`ID recibido: ${payload.teacherId}`);
      }
      if (payload.detail) {
        parts.push(`Detalle: ${payload.detail}`);
      }
      if (payload.adminEmail) {
        parts.push(`Admin esperado: ${payload.adminEmail}`);
      }

      setAccessMessage(parts.join(" "));
      return;
    }

    setTeachers((current) =>
      current.map((teacher) =>
        teacher.id === effectiveAccessTeacherId
          ? {
              ...teacher,
              email: payload.teacherEmail ?? effectiveAccessEmail.trim(),
              authUserId: payload.userId ?? teacher.authUserId,
            }
          : teacher,
      ),
    );
    setAccessForm((current) => ({
      ...current,
      email: payload.teacherEmail ?? current.email,
      password: "",
    }));
    setAccessMessage(
      payload.mode === "created"
        ? "Usuario creado y asociado al profesor."
        : "Correo y contrasena actualizados correctamente.",
    );
  }

  function handleFiadoProductChange(productId: string) {
    const product = products.find((item) => item.id === productId) ?? null;

    setFiadoForm((current) => ({
      ...current,
      productId,
      unitPrice: product ? String(product.suggestedPrice) : current.unitPrice,
    }));
    setProductSearch(product?.name ?? "");
  }

  function handleAddDraftItem() {
    if (!fiadoForm.productId) {
      return;
    }

    const product = products.find((item) => item.id === fiadoForm.productId);

    if (!product) {
      return;
    }

    const quantity = Number(fiadoForm.quantity);
    const unitPrice = Number(fiadoForm.unitPrice);

    if (quantity <= 0 || unitPrice < 0) {
      return;
    }

    const newItem = {
      productId: product.id,
      productName: product.name,
      quantity,
      unitPrice,
      subtotal: quantity * unitPrice,
    };

    setDraftItems((current) => {
      const existingIndex = current.findIndex(
        (item) =>
          item.productId === newItem.productId && item.unitPrice === newItem.unitPrice,
      );

      if (existingIndex === -1) {
        return [...current, newItem];
      }

      return current.map((item, index) =>
        index === existingIndex
          ? {
              ...item,
              quantity: item.quantity + newItem.quantity,
              subtotal: (item.quantity + newItem.quantity) * item.unitPrice,
            }
          : item,
      );
    });
    setFiadoForm((current) => ({
      ...current,
      productId: "",
      quantity: "1",
      unitPrice: "",
    }));
    setProductSearch("");
  }

  function handleRemoveDraftItem(index: number) {
    setDraftItems((current) => current.filter((_, itemIndex) => itemIndex !== index));
  }

  async function handleSaveFiado() {
    setFiadoMessage(null);

    if (!selectedTeacher || draftItems.length === 0 || !fiadoForm.date) {
      setFiadoMessage("Agrega productos y una fecha valida antes de guardar.");
      return;
    }

    if (!supabase) {
      setFiadoMessage("No hay conexion con Supabase en este entorno.");
      return;
    }

    const total = draftItems.reduce((sum, item) => sum + item.subtotal, 0);
    const saleDate = buildIsoDate(fiadoForm.date);

    setIsSavingFiado(true);

    const { data: insertedSale, error: saleError } = await supabase
      .from("sales")
      .insert({
        teacher_id: selectedTeacher.id,
        sale_date: saleDate,
        notes: `Fiado de ${selectedTeacher.name}`,
        total,
      })
      .select("id, teacher_id, sale_date, notes, total")
      .single();

    if (saleError || !insertedSale) {
      setIsSavingFiado(false);
      setFiadoMessage(saleError?.message ?? "No se pudo guardar el fiado.");
      return;
    }

    const { error: itemsError } = await supabase.from("sale_items").insert(
      draftItems.map((item) => ({
        sale_id: insertedSale.id,
        product_id: item.productId,
        product_name: item.productName,
        quantity: item.quantity,
        unit_price: item.unitPrice,
        subtotal: item.subtotal,
      })),
    );

    if (itemsError) {
      await supabase.from("sales").delete().eq("id", insertedSale.id);
      setIsSavingFiado(false);
      setFiadoMessage(
        itemsError.message ?? "No se pudieron guardar los productos del fiado.",
      );
      return;
    }

    const newSale: Sale = {
      id: insertedSale.id,
      teacherId: insertedSale.teacher_id,
      date: insertedSale.sale_date,
      dateLabel: formatDateTime(insertedSale.sale_date),
      reference: insertedSale.notes?.trim() || "Compra registrada",
      total: Number(insertedSale.total ?? 0),
      items: draftItems,
    };

    setSales((current) =>
      [...current, newSale].sort((left, right) => right.date.localeCompare(left.date)),
    );
    setDraftItems([]);
    setFiadoForm((current) => ({
      ...current,
      date: getDefaultDateTimeValue(),
      productId: "",
      quantity: "1",
      unitPrice: "",
    }));
    setProductSearch("");
    setIsSavingFiado(false);
    setFiadoMessage("Fiado guardado correctamente.");
  }

  async function handleCloseMonth() {
    setMonthMessage(null);

    if (!supabase) {
      setMonthMessage("No hay conexion con Supabase en este entorno.");
      return;
    }

    const balancesToClose = derivedOutstandingByTeacher.filter(
      (teacher) => teacher.balance > 0.99,
    );

    if (balancesToClose.length === 0) {
      setMonthMessage("No hay saldos pendientes para cerrar este mes.");
      return;
    }

    setIsClosingMonth(true);

    const { data: closureRow, error: closureError } = await supabase
      .from("month_closures")
      .insert({ closed_at: new Date().toISOString() })
      .select("id, closed_at")
      .single();

    if (closureError || !closureRow) {
      setIsClosingMonth(false);
      setMonthMessage(
        closureError?.message ??
          "No se pudo crear el cierre mensual. Revisa el esquema SQL.",
      );
      return;
    }

    const closurePaymentDate = new Date().toISOString();

    const { data: accountRows, error: accountsError } = await supabase
      .from("closure_accounts")
      .insert(
        balancesToClose.map((teacher) => ({
          closure_id: closureRow.id,
          teacher_id: teacher.id,
          teacher_name_snapshot: teacher.name,
          total_due: teacher.balance,
        })),
      )
      .select("id, teacher_id, teacher_name_snapshot, total_due, created_at");

    if (accountsError) {
      setIsClosingMonth(false);
      setMonthMessage(accountsError.message ?? "No se pudieron crear las cuentas del cierre.");
      return;
    }

    if (accountRows?.length) {
      setClosedAccounts((current) => [
        ...(accountRows as ClosureAccountRow[]).map((row) => ({
          id: row.id,
          teacherId: row.teacher_id,
          teacherName: row.teacher_name_snapshot,
          closedAt: row.created_at,
          totalDue: Number(row.total_due ?? 0),
        })),
        ...current,
      ]);
    }

    const { data: offsetPayments, error: offsetError } = await supabase
      .from("payments")
      .insert(
        balancesToClose.map((teacher) => ({
          teacher_id: teacher.id,
          payment_date: closurePaymentDate,
          amount: teacher.balance,
          note: `Cierre de mes ${formatPeriodLabel(closurePaymentDate.slice(0, 7))}`,
        })),
      )
      .select("id, teacher_id, payment_date, amount, note");

    if (offsetError) {
      setIsClosingMonth(false);
      setMonthMessage(offsetError.message ?? "No se pudo compensar la cartera activa.");
      return;
    }

    if (offsetPayments?.length) {
      setPayments((current) => [
        ...(offsetPayments as Array<{
          id: string;
          teacher_id: string;
          payment_date: string;
          amount: number | string;
          note: string | null;
        }>).map((payment) => ({
          id: payment.id,
          teacherId: payment.teacher_id,
          amount: Number(payment.amount ?? 0),
          date: payment.payment_date,
          dateLabel: formatDateTime(payment.payment_date),
          note: payment.note?.trim() || "Cierre de mes",
        })),
        ...current,
      ]);
    }

    setIsClosingMonth(false);
    setMonthMessage("Mes cerrado correctamente. La cartera pendiente paso a Pagos.");
    setActiveView("pagos");
  }

  async function handleSaveClosedAccountPayment(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    setMonthMessage(null);

    if (!supabase || !selectedClosedAccount) {
      setMonthMessage("Selecciona una cuenta cerrada para registrar el abono.");
      return;
    }

    const amount = Number(paymentForm.amount);

    if (!paymentForm.date || amount <= 0) {
      setMonthMessage("Ingresa una fecha valida y un valor mayor a cero.");
      return;
    }

    const pending = selectedClosedAccount.pending;

    if (amount > pending) {
      setMonthMessage("El abono no puede ser mayor al saldo pendiente.");
      return;
    }

    setIsSavingFiado(true);

    const paymentDate = buildIsoDate(paymentForm.date);
    const { data: insertedPayment, error } = await supabase
      .from("closure_account_payments")
      .insert({
        closure_account_id: selectedClosedAccount.id,
        teacher_name_snapshot: selectedClosedAccount.teacherName,
        payment_date: paymentDate,
        amount,
        note: paymentForm.note.trim() || null,
      })
      .select("id, closure_account_id, teacher_name_snapshot, payment_date, amount, note")
      .single();

    setIsSavingFiado(false);

    if (error || !insertedPayment) {
      setMonthMessage(error?.message ?? "No se pudo guardar el abono.");
      return;
    }

    setClosedAccountPayments((current) => [
      {
        id: insertedPayment.id,
        accountId: insertedPayment.closure_account_id,
        teacherName: insertedPayment.teacher_name_snapshot,
        paymentDate: insertedPayment.payment_date,
        amount: Number(insertedPayment.amount ?? 0),
        note: insertedPayment.note?.trim() || "Pago registrado",
      },
      ...current,
    ]);
    setPaymentForm({
      date: getDefaultDateTimeValue(),
      amount: "",
      note: "",
    });

    if (Math.abs(pending - amount) < 1) {
      setMonthMessage("Cuenta saldada. Ya no aparecera en la tabla de pagos.");
    } else {
      setMonthMessage(`Abono registrado. Queda pendiente ${currency(pending - amount)}.`);
    }
  }

  return (
    <main className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <div className="mx-auto flex min-h-screen w-full max-w-[1600px] gap-4 px-3 py-3 sm:gap-6 sm:px-6 sm:py-4 lg:px-8">
        <aside className="hidden w-72 shrink-0 lg:block">
          <div className="sticky top-4 flex h-[calc(100vh-2rem)] flex-col rounded-[2rem] border border-[var(--card-border)] bg-[var(--sidebar)] p-6 shadow-[var(--shadow)]">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.34em] text-[var(--accent-strong)]">
                Tienda Nando
              </p>
              <h1 className="section-title mt-3 text-3xl font-semibold tracking-[-0.05em]">
                Panel de cartera
              </h1>
            </div>

            <nav className="mt-8 space-y-2">
              {navigationItems.map((item) => {
                const isActive = activeView === item.view;

                return (
                  <button
                    key={item.view}
                    type="button"
                    onClick={() => setActiveView(item.view)}
                    className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-sm font-semibold transition ${
                      isActive
                        ? "border-[var(--accent)] bg-white text-[var(--accent-strong)]"
                        : "border-transparent text-[var(--foreground)] hover:border-[var(--card-border)] hover:bg-white/55"
                    }`}
                  >
                    <span>{item.label}</span>
                    <span className="text-[var(--muted)]">+</span>
                  </button>
                );
              })}
            </nav>

          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col gap-4 sm:gap-6">
          <section className="panel-surface rounded-[1.4rem] p-3 lg:hidden">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {navigationItems.map((item) => {
                const isActive = activeView === item.view;

                return (
                  <button
                    key={item.view}
                    type="button"
                    onClick={() => setActiveView(item.view)}
                    className={`shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition ${
                      isActive
                        ? "border-[var(--accent)] bg-white text-[var(--accent-strong)]"
                        : "border-[var(--card-border)] bg-[var(--background-soft)] text-[var(--foreground)]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </section>

          {activeView === "resumen" ? (
            <section className="panel-surface rounded-[2rem] p-5 sm:p-6">
              <div className="flex flex-col gap-6">
                <div className="grid gap-3 sm:grid-cols-3">
                  <MetricCard
                    label="Cartera activa"
                    value={currency(totalOutstanding)}
                    helper="Saldo total pendiente"
                  />
                  <MetricCard
                    label="Profesores con deuda"
                    value={String(teachersWithDebt.length)}
                    helper="Con saldo por cobrar"
                  />
                  <MetricCard
                    label="Ventas de hoy"
                    value={String(todaySales.length)}
                    helper="Movimientos del dia"
                  />
                </div>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={handleCloseMonth}
                    disabled={isClosingMonth}
                    className="rounded-2xl bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[var(--accent-strong)] sm:w-fit"
                  >
                    {isClosingMonth ? "Cerrando..." : "Cerrar mes"}
                  </button>
                  {monthMessage ? (
                    <p className="text-sm text-[var(--muted)]">{monthMessage}</p>
                  ) : null}
                </div>

                <div className="grid gap-6 xl:grid-cols-[1fr_0.9fr]">
                  <section className="rounded-[1.7rem] border border-[var(--card-border)] bg-white p-5">
                  <SectionHeader
                    eyebrow="Estado rapido"
                    title="Profesores con cartera"
                  />
                    <div className="mt-5 space-y-3">
                      {derivedOutstandingByTeacher.length > 0 ? (
                        derivedOutstandingByTeacher.map((teacher) => (
                          <div
                            key={teacher.id}
                            className="rounded-[1.3rem] border border-[var(--card-border)] bg-[var(--background-soft)] px-4 py-4"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="font-semibold">{teacher.name}</p>
                                <p className="mt-1 text-sm text-[var(--muted)]">
                                  Ultimo movimiento: {teacher.lastActivity}
                                </p>
                              </div>
                              <span className="section-title text-xl font-semibold">
                                {currency(teacher.balance)}
                              </span>
                            </div>
                          </div>
                        ))
                      ) : (
                        <EmptyState
                          title="Aun no hay cartera"
                          description="Los profesores con deuda apareceran aqui."
                        />
                      )}
                    </div>
                  </section>

                  <section className="rounded-[1.7rem] border border-[var(--card-border)] bg-white p-5">
                  <SectionHeader
                    eyebrow="Analitica"
                    title="Productos mas pedidos"
                  />
                    <div className="mt-5 space-y-4">
                      {topProducts.length > 0 ? (
                        topProducts.map((product) => (
                          <div key={product.name} className="space-y-2">
                            <div className="flex items-center justify-between text-sm">
                              <span className="font-semibold">{product.name}</span>
                              <span className="text-[var(--muted)]">
                                {product.units} unidades
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-[var(--accent-soft)]">
                              <div
                                className="h-2 rounded-full bg-[var(--accent)]"
                                style={{ width: `${product.percentage}%` }}
                              />
                            </div>
                          </div>
                        ))
                      ) : (
                        <EmptyState
                          title="Sin analitica por ahora"
                          description="Los productos mas pedidos apareceran cuando registres compras reales."
                        />
                      )}
                    </div>
                  </section>
                </div>
              </div>
            </section>
          ) : null}

          {activeView === "fiados" ? (
            <section className="panel-surface rounded-[1.6rem] p-4 sm:rounded-[2rem] sm:p-6">
              <div className="flex flex-col gap-4 border-b border-[var(--card-border)] pb-5 sm:flex-row sm:items-end sm:justify-between">
                <SectionHeader
                  title="TIENDA NANDO"
                />

                <label className="flex w-full min-w-0 flex-col gap-2 text-sm font-semibold sm:max-w-[280px]">
                  Profesor
                  <select
                    value={selectedTeacherId}
                    onChange={(event) => setSelectedTeacherId(event.target.value)}
                    className="rounded-2xl border border-[var(--card-border)] bg-white px-4 py-3 text-sm font-medium outline-none transition focus:border-[var(--accent)]"
                  >
                    {activeTeachers.map((teacher) => (
                      <option key={teacher.id} value={teacher.id}>
                        {teacher.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {selectedTeacher ? (
                <>
                  <div className="mt-5 grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
                    <section className="rounded-[1.4rem] border border-[var(--card-border)] bg-white p-4 sm:rounded-[1.6rem] sm:p-5">
                      <SectionHeader
                        title="Registrar fiado"
                      />

                      <div className="mt-5 grid gap-4 sm:grid-cols-2">
                        <Field
                          label="Fecha y hora"
                          value={fiadoForm.date}
                          onChange={(value) =>
                            setFiadoForm((current) => ({ ...current, date: value }))
                          }
                          placeholder=""
                          type="datetime-local"
                        />
                        <label className="flex flex-col gap-2 text-sm font-semibold">
                          Producto
                          <input
                            list="fiado-products"
                            value={productSearch}
                            onChange={(event) => {
                              const value = event.target.value;
                              setProductSearch(value);

                              const exactMatch =
                                activeProducts.find(
                                  (product) =>
                                    product.name.toLowerCase() === value.trim().toLowerCase(),
                                ) ?? null;

                              if (exactMatch) {
                                handleFiadoProductChange(exactMatch.id);
                              } else {
                                setFiadoForm((current) => ({
                                  ...current,
                                  productId: "",
                                }));
                              }
                            }}
                            placeholder="Escribe para buscar producto"
                            className="rounded-2xl border border-[var(--card-border)] bg-[var(--background-soft)] px-4 py-3 font-medium outline-none transition focus:border-[var(--accent)]"
                          />
                          <datalist id="fiado-products">
                            {filteredProducts.map((product) => (
                              <option key={product.id} value={product.name} />
                            ))}
                          </datalist>
                        </label>
                        <Field
                          label="Cantidad"
                          value={fiadoForm.quantity}
                          onChange={(value) =>
                            setFiadoForm((current) => ({ ...current, quantity: value }))
                          }
                          placeholder="1"
                          inputMode="numeric"
                        />
                        <Field
                          label="Valor"
                          value={fiadoForm.unitPrice}
                          onChange={(value) =>
                            setFiadoForm((current) => ({ ...current, unitPrice: value }))
                          }
                          placeholder="0"
                          inputMode="numeric"
                        />
                      </div>

                      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                        <button
                          type="button"
                          onClick={handleAddDraftItem}
                          className="rounded-2xl border border-[var(--accent)] px-4 py-3 text-sm font-semibold text-[var(--accent-strong)] transition hover:bg-[var(--accent-soft)]"
                        >
                          Agregar producto
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveFiado}
                          disabled={isSavingFiado}
                          className="rounded-2xl bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[var(--accent-strong)]"
                        >
                          {isSavingFiado ? "Guardando..." : "Guardar fiado"}
                        </button>
                      </div>
                      {fiadoMessage ? (
                        <p className="mt-3 text-sm text-[var(--muted)]">{fiadoMessage}</p>
                      ) : null}
                    </section>

                    <section className="rounded-[1.4rem] border border-[var(--card-border)] bg-white p-4 sm:rounded-[1.6rem] sm:p-5">
                      <SectionHeader
                        eyebrow="Detalle"
                        title={`Pedido de ${selectedTeacher.name}`}
                      />

                      <div className="mt-5 space-y-3">
                        {draftItems.length > 0 ? (
                          draftItems.map((item, index) => (
                            <div
                              key={`${item.productId}-${index}`}
                              className="grid gap-3 rounded-[1.2rem] border border-[var(--card-border)] bg-[var(--background-soft)] px-4 py-4 sm:grid-cols-[1.5fr_0.7fr_0.8fr_0.8fr_auto] sm:items-center"
                            >
                              <div>
                                <p className="font-semibold">{item.productName}</p>
                              </div>
                              <p className="text-sm font-semibold text-[var(--muted)]">
                                {item.quantity}x
                              </p>
                              <p className="text-sm text-[var(--muted)]">
                                {currency(item.unitPrice)}
                              </p>
                              <p className="font-semibold">{currency(item.subtotal)}</p>
                              <button
                                type="button"
                                onClick={() => handleRemoveDraftItem(index)}
                                className="rounded-full border border-[var(--card-border)] px-3 py-2 text-xs font-semibold transition hover:bg-white"
                              >
                                Quitar
                              </button>
                            </div>
                          ))
                        ) : (
                          <EmptyState
                            title="Aun no agregas productos"
                            description="Selecciona producto, cantidad y valor para empezar a armar el fiado."
                          />
                        )}
                      </div>

                      <div className="mt-5 rounded-[1.4rem] border border-[var(--card-border)] bg-[var(--table-head)] px-4 py-4">
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-sm font-semibold text-[var(--muted)]">
                            Total del fiado actual
                          </span>
                          <span className="section-title text-3xl font-semibold">
                            {currency(draftTotal)}
                          </span>
                        </div>
                      </div>
                    </section>
                  </div>

                  <div className="mt-5 grid gap-3 sm:grid-cols-3">
                    <MiniStat
                      label="Saldo actual"
                      value={currency(selectedTeacherBalance?.balance ?? 0)}
                    />
                    <MiniStat
                      label="Compras fiadas"
                      value={String(selectedTeacherSales.length)}
                    />
                  </div>

                  <div className="mt-6 overflow-hidden rounded-[1.6rem] border border-[var(--card-border)] bg-white">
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
                          {fiadoRows.length > 0 ? (
                            fiadoRows.map((row) => (
                              <tr key={row.id} className="border-t border-[var(--card-border)]">
                                <TableCell>{row.dateLabel}</TableCell>
                                <TableCell>{row.detail}</TableCell>
                                <TableCell align="right">
                                  {row.quantity}
                                </TableCell>
                                <TableCell align="right">{currency(row.unitPrice)}</TableCell>
                                <TableCell align="right">{currency(row.total)}</TableCell>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={5} className="px-4 py-10">
                                <EmptyState
                                  title="No hay movimientos para este profesor"
                                  description="Cuando registres compras o abonos, la tabla mostrara el historial del fiado."
                                />
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              ) : (
                <div className="mt-5">
                  <EmptyState
                    title="No hay profesores disponibles"
                    description="Crea profesores para activar el selector y el historial de fiados."
                  />
                </div>
              )}
            </section>
          ) : null}

          {activeView === "pagos" ? (
            <section className="panel-surface rounded-[1.6rem] p-4 sm:rounded-[2rem] sm:p-6">
              <div className="flex flex-col gap-4 border-b border-[var(--card-border)] pb-5 sm:flex-row sm:items-end sm:justify-between">
                <SectionHeader title="Pagos del cierre" />

                <label className="flex w-full min-w-0 flex-col gap-2 text-sm font-semibold sm:max-w-[320px]">
                  Cuenta cerrada
                  <select
                    value={effectiveClosedAccountId}
                    onChange={(event) => setSelectedClosedAccountId(event.target.value)}
                    className="rounded-2xl border border-[var(--card-border)] bg-white px-4 py-3 text-sm font-medium outline-none transition focus:border-[var(--accent)]"
                  >
                    {openClosedAccounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.teacherName} - {currency(account.pending)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {selectedClosedAccount ? (
                <div className="mt-5 grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
                  <section className="rounded-[1.4rem] border border-[var(--card-border)] bg-white p-4 sm:rounded-[1.6rem] sm:p-5">
                    <SectionHeader
                      eyebrow="Registrar"
                      title={`Pago de ${selectedClosedAccount.teacherName}`}
                      description="Registra el valor que va a pagar o abonar sobre la cuenta cerrada."
                    />
                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                      <MiniStat
                        label="Saldo pendiente"
                        value={currency(selectedClosedAccount.pending)}
                      />
                      <MiniStat
                        label="Valor del cierre"
                        value={currency(selectedClosedAccount.totalDue)}
                      />
                    </div>
                    <form className="mt-5 space-y-4" onSubmit={handleSaveClosedAccountPayment}>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field
                          label="Fecha y hora"
                          value={paymentForm.date}
                          onChange={(value) =>
                            setPaymentForm((current) => ({ ...current, date: value }))
                          }
                          placeholder=""
                          type="datetime-local"
                        />
                        <Field
                          label="Valor abonado"
                          value={paymentForm.amount}
                          onChange={(value) =>
                            setPaymentForm((current) => ({ ...current, amount: value }))
                          }
                          placeholder="Ej. 55000"
                          inputMode="numeric"
                        />
                      </div>
                      <Field
                        label="Nota"
                        value={paymentForm.note}
                        onChange={(value) =>
                          setPaymentForm((current) => ({ ...current, note: value }))
                        }
                        placeholder="Ej. Pago de fin de mes"
                      />
                      <button
                        type="submit"
                        disabled={isSavingFiado}
                        className="w-full rounded-2xl bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[var(--accent-strong)]"
                      >
                        {isSavingFiado ? "Guardando..." : "Registrar pago"}
                      </button>
                      {monthMessage ? (
                        <p className="text-sm text-[var(--muted)]">{monthMessage}</p>
                      ) : null}
                    </form>
                  </section>

                  <section className="rounded-[1.4rem] border border-[var(--card-border)] bg-white p-4 sm:rounded-[1.6rem] sm:p-5">
                    <SectionHeader
                      eyebrow="Pendientes"
                      title="Cuentas por cobrar"
                      description="Cuando una cuenta llegue a cero desaparece de esta tabla y queda solo en el historial."
                    />
                    <div className="mt-5 overflow-hidden rounded-[1.5rem] border border-[var(--card-border)]">
                      <div className="overflow-x-auto">
                        <table className="min-w-full border-separate border-spacing-0 text-sm">
                          <thead className="bg-[var(--table-head)] text-left text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
                            <tr>
                              <TableHead>Fecha cierre</TableHead>
                              <TableHead>Profesor</TableHead>
                              <TableHead align="right">Debe</TableHead>
                              <TableHead align="right">Abonado</TableHead>
                              <TableHead align="right">Pendiente</TableHead>
                            </tr>
                          </thead>
                          <tbody>
                            {openClosedAccounts.length > 0 ? (
                              openClosedAccounts.map((account) => (
                                <tr
                                  key={account.id}
                                  className="cursor-pointer border-t border-[var(--card-border)] transition hover:bg-[var(--background-soft)]"
                                  onClick={() => setSelectedClosedAccountId(account.id)}
                                >
                                  <TableCell>{formatDateTime(account.closedAt)}</TableCell>
                                  <TableCell>{account.teacherName}</TableCell>
                                  <TableCell align="right">{currency(account.totalDue)}</TableCell>
                                  <TableCell align="right">{currency(account.paid)}</TableCell>
                                  <TableCell align="right">{currency(account.pending)}</TableCell>
                                </tr>
                              ))
                            ) : (
                              <tr>
                                <td colSpan={5} className="px-4 py-10">
                                  <EmptyState
                                    title="No hay cuentas cerradas pendientes"
                                    description="Primero usa el boton Cerrar mes en Resumen."
                                  />
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </section>
                </div>
              ) : (
                <div className="mt-5">
                  <EmptyState
                    title="No hay cuentas cerradas pendientes"
                    description="Cuando cierres el mes, las cuentas por cobrar apareceran aqui."
                  />
                </div>
              )}

              <section className="mt-6 rounded-[1.4rem] border border-[var(--card-border)] bg-white p-4 sm:rounded-[1.6rem] sm:p-5">
                <SectionHeader
                  eyebrow="Pagos realizados"
                  title="Registro de abonos y pagos"
                  description="Aqui queda el detalle de todo lo que se vaya abonando sobre las cuentas cerradas."
                />
                <div className="mt-5 overflow-hidden rounded-[1.5rem] border border-[var(--card-border)]">
                  <div className="overflow-x-auto">
                    <table className="min-w-full border-separate border-spacing-0 text-sm">
                      <thead className="bg-[var(--table-head)] text-left text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
                        <tr>
                          <TableHead>Fecha</TableHead>
                          <TableHead>Profesor</TableHead>
                          <TableHead>Nota</TableHead>
                          <TableHead align="right">Valor</TableHead>
                        </tr>
                      </thead>
                      <tbody>
                        {closedAccountPayments.length > 0 ? (
                          closedAccountPayments.map((payment) => (
                            <tr key={payment.id} className="border-t border-[var(--card-border)]">
                              <TableCell>{formatDateTime(payment.paymentDate)}</TableCell>
                              <TableCell>{payment.teacherName}</TableCell>
                              <TableCell>{payment.note}</TableCell>
                              <TableCell align="right">{currency(payment.amount)}</TableCell>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={4} className="px-4 py-10">
                              <EmptyState
                                title="Sin pagos registrados"
                                description="Los abonos del cierre mensual apareceran aqui."
                              />
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            </section>
          ) : null}

          {activeView === "historial" ? (
            <section className="panel-surface rounded-[1.6rem] p-4 sm:rounded-[2rem] sm:p-6">
              <SectionHeader
                title="Historial"
                description="Consulta cierres y movimientos por rango de fechas y profesor."
              />
              <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_1fr_1fr_auto]">
                <label className="flex flex-col gap-2 text-sm font-semibold">
                  Desde
                  <input
                    type="date"
                    value={historyFilters.from}
                    onChange={(event) =>
                      setHistoryFilters((current) => ({
                        ...current,
                        from: event.target.value,
                      }))
                    }
                    className="rounded-2xl border border-[var(--card-border)] bg-white px-4 py-3 font-medium outline-none transition focus:border-[var(--accent)]"
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm font-semibold">
                  Hasta
                  <input
                    type="date"
                    value={historyFilters.to}
                    onChange={(event) =>
                      setHistoryFilters((current) => ({
                        ...current,
                        to: event.target.value,
                      }))
                    }
                    className="rounded-2xl border border-[var(--card-border)] bg-white px-4 py-3 font-medium outline-none transition focus:border-[var(--accent)]"
                  />
                </label>
                <label className="flex flex-col gap-2 text-sm font-semibold">
                  Profesor
                  <select
                    value={historyFilters.teacherId}
                    onChange={(event) =>
                      setHistoryFilters((current) => ({
                        ...current,
                        teacherId: event.target.value,
                      }))
                    }
                    className="rounded-2xl border border-[var(--card-border)] bg-white px-4 py-3 font-medium outline-none transition focus:border-[var(--accent)]"
                  >
                    <option value="all">Todos</option>
                    {teachers.map((teacher) => (
                      <option key={teacher.id} value={teacher.id}>
                        {teacher.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() =>
                      setHistoryFilters({
                        teacherId: "all",
                        from: getDefaultMonthStartValue(),
                        to: getDefaultMonthEndValue(),
                      })
                    }
                    className="w-full rounded-2xl border border-[var(--card-border)] px-4 py-3 text-sm font-semibold transition hover:bg-white"
                  >
                    Limpiar
                  </button>
                </div>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <MiniStat
                  label="Total fiado"
                  value={currency(historyTotals.charged)}
                />
                <MiniStat
                  label="Unidades"
                  value={String(historyTotals.count)}
                />
              </div>

              <div className="mt-6 overflow-hidden rounded-[1.6rem] border border-[var(--card-border)] bg-white">
                <div className="overflow-x-auto">
                  <table className="min-w-full border-separate border-spacing-0 text-sm">
                    <thead className="bg-[var(--table-head)] text-left text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
                      <tr>
                        <TableHead>Fecha</TableHead>
                        <TableHead>Profesor</TableHead>
                        <TableHead>Producto</TableHead>
                        <TableHead align="right">Cantidad</TableHead>
                        <TableHead align="right">Valor unitario</TableHead>
                        <TableHead align="right">Total</TableHead>
                      </tr>
                    </thead>
                    <tbody>
                      {historyEntries.length > 0 ? (
                        historyEntries.map((entry) => (
                          <tr key={entry.id} className="border-t border-[var(--card-border)]">
                            <TableCell>{entry.dateLabel}</TableCell>
                            <TableCell>{entry.teacherName}</TableCell>
                            <TableCell>{entry.productName}</TableCell>
                            <TableCell align="right">{entry.quantity}</TableCell>
                            <TableCell align="right">{currency(entry.unitPrice)}</TableCell>
                            <TableCell align="right">{currency(entry.total)}</TableCell>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={6} className="px-4 py-10">
                            <EmptyState
                              title="Sin movimientos para este filtro"
                              description="Ajusta las fechas o el profesor para ver todos los fiados."
                            />
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          ) : null}

          {activeView === "accesos" ? (
            <section className="panel-surface rounded-[2rem] p-5 sm:p-6">
              <div className="space-y-6">
                <section className="rounded-[1.7rem] border border-[var(--card-border)] bg-white p-5">
                  <SectionHeader
                    eyebrow="Usuarios"
                    title="Gestion de accesos"
                  />
                  <form
                    className="mt-5 grid gap-4 lg:grid-cols-[1fr_1fr_1fr_auto]"
                    onSubmit={handleSaveTeacherAccess}
                  >
                    <label className="flex flex-col gap-2 text-sm font-semibold">
                      Profesor
                      <select
                        value={effectiveAccessTeacherId}
                        onChange={(event) => {
                          const teacherId = event.target.value;
                          const teacher =
                            teachers.find((item) => item.id === teacherId) ?? null;
                          setAccessForm((current) => ({
                            ...current,
                            teacherId,
                            email: teacher?.email ?? "",
                          }));
                        }}
                        className="rounded-2xl border border-[var(--card-border)] bg-white px-4 py-3 font-medium outline-none transition focus:border-[var(--accent)]"
                        disabled={teachers.length === 0}
                      >
                        {teachers.length === 0 ? (
                          <option value="">No hay profesores disponibles</option>
                        ) : null}
                        {teachers.map((teacher) => (
                          <option key={teacher.id} value={teacher.id}>
                            {teacher.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Field
                      label="Correo del usuario"
                      value={effectiveAccessEmail}
                      onChange={(value) =>
                        setAccessForm((current) => ({ ...current, email: value }))
                      }
                      placeholder="Ej. profesor@tienda.com"
                      type="email"
                    />
                    <Field
                      label="Contrasena"
                      value={accessForm.password}
                      onChange={(value) =>
                        setAccessForm((current) => ({ ...current, password: value }))
                      }
                      placeholder="Nueva contrasena"
                      type="password"
                    />
                    <div className="flex items-end">
                      <button
                        type="submit"
                        disabled={isSavingAccess}
                        className="w-full rounded-2xl bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[var(--accent-strong)]"
                      >
                        {isSavingAccess
                          ? "Guardando..."
                          : selectedAccessTeacher?.authUserId
                            ? "Cambiar acceso"
                            : "Crear acceso"}
                      </button>
                    </div>
                  </form>
                  {accessMessage ? (
                    <p className="mt-3 text-sm text-[var(--muted)]">{accessMessage}</p>
                  ) : null}
                </section>

                <section className="rounded-[1.7rem] border border-[var(--card-border)] bg-white p-5">
                  <SectionHeader
                    eyebrow="Estado"
                    title="Accesos por profesor"
                  />
                  <div className="mt-5 overflow-hidden rounded-[1.5rem] border border-[var(--card-border)]">
                    <div className="overflow-x-auto">
                      <table className="min-w-full border-separate border-spacing-0 text-sm">
                        <thead className="bg-[var(--table-head)] text-left text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
                          <tr>
                            <TableHead>Profesor</TableHead>
                            <TableHead>Correo</TableHead>
                            <TableHead>Estado</TableHead>
                          </tr>
                        </thead>
                        <tbody>
                          {teachers.map((teacher) => (
                            <tr
                              key={teacher.id}
                              className="cursor-pointer border-t border-[var(--card-border)] transition hover:bg-[var(--background-soft)]"
                              onClick={() =>
                                setAccessForm({
                                  teacherId: teacher.id,
                                  email: teacher.email,
                                  password: "",
                                })
                              }
                            >
                              <TableCell>{teacher.name}</TableCell>
                              <TableCell>{teacher.email || "Sin correo"}</TableCell>
                              <TableCell>
                                <span
                                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                                    teacher.authUserId
                                      ? "bg-[color:rgba(47,125,74,0.12)] text-[var(--success)]"
                                      : "bg-[color:rgba(181,92,38,0.12)] text-[var(--accent-strong)]"
                                  }`}
                                >
                                  {teacher.authUserId ? "Con acceso" : "Pendiente"}
                                </span>
                              </TableCell>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>
              </div>
            </section>
          ) : null}

          {activeView === "profesores" ? (
            <section className="panel-surface rounded-[2rem] p-5 sm:p-6">
              <div className="space-y-6">
                <section className="rounded-[1.7rem] border border-[var(--card-border)] bg-white p-5">
                  <SectionHeader
                    eyebrow="Nuevo profesor"
                    title="Crear profesor"
                  />
                  <form
                    className="mt-5 grid gap-4 lg:grid-cols-[1.1fr_0.8fr_0.9fr_1fr_auto]"
                    onSubmit={handleTeacherSubmit}
                  >
                    <Field
                      label="Nombre"
                      value={teacherForm.name}
                      onChange={(value) =>
                        setTeacherForm((current) => ({ ...current, name: value }))
                      }
                      placeholder="Ej. Profe Marta"
                    />
                    <Field
                      label="Area o grado"
                      value={teacherForm.grade}
                      onChange={(value) =>
                        setTeacherForm((current) => ({ ...current, grade: value }))
                      }
                      placeholder="Ej. Primaria"
                    />
                    <Field
                      label="Telefono"
                      value={teacherForm.phone}
                      onChange={(value) =>
                        setTeacherForm((current) => ({ ...current, phone: value }))
                      }
                      placeholder="Ej. 3001234567"
                    />
                    <Field
                      label="Correo de acceso"
                      value={teacherForm.email}
                      onChange={(value) =>
                        setTeacherForm((current) => ({ ...current, email: value }))
                      }
                      placeholder="Ej. profesor@tienda.com"
                      type="email"
                    />
                    <div className="flex items-end">
                      <button
                        type="submit"
                        disabled={isSavingTeacher}
                        className="w-full rounded-2xl bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[var(--accent-strong)]"
                      >
                        {isSavingTeacher ? "Guardando..." : "Agregar"}
                      </button>
                    </div>
                  </form>
                  {teacherMessage ? (
                    <p className="mt-3 text-sm text-[var(--muted)]">{teacherMessage}</p>
                  ) : null}
                </section>

                <section className="rounded-[1.7rem] border border-[var(--card-border)] bg-white p-5">
                  <SectionHeader
                    eyebrow="Listado"
                    title="Profesores creados"
                  />
                  <div className="mt-5 overflow-hidden rounded-[1.5rem] border border-[var(--card-border)]">
                    <div className="overflow-x-auto">
                      <table className="min-w-full border-separate border-spacing-0 text-sm">
                        <thead className="bg-[var(--table-head)] text-left text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
                          <tr>
                            <TableHead>Nombre</TableHead>
                            <TableHead>Area</TableHead>
                            <TableHead>Telefono</TableHead>
                            <TableHead>Correo</TableHead>
                            <TableHead>Estado</TableHead>
                          </tr>
                        </thead>
                        <tbody>
                          {teachers.length > 0 ? (
                            teachers.map((teacher) => (
                              <tr
                                key={teacher.id}
                                className="border-t border-[var(--card-border)] transition hover:bg-[var(--background-soft)]"
                              >
                                <TableCell>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (!teacher.active) {
                                        return;
                                      }
                                      setSelectedTeacherId(teacher.id);
                                      setActiveView("fiados");
                                    }}
                                    className={`font-medium ${
                                      teacher.active ? "hover:underline" : "cursor-default"
                                    }`}
                                  >
                                    {teacher.name}
                                  </button>
                                </TableCell>
                                <TableCell>{teacher.grade}</TableCell>
                                <TableCell>{teacher.phone || "Sin telefono"}</TableCell>
                                <TableCell>{teacher.email || "Sin correo"}</TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-3">
                                    <span
                                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                                        teacher.active
                                          ? "bg-[var(--accent-soft)] text-[var(--accent-strong)]"
                                          : "bg-slate-200 text-slate-600"
                                      }`}
                                    >
                                      {teacher.active ? "Activo" : "Inactivo"}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleToggleTeacherActive(
                                          teacher.id,
                                          teacher.active,
                                        )
                                      }
                                      className="rounded-full border border-[var(--card-border)] px-3 py-1 text-xs font-semibold transition hover:bg-white"
                                    >
                                      {teacher.active ? "Inactivar" : "Activar"}
                                    </button>
                                  </div>
                                </TableCell>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={5} className="px-4 py-10">
                                <EmptyState
                                  title="No hay profesores"
                                  description="Empieza creando el primero desde el formulario."
                                />
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>
              </div>
            </section>
          ) : null}

          {activeView === "productos" ? (
            <section className="panel-surface rounded-[2rem] p-5 sm:p-6">
              <div className="space-y-6">
                <section className="rounded-[1.7rem] border border-[var(--card-border)] bg-white p-5">
                  <SectionHeader
                    eyebrow="Nuevo producto"
                    title="Crear producto"
                  />
                  <form
                    className="mt-5 grid gap-4 lg:grid-cols-[1.4fr_1fr_auto]"
                    onSubmit={handleProductSubmit}
                  >
                    <Field
                      label="Nombre"
                      value={productForm.name}
                      onChange={(value) =>
                        setProductForm((current) => ({ ...current, name: value }))
                      }
                      placeholder="Ej. Empanada"
                    />
                    <Field
                      label="Precio sugerido"
                      value={productForm.suggestedPrice}
                      onChange={(value) =>
                        setProductForm((current) => ({
                          ...current,
                          suggestedPrice: value,
                        }))
                      }
                      placeholder="Ej. 2500"
                      inputMode="numeric"
                    />
                    <div className="flex items-end">
                      <button
                        type="submit"
                        disabled={isSavingProduct}
                        className="w-full rounded-2xl bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[var(--accent-strong)]"
                      >
                        {isSavingProduct ? "Guardando..." : "Agregar"}
                      </button>
                    </div>
                  </form>
                  {productMessage ? (
                    <p className="mt-3 text-sm text-[var(--muted)]">{productMessage}</p>
                  ) : null}
                </section>

                <section className="rounded-[1.7rem] border border-[var(--card-border)] bg-white p-5">
                  <SectionHeader
                    eyebrow="Catalogo"
                    title="Productos creados"
                  />
                  <div className="mt-5 overflow-hidden rounded-[1.5rem] border border-[var(--card-border)]">
                    <div className="overflow-x-auto">
                      <table className="min-w-full border-separate border-spacing-0 text-sm">
                        <thead className="bg-[var(--table-head)] text-left text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
                          <tr>
                            <TableHead>Producto</TableHead>
                            <TableHead align="right">Precio</TableHead>
                            <TableHead>Estado</TableHead>
                          </tr>
                        </thead>
                        <tbody>
                          {products.length > 0 ? (
                            products.map((product) => (
                              <tr
                                key={product.id}
                                className="border-t border-[var(--card-border)]"
                              >
                                <TableCell>{product.name}</TableCell>
                                <TableCell align="right">
                                  {currency(product.suggestedPrice)}
                                </TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-3">
                                    <span
                                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                                        product.active
                                          ? "bg-[var(--accent-soft)] text-[var(--accent-strong)]"
                                          : "bg-slate-200 text-slate-600"
                                      }`}
                                    >
                                      {product.active ? "Activo" : "Inactivo"}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleToggleProductActive(
                                          product.id,
                                          product.active,
                                        )
                                      }
                                      className="rounded-full border border-[var(--card-border)] px-3 py-1 text-xs font-semibold transition hover:bg-white"
                                    >
                                      {product.active ? "Inactivar" : "Activar"}
                                    </button>
                                  </div>
                                </TableCell>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={3} className="px-4 py-10">
                                <EmptyState
                                  title="No hay productos"
                                  description="Empieza creando el primer producto desde el formulario."
                                />
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </main>
  );
}

function buildMovementRows(
  sales: DashboardData["sales"],
  payments: Payment[],
): MovementRow[] {
  const saleRows = sales.flatMap((sale) =>
    sale.items.map((item, index) => ({
      id: `${sale.id}-${index}`,
      date: sale.date,
      dateLabel: sale.dateLabel,
      detail: item.productName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      total: item.subtotal,
    })),
  );

  const paymentRows = payments.map((payment) => ({
    id: payment.id,
    date: payment.date,
    dateLabel: payment.dateLabel,
    detail: payment.note,
    quantity: 1,
    unitPrice: payment.amount * -1,
    total: payment.amount * -1,
  }));

  return [...saleRows, ...paymentRows]
    .map((row) => ({
      ...row,
      quantity: row.total < 0 ? 0 : row.quantity,
      unitPrice: row.total < 0 ? 0 : row.unitPrice,
    }))
    .sort((left, right) => right.date.localeCompare(left.date));
}

function buildTeacherBalances(
  teachers: Teacher[],
  sales: Sale[],
  payments: Payment[],
) {
  return teachers
    .map((teacher) => {
      const teacherSales = sales.filter((sale) => sale.teacherId === teacher.id);
      const teacherPayments = payments.filter(
        (payment) => payment.teacherId === teacher.id,
      );
      const totalSales = teacherSales.reduce((sum, sale) => sum + sale.total, 0);
      const totalPayments = teacherPayments.reduce(
        (sum, payment) => sum + payment.amount,
        0,
      );
      const lastMovement = [...teacherSales, ...teacherPayments]
        .map((movement) => ("total" in movement ? movement.date : movement.date))
        .sort((left, right) => right.localeCompare(left))[0];

      return {
        id: teacher.id,
        name: teacher.name,
        balance: totalSales - totalPayments,
        lastActivity: lastMovement ? formatRelativeLabel(lastMovement) : "Sin movimientos",
      };
    })
    .sort((left, right) => right.balance - left.balance);
}

function buildTopProducts(sales: Sale[]) {
  const totals = new Map<string, number>();

  sales.forEach((sale) => {
    sale.items.forEach((item) => {
      totals.set(item.productName, (totals.get(item.productName) ?? 0) + item.quantity);
    });
  });

  const maxUnits = Math.max(...totals.values(), 1);

  return [...totals.entries()]
    .map(([name, units]) => ({
      name,
      units,
      percentage: Math.max(10, Math.round((units / maxUnits) * 100)),
    }))
    .sort((left, right) => right.units - left.units)
    .slice(0, 5);
}

function buildFilteredSaleItems(
  teachers: Teacher[],
  sales: Sale[],
  from: string,
  to: string,
  teacherId: string,
) {
  const teacherMap = new Map(teachers.map((teacher) => [teacher.id, teacher.name]));
  const fromDate = from ? new Date(`${from}T00:00:00`) : null;
  const toDate = to ? new Date(`${to}T23:59:59`) : null;

  const matchesRange = (value: string) => {
    const date = new Date(value);

    if (fromDate && date < fromDate) {
      return false;
    }

    if (toDate && date > toDate) {
      return false;
    }

    return true;
  };

  return sales
    .filter((sale) => {
      if (teacherId !== "all" && sale.teacherId !== teacherId) {
        return false;
      }

      return matchesRange(sale.date);
    })
    .flatMap((sale) =>
      sale.items.map((item, index) => ({
        id: `${sale.id}-${index}`,
        teacherId: sale.teacherId,
        teacherName: teacherMap.get(sale.teacherId) ?? "Profesor",
        date: sale.date,
        dateLabel: sale.dateLabel,
        productName: item.productName,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        total: item.subtotal,
      })),
    )
    .sort((left, right) => right.date.localeCompare(left.date));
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

function MetricCard({
  label,
  value,
  helper,
}: {
  label: string;
  value: string;
  helper: string;
}) {
  return (
    <article className="rounded-[1.5rem] border border-[var(--card-border)] bg-white px-4 py-5">
      <p className="text-sm text-[var(--muted)]">{label}</p>
      <p className="section-title mt-2 text-3xl font-semibold">{value}</p>
      <p className="mt-1 text-xs uppercase tracking-[0.22em] text-[var(--muted)]">
        {helper}
      </p>
    </article>
  );
}

function SectionHeader({
  eyebrow,
  title,
  description,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
}) {
  return (
    <header className="space-y-2">
      {eyebrow ? (
        <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[var(--accent-strong)]">
          {eyebrow}
        </p>
      ) : null}
      <h2 className="section-title text-3xl font-semibold tracking-[-0.05em]">
        {title}
      </h2>
      {description ? (
        <p className="max-w-xl text-sm leading-6 text-[var(--muted)]">{description}</p>
      ) : null}
    </header>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[1.35rem] border border-[var(--card-border)] bg-white px-4 py-4">
      <p className="text-sm text-[var(--muted)]">{label}</p>
      <p className="section-title mt-2 text-2xl font-semibold">{value}</p>
    </div>
  );
}

function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[var(--card-border)] bg-[var(--background-soft)] px-4 py-5">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm leading-6 text-[var(--muted)]">{description}</p>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  inputMode,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  type?: React.HTMLInputTypeAttribute;
}) {
  return (
    <label className="flex flex-col gap-2 text-sm font-semibold">
      {label}
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        inputMode={inputMode}
        className="rounded-2xl border border-[var(--card-border)] bg-[var(--background-soft)] px-4 py-3 font-medium outline-none transition focus:border-[var(--accent)]"
      />
    </label>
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

function currency(value: number) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Bogota",
  }).format(new Date(value));
}

function formatRelativeLabel(value: string) {
  const date = new Date(value);
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return `Hoy ${new Intl.DateTimeFormat("es-CO", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "America/Bogota",
    }).format(date)}`;
  }

  return new Intl.DateTimeFormat("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "America/Bogota",
  }).format(date);
}

function getDefaultDateTimeValue() {
  const now = new Date();
  const year = now.getFullYear();
  const month = `${now.getMonth() + 1}`.padStart(2, "0");
  const day = `${now.getDate()}`.padStart(2, "0");
  const hours = `${now.getHours()}`.padStart(2, "0");
  const minutes = `${now.getMinutes()}`.padStart(2, "0");

  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function buildIsoDate(value: string) {
  const parsed = new Date(value);

  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

function getDefaultMonthStartValue() {
  const now = new Date();

  return `${now.getFullYear()}-${`${now.getMonth() + 1}`.padStart(2, "0")}-01`;
}

function getDefaultMonthEndValue() {
  const now = new Date();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);

  return `${lastDay.getFullYear()}-${`${lastDay.getMonth() + 1}`.padStart(2, "0")}-${`${lastDay.getDate()}`.padStart(2, "0")}`;
}

function formatPeriodLabel(period: string) {
  const [year, month] = period.split("-");
  const date = new Date(Number(year), Number(month) - 1, 1);

  return new Intl.DateTimeFormat("es-CO", {
    month: "long",
    year: "numeric",
    timeZone: "America/Bogota",
  }).format(date);
}
