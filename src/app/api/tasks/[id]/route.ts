import { NextRequest, NextResponse } from "next/server";
import {
  archiveOrDeleteTask,
  getTaskById,
  isUserAssignedToTask,
  restoreArchivedTask,
  saveTaskWithRelations,
  updateTaskStatusPosition,
} from "@/lib/db/queries";
import { AssignmentRole } from "@/types/database.types";
import { requireRoles } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      return NextResponse.json({ error: "Невалидно ID на задача" }, { status: 400 });
    }
    const task = await getTaskById(id);
    if (!task) {
      return NextResponse.json({ error: `Задача с ID=${id} не е намерена.` }, { status: 404 });
    }
    return NextResponse.json(task);
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при зареждане на задачата" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireRoles();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      return NextResponse.json({ error: "Невалидно ID на задача" }, { status: 400 });
    }

    const canEditByRole = ["admin", "team_lead", "developer", "qa_engineer"].includes(
      auth.user.role_code
    );
    if (!canEditByRole) {
      const assigned = await isUserAssignedToTask(id, auth.user.id);
      if (!assigned) {
        return NextResponse.json(
          { error: "Нямате права да редактирате задача, към която не сте назначен." },
          { status: 403 }
        );
      }
    }

    const body = await req.json();

    if (body.mode === "move") {
      await updateTaskStatusPosition(id, Number(body.status_id), Number(body.position ?? 0));
      return NextResponse.json({ moved: true });
    }

    if (body.mode === "restore") {
      await restoreArchivedTask(id);
      return NextResponse.json({ restored: true });
    }

    const result = await saveTaskWithRelations({
      id,
      title: String(body.title || ""),
      description: body.description ?? null,
      project_id: Number(body.project_id),
      status_id: Number(body.status_id),
      parent_task_id: body.parent_task_id ? Number(body.parent_task_id) : null,
      budget_eur: body.budget_eur !== undefined ? Number(body.budget_eur) : 0,
      due_date: body.due_date || null,
      position: body.position !== undefined ? Number(body.position) : 0,
      tag_ids: Array.isArray(body.tag_ids) ? body.tag_ids.map(Number) : undefined,
      assignments: Array.isArray(body.assignments)
        ? body.assignments.map((a: { user_id: number; assignment_role?: AssignmentRole }) => ({
            user_id: Number(a.user_id),
            assignment_role: a.assignment_role || "assignee",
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
  const hardDelete = req.nextUrl.searchParams.get("hard") === "true";
  const auth = await requireRoles(
    hardDelete ? ["admin", "team_lead"] : ["admin", "team_lead", "developer", "qa_engineer"]
  );
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      return NextResponse.json({ error: "Невалидно ID на задача" }, { status: 400 });
    }
    const result = await archiveOrDeleteTask(id, hardDelete);
    return NextResponse.json(result);
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при изтриване/архивиране на задача" },
      { status: 400 }
    );
  }
}
