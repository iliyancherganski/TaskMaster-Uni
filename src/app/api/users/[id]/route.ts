import { NextRequest, NextResponse } from "next/server";
import { deleteUser, updateUser } from "@/lib/db/queries";

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      return NextResponse.json({ error: "Невалидно ID на потребител" }, { status: 400 });
    }
    const body = await req.json();
    const updated = await updateUser(id, {
      full_name: body.full_name,
      email: body.email,
      role: body.role,
      avatar_url: body.avatar_url,
      is_active: body.is_active,
    });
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
  try {
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      return NextResponse.json({ error: "Невалидно ID на потребител" }, { status: 400 });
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
