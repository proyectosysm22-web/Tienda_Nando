# Tienda Nando

App web para controlar fiados de profesores desde celular, con catalogo de productos, registro de compras, abonos y resumen de cartera.

## Stack

- Next.js 16
- TypeScript
- Tailwind CSS 4
- Supabase
- Vercel

## Primeros pasos

1. Instala dependencias:

```bash
npm install
```

2. Crea tu archivo de entorno:

```bash
copy .env.example .env.local
```

3. Completa:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

4. Ejecuta el proyecto:

```bash
npm run dev
```

## Base de datos

El esquema inicial esta en `supabase/schema.sql`.

Incluye tablas para:

- `teachers`
- `products`
- `sales`
- `sale_items`
- `payments`
- vista `teacher_balances`

## Estado actual

La interfaz ya incluye un panel funcional con:

- dashboard de cartera
- listado de profesores
- listado de productos
- detalle de un profesor
- ejemplo de compras y abonos
- gestion de accesos para profesores
- vista individual por profesor autenticado

La app ya consulta y escribe en Supabase. El archivo `src/lib/mock-data.ts` queda solo como referencia local.

## Despliegue en Vercel

1. Sube el proyecto a GitHub.
2. Importa el repositorio en Vercel.
3. Agrega las variables de entorno del archivo `.env.local`.
4. Publica.

## Notas de acceso

- La autorizacion admin/profesor se resuelve con la tabla `public.profiles`.
- Cada profesor autenticado ve su propia cartera por `auth_user_id`.
- Para que un usuario sea admin, debe existir en `public.profiles` con `role = 'admin'`.
