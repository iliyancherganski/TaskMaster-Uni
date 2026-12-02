import { NextRequest, NextResponse } from "next/server";
import { deleteResource, updateResourceDescription } from "@/lib/db/queries";

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      return NextResponse.json({ error: "Невалидно ID на ресурс" }, { status: 400 });
    }
    const body = await req.json();
    await updateResourceDescription(id, body.description ?? null);
    return NextResponse.json({ updated: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при редакция на ресурс" },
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
      return NextResponse.json({ error: "Невалидно ID на ресурс" }, { status: 400 });
    }
    await deleteResource(id);
    return NextResponse.json({ deleted: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при изтриване на ресурс" },
      { status: 400 }
    );
  }
}
