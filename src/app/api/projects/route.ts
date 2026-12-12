import { NextRequest, NextResponse } from "next/server";
import { createProject, listProjects } from "@/lib/db/queries";
import { requireRoles } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await listProjects();
    return NextResponse.json(rows);
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "DB error" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireRoles(["admin", "team_lead"]);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const created = await createProject({
      name: String(body.name || ""),
      description: body.description ?? null,
      start_date: body.start_date ?? null,
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при създаване на проект" },
      { status: 400 }
    );
  }
}
