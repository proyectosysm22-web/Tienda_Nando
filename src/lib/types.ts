export type Teacher = {
  id: string;
  name: string;
  grade: string;
  phone: string;
  email: string;
  authUserId: string;
  active: boolean;
};

export type Product = {
  id: string;
  name: string;
  category: string;
  suggestedPrice: number;
  active: boolean;
};

export type SaleItem = {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
};

export type Sale = {
  id: string;
  teacherId: string;
  date: string;
  dateLabel: string;
  reference: string;
  total: number;
  items: SaleItem[];
};

export type Payment = {
  id: string;
  teacherId: string;
  amount: number;
  date: string;
  dateLabel: string;
  note: string;
};

export type TeacherBalance = {
  id: string;
  name: string;
  balance: number;
  lastActivity: string;
};

export type DashboardData = {
  teachers: Teacher[];
  products: Product[];
  sales: Sale[];
  payments: Payment[];
  outstandingByTeacher: TeacherBalance[];
  totalOutstanding: number;
  topProducts: {
    name: string;
    units: number;
    percentage: number;
  }[];
};

export type UserRole = "admin" | "teacher";

export type DashboardResponse = {
  role: UserRole;
  data: DashboardData;
};
