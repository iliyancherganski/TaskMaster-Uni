import { NextRequest, NextResponse } from "next/server";
import { deleteStatus, updateStatus } from "@/lib/db/queries";
import { requireRoles } from "@/lib/auth/session";

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireRoles(["admin", "team_lead"]);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      return NextResponse.json({ error: "Невалидно ID на статус" }, { status: 400 });
    }
    const body = await req.json();
    const updated = await updateStatus(id, {
      name: body.name,
      description: body.description,
      color: body.color,
      position: body.position !== undefined ? Number(body.position) : undefined,
      is_done: body.is_done,
    });
    return NextResponse.json(updated);
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при редакция на статус" },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireRoles(["admin", "team_lead"]);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      return NextResponse.json({ error: "Невалидно ID на статус" }, { status: 400 });
    }
    await deleteStatus(id);
    return NextResponse.json({ deleted: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Статусът не може да бъде изтрит (вероятно има задачи с него)." },
      { status: 400 }
    );
  }
}
