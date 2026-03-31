import { NextRequest, NextResponse } from "next/server";
import {
  getSupabaseAdminClient,
  getSupabaseServerAuthClient,
  hasSupabaseAdminEnv,
} from "@/lib/supabase-admin";
import type { UserRole } from "@/lib/types";

type Body = {
  teacherId?: string;
  email?: string;
  password?: string;
};

type ProfileRow = {
  role: UserRole;
};

export async function POST(request: NextRequest) {
  try {
    if (!hasSupabaseAdminEnv()) {
      return NextResponse.json(
        {
          error: "Faltan variables de entorno para administrar usuarios en Supabase.",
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
      return NextResponse.json(
        { error: "No autorizado." },
        { status: 401 },
      );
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
          error: "No se pudo validar el rol del usuario.",
          detail: profileResponse.error.message,
        },
        { status: 500 },
      );
    }

    const profile = profileResponse.data as ProfileRow | null;

    if (!profile || profile.role !== "admin") {
      return NextResponse.json(
        {
          error: "No autorizado.",
          detail: "Solo un usuario con role = 'admin' en profiles puede gestionar accesos.",
        },
        { status: 403 },
      );
    }

    const body = (await request.json()) as Body;
    const teacherId = body.teacherId?.trim();
    const email = body.email?.trim().toLowerCase();
    const password = body.password?.trim();

    if (!teacherId || !email || !password) {
      return NextResponse.json(
        { error: "Faltan teacherId, email o password." },
        { status: 400 },
      );
    }

    const teacherResponse = await adminClient
      .from("teachers")
      .select("id, name, email, auth_user_id")
      .eq("id", teacherId)
      .maybeSingle();

    if (teacherResponse.error || !teacherResponse.data) {
      const availableTeachers = await adminClient
        .from("teachers")
        .select("id, name")
        .order("name", { ascending: true });

      console.error("Teacher access lookup failed.", {
        teacherId,
        teacherError: teacherResponse.error?.message ?? null,
        availableTeacherIds: (availableTeachers.data ?? []).map((teacher) => teacher.id),
      });

      return NextResponse.json(
        {
          error: "Profesor no encontrado.",
          teacherId,
          detail: teacherResponse.error?.message ?? null,
        },
        { status: 404 },
      );
    }

    const teacher = teacherResponse.data;

    const existingUserResponse = await adminClient.auth.admin.listUsers();
    const existingUser =
      existingUserResponse.data?.users.find(
        (currentUser) => currentUser.email?.toLowerCase() === email,
      ) ?? null;

    if (existingUserResponse.error) {
      return NextResponse.json(
        {
          error: "No se pudo consultar usuarios existentes en Supabase Auth.",
          detail: existingUserResponse.error.message,
        },
        { status: 500 },
      );
    }

    if (teacher.auth_user_id && existingUser && existingUser.id !== teacher.auth_user_id) {
      return NextResponse.json(
        {
          error: "Ese correo ya pertenece a otro usuario de Supabase.",
          detail:
            "Usa otro correo o reasigna manualmente el usuario antes de actualizar este acceso.",
        },
        { status: 409 },
      );
    }

    if (!teacher.auth_user_id && existingUser) {
      const existingProfileResponse = await adminClient
        .from("profiles")
        .select("role")
        .eq("id", existingUser.id)
        .maybeSingle();

      if (existingProfileResponse.error) {
        return NextResponse.json(
          { error: existingProfileResponse.error.message },
          { status: 500 },
        );
      }

      if ((existingProfileResponse.data as ProfileRow | null)?.role === "admin") {
        return NextResponse.json(
          {
            error: "Ese usuario ya tiene rol admin y no puede asociarse como profesor.",
          },
          { status: 409 },
        );
      }

      const { error: teacherLinkError } = await adminClient
        .from("teachers")
        .update({
          email,
          auth_user_id: existingUser.id,
        })
        .eq("id", teacher.id);

      if (teacherLinkError) {
        return NextResponse.json(
          { error: teacherLinkError.message },
          { status: 400 },
        );
      }

      const { error: existingUserUpdateError } = await adminClient.auth.admin.updateUserById(
        existingUser.id,
        {
          email,
          password,
          email_confirm: true,
        },
      );

      if (existingUserUpdateError) {
        return NextResponse.json(
          { error: existingUserUpdateError.message },
          { status: 400 },
        );
      }

      const { error: profileUpsertError } = await adminClient
        .from("profiles")
        .upsert({
          id: existingUser.id,
          role: "teacher",
          display_name: teacher.name,
        });

      if (profileUpsertError) {
        return NextResponse.json(
          { error: profileUpsertError.message },
          { status: 400 },
        );
      }

      return NextResponse.json({
        ok: true,
        mode: "updated",
        userId: existingUser.id,
        teacherEmail: email,
      });
    }

    if (teacher.auth_user_id) {
      const { error: updateError } = await adminClient.auth.admin.updateUserById(
        teacher.auth_user_id,
        {
          email,
          password,
          email_confirm: true,
        },
      );

      if (updateError) {
        return NextResponse.json(
          { error: updateError.message },
          { status: 400 },
        );
      }

      const { error: teacherUpdateError } = await adminClient
        .from("teachers")
        .update({ email })
        .eq("id", teacher.id);

      if (teacherUpdateError) {
        return NextResponse.json(
          { error: teacherUpdateError.message },
          { status: 400 },
        );
      }

      const { error: profileUpsertError } = await adminClient
        .from("profiles")
        .upsert({
          id: teacher.auth_user_id,
          role: "teacher",
          display_name: teacher.name,
        });

      if (profileUpsertError) {
        return NextResponse.json(
          { error: profileUpsertError.message },
          { status: 400 },
        );
      }

      return NextResponse.json({
        ok: true,
        mode: "updated",
        userId: teacher.auth_user_id,
        teacherEmail: email,
      });
    }

    const { data: createdUser, error: createError } =
      await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });

    if (createError || !createdUser.user) {
      return NextResponse.json(
        { error: createError?.message ?? "No se pudo crear el usuario." },
        { status: 400 },
      );
    }

    const { error: teacherUpdateError } = await adminClient
      .from("teachers")
      .update({
        email,
        auth_user_id: createdUser.user.id,
      })
      .eq("id", teacher.id);

    if (teacherUpdateError) {
      return NextResponse.json(
        { error: teacherUpdateError.message },
        { status: 400 },
      );
    }

    const { error: profileUpsertError } = await adminClient
      .from("profiles")
      .upsert({
        id: createdUser.user.id,
        role: "teacher",
        display_name: teacher.name,
      });

    if (profileUpsertError) {
      return NextResponse.json(
        { error: profileUpsertError.message },
        { status: 400 },
      );
    }

    return NextResponse.json({
      ok: true,
      mode: "created",
      userId: createdUser.user.id,
      teacherEmail: email,
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : null;

    return NextResponse.json(
      { error: "Error interno al gestionar el acceso.", detail },
      { status: 500 },
    );
  }
}
