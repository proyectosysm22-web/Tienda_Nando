import { NextRequest, NextResponse } from "next/server";
import {
  getSupabaseAdminClient,
  getSupabaseServerAuthClient,
  hasSupabaseAdminEnv,
} from "@/lib/supabase-admin";
import {
  getAdminDashboardData,
  getTeacherDashboardData,
} from "@/lib/dashboard-data";
import type { DashboardResponse, UserRole } from "@/lib/types";

type ProfileRow = {
  role: UserRole;
};

export async function GET(request: NextRequest) {
  try {
    if (!hasSupabaseAdminEnv()) {
      return NextResponse.json(
        {
          error: "Faltan variables de entorno para consultar el dashboard.",
          detail:
            "Debes definir NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY.",
        },
        { status: 500 },
      );
    }

    const authHeader = request.headers.get("authorization");
    const token = authHeader?.replace("Bearer ", "").trim();

    if (!token) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    const authClient = getSupabaseServerAuthClient();
    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    const adminClient = getSupabaseAdminClient();
    const profileResponse = await adminClient
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileResponse.error) {
      return NextResponse.json(
        {
          error: "No se pudo consultar el perfil del usuario.",
          detail: profileResponse.error.message,
        },
        { status: 500 },
      );
    }

    const profile = profileResponse.data as ProfileRow | null;

    if (!profile) {
      return NextResponse.json(
        {
          error: "Tu usuario no tiene un rol asignado en profiles.",
          detail:
            "Crea un registro en public.profiles con role = 'admin' o role = 'teacher'.",
        },
        { status: 403 },
      );
    }

    if (profile.role === "admin") {
      const payload: DashboardResponse = {
        role: "admin",
        data: await getAdminDashboardData(),
      };

      return NextResponse.json(payload);
    }

    const teacherData = await getTeacherDashboardData(user.id);

    if (!teacherData) {
      return NextResponse.json(
        {
          error: "No existe un profesor asociado a este usuario.",
          detail:
            "Verifica que teachers.auth_user_id coincida con el id del usuario autenticado.",
        },
        { status: 403 },
      );
    }

    const payload: DashboardResponse = {
      role: "teacher",
      data: teacherData,
    };

    return NextResponse.json(payload);
  } catch (error) {
    return NextResponse.json(
      {
        error: "Error interno al cargar el dashboard.",
        detail: error instanceof Error ? error.message : null,
      },
      { status: 500 },
    );
  }
}
