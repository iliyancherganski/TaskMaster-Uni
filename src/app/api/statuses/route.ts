import { NextRequest, NextResponse } from "next/server";
import { createStatus, listStatuses } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await listStatuses();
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
    const created = await createStatus({
      name: String(body.name || ""),
      description: body.description ?? null,
      color: String(body.color || "#3b82f6"),
      position: body.position !== undefined ? Number(body.position) : undefined,
      is_done: Boolean(body.is_done),
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при създаване на статус" },
      { status: 400 }
    );
  }
}
