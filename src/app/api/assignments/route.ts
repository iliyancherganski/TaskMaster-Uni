import { NextRequest, NextResponse } from "next/server";
import {
  addTaskAssignment,
  listAllTaskAssignments,
  removeTaskAssignment,
} from "@/lib/db/queries";
import { AssignmentRole } from "@/types/database.types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await listAllTaskAssignments();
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
    const created = await addTaskAssignment({
      task_id: Number(body.task_id),
      user_id: Number(body.user_id),
      assignment_role: (body.assignment_role || "assignee") as AssignmentRole,
      allocated_hours: Number(body.allocated_hours ?? 2),
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при добавяне на назначение" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const taskId = Number(req.nextUrl.searchParams.get("taskId"));
    const userId = Number(req.nextUrl.searchParams.get("userId"));
    if (!Number.isInteger(taskId) || !Number.isInteger(userId)) {
      return NextResponse.json({ error: "Невалидни taskId / userId" }, { status: 400 });
    }
    await removeTaskAssignment(taskId, userId);
    return NextResponse.json({ deleted: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при премахване на назначение" },
      { status: 400 }
    );
  }
}
