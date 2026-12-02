import { NextRequest, NextResponse } from "next/server";
import { saveTaskWithRelations } from "@/lib/db/queries";
import { AssignmentRole, TaskPriority } from "@/types/database.types";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const result = await saveTaskWithRelations({
      id: null,
      title: String(body.title || ""),
      description: body.description ?? null,
      project_id: Number(body.project_id),
      status_id: Number(body.status_id),
      parent_task_id: body.parent_task_id ? Number(body.parent_task_id) : null,
      priority: (body.priority || "medium") as TaskPriority,
      estimated_hours: body.estimated_hours !== undefined ? Number(body.estimated_hours) : 2,
      due_date: body.due_date || null,
      position: body.position !== undefined ? Number(body.position) : 0,
      tag_ids: Array.isArray(body.tag_ids) ? body.tag_ids.map(Number) : [],
      assignments: Array.isArray(body.assignments)
        ? body.assignments.map((a: { user_id: number; assignment_role?: AssignmentRole; allocated_hours?: number }) => ({
            user_id: Number(a.user_id),
            assignment_role: a.assignment_role || "assignee",
            allocated_hours: Number(a.allocated_hours ?? 2),
          }))
        : [],
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при създаване на задача" },
      { status: 400 }
    );
  }
}
