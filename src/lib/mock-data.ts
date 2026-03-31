import type {
  Payment,
  Product,
  Sale,
  Teacher,
  TeacherBalance,
} from "@/lib/types";

export const teachers: Teacher[] = [
  {
    id: "teacher-1",
    name: "Profe Sandra",
    grade: "Primaria",
    phone: "3001234567",
    email: "sandra@tienda.com",
    authUserId: "",
    active: true,
  },
  {
    id: "teacher-2",
    name: "Profe Luis",
    grade: "Matematicas",
    phone: "3009876543",
    email: "luis@tienda.com",
    authUserId: "",
    active: true,
  },
  {
    id: "teacher-3",
    name: "Profe Camila",
    grade: "Sociales",
    phone: "3014567890",
    email: "camila@tienda.com",
    authUserId: "",
    active: true,
  },
];

export const products: Product[] = [
  {
    id: "product-1",
    name: "Empanada",
    category: "Snacks",
    suggestedPrice: 2500,
    active: true,
  },
  {
    id: "product-2",
    name: "Jugo Hit",
    category: "Bebidas",
    suggestedPrice: 3000,
    active: true,
  },
  {
    id: "product-3",
    name: "Galletas Festival",
    category: "Dulces",
    suggestedPrice: 1800,
    active: true,
  },
  {
    id: "product-4",
    name: "Cafe tinto",
    category: "Bebidas calientes",
    suggestedPrice: 1500,
    active: true,
  },
];

export const sales: Sale[] = [
  {
    id: "sale-1",
    teacherId: "teacher-1",
    date: "2026-03-30T08:10:00-05:00",
    dateLabel: "30 Mar 2026, 8:10 AM",
    reference: "Compra de descanso",
    total: 8000,
    items: [
      {
        productId: "product-1",
        productName: "Empanada",
        quantity: 2,
        unitPrice: 2500,
        subtotal: 5000,
      },
      {
        productId: "product-2",
        productName: "Jugo Hit",
        quantity: 1,
        unitPrice: 3000,
        subtotal: 3000,
      },
    ],
  },
  {
    id: "sale-2",
    teacherId: "teacher-1",
    date: "2026-03-29T10:45:00-05:00",
    dateLabel: "29 Mar 2026, 10:45 AM",
    reference: "Pedido de media manana",
    total: 3300,
    items: [
      {
        productId: "product-3",
        productName: "Galletas Festival",
        quantity: 1,
        unitPrice: 1800,
        subtotal: 1800,
      },
      {
        productId: "product-4",
        productName: "Cafe tinto",
        quantity: 1,
        unitPrice: 1500,
        subtotal: 1500,
      },
    ],
  },
  {
    id: "sale-3",
    teacherId: "teacher-2",
    date: "2026-03-30T09:20:00-05:00",
    dateLabel: "30 Mar 2026, 9:20 AM",
    reference: "Pedido rapido",
    total: 5500,
    items: [
      {
        productId: "product-1",
        productName: "Empanada",
        quantity: 1,
        unitPrice: 2500,
        subtotal: 2500,
      },
      {
        productId: "product-2",
        productName: "Jugo Hit",
        quantity: 1,
        unitPrice: 3000,
        subtotal: 3000,
      },
    ],
  },
  {
    id: "sale-4",
    teacherId: "teacher-3",
    date: "2026-03-28T07:50:00-05:00",
    dateLabel: "28 Mar 2026, 7:50 AM",
    reference: "Desayuno",
    total: 4000,
    items: [
      {
        productId: "product-4",
        productName: "Cafe tinto",
        quantity: 2,
        unitPrice: 1500,
        subtotal: 3000,
      },
      {
        productId: "product-3",
        productName: "Galletas Festival",
        quantity: 1,
        unitPrice: 1000,
        subtotal: 1000,
      },
    ],
  },
];

export const payments: Payment[] = [
  {
    id: "payment-1",
    teacherId: "teacher-1",
    amount: 3000,
    date: "2026-03-29T12:00:00-05:00",
    dateLabel: "29 Mar 2026, 12:00 PM",
    note: "Abono en efectivo",
  },
  {
    id: "payment-2",
    teacherId: "teacher-2",
    amount: 2000,
    date: "2026-03-30T11:10:00-05:00",
    dateLabel: "30 Mar 2026, 11:10 AM",
    note: "Pago parcial",
  },
];

export const outstandingByTeacher: TeacherBalance[] = [
  {
    id: "teacher-1",
    name: "Profe Sandra",
    balance: 8300,
    lastActivity: "Hoy 8:10 AM",
  },
  {
    id: "teacher-2",
    name: "Profe Luis",
    balance: 3500,
    lastActivity: "Hoy 11:10 AM",
  },
  {
    id: "teacher-3",
    name: "Profe Camila",
    balance: 4000,
    lastActivity: "28 Mar 2026",
  },
];

export const totalOutstanding = outstandingByTeacher.reduce(
  (total, teacher) => total + teacher.balance,
  0,
);

export const topProducts = [
  { name: "Empanada", units: 14, percentage: 88 },
  { name: "Jugo Hit", units: 10, percentage: 65 },
  { name: "Cafe tinto", units: 7, percentage: 46 },
  { name: "Galletas Festival", units: 5, percentage: 32 },
];
