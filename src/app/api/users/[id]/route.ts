import { NextRequest, NextResponse } from "next/server";
import { deleteUser, updateUser } from "@/lib/db/queries";
import { requireRoles } from "@/lib/auth/session";

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireRoles();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      return NextResponse.json({ error: "Невалидно ID на потребител" }, { status: 400 });
    }

    const isAdmin = auth.user.role_code === "admin";
    const isSelf = auth.user.id === id;
    if (!isAdmin && !isSelf) {
      return NextResponse.json(
        { error: "Нямате права да редактирате този потребителски профил." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const updated = await updateUser(
      id,
      isAdmin
        ? {
            first_name: body.first_name,
            last_name: body.last_name,
            email: body.email,
            phone: body.phone,
            password: body.password,
            role_id: body.role_id !== undefined ? Number(body.role_id) : undefined,
            avatar_url: body.avatar_url,
            is_active: body.is_active,
            skill_ids: Array.isArray(body.skill_ids) ? body.skill_ids.map(Number) : undefined,
          }
        : {
            first_name: body.first_name,
            last_name: body.last_name,
            email: body.email,
            phone: body.phone,
            avatar_url: body.avatar_url,
            skill_ids: Array.isArray(body.skill_ids) ? body.skill_ids.map(Number) : undefined,
          }
    );
    return NextResponse.json(updated);
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при редакция на потребител" },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireRoles(["admin"]);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      return NextResponse.json({ error: "Невалидно ID на потребител" }, { status: 400 });
    }
    if (auth.user.id === id) {
      return NextResponse.json(
        { error: "Не можете да изтриете собствения си акаунт, докато сте влезли с него." },
        { status: 400 }
      );
    }
    await deleteUser(id);
    return NextResponse.json({ deleted: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при изтриване на потребител" },
      { status: 400 }
    );
  }
}
