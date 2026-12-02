import { NextRequest, NextResponse } from "next/server";
import { deleteTag, updateTag } from "@/lib/db/queries";

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      return NextResponse.json({ error: "Невалидно ID на таг" }, { status: 400 });
    }
    const body = await req.json();
    const updated = await updateTag(id, {
      name: body.name,
      color: body.color,
      description: body.description,
    });
    return NextResponse.json(updated);
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при редакция на таг" },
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
      return NextResponse.json({ error: "Невалидно ID на таг" }, { status: 400 });
    }
    await deleteTag(id);
    return NextResponse.json({ deleted: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при изтриване на таг" },
      { status: 400 }
    );
  }
}
