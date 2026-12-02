import { NextRequest, NextResponse } from "next/server";
import { addTaskTag, listAllTaskTags, removeTaskTag } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await listAllTaskTags();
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
    const created = await addTaskTag(Number(body.task_id), Number(body.tag_id));
    return NextResponse.json(created, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при свързване на таг" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const taskId = Number(req.nextUrl.searchParams.get("taskId"));
    const tagId = Number(req.nextUrl.searchParams.get("tagId"));
    if (!Number.isInteger(taskId) || !Number.isInteger(tagId)) {
      return NextResponse.json({ error: "Невалидни taskId / tagId" }, { status: 400 });
    }
    await removeTaskTag(taskId, tagId);
    return NextResponse.json({ deleted: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при премахване на таг" },
      { status: 400 }
    );
  }
}
