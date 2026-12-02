// ============================================================================
// TaskMaster-Uni — 9 логически различни SQL справки и търсения за UI
// Всяка справка използва JOIN, явни колони (НИКОГА SELECT *),
// потребителски филтри ($1, $2, ...) и безопасно сортиране (ORDER BY).
// ============================================================================

import { sqlQuery } from "./pool";
import { ReportResponse } from "@/types/database.types";

type SortDir = "ASC" | "DESC";

function safeDir(dir: string | null): SortDir {
  return dir?.toUpperCase() === "DESC" ? "DESC" : "ASC";
}

function parseIntOrNull(val: string | null): number | null {
  if (!val || val === "all" || val.trim() === "") return null;
  const n = Number(val);
  return Number.isInteger(n) ? n : null;
}

function parseNumOrNull(val: string | null): number | null {
  if (!val || val.trim() === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

export async function runSqlReport(
  reportId: string,
  searchParams: URLSearchParams
): Promise<ReportResponse> {
  const dir = safeDir(searchParams.get("sortDir"));
  const sortBy = searchParams.get("sortBy") || "";

  switch (reportId) {
    // ========================================================================
    // СПРАВКА 1: Многокритериално търсене на задачи
    // Изискване (a): търсене едновременно по един и/или няколко критерия
    // ========================================================================
    case "multi-search": {
      const keyword = searchParams.get("keyword")?.trim() || null;
      const projectId = parseIntOrNull(searchParams.get("projectId"));
      const statusId = parseIntOrNull(searchParams.get("statusId"));
      const priority =
        searchParams.get("priority") && searchParams.get("priority") !== "all"
          ? searchParams.get("priority")
          : null;
      const userId = parseIntOrNull(searchParams.get("userId"));
      const tagId = parseIntOrNull(searchParams.get("tagId"));
      const includeArchived = searchParams.get("includeArchived") === "true";

      const sortColumns: Record<string, string> = {
        due_date: `t.due_date ${dir} NULLS LAST`,
        estimated_hours: `t.estimated_hours ${dir}`,
        title: `t.title ${dir}`,
        priority: `CASE t.priority WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END ${dir}`,
        project_name: `p.name ${dir}`,
      };
      const orderBy = sortColumns[sortBy] || `t.due_date ASC NULLS LAST, t.id ASC`;

      const sql = `
SELECT
  t.id AS task_id,
  t.title AS title,
  p.name AS project_name,
  s.name AS status_name,
  t.priority AS priority,
  t.estimated_hours::FLOAT AS estimated_hours,
  t.due_date::TEXT AS due_date,
  t.is_archived AS is_archived,
  COALESCE(STRING_AGG(DISTINCT u.full_name, ', '), 'Неразпределена') AS assignees,
  COALESCE(STRING_AGG(DISTINCT tg.name, ', '), '—') AS tags
FROM tasks t
INNER JOIN projects p          ON p.id = t.project_id
INNER JOIN statuses s          ON s.id = t.status_id
LEFT  JOIN task_assignments ta ON ta.task_id = t.id
LEFT  JOIN users u             ON u.id = ta.user_id
LEFT  JOIN task_tags tt        ON tt.task_id = t.id
LEFT  JOIN tags tg             ON tg.id = tt.tag_id
WHERE ($7::BOOLEAN = TRUE OR t.is_archived = FALSE)
  AND ($1::TEXT IS NULL OR t.title ILIKE '%' || $1 || '%' OR COALESCE(t.description, '') ILIKE '%' || $1 || '%')
  AND ($2::INTEGER IS NULL OR t.project_id = $2)
  AND ($3::INTEGER IS NULL OR t.status_id = $3)
  AND ($4::VARCHAR IS NULL OR t.priority = $4)
  AND ($5::INTEGER IS NULL OR EXISTS (
        SELECT 1 FROM task_assignments ta_f WHERE ta_f.task_id = t.id AND ta_f.user_id = $5
      ))
  AND ($6::INTEGER IS NULL OR EXISTS (
        SELECT 1 FROM task_tags tt_f WHERE tt_f.task_id = t.id AND tt_f.tag_id = $6
      ))
GROUP BY t.id, t.title, p.name, s.name, t.priority, t.estimated_hours, t.due_date, t.is_archived
ORDER BY ${orderBy}`.trim();

      const params = [keyword, projectId, statusId, priority, userId, tagId, includeArchived];
      const res = await sqlQuery(sql, params);
      return {
        reportId,
        title: "1. Многокритериално търсене на задачи",
        requirement: "Изискване (a): Търсене едновременно по 1 или няколко критерия (JOIN на 6 таблици, без SELECT *)",
        sql,
        params,
        rowCount: res.rowCount ?? res.rows.length,
        rows: res.rows,
      };
    }

    // ========================================================================
    // СПРАВКА 2: Задачи в диапазон от крайни срокове и прогнозни часове
    // Изискване (c): търсене в диапазон от данни (дати и числови стойности)
    // ========================================================================
    case "range-dates-hours": {
      const dateFrom = searchParams.get("dateFrom")?.trim() || null;
      const dateTo = searchParams.get("dateTo")?.trim() || null;
      const minHours = parseNumOrNull(searchParams.get("minHours")) ?? 0;
      const maxHours = parseNumOrNull(searchParams.get("maxHours")) ?? 1000;
      const projectId = parseIntOrNull(searchParams.get("projectId"));

      const sortColumns: Record<string, string> = {
        due_date: `t.due_date ${dir} NULLS LAST`,
        estimated_hours: `t.estimated_hours ${dir}`,
        project_name: `p.name ${dir}`,
        title: `t.title ${dir}`,
      };
      const orderBy = sortColumns[sortBy] || `t.due_date ASC NULLS LAST`;

      const sql = `
SELECT
  t.id AS task_id,
  t.title AS title,
  p.name AS project_name,
  s.name AS status_name,
  t.priority AS priority,
  t.estimated_hours::FLOAT AS estimated_hours,
  t.due_date::TEXT AS due_date
FROM tasks t
INNER JOIN projects p ON p.id = t.project_id
INNER JOIN statuses s ON s.id = t.status_id
WHERE t.is_archived = FALSE
  AND ($1::DATE IS NULL OR t.due_date >= $1::DATE)
  AND ($2::DATE IS NULL OR t.due_date <= $2::DATE)
  AND t.estimated_hours BETWEEN $3::NUMERIC AND $4::NUMERIC
  AND ($5::INTEGER IS NULL OR t.project_id = $5)
ORDER BY ${orderBy}`.trim();

      const params = [dateFrom, dateTo, minHours, maxHours, projectId];
      const res = await sqlQuery(sql, params);
      return {
        reportId,
        title: "2. Задачи в диапазон от дати и прогнозни часове",
        requirement: "Изискване (c): Търсене в диапазон от данни — BETWEEN за часове и интервал от крайни дати",
        sql,
        params,
        rowCount: res.rowCount ?? res.rows.length,
        rows: res.rows,
      };
    }

    // ========================================================================
    // СПРАВКА 3: Задачи над средната трудоемкост (Вложена заявка / Subquery)
    // Изискване (b): вложена заявка в WHERE и корелирана вложена заявка в SELECT
    // ========================================================================
    case "above-average-subquery": {
      const projectId = parseIntOrNull(searchParams.get("projectId"));
      const priority =
        searchParams.get("priority") && searchParams.get("priority") !== "all"
          ? searchParams.get("priority")
          : null;

      const sortColumns: Record<string, string> = {
        estimated_hours: `t.estimated_hours ${dir}`,
        subtask_count: `subtask_count ${dir}`,
        due_date: `t.due_date ${dir} NULLS LAST`,
        title: `t.title ${dir}`,
      };
      const orderBy = sortColumns[sortBy] || `t.estimated_hours DESC`;

      const sql = `
SELECT
  t.id AS task_id,
  t.title AS title,
  p.name AS project_name,
  s.name AS status_name,
  t.priority AS priority,
  t.estimated_hours::FLOAT AS estimated_hours,
  ROUND((
    SELECT AVG(t_avg.estimated_hours)
    FROM tasks t_avg
    WHERE t_avg.is_archived = FALSE
      AND ($1::INTEGER IS NULL OR t_avg.project_id = $1)
  ), 2)::FLOAT AS avg_benchmark_hours,
  (
    SELECT COUNT(st.id)::INTEGER
    FROM tasks st
    WHERE st.parent_task_id = t.id
      AND st.is_archived = FALSE
  ) AS subtask_count,
  t.due_date::TEXT AS due_date
FROM tasks t
INNER JOIN projects p ON p.id = t.project_id
INNER JOIN statuses s ON s.id = t.status_id
WHERE t.is_archived = FALSE
  AND ($1::INTEGER IS NULL OR t.project_id = $1)
  AND ($2::VARCHAR IS NULL OR t.priority = $2)
  AND t.estimated_hours > (
    SELECT AVG(t2.estimated_hours)
    FROM tasks t2
    WHERE t2.is_archived = FALSE
      AND ($1::INTEGER IS NULL OR t2.project_id = $1)
  )
ORDER BY ${orderBy}`.trim();

      const params = [projectId, priority];
      const res = await sqlQuery(sql, params);
      return {
        reportId,
        title: "3. Задачи над средната трудоемкост (Вложена заявка)",
        requirement: "Изискване (b): Вложена заявка (Subquery) в WHERE за сравнение с AVG и корелирана в SELECT за подзадачи",
        sql,
        params,
        rowCount: res.rowCount ?? res.rows.length,
        rows: res.rows,
      };
    }

    // ========================================================================
    // СПРАВКА 4: Статистика и натоварване по проекти (GROUP BY + HAVING)
    // Изискване (d): употреба на GROUP BY с агрегатни функции
    // ========================================================================
    case "project-summary-groupby": {
      const includeArchived = searchParams.get("includeArchived") === "true";
      const minTasks = parseIntOrNull(searchParams.get("minTasks")) ?? 0;

      const sortColumns: Record<string, string> = {
        total_estimated_hours: `total_estimated_hours ${dir}`,
        total_tasks: `total_tasks ${dir}`,
        budget: `p.budget ${dir}`,
        project_name: `p.name ${dir}`,
      };
      const orderBy = sortColumns[sortBy] || `total_estimated_hours DESC`;

      const sql = `
SELECT
  p.id AS project_id,
  p.name AS project_name,
  p.budget::FLOAT AS budget,
  p.is_archived AS is_archived,
  COUNT(DISTINCT t.id)::INTEGER AS total_tasks,
  COUNT(DISTINCT CASE WHEN s.is_done = TRUE THEN t.id END)::INTEGER AS completed_tasks,
  COALESCE(SUM(t.estimated_hours), 0)::FLOAT AS total_estimated_hours,
  COALESCE(ROUND(AVG(t.estimated_hours), 2), 0)::FLOAT AS avg_estimated_hours,
  COUNT(DISTINCT ta.user_id)::INTEGER AS active_members
FROM projects p
LEFT JOIN tasks t             ON t.project_id = p.id AND ($1::BOOLEAN = TRUE OR t.is_archived = FALSE)
LEFT JOIN statuses s          ON s.id = t.status_id
LEFT JOIN task_assignments ta ON ta.task_id = t.id
WHERE ($1::BOOLEAN = TRUE OR p.is_archived = FALSE)
GROUP BY p.id, p.name, p.budget, p.is_archived
HAVING COUNT(DISTINCT t.id) >= $2::INTEGER
ORDER BY ${orderBy}`.trim();

      const params = [includeArchived, minTasks];
      const res = await sqlQuery(sql, params);
      return {
        reportId,
        title: "4. Статистика и натоварване по проекти (GROUP BY)",
        requirement: "Изискване (d): GROUP BY с агрегатни функции COUNT, SUM, AVG и HAVING филтър",
        sql,
        params,
        rowCount: res.rowCount ?? res.rows.length,
        rows: res.rows,
      };
    }

    // ========================================================================
    // СПРАВКА 5: Натовареност на потребителите и разпределени часове (GROUP BY)
    // Изисквания (d) + (a)
    // ========================================================================
    case "user-workload-groupby": {
      const role =
        searchParams.get("role") && searchParams.get("role") !== "all"
          ? searchParams.get("role")
          : null;
      const minHours = parseNumOrNull(searchParams.get("minHours")) ?? 0;
      const onlyActive = searchParams.get("onlyActive") !== "false";

      const sortColumns: Record<string, string> = {
        total_allocated_hours: `total_allocated_hours ${dir}`,
        assigned_tasks_count: `assigned_tasks_count ${dir}`,
        full_name: `u.full_name ${dir}`,
        role: `u.role ${dir}`,
      };
      const orderBy = sortColumns[sortBy] || `total_allocated_hours DESC`;

      const sql = `
SELECT
  u.id AS user_id,
  u.full_name AS full_name,
  u.email AS email,
  u.role AS role,
  u.is_active AS is_active,
  COUNT(DISTINCT ta.task_id)::INTEGER AS assigned_tasks_count,
  COUNT(DISTINCT CASE WHEN s.is_done = TRUE THEN ta.task_id END)::INTEGER AS completed_tasks_count,
  COALESCE(SUM(ta.allocated_hours), 0)::FLOAT AS total_allocated_hours,
  COALESCE(ROUND(AVG(ta.allocated_hours), 2), 0)::FLOAT AS avg_allocated_hours
FROM users u
LEFT JOIN task_assignments ta ON ta.user_id = u.id
LEFT JOIN tasks t             ON t.id = ta.task_id AND t.is_archived = FALSE
LEFT JOIN statuses s          ON s.id = t.status_id
WHERE ($1::VARCHAR IS NULL OR u.role = $1)
  AND ($3::BOOLEAN = FALSE OR u.is_active = TRUE)
GROUP BY u.id, u.full_name, u.email, u.role, u.is_active
HAVING COALESCE(SUM(ta.allocated_hours), 0) >= $2::NUMERIC
ORDER BY ${orderBy}`.trim();

      const params = [role, minHours, onlyActive];
      const res = await sqlQuery(sql, params);
      return {
        reportId,
        title: "5. Натовареност на потребителите (GROUP BY)",
        requirement: "Изисквания (d) и (a): GROUP BY върху users, task_assignments, tasks, statuses с HAVING",
        sql,
        params,
        rowCount: res.rowCount ?? res.rows.length,
        rows: res.rows,
      };
    }

    // ========================================================================
    // СПРАВКА 6: Просрочени, предстоящи и неразпределени задачи (Диапазон + NOT EXISTS)
    // Изисквания (b) + (c)
    // ========================================================================
    case "deadlines-and-unassigned": {
      const windowDays = parseIntOrNull(searchParams.get("windowDays")) ?? 14;
      const priority =
        searchParams.get("priority") && searchParams.get("priority") !== "all"
          ? searchParams.get("priority")
          : null;
      const onlyUnassigned = searchParams.get("onlyUnassigned") === "true";

      const sortColumns: Record<string, string> = {
        due_date: `t.due_date ${dir}`,
        estimated_hours: `t.estimated_hours ${dir}`,
        title: `t.title ${dir}`,
      };
      const orderBy = sortColumns[sortBy] || `t.due_date ASC`;

      const sql = `
SELECT
  t.id AS task_id,
  t.title AS title,
  p.name AS project_name,
  s.name AS status_name,
  t.priority AS priority,
  t.due_date::TEXT AS due_date,
  (t.due_date - CURRENT_DATE)::INTEGER AS days_remaining,
  t.estimated_hours::FLOAT AS estimated_hours,
  COALESCE(STRING_AGG(DISTINCT u.full_name, ', '), 'Няма отговорник') AS assignees
FROM tasks t
INNER JOIN projects p          ON p.id = t.project_id
INNER JOIN statuses s          ON s.id = t.status_id
LEFT  JOIN task_assignments ta ON ta.task_id = t.id
LEFT  JOIN users u             ON u.id = ta.user_id
WHERE t.is_archived = FALSE
  AND s.is_done = FALSE
  AND t.due_date IS NOT NULL
  AND t.due_date <= (CURRENT_DATE + make_interval(days => $1::INTEGER))::DATE
  AND ($2::VARCHAR IS NULL OR t.priority = $2)
  AND ($3::BOOLEAN = FALSE OR NOT EXISTS (
        SELECT 1 FROM task_assignments ta2 WHERE ta2.task_id = t.id
      ))
GROUP BY t.id, t.title, p.name, s.name, t.priority, t.due_date, t.estimated_hours
ORDER BY ${orderBy}`.trim();

      const params = [windowDays, priority, onlyUnassigned];
      const res = await sqlQuery(sql, params);
      return {
        reportId,
        title: "6. Просрочени, предстоящи и неразпределени задачи",
        requirement: "Изисквания (b) и (c): Времеви прозорец от дати + вложена заявка NOT EXISTS",
        sql,
        params,
        rowCount: res.rowCount ?? res.rows.length,
        rows: res.rows,
      };
    }

    // ========================================================================
    // СПРАВКА 7: Използваемост и часове по тагове (GROUP BY)
    // Изисквания (d) + (a)
    // ========================================================================
    case "tags-analytics": {
      const projectId = parseIntOrNull(searchParams.get("projectId"));
      const keyword = searchParams.get("keyword")?.trim() || null;

      const sortColumns: Record<string, string> = {
        usage_count: `usage_count ${dir}`,
        total_hours: `total_hours ${dir}`,
        tag_name: `tg.name ${dir}`,
      };
      const orderBy = sortColumns[sortBy] || `usage_count DESC, total_hours DESC`;

      const sql = `
SELECT
  tg.id AS tag_id,
  tg.name AS tag_name,
  tg.color AS tag_color,
  tg.description AS tag_description,
  COUNT(DISTINCT t.id)::INTEGER AS usage_count,
  COUNT(DISTINCT t.project_id)::INTEGER AS projects_count,
  COALESCE(SUM(t.estimated_hours), 0)::FLOAT AS total_hours
FROM tags tg
LEFT JOIN task_tags tt ON tt.tag_id = tg.id
LEFT JOIN tasks t      ON t.id = tt.task_id
                      AND t.is_archived = FALSE
                      AND ($1::INTEGER IS NULL OR t.project_id = $1)
WHERE ($2::TEXT IS NULL OR tg.name ILIKE '%' || $2 || '%')
GROUP BY tg.id, tg.name, tg.color, tg.description
ORDER BY ${orderBy}`.trim();

      const params = [projectId, keyword];
      const res = await sqlQuery(sql, params);
      return {
        reportId,
        title: "7. Разпределение и използваемост на таговете (GROUP BY)",
        requirement: "Изисквания (d) и (a): GROUP BY върху tags, task_tags, tasks с COUNT и SUM",
        sql,
        params,
        rowCount: res.rowCount ?? res.rows.length,
        rows: res.rows,
      };
    }

    // ========================================================================
    // СПРАВКА 8: Регистър на прикачени ресурси и файлове (4-табличен JOIN + диапазон KB)
    // Изисквания (a) + (c)
    // ========================================================================
    case "files-resources-register": {
      const resourceType =
        searchParams.get("resourceType") && searchParams.get("resourceType") !== "all"
          ? searchParams.get("resourceType")
          : null;
      const projectId = parseIntOrNull(searchParams.get("projectId"));
      const minSizeKb = parseIntOrNull(searchParams.get("minSizeKb")) ?? 0;
      const maxSizeKb = parseIntOrNull(searchParams.get("maxSizeKb")) ?? 100000;
      const keyword = searchParams.get("keyword")?.trim() || null;

      const sortColumns: Record<string, string> = {
        file_size_kb: `f.file_size_kb ${dir}`,
        file_name: `f.file_name ${dir}`,
        project_name: `p.name ${dir}`,
        uploaded_at: `f.uploaded_at ${dir}`,
      };
      const orderBy = sortColumns[sortBy] || `f.file_size_kb DESC`;

      const sql = `
SELECT
  f.id AS file_id,
  f.file_name AS file_name,
  f.file_url AS file_url,
  f.file_size_kb AS file_size_kb,
  f.mime_type AS mime_type,
  r.name AS resource_name,
  r.resource_type AS resource_type,
  t.title AS task_title,
  p.name AS project_name,
  f.uploaded_at::TEXT AS uploaded_at
FROM files f
INNER JOIN resources r ON r.id = f.resource_id
INNER JOIN tasks t     ON t.id = r.task_id
INNER JOIN projects p  ON p.id = t.project_id
WHERE t.is_archived = FALSE
  AND ($1::VARCHAR IS NULL OR r.resource_type = $1)
  AND ($2::INTEGER IS NULL OR t.project_id = $2)
  AND f.file_size_kb BETWEEN $3::INTEGER AND $4::INTEGER
  AND ($5::TEXT IS NULL OR f.file_name ILIKE '%' || $5 || '%' OR r.name ILIKE '%' || $5 || '%')
ORDER BY ${orderBy}`.trim();

      const params = [resourceType, projectId, minSizeKb, maxSizeKb, keyword];
      const res = await sqlQuery(sql, params);
      return {
        reportId,
        title: "8. Регистър на прикачените ресурси и файлове",
        requirement: "Изисквания (a) и (c): JOIN на 4 таблици (files, resources, tasks, projects) + диапазон по размер (KB)",
        sql,
        params,
        rowCount: res.rowCount ?? res.rows.length,
        rows: res.rows,
      };
    }

    // ========================================================================
    // СПРАВКА 9 (Бонус): Йерархия „Родителска задача -> Подзадачи“ (Self-JOIN)
    // ========================================================================
    case "subtasks-hierarchy": {
      const projectId = parseIntOrNull(searchParams.get("projectId"));
      const statusId = parseIntOrNull(searchParams.get("statusId"));

      const sortColumns: Record<string, string> = {
        parent_title: `parent.title ${dir}`,
        subtask_hours: `child.estimated_hours ${dir}`,
        subtask_due_date: `child.due_date ${dir} NULLS LAST`,
      };
      const orderBy = sortColumns[sortBy] || `parent.id ASC, child.due_date ASC NULLS LAST`;

      const sql = `
SELECT
  parent.id AS parent_id,
  parent.title AS parent_title,
  child.id AS subtask_id,
  child.title AS subtask_title,
  p.name AS project_name,
  s.name AS subtask_status,
  child.priority AS subtask_priority,
  child.estimated_hours::FLOAT AS subtask_hours,
  child.due_date::TEXT AS subtask_due_date
FROM tasks child
INNER JOIN tasks parent ON parent.id = child.parent_task_id
INNER JOIN projects p   ON p.id = child.project_id
INNER JOIN statuses s   ON s.id = child.status_id
WHERE child.is_archived = FALSE
  AND parent.is_archived = FALSE
  AND ($1::INTEGER IS NULL OR child.project_id = $1)
  AND ($2::INTEGER IS NULL OR child.status_id = $2)
ORDER BY ${orderBy}`.trim();

      const params = [projectId, statusId];
      const res = await sqlQuery(sql, params);
      return {
        reportId,
        title: "9. Йерархия „Родителска задача → Подзадачи“ (Self-JOIN)",
        requirement: "Бонус справка: Рекурсивна връзка чрез Self-JOIN върху tasks + projects + statuses",
        sql,
        params,
        rowCount: res.rowCount ?? res.rows.length,
        rows: res.rows,
      };
    }

    default:
      throw new Error(`Непозната справка: ${reportId}`);
  }
}
