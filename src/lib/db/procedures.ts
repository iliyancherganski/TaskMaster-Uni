// ============================================================================
// TaskMaster-Uni — Извиквания на 5-те съхранени процедури/функции в PostgreSQL
// Дефинирани в database/03_stored_procedures.sql (без ORM, без SELECT *).
// ============================================================================

import { sqlQuery } from "./pool";

/**
 * [Процедура 1 — Изискване 3.1] INSERT / UPDATE на задача с валидации (sp_upsert_task)
 */
export async function callUpsertTask(input: {
  task_id?: number | null;
  title: string;
  description?: string | null;
  project_id: number;
  status_id: number;
  parent_task_id?: number | null;
  budget_eur?: number;
  due_date?: string | null;
  position?: number;
}) {
  const sql = `
    CALL sp_upsert_task(
      $1::INTEGER,
      $2::VARCHAR,
      $3::TEXT,
      $4::INTEGER,
      $5::INTEGER,
      $6::INTEGER,
      $7::NUMERIC,
      $8::DATE,
      $9::INTEGER,
      NULL
    )
  `.trim();

  const params = [
    input.task_id ?? null,
    input.title,
    input.description ?? null,
    input.project_id,
    input.status_id,
    input.parent_task_id ?? null,
    input.budget_eur ?? 0,
    input.due_date ? input.due_date.slice(0, 10) : null,
    input.position ?? 0,
  ];

  const res = await sqlQuery<{ p_task_id: number; p_action_result: string }>(sql, params);
  const row = res.rows[0];
  return {
    task_id: row?.p_task_id,
    action_result: row?.p_action_result,
    sql,
    params,
  };
}

/**
 * [Процедура 1b] UPDATE процедура за бюджет на задача/подзадача (sp_update_task_budget)
 * Валидира: SUM(други подзадачи) + нов бюджет < бюджет на родителската задача.
 */
export async function callUpdateTaskBudget(taskId: number, newBudgetEur: number) {
  const sql = `
    CALL sp_update_task_budget(
      $1::INTEGER,
      $2::NUMERIC,
      NULL
    )
  `.trim();

  const params = [taskId, newBudgetEur];
  const res = await sqlQuery<{ p_result_message: string }>(sql, params);
  const row = res.rows[0];
  return {
    result_message: row?.p_result_message ?? "",
    sql,
    params,
  };
}

/**
 * [Процедура 2 — Изискване 3.2] DELETE или Soft Delete / Архивиране (sp_archive_or_delete_task)
 */
export async function callArchiveOrDeleteTask(taskId: number, hardDelete: boolean) {
  const sql = `
    CALL sp_archive_or_delete_task(
      $1::INTEGER,
      $2::BOOLEAN,
      NULL,
      NULL
    )
  `.trim();

  const params = [taskId, hardDelete];
  const res = await sqlQuery<{ p_affected_count: number; p_message: string }>(sql, params);
  const row = res.rows[0];
  return {
    affected_count: row?.p_affected_count ?? 0,
    message: row?.p_message ?? "",
    sql,
    params,
  };
}

/**
 * [Процедура / Функция 3 — Изискване 3.3] Справка с JOIN + GROUP BY (fn_project_workload_report)
 */
export async function callProjectWorkloadReport(includeArchived: boolean) {
  const sql = `
    SELECT
      project_id,
      project_name,
      project_start_date::TEXT AS project_start_date,
      project_is_archived,
      total_tasks,
      completed_tasks,
      overdue_tasks,
      subtasks_count,
      assigned_members,
      resources_count
    FROM fn_project_workload_report($1::BOOLEAN)
  `.trim();

  const params = [includeArchived];
  const res = await sqlQuery(sql, params);
  return {
    rows: res.rows,
    sql,
    params,
  };
}

/**
 * [Процедура 4 — Изискване 3.4] Транзакция върху 2+ таблици с COMMIT и ROLLBACK
 * (sp_create_task_with_relations: tasks + task_tags + task_assignments)
 */
export async function callCreateTaskWithRelations(input: {
  title: string;
  description?: string | null;
  project_id: number;
  status_id: number;
  parent_task_id?: number | null;
  budget_eur?: number;
  due_date?: string | null;
  position?: number;
  tag_ids?: number[];
  assignments?: { user_id: number; assignment_role: string }[];
}) {
  const tagIds = Array.isArray(input.tag_ids) ? input.tag_ids : [];
  const userIds = Array.isArray(input.assignments)
    ? input.assignments.map((a) => a.user_id)
    : [];
  const assignmentRoles = Array.isArray(input.assignments)
    ? input.assignments.map((a) => a.assignment_role || "assignee")
    : [];

  const sql = `
    CALL sp_create_task_with_relations(
      $1::VARCHAR,
      $2::TEXT,
      $3::INTEGER,
      $4::INTEGER,
      $5::INTEGER,
      $6::NUMERIC,
      $7::DATE,
      $8::INTEGER,
      $9::INTEGER[],
      $10::INTEGER[],
      $11::VARCHAR[],
      NULL,
      NULL,
      NULL
    )
  `.trim();

  const params = [
    input.title,
    input.description ?? null,
    input.project_id,
    input.status_id,
    input.parent_task_id ?? null,
    input.budget_eur ?? 0,
    input.due_date ? input.due_date.slice(0, 10) : null,
    input.position ?? 0,
    tagIds,
    userIds,
    assignmentRoles,
  ];

  const res = await sqlQuery<{
    p_created_task_id: number | null;
    p_tx_status: string;
    p_status_message: string;
  }>(sql, params);

  const row = res.rows[0];
  return {
    created_task_id: row?.p_created_task_id ?? null,
    tx_status: row?.p_tx_status ?? "UNKNOWN",
    status_message: row?.p_status_message ?? "",
    sql,
    params,
  };
}

/**
 * [Процедура 5a — Изискване 3.5] Търсене по параметри с OUT параметри (sp_get_user_task_metrics)
 */
export async function callGetUserTaskMetrics(userId: number, assignmentRole?: string | null) {
  const sql = `
    CALL sp_get_user_task_metrics(
      $1::INTEGER,
      $2::VARCHAR,
      NULL,
      NULL,
      NULL,
      NULL,
      NULL,
      NULL
    )
  `.trim();

  const params = [
    userId,
    assignmentRole && assignmentRole !== "all" ? assignmentRole : null,
  ];
  const res = await sqlQuery<{
    p_user_full_name: string;
    p_user_role: string;
    p_total_tasks: number;
    p_completed_tasks: number;
    p_overdue_tasks: number;
    p_earliest_due: string | null;
  }>(sql, params);

  const row = res.rows[0];
  return {
    user_full_name: row?.p_user_full_name,
    user_role: row?.p_user_role,
    total_tasks: row?.p_total_tasks ?? 0,
    completed_tasks: row?.p_completed_tasks ?? 0,
    overdue_tasks: row?.p_overdue_tasks ?? 0,
    earliest_due: row?.p_earliest_due ?? null,
    sql,
    params,
  };
}

/**
 * [Процедура 5b — Изискване 3.5] Търсене по параметри с резултатен набор (fn_search_tasks_by_params)
 */
export async function callSearchTasksByParams(filters: {
  keyword?: string | null;
  project_id?: number | null;
  status_id?: number | null;
  due_from?: string | null;
  due_to?: string | null;
}) {
  const sql = `
    SELECT
      task_id,
      title,
      project_name,
      status_name,
      status_color,
      due_date::TEXT AS due_date,
      assignees_list
    FROM fn_search_tasks_by_params(
      $1::TEXT,
      $2::INTEGER,
      $3::INTEGER,
      $4::DATE,
      $5::DATE
    )
  `.trim();

  const params = [
    filters.keyword?.trim() || null,
    filters.project_id ?? null,
    filters.status_id ?? null,
    filters.due_from?.trim() || null,
    filters.due_to?.trim() || null,
  ];

  const res = await sqlQuery(sql, params);
  return {
    rows: res.rows,
    sql,
    params,
  };
}
