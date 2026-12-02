import { NextRequest, NextResponse } from "next/server";
import { createProject, listProjects } from "@/lib/db/queries";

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
  try {
    const body = await req.json();
    const created = await createProject({
      name: String(body.name || ""),
      description: body.description ?? null,
      budget: body.budget !== undefined ? Number(body.budget) : 0,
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
