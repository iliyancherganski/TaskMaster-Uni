import { NextRequest, NextResponse } from "next/server";
import { deleteProject, updateProject } from "@/lib/db/queries";

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      return NextResponse.json({ error: "Невалидно ID на проект" }, { status: 400 });
    }
    const body = await req.json();
    const updated = await updateProject(id, {
      name: body.name,
      description: body.description,
      budget: body.budget !== undefined ? Number(body.budget) : undefined,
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
