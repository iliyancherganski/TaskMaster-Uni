import { NextRequest, NextResponse } from "next/server";
import { deleteRole, updateRole } from "@/lib/db/queries";
import { requirePermission } from "@/lib/auth/session";

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requirePermission("can_manage_users");
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      return NextResponse.json({ error: "Невалидно ID на роля" }, { status: 400 });
    }
    const body = await req.json();
    const updated = await updateRole(id, {
      code: body.code,
      name: body.name,
      description: body.description,
      can_manage_users: body.can_manage_users,
      can_manage_projects: body.can_manage_projects,
      can_edit_tasks: body.can_edit_tasks,
      can_view_reports: body.can_view_reports,
    });
    return NextResponse.json(updated);
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при редакция на роля" },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requirePermission("can_manage_users");
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      return NextResponse.json({ error: "Невалидно ID на роля" }, { status: 400 });
    }
    await deleteRole(id);
    return NextResponse.json({ deleted: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при изтриване на роля" },
      { status: 400 }
    );
  }
}
