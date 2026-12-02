import { NextRequest, NextResponse } from "next/server";
import {
  archiveOrDeleteTask,
  restoreArchivedTask,
  saveTaskWithRelations,
  updateTaskStatusPosition,
} from "@/lib/db/queries";
import { AssignmentRole, TaskPriority } from "@/types/database.types";

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      return NextResponse.json({ error: "Невалидно ID на задача" }, { status: 400 });
    }

    const body = await req.json();

    // Бърза операция: преместване на Kanban карта (Drag & Drop)
    if (body.mode === "move") {
      await updateTaskStatusPosition(id, Number(body.status_id), Number(body.position ?? 0));
      return NextResponse.json({ moved: true });
    }

    // Бърза операция: възстановяване на архивирана задача
    if (body.mode === "restore") {
      await restoreArchivedTask(id);
      return NextResponse.json({ restored: true });
    }

    // Пълно обновяване чрез съхранена процедура sp_upsert_task
    const result = await saveTaskWithRelations({
      id,
      title: String(body.title || ""),
      description: body.description ?? null,
      project_id: Number(body.project_id),
      status_id: Number(body.status_id),
      parent_task_id: body.parent_task_id ? Number(body.parent_task_id) : null,
      priority: (body.priority || "medium") as TaskPriority,
      estimated_hours: body.estimated_hours !== undefined ? Number(body.estimated_hours) : 2,
      due_date: body.due_date || null,
      position: body.position !== undefined ? Number(body.position) : 0,
      tag_ids: Array.isArray(body.tag_ids) ? body.tag_ids.map(Number) : undefined,
      assignments: Array.isArray(body.assignments)
        ? body.assignments.map((a: { user_id: number; assignment_role?: AssignmentRole; allocated_hours?: number }) => ({
            user_id: Number(a.user_id),
            assignment_role: a.assignment_role || "assignee",
            allocated_hours: Number(a.allocated_hours ?? 2),
          }))
        : undefined,
    });

    return NextResponse.json(result);
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при редакция на задача" },
      { status: 400 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      return NextResponse.json({ error: "Невалидно ID на задача" }, { status: 400 });
    }
    const hardDelete = req.nextUrl.searchParams.get("hard") === "true";
    const result = await archiveOrDeleteTask(id, hardDelete);
    return NextResponse.json(result);
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при изтриване/архивиране на задача" },
      { status: 400 }
    );
  }
}
