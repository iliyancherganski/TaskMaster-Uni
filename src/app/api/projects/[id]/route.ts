import { NextRequest, NextResponse } from "next/server";
import { deleteProject, updateProject } from "@/lib/db/queries";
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
      return NextResponse.json({ error: "Невалидно ID на проект" }, { status: 400 });
    }
    const body = await req.json();
    const updated = await updateProject(id, {
      name: body.name,
      description: body.description,
      start_date: body.start_date,
      is_archived: body.is_archived,
    });
    return NextResponse.json(updated);
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при редакция на проект" },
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
      return NextResponse.json({ error: "Невалидно ID на проект" }, { status: 400 });
    }
    await deleteProject(id);
    return NextResponse.json({ deleted: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при изтриване на проект" },
      { status: 400 }
    );
  }
}
