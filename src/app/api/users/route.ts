import { NextRequest, NextResponse } from "next/server";
import { createUser, listUsers } from "@/lib/db/queries";
import { UserRole } from "@/types/database.types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await listUsers();
    return NextResponse.json(rows);
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "DB error" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const created = await createUser({
      full_name: String(body.full_name || ""),
      email: String(body.email || ""),
      role: (body.role || "developer") as UserRole,
      avatar_url: body.avatar_url ?? null,
      is_active: body.is_active !== undefined ? Boolean(body.is_active) : true,
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при създаване на потребител" },
      { status: 400 }
    );
  }
}
