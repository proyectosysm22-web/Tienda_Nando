import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import type { DashboardData, Payment, Product, Sale, Teacher, TeacherBalance } from "@/lib/types";

type TeacherRow = {
  id: string;
  name: string;
  grade: string | null;
  phone: string | null;
  email: string | null;
  auth_user_id: string | null;
  active: boolean;
};

type ProductRow = {
  id: string;
  name: string;
  category: string | null;
  suggested_price: number | string;
  active: boolean;
};

type SaleRow = {
  id: string;
  teacher_id: string;
  sale_date: string;
  notes: string | null;
  total: number | string;
};

type SaleItemRow = {
  sale_id: string;
  product_id: string | null;
  product_name: string;
  quantity: number | string;
  unit_price: number | string;
  subtotal: number | string;
};

type PaymentRow = {
  id: string;
  teacher_id: string;
  payment_date: string;
  amount: number | string;
  note: string | null;
};

type BalanceRow = {
  id: string;
  name: string;
  balance: number | string | null;
  total_sales: number | string | null;
  total_payments: number | string | null;
};

export async function getAdminDashboardData(): Promise<DashboardData> {
  const supabase = getSupabaseAdminClient();

  const [
    teachersResponse,
    productsResponse,
    salesResponse,
    saleItemsResponse,
    paymentsResponse,
    balancesResponse,
  ] = await Promise.all([
    supabase
      .from("teachers")
      .select("id, name, grade, phone, email, auth_user_id, active")
      .order("name", { ascending: true }),
    supabase
      .from("products")
      .select("id, name, category, suggested_price, active")
      .order("name", { ascending: true }),
    supabase
      .from("sales")
      .select("id, teacher_id, sale_date, notes, total")
      .order("sale_date", { ascending: false }),
    supabase
      .from("sale_items")
      .select("sale_id, product_id, product_name, quantity, unit_price, subtotal"),
    supabase
      .from("payments")
      .select("id, teacher_id, payment_date, amount, note")
      .order("payment_date", { ascending: false }),
    supabase
      .from("teacher_balances")
      .select("id, name, balance, total_sales, total_payments")
      .order("balance", { ascending: false }),
  ]);

  const responses = [
    teachersResponse,
    productsResponse,
    salesResponse,
    saleItemsResponse,
    paymentsResponse,
    balancesResponse,
  ];

  const failingResponse = responses.find((response) => response.error);

  if (failingResponse?.error) {
    throw failingResponse.error;
  }

  return buildDashboardData({
    teachersRows: teachersResponse.data ?? [],
    productRows: productsResponse.data ?? [],
    saleRows: salesResponse.data ?? [],
    saleItemRows: saleItemsResponse.data ?? [],
    paymentRows: paymentsResponse.data ?? [],
    balanceRows: balancesResponse.data ?? [],
  });
}

export async function getTeacherDashboardData(userId: string): Promise<DashboardData | null> {
  const supabase = getSupabaseAdminClient();

  const teacherResponse = await supabase
    .from("teachers")
    .select("id, name, grade, phone, email, auth_user_id, active")
    .eq("auth_user_id", userId)
    .maybeSingle();

  if (teacherResponse.error) {
    throw teacherResponse.error;
  }

  if (!teacherResponse.data) {
    return null;
  }

  const teacherId = teacherResponse.data.id;
  const [productsResponse, salesResponse, paymentsResponse, balancesResponse] =
    await Promise.all([
      supabase
        .from("products")
        .select("id, name, category, suggested_price, active")
        .eq("active", true)
        .order("name", { ascending: true }),
      supabase
        .from("sales")
        .select("id, teacher_id, sale_date, notes, total")
        .eq("teacher_id", teacherId)
        .order("sale_date", { ascending: false }),
      supabase
        .from("payments")
        .select("id, teacher_id, payment_date, amount, note")
        .eq("teacher_id", teacherId)
        .order("payment_date", { ascending: false }),
      supabase
        .from("teacher_balances")
        .select("id, name, balance, total_sales, total_payments")
        .eq("id", teacherId),
    ]);

  const saleIds = ((salesResponse.data ?? []) as SaleRow[]).map((sale) => sale.id);
  const saleItemsResponse = await
    supabase
      .from("sale_items")
      .select("sale_id, product_id, product_name, quantity, unit_price, subtotal")
      .in(
        "sale_id",
        saleIds.length > 0 ? saleIds : ["00000000-0000-0000-0000-000000000000"],
      );

  const responses = [
    productsResponse,
    salesResponse,
    saleItemsResponse,
    paymentsResponse,
    balancesResponse,
  ];

  const failingResponse = responses.find((response) => response.error);

  if (failingResponse?.error) {
    throw failingResponse.error;
  }

  return buildDashboardData({
    teachersRows: [teacherResponse.data],
    productRows: productsResponse.data ?? [],
    saleRows: salesResponse.data ?? [],
    saleItemRows: saleItemsResponse.data ?? [],
    paymentRows: paymentsResponse.data ?? [],
    balanceRows: balancesResponse.data ?? [],
  });
}

function buildDashboardData({
  teachersRows,
  productRows,
  saleRows,
  saleItemRows,
  paymentRows,
  balanceRows,
}: {
  teachersRows: TeacherRow[];
  productRows: ProductRow[];
  saleRows: SaleRow[];
  saleItemRows: SaleItemRow[];
  paymentRows: PaymentRow[];
  balanceRows: BalanceRow[];
}): DashboardData {
  const teachers = mapTeachers(teachersRows);
  const products = mapProducts(productRows);
  const sales = mapSales(saleRows, saleItemRows);
  const payments = mapPayments(paymentRows);
  const outstandingByTeacher = mapBalances(balanceRows, sales, payments);
  const totalOutstanding = outstandingByTeacher.reduce(
    (total, teacher) => total + teacher.balance,
    0,
  );
  const topProducts = buildTopProducts(sales);

  return {
    teachers,
    products,
    sales,
    payments,
    outstandingByTeacher,
    totalOutstanding,
    topProducts,
  };
}

function mapTeachers(rows: TeacherRow[]): Teacher[] {
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    grade: row.grade ?? "Sin grado",
    phone: row.phone ?? "",
    email: row.email ?? "",
    authUserId: row.auth_user_id ?? "",
    active: row.active,
  }));
}

function mapProducts(rows: ProductRow[]): Product[] {
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    category: row.category ?? "General",
    suggestedPrice: Number(row.suggested_price ?? 0),
    active: row.active,
  }));
}

function mapSales(rows: SaleRow[], itemRows: SaleItemRow[]): Sale[] {
  return rows.map((row) => {
    const items = itemRows
      .filter((item) => item.sale_id === row.id)
      .map((item) => ({
        productId: item.product_id ?? `custom-${item.product_name}`,
        productName: item.product_name,
        quantity: Number(item.quantity ?? 0),
        unitPrice: Number(item.unit_price ?? 0),
        subtotal: Number(item.subtotal ?? 0),
      }));

    return {
      id: row.id,
      teacherId: row.teacher_id,
      date: row.sale_date,
      dateLabel: formatDateTime(row.sale_date),
      reference: row.notes?.trim() || "Compra registrada",
      total: Number(row.total ?? 0),
      items,
    };
  });
}

function mapPayments(rows: PaymentRow[]): Payment[] {
  return rows.map((row) => ({
    id: row.id,
    teacherId: row.teacher_id,
    amount: Number(row.amount ?? 0),
    date: row.payment_date,
    dateLabel: formatDateTime(row.payment_date),
    note: row.note?.trim() || "Abono registrado",
  }));
}

function mapBalances(
  rows: BalanceRow[],
  sales: Sale[],
  payments: Payment[],
): TeacherBalance[] {
  return rows.map((row) => {
    const teacherSales = sales
      .filter((sale) => sale.teacherId === row.id)
      .map((sale) => sale.date);
    const teacherPayments = payments
      .filter((payment) => payment.teacherId === row.id)
      .map((payment) => payment.date);
    const movementDates = [...teacherSales, ...teacherPayments].sort().reverse();

    return {
      id: row.id,
      name: row.name,
      balance: Number(row.balance ?? 0),
      lastActivity: movementDates[0]
        ? formatRelativeLabel(movementDates[0])
        : "Sin movimientos",
    };
  });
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
    .sort((a, b) => b.units - a.units)
    .slice(0, 5);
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
