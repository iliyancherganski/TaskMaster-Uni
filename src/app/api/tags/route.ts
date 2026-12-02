import { NextRequest, NextResponse } from "next/server";
import { createTag, listTags } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await listTags();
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
    const created = await createTag({
      name: String(body.name || ""),
      color: String(body.color || "#3b82f6"),
      description: body.description ?? null,
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при създаване на таг" },
      { status: 400 }
    );
  }
}
