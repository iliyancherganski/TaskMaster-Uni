import { NextRequest, NextResponse } from "next/server";
import { createRole, listRoles } from "@/lib/db/queries";
import { requirePermission } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requirePermission();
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
  const auth = await requirePermission("can_manage_users");
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const created = await createRole({
      code: String(body.code || ""),
      name: String(body.name || ""),
      description: body.description ?? null,
      can_manage_users: Boolean(body.can_manage_users),
      can_manage_projects: Boolean(body.can_manage_projects),
      can_edit_tasks: Boolean(body.can_edit_tasks),
      can_view_reports: body.can_view_reports !== undefined ? Boolean(body.can_view_reports) : true,
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при създаване на роля" },
      { status: 400 }
    );
  }
}
