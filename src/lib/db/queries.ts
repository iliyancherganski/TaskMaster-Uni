// ============================================================================
// TaskMaster-Uni — Чисти параметризирани SQL CRUD заявки за всички 9 таблици
// Изискване 3: Пълен CRUD за основните таблици и добавяне/преглед/премахване
// за междинните таблици (task_tags, task_assignments).
// ВАЖНО: Никъде не се използва SELECT * — всички колони са изброени явно.
// ============================================================================

import { sqlQuery, checkDatabaseHealth } from "./pool";
import {
  AssignmentRole,
  BoardPayload,
  FileAttachment,
  Project,
  ResourceType,
  ResourceWithFiles,
  Status,
  Tag,
  Task,
  TaskAssignment,
  TaskTagLink,
  TaskWithDetails,
  User,
  UserRole,
} from "@/types/database.types";
import { callUpsertTask, callArchiveOrDeleteTask } from "./procedures";

export interface BoardFilters {
  projectId?: number | null;
  userId?: number | null;
  tagId?: number | null;
  search?: string | null;
  includeArchived?: boolean;
}

// ============================================================================
// 1. Зареждане на Kanban таблото с SQL филтрация директно в PostgreSQL
//    (WITH RECURSIVE + параметризиран WHERE + EXISTS, без SELECT *)
// ============================================================================
export async function fetchBoardData(filters: BoardFilters = {}): Promise<BoardPayload> {
  const health = await checkDatabaseHealth();
  if (!health.connected) {
    return {
      connected: false,
      error: health.error,
      projects: [],
      statuses: [],
      users: [],
      tags: [],
      tasks: [],
      allTasks: [],
      archivedTasks: [],
    };
  }

  const projectId = filters.projectId ?? null;
  const search = filters.search?.trim() || null;
  const userId = filters.userId ?? null;
  const tagId = filters.tagId ?? null;
  const includeArchived = Boolean(filters.includeArchived);

  const [
    projectsRes,
    statusesRes,
    usersRes,
    tagsRes,
    activeTasksRes,
    archivedTasksRes,
    taskTagsRes,
    assignmentsRes,
    resourcesRes,
    filesRes,
  ] = await Promise.all([
    sqlQuery<Project>(
      `SELECT id, name, description, start_date::TEXT AS start_date,
              is_archived, created_at::TEXT AS created_at, updated_at::TEXT AS updated_at
         FROM projects
        ORDER BY is_archived ASC, id ASC`
    ),
    sqlQuery<Status>(
      `SELECT id, name, description, color, position, is_done, created_at::TEXT AS created_at
         FROM statuses
        ORDER BY position ASC, id ASC`
    ),
    sqlQuery<User>(
      `SELECT id, full_name, email, role, avatar_url, is_active, created_at::TEXT AS created_at
         FROM users
        ORDER BY is_active DESC, full_name ASC`
    ),
    sqlQuery<Tag>(
      `SELECT id, name, color, created_at::TEXT AS created_at
         FROM tags
        ORDER BY name ASC`
    ),
    // Параметризирана SQL филтрация на задачите по проект, текст (ILIKE), потребител и таг (EXISTS)
    // + рекурсивно зареждане на подзадачите към съвпадащите основни задачи
    sqlQuery<Task>(
      `WITH RECURSIVE matched_tasks AS (
         SELECT t.id, t.title, t.description, t.project_id, t.status_id, t.parent_task_id,
                t.budget_eur::FLOAT AS budget_eur, t.due_date::TEXT AS due_date,
                t.position, t.is_archived,
                t.created_at::TEXT AS created_at, t.updated_at::TEXT AS updated_at
           FROM tasks t
          WHERE ($5::BOOLEAN = TRUE OR t.is_archived = FALSE)
            AND t.parent_task_id IS NULL
            AND ($1::INTEGER IS NULL OR t.project_id = $1)
            AND ($2::TEXT IS NULL OR t.title ILIKE '%' || $2 || '%' OR COALESCE(t.description, '') ILIKE '%' || $2 || '%')
            AND ($3::INTEGER IS NULL OR EXISTS (
                  SELECT 1 FROM task_assignments ta
                   WHERE ta.task_id = t.id AND ta.user_id = $3
                ))
            AND ($4::INTEGER IS NULL OR EXISTS (
                  SELECT 1 FROM task_tags tt
                   WHERE tt.task_id = t.id AND tt.tag_id = $4
                ))
         UNION ALL
         SELECT c.id, c.title, c.description, c.project_id, c.status_id, c.parent_task_id,
                c.budget_eur::FLOAT AS budget_eur, c.due_date::TEXT AS due_date,
                c.position, c.is_archived,
                c.created_at::TEXT AS created_at, c.updated_at::TEXT AS updated_at
           FROM tasks c
           INNER JOIN matched_tasks mt ON c.parent_task_id = mt.id
          WHERE ($5::BOOLEAN = TRUE OR c.is_archived = FALSE)
       )
       SELECT id, title, description, project_id, status_id, parent_task_id,
              budget_eur, due_date, position, is_archived, created_at, updated_at
         FROM matched_tasks
        ORDER BY is_archived ASC, position ASC, id ASC`,
      [projectId, search, userId, tagId, includeArchived]
    ),
    sqlQuery<Task>(
      `SELECT id, title, description, project_id, status_id, parent_task_id,
              budget_eur::FLOAT AS budget_eur, due_date::TEXT AS due_date,
              position, is_archived,
              created_at::TEXT AS created_at, updated_at::TEXT AS updated_at
         FROM tasks
        WHERE is_archived = TRUE
        ORDER BY updated_at DESC, id DESC`
    ),
    sqlQuery<TaskTagLink>(
      `SELECT tt.task_id, tt.tag_id, tt.assigned_at::TEXT AS assigned_at,
              tg.name AS tag_name, tg.color AS tag_color
         FROM task_tags tt
         INNER JOIN tags tg ON tg.id = tt.tag_id
        ORDER BY tg.name ASC`
    ),
    sqlQuery<TaskAssignment>(
      `SELECT ta.task_id, ta.user_id, ta.assignment_role,
              ta.assigned_at::TEXT AS assigned_at,
              u.full_name AS user_full_name, u.email AS user_email,
              u.role AS user_role, u.avatar_url AS user_avatar_url
         FROM task_assignments ta
         INNER JOIN users u ON u.id = ta.user_id
        ORDER BY u.full_name ASC`
    ),
    sqlQuery<{
      id: number;
      task_id: number;
      name: string;
      resource_type: ResourceType;
      description: string | null;
      created_at: string;
    }>(
      `SELECT id, task_id, name, resource_type, description, created_at::TEXT AS created_at
         FROM resources
        ORDER BY created_at DESC`
    ),
    sqlQuery<FileAttachment>(
      `SELECT id, resource_id, file_name, file_url, file_size_kb, mime_type,
              uploaded_at::TEXT AS uploaded_at
         FROM files
        ORDER BY uploaded_at DESC`
    ),
  ]);

  const projects = projectsRes.rows;
  const statuses = statusesRes.rows;
  const users = usersRes.rows;
  const tags = tagsRes.rows;

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const statusMap = new Map(statuses.map((s) => [s.id, s]));
  const tagMap = new Map(tags.map((t) => [t.id, t]));

  const filesByResource = new Map<number, FileAttachment[]>();
  for (const f of filesRes.rows) {
    const arr = filesByResource.get(f.resource_id) ?? [];
    arr.push(f);
    filesByResource.set(f.resource_id, arr);
  }

  const resourcesByTask = new Map<number, ResourceWithFiles[]>();
  for (const r of resourcesRes.rows) {
    const arr = resourcesByTask.get(r.task_id) ?? [];
    arr.push({
      ...r,
      files: filesByResource.get(r.id) ?? [],
    });
    resourcesByTask.set(r.task_id, arr);
  }

  const tagsByTask = new Map<number, Tag[]>();
  for (const tt of taskTagsRes.rows) {
    const tagObj = tagMap.get(tt.tag_id);
    if (tagObj) {
      const arr = tagsByTask.get(tt.task_id) ?? [];
      arr.push(tagObj);
      tagsByTask.set(tt.task_id, arr);
    }
  }

  const assignmentsByTask = new Map<number, TaskAssignment[]>();
  for (const ta of assignmentsRes.rows) {
    const arr = assignmentsByTask.get(ta.task_id) ?? [];
    arr.push(ta);
    assignmentsByTask.set(ta.task_id, arr);
  }

  const enrichTask = (t: Task): TaskWithDetails => ({
    ...t,
    project: projectMap.get(t.project_id) ?? null,
    status: statusMap.get(t.status_id) ?? null,
    tags: tagsByTask.get(t.id) ?? [],
    assignments: assignmentsByTask.get(t.id) ?? [],
    resources: resourcesByTask.get(t.id) ?? [],
    subtasks: [],
  });

  const activeTasks: TaskWithDetails[] = activeTasksRes.rows.map(enrichTask);
  const archivedTasks: TaskWithDetails[] = archivedTasksRes.rows.map(enrichTask);

  const activeMap = new Map(activeTasks.map((t) => [t.id, t]));
  const rootTasks: TaskWithDetails[] = [];

  for (const task of activeTasks) {
    if (task.parent_task_id && activeMap.has(task.parent_task_id)) {
      activeMap.get(task.parent_task_id)!.subtasks.push(task);
    } else {
      rootTasks.push(task);
    }
  }

  const computeBreadcrumbs = (task: TaskWithDetails): { id: number; title: string }[] => {
    const chain: { id: number; title: string }[] = [];
    const visited = new Set<number>();
    let cur: TaskWithDetails | undefined = task;
    while (cur && !visited.has(cur.id)) {
      visited.add(cur.id);
      chain.unshift({ id: cur.id, title: cur.title });
      cur = cur.parent_task_id ? activeMap.get(cur.parent_task_id) : undefined;
    }
    return chain;
  };

  for (const t of activeTasks) {
    t.breadcrumbs = computeBreadcrumbs(t);
  }

  return {
    connected: true,
    dbName: health.dbName,
    pgVersion: health.pgVersion,
    projects,
    statuses,
    users,
    tags,
    tasks: rootTasks,
    allTasks: activeTasks,
    archivedTasks,
  };
}

// ============================================================================
// 2. CRUD за таблица PROJECTS
// ============================================================================
export async function listProjects(): Promise<Project[]> {
  const res = await sqlQuery<Project>(
    `SELECT id, name, description, start_date::TEXT AS start_date,
            is_archived, created_at::TEXT AS created_at, updated_at::TEXT AS updated_at
       FROM projects
      ORDER BY is_archived ASC, id ASC`
  );
  return res.rows;
}

export async function createProject(data: {
  name: string;
  description?: string | null;
  start_date?: string | null;
}): Promise<Project> {
  const res = await sqlQuery<Project>(
    `INSERT INTO projects (name, description, start_date)
     VALUES ($1, $2, COALESCE($3::DATE, CURRENT_DATE))
     RETURNING id, name, description, start_date::TEXT AS start_date,
               is_archived, created_at::TEXT AS created_at, updated_at::TEXT AS updated_at`,
    [data.name.trim(), data.description?.trim() || null, data.start_date || null]
  );
  return res.rows[0];
}

export async function updateProject(
  id: number,
  data: {
    name?: string;
    description?: string | null;
    start_date?: string;
    is_archived?: boolean;
  }
): Promise<Project> {
  const res = await sqlQuery<Project>(
    `UPDATE projects
        SET name        = COALESCE($2, name),
            description = CASE WHEN $3::BOOLEAN THEN $4 ELSE description END,
            start_date  = COALESCE($5::DATE, start_date),
            is_archived = COALESCE($6, is_archived),
            updated_at  = NOW()
      WHERE id = $1
     RETURNING id, name, description, start_date::TEXT AS start_date,
               is_archived, created_at::TEXT AS created_at, updated_at::TEXT AS updated_at`,
    [
      id,
      data.name !== undefined ? data.name.trim() : null,
      data.description !== undefined,
      data.description?.trim() || null,
      data.start_date || null,
      data.is_archived ?? null,
    ]
  );
  if (!res.rows[0]) throw new Error(`Проект с ID=${id} не е намерен.`);
  return res.rows[0];
}

export async function deleteProject(id: number): Promise<void> {
  const res = await sqlQuery(`DELETE FROM projects WHERE id = $1 RETURNING id`, [id]);
  if (res.rowCount === 0) throw new Error(`Проект с ID=${id} не е намерен.`);
}

// ============================================================================
// 3. CRUD за таблица STATUSES
// ============================================================================
export async function listStatuses(): Promise<Status[]> {
  const res = await sqlQuery<Status>(
    `SELECT id, name, description, color, position, is_done, created_at::TEXT AS created_at
       FROM statuses
      ORDER BY position ASC, id ASC`
  );
  return res.rows;
}

export async function createStatus(data: {
  name: string;
  description?: string | null;
  color: string;
  position?: number;
  is_done?: boolean;
}): Promise<Status> {
  const res = await sqlQuery<Status>(
    `INSERT INTO statuses (name, description, color, position, is_done)
     VALUES (
       $1,
       $2,
       $3,
       COALESCE($4, (SELECT COALESCE(MAX(s.position), -1) + 1 FROM statuses s)),
       COALESCE($5, FALSE)
     )
     RETURNING id, name, description, color, position, is_done, created_at::TEXT AS created_at`,
    [
      data.name.trim(),
      data.description?.trim() || null,
      data.color,
      data.position ?? null,
      data.is_done ?? false,
    ]
  );
  return res.rows[0];
}

export async function updateStatus(
  id: number,
  data: {
    name?: string;
    description?: string | null;
    color?: string;
    position?: number;
    is_done?: boolean;
  }
): Promise<Status> {
  const res = await sqlQuery<Status>(
    `UPDATE statuses
        SET name        = COALESCE($2, name),
            description = CASE WHEN $3::BOOLEAN THEN $4 ELSE description END,
            color       = COALESCE($5, color),
            position    = COALESCE($6, position),
            is_done     = COALESCE($7, is_done)
      WHERE id = $1
     RETURNING id, name, description, color, position, is_done, created_at::TEXT AS created_at`,
    [
      id,
      data.name !== undefined ? data.name.trim() : null,
      data.description !== undefined,
      data.description?.trim() || null,
      data.color ?? null,
      data.position ?? null,
      data.is_done ?? null,
    ]
  );
  if (!res.rows[0]) throw new Error(`Статус с ID=${id} не е намерен.`);
  return res.rows[0];
}

export async function deleteStatus(id: number): Promise<void> {
  const res = await sqlQuery(`DELETE FROM statuses WHERE id = $1 RETURNING id`, [id]);
  if (res.rowCount === 0) throw new Error(`Статус с ID=${id} не е намерен.`);
}

// ============================================================================
// 4. CRUD за таблица USERS (без auth.users)
// ============================================================================
export async function listUsers(): Promise<User[]> {
  const res = await sqlQuery<User>(
    `SELECT id, full_name, email, role, avatar_url, is_active, created_at::TEXT AS created_at
       FROM users
      ORDER BY is_active DESC, full_name ASC`
  );
  return res.rows;
}

export async function createUser(data: {
  full_name: string;
  email: string;
  role: UserRole;
  avatar_url?: string | null;
  is_active?: boolean;
}): Promise<User> {
  const res = await sqlQuery<User>(
    `INSERT INTO users (full_name, email, role, avatar_url, is_active)
     VALUES ($1, $2, $3, $4, COALESCE($5, TRUE))
     RETURNING id, full_name, email, role, avatar_url, is_active, created_at::TEXT AS created_at`,
    [
      data.full_name.trim(),
      data.email.trim().toLowerCase(),
      data.role,
      data.avatar_url?.trim() || null,
      data.is_active ?? true,
    ]
  );
  return res.rows[0];
}

export async function updateUser(
  id: number,
  data: {
    full_name?: string;
    email?: string;
    role?: UserRole;
    avatar_url?: string | null;
    is_active?: boolean;
  }
): Promise<User> {
  const res = await sqlQuery<User>(
    `UPDATE users
        SET full_name  = COALESCE($2, full_name),
            email      = COALESCE($3, email),
            role       = COALESCE($4, role),
            avatar_url = CASE WHEN $5::BOOLEAN THEN $6 ELSE avatar_url END,
            is_active  = COALESCE($7, is_active)
      WHERE id = $1
     RETURNING id, full_name, email, role, avatar_url, is_active, created_at::TEXT AS created_at`,
    [
      id,
      data.full_name !== undefined ? data.full_name.trim() : null,
      data.email !== undefined ? data.email.trim().toLowerCase() : null,
      data.role ?? null,
      data.avatar_url !== undefined,
      data.avatar_url?.trim() || null,
      data.is_active ?? null,
    ]
  );
  if (!res.rows[0]) throw new Error(`Потребител с ID=${id} не е намерен.`);
  return res.rows[0];
}

export async function deleteUser(id: number): Promise<void> {
  const res = await sqlQuery(`DELETE FROM users WHERE id = $1 RETURNING id`, [id]);
  if (res.rowCount === 0) throw new Error(`Потребител с ID=${id} не е намерен.`);
}

// ============================================================================
// 5. CRUD за таблица TAGS
// ============================================================================
export async function listTags(): Promise<Tag[]> {
  const res = await sqlQuery<Tag>(
    `SELECT id, name, color, created_at::TEXT AS created_at
       FROM tags
      ORDER BY name ASC`
  );
  return res.rows;
}

export async function createTag(data: { name: string; color: string }): Promise<Tag> {
  const res = await sqlQuery<Tag>(
    `INSERT INTO tags (name, color)
     VALUES ($1, $2)
     RETURNING id, name, color, created_at::TEXT AS created_at`,
    [data.name.trim(), data.color]
  );
  return res.rows[0];
}

export async function updateTag(
  id: number,
  data: { name?: string; color?: string }
): Promise<Tag> {
  const res = await sqlQuery<Tag>(
    `UPDATE tags
        SET name  = COALESCE($2, name),
            color = COALESCE($3, color)
      WHERE id = $1
     RETURNING id, name, color, created_at::TEXT AS created_at`,
    [id, data.name !== undefined ? data.name.trim() : null, data.color ?? null]
  );
  if (!res.rows[0]) throw new Error(`Таг с ID=${id} не е намерен.`);
  return res.rows[0];
}

export async function deleteTag(id: number): Promise<void> {
  const res = await sqlQuery(`DELETE FROM tags WHERE id = $1 RETURNING id`, [id]);
  if (res.rowCount === 0) throw new Error(`Таг с ID=${id} не е намерен.`);
}

// ============================================================================
// 6. CRUD за таблица TASKS (използва съхранени процедури sp_upsert_task и sp_archive_or_delete_task)
// ============================================================================

/**
 * Зарежда конкретна задача по ID директно от PostgreSQL (явни колони, без SELECT *),
 * заедно с проекта, статуса, таговете, назначенията, ресурсите/файловете,
 * директните подзадачи и йерархичния път (WITH RECURSIVE breadcrumbs).
 */
export async function getTaskById(taskId: number): Promise<TaskWithDetails | null> {
  const taskRes = await sqlQuery<Task>(
    `SELECT id, title, description, project_id, status_id, parent_task_id,
            budget_eur::FLOAT AS budget_eur, due_date::TEXT AS due_date,
            position, is_archived,
            created_at::TEXT AS created_at, updated_at::TEXT AS updated_at
       FROM tasks
      WHERE id = $1`,
    [taskId]
  );

  const taskRow = taskRes.rows[0];
  if (!taskRow) return null;

  const [
    projectRes,
    statusesRes,
    subtasksRes,
    breadcrumbsRes,
    resourcesRes,
  ] = await Promise.all([
    sqlQuery<Project>(
      `SELECT id, name, description, start_date::TEXT AS start_date,
              is_archived, created_at::TEXT AS created_at, updated_at::TEXT AS updated_at
         FROM projects
        WHERE id = $1`,
      [taskRow.project_id]
    ),
    sqlQuery<Status>(
      `SELECT id, name, description, color, position, is_done, created_at::TEXT AS created_at
         FROM statuses
        ORDER BY position ASC, id ASC`
    ),
    sqlQuery<Task>(
      `SELECT id, title, description, project_id, status_id, parent_task_id,
              budget_eur::FLOAT AS budget_eur, due_date::TEXT AS due_date,
              position, is_archived,
              created_at::TEXT AS created_at, updated_at::TEXT AS updated_at
         FROM tasks
        WHERE parent_task_id = $1
          AND is_archived = FALSE
        ORDER BY position ASC, id ASC`,
      [taskId]
    ),
    sqlQuery<{ id: number; title: string; depth: number }>(
      `WITH RECURSIVE ancestors AS (
         SELECT t.id, t.title, t.parent_task_id, 0 AS depth
           FROM tasks t
          WHERE t.id = $1
         UNION ALL
         SELECT p.id, p.title, p.parent_task_id, a.depth + 1
           FROM tasks p
           INNER JOIN ancestors a ON p.id = a.parent_task_id
       )
       SELECT id, title, depth
         FROM ancestors
        ORDER BY depth DESC`,
      [taskId]
    ),
    sqlQuery<{
      id: number;
      task_id: number;
      name: string;
      resource_type: ResourceType;
      description: string | null;
      created_at: string;
    }>(
      `SELECT id, task_id, name, resource_type, description, created_at::TEXT AS created_at
         FROM resources
        WHERE task_id = $1
        ORDER BY created_at DESC`,
      [taskId]
    ),
  ]);

  const relatedTaskIds = [taskId, ...subtasksRes.rows.map((st) => st.id)];
  const resourceIds = resourcesRes.rows.map((r) => r.id);

  const [tagsRes, assignmentsRes, filesRes] = await Promise.all([
    sqlQuery<{ task_id: number; id: number; name: string; color: string; created_at: string }>(
      `SELECT tt.task_id, tg.id, tg.name, tg.color, tg.created_at::TEXT AS created_at
         FROM task_tags tt
         INNER JOIN tags tg ON tg.id = tt.tag_id
        WHERE tt.task_id = ANY($1::INTEGER[])
        ORDER BY tg.name ASC`,
      [relatedTaskIds]
    ),
    sqlQuery<TaskAssignment>(
      `SELECT ta.task_id, ta.user_id, ta.assignment_role,
              ta.assigned_at::TEXT AS assigned_at,
              u.full_name AS user_full_name, u.email AS user_email,
              u.role AS user_role, u.avatar_url AS user_avatar_url
         FROM task_assignments ta
         INNER JOIN users u ON u.id = ta.user_id
        WHERE ta.task_id = ANY($1::INTEGER[])
        ORDER BY u.full_name ASC`,
      [relatedTaskIds]
    ),
    resourceIds.length > 0
      ? sqlQuery<FileAttachment>(
          `SELECT id, resource_id, file_name, file_url, file_size_kb, mime_type,
                  uploaded_at::TEXT AS uploaded_at
             FROM files
            WHERE resource_id = ANY($1::INTEGER[])
            ORDER BY uploaded_at DESC`,
          [resourceIds]
        )
      : Promise.resolve({ rows: [] as FileAttachment[] }),
  ]);

  const project = projectRes.rows[0] ?? null;
  const statusMap = new Map(statusesRes.rows.map((s) => [s.id, s]));

  const tagsByTask = new Map<number, Tag[]>();
  for (const row of tagsRes.rows) {
    const arr = tagsByTask.get(row.task_id) ?? [];
    arr.push({ id: row.id, name: row.name, color: row.color, created_at: row.created_at });
    tagsByTask.set(row.task_id, arr);
  }

  const assignmentsByTask = new Map<number, TaskAssignment[]>();
  for (const a of assignmentsRes.rows) {
    const arr = assignmentsByTask.get(a.task_id) ?? [];
    arr.push(a);
    assignmentsByTask.set(a.task_id, arr);
  }

  const filesByResource = new Map<number, FileAttachment[]>();
  for (const f of filesRes.rows) {
    const arr = filesByResource.get(f.resource_id) ?? [];
    arr.push(f);
    filesByResource.set(f.resource_id, arr);
  }

  const resources: ResourceWithFiles[] = resourcesRes.rows.map((r) => ({
    ...r,
    files: filesByResource.get(r.id) ?? [],
  }));

  const subtasks: TaskWithDetails[] = subtasksRes.rows.map((st) => ({
    ...st,
    project,
    status: statusMap.get(st.status_id) ?? null,
    tags: tagsByTask.get(st.id) ?? [],
    assignments: assignmentsByTask.get(st.id) ?? [],
    resources: [],
    subtasks: [],
  }));

  return {
    ...taskRow,
    project,
    status: statusMap.get(taskRow.status_id) ?? null,
    tags: tagsByTask.get(taskId) ?? [],
    assignments: assignmentsByTask.get(taskId) ?? [],
    resources,
    subtasks,
    breadcrumbs: breadcrumbsRes.rows.map((b) => ({ id: b.id, title: b.title })),
  };
}
export async function saveTaskWithRelations(input: {
  id?: number | null;
  title: string;
  description?: string | null;
  project_id: number;
  status_id: number;
  parent_task_id?: number | null;
  budget_eur?: number;
  due_date?: string | null;
  position?: number;
  tag_ids?: number[];
  assignments?: { user_id: number; assignment_role: AssignmentRole }[];
}) {
  const procResult = await callUpsertTask({
    task_id: input.id ?? null,
    title: input.title,
    description: input.description ?? null,
    project_id: input.project_id,
    status_id: input.status_id,
    parent_task_id: input.parent_task_id ?? null,
    budget_eur: input.budget_eur ?? 0,
    due_date: input.due_date ?? null,
    position: input.position ?? 0,
  });

  const taskId = procResult.task_id;
  if (!taskId) throw new Error("Неуспешен запис на задачата.");

  if (input.tag_ids !== undefined) {
    await sqlQuery(`DELETE FROM task_tags WHERE task_id = $1`, [taskId]);
    for (const tagId of input.tag_ids) {
      await sqlQuery(
        `INSERT INTO task_tags (task_id, tag_id) VALUES ($1, $2) ON CONFLICT (task_id, tag_id) DO NOTHING`,
        [taskId, tagId]
      );
    }
  }

  if (input.assignments !== undefined) {
    await sqlQuery(`DELETE FROM task_assignments WHERE task_id = $1`, [taskId]);
    for (const a of input.assignments) {
      await sqlQuery(
        `INSERT INTO task_assignments (task_id, user_id, assignment_role)
         VALUES ($1, $2, $3)
         ON CONFLICT (task_id, user_id) DO UPDATE
           SET assignment_role = EXCLUDED.assignment_role`,
        [taskId, a.user_id, a.assignment_role || "assignee"]
      );
    }
  }

  return procResult;
}

export async function updateTaskStatusPosition(
  taskId: number,
  statusId: number,
  position: number
): Promise<void> {
  await sqlQuery(
    `UPDATE tasks
        SET status_id  = $2,
            position   = $3,
            updated_at = NOW()
      WHERE id = $1`,
    [taskId, statusId, Math.max(0, position)]
  );
}

export async function restoreArchivedTask(taskId: number): Promise<void> {
  await sqlQuery(
    `UPDATE tasks
        SET is_archived = FALSE,
            updated_at  = NOW()
      WHERE id = $1 OR parent_task_id = $1`,
    [taskId]
  );
}

export async function archiveOrDeleteTask(taskId: number, hardDelete: boolean) {
  return callArchiveOrDeleteTask(taskId, hardDelete);
}

// ============================================================================
// 7. Операции върху междинните таблици TASK_ASSIGNMENTS и TASK_TAGS
// ============================================================================
export async function listAllTaskAssignments(): Promise<TaskAssignment[]> {
  const res = await sqlQuery<TaskAssignment>(
    `SELECT ta.task_id, ta.user_id, ta.assignment_role,
            ta.assigned_at::TEXT AS assigned_at,
            u.full_name AS user_full_name, u.email AS user_email, u.role AS user_role,
            t.title AS task_title, p.name AS project_name
       FROM task_assignments ta
       INNER JOIN users u    ON u.id = ta.user_id
       INNER JOIN tasks t    ON t.id = ta.task_id
       INNER JOIN projects p ON p.id = t.project_id
      ORDER BY ta.assigned_at DESC`
  );
  return res.rows;
}

export async function addTaskAssignment(data: {
  task_id: number;
  user_id: number;
  assignment_role: AssignmentRole;
}): Promise<TaskAssignment> {
  const res = await sqlQuery<TaskAssignment>(
    `INSERT INTO task_assignments (task_id, user_id, assignment_role)
     VALUES ($1, $2, $3)
     ON CONFLICT (task_id, user_id) DO UPDATE
       SET assignment_role = EXCLUDED.assignment_role
     RETURNING task_id, user_id, assignment_role, assigned_at::TEXT AS assigned_at`,
    [data.task_id, data.user_id, data.assignment_role]
  );
  return res.rows[0];
}

export async function removeTaskAssignment(taskId: number, userId: number): Promise<void> {
  await sqlQuery(
    `DELETE FROM task_assignments WHERE task_id = $1 AND user_id = $2`,
    [taskId, userId]
  );
}

export async function listAllTaskTags(): Promise<TaskTagLink[]> {
  const res = await sqlQuery<TaskTagLink>(
    `SELECT tt.task_id, tt.tag_id, tt.assigned_at::TEXT AS assigned_at,
            tg.name AS tag_name, tg.color AS tag_color,
            t.title AS task_title, p.name AS project_name
       FROM task_tags tt
       INNER JOIN tags tg    ON tg.id = tt.tag_id
       INNER JOIN tasks t    ON t.id = tt.task_id
       INNER JOIN projects p ON p.id = t.project_id
      ORDER BY tt.assigned_at DESC`
  );
  return res.rows;
}

export async function addTaskTag(taskId: number, tagId: number): Promise<TaskTagLink> {
  const res = await sqlQuery<TaskTagLink>(
    `INSERT INTO task_tags (task_id, tag_id)
     VALUES ($1, $2)
     ON CONFLICT (task_id, tag_id) DO NOTHING
     RETURNING task_id, tag_id, assigned_at::TEXT AS assigned_at`,
    [taskId, tagId]
  );
  return res.rows[0] ?? { task_id: taskId, tag_id: tagId, assigned_at: new Date().toISOString() };
}

export async function removeTaskTag(taskId: number, tagId: number): Promise<void> {
  await sqlQuery(`DELETE FROM task_tags WHERE task_id = $1 AND tag_id = $2`, [taskId, tagId]);
}

// ============================================================================
// 8. CRUD за таблици RESOURCES и FILES (прикачени материали в 3NF)
// ============================================================================
export async function createResourceWithFile(data: {
  task_id: number;
  name: string;
  resource_type: ResourceType;
  description?: string | null;
  file_name: string;
  file_url: string;
  file_size_kb?: number;
  mime_type?: string;
}): Promise<ResourceWithFiles> {
  const resInsert = await sqlQuery<{
    id: number;
    task_id: number;
    name: string;
    resource_type: ResourceType;
    description: string | null;
    created_at: string;
  }>(
    `INSERT INTO resources (task_id, name, resource_type, description)
     VALUES ($1, $2, $3, $4)
     RETURNING id, task_id, name, resource_type, description, created_at::TEXT AS created_at`,
    [data.task_id, data.name.trim(), data.resource_type, data.description?.trim() || null]
  );
  const resource = resInsert.rows[0];

  const fileInsert = await sqlQuery<FileAttachment>(
    `INSERT INTO files (resource_id, file_name, file_url, file_size_kb, mime_type)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, resource_id, file_name, file_url, file_size_kb, mime_type,
               uploaded_at::TEXT AS uploaded_at`,
    [
      resource.id,
      data.file_name.trim(),
      data.file_url.trim(),
      Math.max(0, data.file_size_kb ?? 0),
      data.mime_type?.trim() || "application/octet-stream",
    ]
  );

  return {
    ...resource,
    files: [fileInsert.rows[0]],
  };
}

export async function updateResourceDescription(
  resourceId: number,
  description: string | null
): Promise<void> {
  await sqlQuery(
    `UPDATE resources SET description = $2 WHERE id = $1`,
    [resourceId, description?.trim() || null]
  );
}

export async function deleteResource(resourceId: number): Promise<void> {
  await sqlQuery(`DELETE FROM resources WHERE id = $1`, [resourceId]);
}
