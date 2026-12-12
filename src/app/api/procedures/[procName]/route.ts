import { NextRequest, NextResponse } from "next/server";
import {
  callArchiveOrDeleteTask,
  callCreateTaskWithRelations,
  callGetUserTaskMetrics,
  callProjectWorkloadReport,
  callSearchTasksByParams,
  callUpdateTaskBudget,
  callUpsertTask,
} from "@/lib/db/procedures";
import { requireRoles } from "@/lib/auth/session";

export async function POST(
  req: NextRequest,
  { params }: { params: { procName: string } }
) {
  const auth = await requireRoles(["admin", "team_lead"]);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();

    switch (params.procName) {
      case "sp_upsert_task": {
        const res = await callUpsertTask({
          task_id: body.task_id ? Number(body.task_id) : null,
          title: String(body.title ?? ""),
          description: body.description ?? null,
          project_id: Number(body.project_id),
          status_id: Number(body.status_id),
          parent_task_id: body.parent_task_id ? Number(body.parent_task_id) : null,
          budget_eur: body.budget_eur !== undefined ? Number(body.budget_eur) : 0,
          due_date: body.due_date || null,
          position: Number(body.position ?? 0),
        });
        return NextResponse.json(res);
      }

      case "sp_update_task_budget": {
        const res = await callUpdateTaskBudget(
          Number(body.task_id),
          Number(body.new_budget_eur)
        );
        return NextResponse.json(res);
      }

      case "sp_archive_or_delete_task": {
        const res = await callArchiveOrDeleteTask(
          Number(body.task_id),
          Boolean(body.hard_delete)
        );
        return NextResponse.json(res);
      }

      case "fn_project_workload_report": {
        const res = await callProjectWorkloadReport(Boolean(body.include_archived));
        return NextResponse.json(res);
      }

      case "sp_create_task_with_relations": {
        const res = await callCreateTaskWithRelations({
          title: String(body.title ?? ""),
          description: body.description ?? null,
          project_id: Number(body.project_id),
          status_id: Number(body.status_id),
          parent_task_id: body.parent_task_id ? Number(body.parent_task_id) : null,
          budget_eur: body.budget_eur !== undefined ? Number(body.budget_eur) : 0,
          due_date: body.due_date || null,
          position: body.position !== undefined ? Number(body.position) : 0,
          tag_ids: Array.isArray(body.tag_ids) ? body.tag_ids.map(Number) : [],
          assignments: Array.isArray(body.assignments)
            ? body.assignments
            : body.user_id
            ? [{ user_id: Number(body.user_id), assignment_role: String(body.assignment_role || "assignee") }]
            : [],
        });
        return NextResponse.json(res);
      }

      case "sp_get_user_task_metrics": {
        const res = await callGetUserTaskMetrics(
          Number(body.user_id),
          body.assignment_role || null
        );
        return NextResponse.json(res);
      }

      case "fn_search_tasks_by_params": {
        const res = await callSearchTasksByParams({
          keyword: body.keyword || null,
          project_id: body.project_id ? Number(body.project_id) : null,
          status_id: body.status_id ? Number(body.status_id) : null,
          due_from: body.due_from || null,
          due_to: body.due_to || null,
        });
        return NextResponse.json(res);
      }

      default:
        return NextResponse.json(
          { error: `Непозната съхранена процедура: ${params.procName}` },
          { status: 404 }
        );
    }
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при изпълнение на процедурата" },
      { status: 400 }
    );
  }
}
