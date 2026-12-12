import { NextRequest, NextResponse } from "next/server";
import { createRole, listRoles } from "@/lib/db/queries";
import { requireRoles } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireRoles();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const rows = await listRoles();
    return NextResponse.json(rows);
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "DB error" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireRoles(["admin"]);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const created = await createRole({
      code: String(body.code || ""),
      name: String(body.name || ""),
      description: body.description ?? null,
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при създаване на роля" },
      { status: 400 }
    );
  }
}
