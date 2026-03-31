create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'teacher')),
  display_name text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.teachers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  grade text,
  phone text,
  email text,
  auth_user_id uuid,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.teachers add column if not exists email text;
alter table public.teachers add column if not exists auth_user_id uuid;

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text,
  suggested_price numeric(12, 2) not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete restrict,
  sale_date timestamptz not null default timezone('utc', now()),
  notes text,
  total numeric(12, 2) not null default 0,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  quantity numeric(12, 2) not null default 1,
  unit_price numeric(12, 2) not null default 0,
  subtotal numeric(12, 2) not null default 0
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete restrict,
  payment_date timestamptz not null default timezone('utc', now()),
  amount numeric(12, 2) not null check (amount > 0),
  note text,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.month_closures (
  id uuid primary key default gen_random_uuid(),
  closed_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.closure_accounts (
  id uuid primary key default gen_random_uuid(),
  closure_id uuid not null references public.month_closures(id) on delete cascade,
  teacher_id uuid not null references public.teachers(id) on delete restrict,
  teacher_name_snapshot text not null,
  total_due numeric(12, 2) not null default 0,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.closure_account_payments (
  id uuid primary key default gen_random_uuid(),
  closure_account_id uuid not null references public.closure_accounts(id) on delete cascade,
  teacher_name_snapshot text not null,
  payment_date timestamptz not null default timezone('utc', now()),
  amount numeric(12, 2) not null check (amount > 0),
  note text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_sales_teacher_id on public.sales(teacher_id, sale_date desc);
create index if not exists idx_payments_teacher_id on public.payments(teacher_id, payment_date desc);
create index if not exists idx_products_active on public.products(active);
create index if not exists idx_teachers_active on public.teachers(active);
create index if not exists idx_closure_accounts_teacher_id on public.closure_accounts(teacher_id, created_at desc);
create index if not exists idx_closure_account_payments_account_id on public.closure_account_payments(closure_account_id, payment_date desc);
create index if not exists idx_profiles_role on public.profiles(role);
create unique index if not exists uq_teachers_email on public.teachers (lower(email)) where email is not null;
create unique index if not exists uq_teachers_auth_user_id on public.teachers (auth_user_id) where auth_user_id is not null;

alter table public.products
  add constraint products_name_not_blank
  check (char_length(trim(name)) > 0);

alter table public.teachers
  add constraint teachers_name_not_blank
  check (char_length(trim(name)) > 0);

alter table public.sales
  add constraint sales_total_non_negative
  check (total >= 0);

alter table public.sale_items
  add constraint sale_items_quantity_positive
  check (quantity > 0);

alter table public.sale_items
  add constraint sale_items_unit_price_non_negative
  check (unit_price >= 0);

alter table public.sale_items
  add constraint sale_items_subtotal_non_negative
  check (subtotal >= 0);

alter table public.closure_accounts
  add constraint closure_accounts_total_due_non_negative
  check (total_due >= 0);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists set_teachers_updated_at on public.teachers;
create trigger set_teachers_updated_at
before update on public.teachers
for each row
execute procedure public.set_updated_at();

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
before update on public.profiles
for each row
execute procedure public.set_updated_at();

drop trigger if exists set_products_updated_at on public.products;
create trigger set_products_updated_at
before update on public.products
for each row
execute procedure public.set_updated_at();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

alter table public.profiles enable row level security;
alter table public.teachers enable row level security;
alter table public.products enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.payments enable row level security;
alter table public.month_closures enable row level security;
alter table public.closure_accounts enable row level security;
alter table public.closure_account_payments enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
on public.profiles
for select
to authenticated
using (id = auth.uid());

drop policy if exists profiles_admin_manage on public.profiles;
create policy profiles_admin_manage
on public.profiles
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists teachers_admin_manage on public.teachers;
create policy teachers_admin_manage
on public.teachers
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists teachers_teacher_select_own on public.teachers;
create policy teachers_teacher_select_own
on public.teachers
for select
to authenticated
using (auth_user_id = auth.uid());

drop policy if exists products_admin_manage on public.products;
create policy products_admin_manage
on public.products
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists products_authenticated_select on public.products;
create policy products_authenticated_select
on public.products
for select
to authenticated
using (active = true or public.is_admin());

drop policy if exists sales_admin_manage on public.sales;
create policy sales_admin_manage
on public.sales
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists sales_teacher_select_own on public.sales;
create policy sales_teacher_select_own
on public.sales
for select
to authenticated
using (
  exists (
    select 1
    from public.teachers
    where teachers.id = sales.teacher_id
      and teachers.auth_user_id = auth.uid()
  )
);

drop policy if exists sale_items_admin_manage on public.sale_items;
create policy sale_items_admin_manage
on public.sale_items
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists sale_items_teacher_select_own on public.sale_items;
create policy sale_items_teacher_select_own
on public.sale_items
for select
to authenticated
using (
  exists (
    select 1
    from public.sales
    join public.teachers on teachers.id = sales.teacher_id
    where sales.id = sale_items.sale_id
      and teachers.auth_user_id = auth.uid()
  )
);

drop policy if exists payments_admin_manage on public.payments;
create policy payments_admin_manage
on public.payments
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists payments_teacher_select_own on public.payments;
create policy payments_teacher_select_own
on public.payments
for select
to authenticated
using (
  exists (
    select 1
    from public.teachers
    where teachers.id = payments.teacher_id
      and teachers.auth_user_id = auth.uid()
  )
);

drop policy if exists month_closures_admin_manage on public.month_closures;
create policy month_closures_admin_manage
on public.month_closures
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists closure_accounts_admin_manage on public.closure_accounts;
create policy closure_accounts_admin_manage
on public.closure_accounts
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists closure_accounts_teacher_select_own on public.closure_accounts;
create policy closure_accounts_teacher_select_own
on public.closure_accounts
for select
to authenticated
using (
  exists (
    select 1
    from public.teachers
    where teachers.id = closure_accounts.teacher_id
      and teachers.auth_user_id = auth.uid()
  )
);

drop policy if exists closure_account_payments_admin_manage on public.closure_account_payments;
create policy closure_account_payments_admin_manage
on public.closure_account_payments
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists closure_account_payments_teacher_select_own on public.closure_account_payments;
create policy closure_account_payments_teacher_select_own
on public.closure_account_payments
for select
to authenticated
using (
  exists (
    select 1
    from public.closure_accounts
    join public.teachers on teachers.id = closure_accounts.teacher_id
    where closure_accounts.id = closure_account_payments.closure_account_id
      and teachers.auth_user_id = auth.uid()
  )
);

create or replace view public.teacher_balances as
select
  t.id,
  t.name,
  coalesce(sales_totals.total_sales, 0) as total_sales,
  coalesce(payment_totals.total_payments, 0) as total_payments,
  coalesce(sales_totals.total_sales, 0) - coalesce(payment_totals.total_payments, 0) as balance
from public.teachers t
left join (
  select teacher_id, sum(total) as total_sales
  from public.sales
  group by teacher_id
) sales_totals on sales_totals.teacher_id = t.id
left join (
  select teacher_id, sum(amount) as total_payments
  from public.payments
  group by teacher_id
) payment_totals on payment_totals.teacher_id = t.id;
