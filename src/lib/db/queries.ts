// ============================================================================
// TaskMaster-Uni — Чисти параметризирани SQL CRUD заявки за всички 9 таблици
// Изискване 3: Пълен CRUD за основните таблици и добавяне/преглед/премахване
// за междинните таблици (task_tags, task_assignments).
// ВАЖНО: Никъде не се използва SELECT * — всички колони са изброени явно.
// ============================================================================

import { sqlQuery, checkDatabaseHealth } from "./pool";
import { hashPassword } from "@/lib/auth/password";
import {
  AssignmentRole,
  BoardPayload,
  FileAttachment,
  Project,
  ResourceAlign,
  ResourceType,
  ResourceWithFiles,
  Role,
  RoleCode,
  Skill,
  Status,
  Tag,
  Task,
  TaskAssignment,
  TaskTagLink,
  TaskWithDetails,
  User,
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
      roles: [],
      skills: [],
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
    rolesRes,
    skillsRes,
    usersRes,
    userSkillsRes,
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
    sqlQuery<Role>(
      `SELECT id, code, name, description,
              can_manage_users, can_manage_projects, can_edit_tasks, can_view_reports,
              created_at::TEXT AS created_at
         FROM roles
        ORDER BY id ASC`
    ),
    sqlQuery<Skill>(
      `SELECT id, name, color, created_at::TEXT AS created_at
         FROM skills
        ORDER BY name ASC`
    ),
    sqlQuery<{
      id: number;
      first_name: string;
      last_name: string;
      full_name: string;
      email: string;
      phone: string;
      role_id: number;
      role_code: RoleCode;
      role_name: string;
      can_manage_users: boolean;
      can_manage_projects: boolean;
      can_edit_tasks: boolean;
      can_view_reports: boolean;
      avatar_url: string | null;
      is_active: boolean;
      created_at: string;
    }>(
      `SELECT u.id, u.first_name, u.last_name,
              (u.first_name || ' ' || u.last_name) AS full_name,
              u.email, u.phone, u.role_id,
              rl.code AS role_code, rl.name AS role_name,
              rl.can_manage_users, rl.can_manage_projects,
              rl.can_edit_tasks, rl.can_view_reports,
              u.avatar_url, u.is_active, u.created_at::TEXT AS created_at
         FROM users u
         INNER JOIN roles rl ON rl.id = u.role_id
        ORDER BY u.is_active DESC, u.first_name ASC, u.last_name ASC`
    ),
    sqlQuery<{ user_id: number; skill_id: number }>(
      `SELECT user_id, skill_id FROM user_skills`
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
              (u.first_name || ' ' || u.last_name) AS user_full_name,
              u.email AS user_email,
              rl.name AS user_role,
              u.avatar_url AS user_avatar_url
         FROM task_assignments ta
         INNER JOIN users u  ON u.id = ta.user_id
         INNER JOIN roles rl ON rl.id = u.role_id
        ORDER BY u.first_name ASC, u.last_name ASC`
    ),
    sqlQuery<{
      id: number;
      task_id: number;
      name: string;
      resource_type: ResourceType;
      description: string | null;
      display_width_pct: number;
      display_align: ResourceAlign;
      created_at: string;
    }>(
      `SELECT id, task_id, name, resource_type, description, display_width_pct,
              display_align, created_at::TEXT AS created_at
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
  const roles = rolesRes.rows;
  const skills = skillsRes.rows;
  const tags = tagsRes.rows;

  const skillMap = new Map(skills.map((sk) => [sk.id, sk]));
  const skillsByUser = new Map<number, Skill[]>();
  for (const us of userSkillsRes.rows) {
    const sk = skillMap.get(us.skill_id);
    if (sk) {
      const arr = skillsByUser.get(us.user_id) ?? [];
      arr.push(sk);
      skillsByUser.set(us.user_id, arr);
    }
  }

  const users: User[] = usersRes.rows.map((u) => ({
    ...u,
    skills: skillsByUser.get(u.id) ?? [],
  }));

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
    roles,
    skills,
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
// 4. CRUD за таблица USERS (с roles FK, phone, password_hash и user_skills M:N)
// ============================================================================
export interface UserFilters {
  search?: string | null;
  roleId?: number | null;
  skillId?: number | null;
  activeOnly?: boolean;
}

export async function listUsers(filters: UserFilters = {}): Promise<User[]> {
  const search = filters.search?.trim() || null;
  const roleId = filters.roleId ?? null;
  const skillId = filters.skillId ?? null;
  const activeOnly = Boolean(filters.activeOnly);

  const [usersRes, skillsRes, usRes] = await Promise.all([
    sqlQuery<{
      id: number;
      first_name: string;
      last_name: string;
      full_name: string;
      email: string;
      phone: string;
      role_id: number;
      role_code: RoleCode;
      role_name: string;
      can_manage_users: boolean;
      can_manage_projects: boolean;
      can_edit_tasks: boolean;
      can_view_reports: boolean;
      avatar_url: string | null;
      is_active: boolean;
      created_at: string;
    }>(
      `SELECT u.id, u.first_name, u.last_name,
              (u.first_name || ' ' || u.last_name) AS full_name,
              u.email, u.phone, u.role_id,
              rl.code AS role_code, rl.name AS role_name,
              rl.can_manage_users, rl.can_manage_projects,
              rl.can_edit_tasks, rl.can_view_reports,
              u.avatar_url, u.is_active, u.created_at::TEXT AS created_at
         FROM users u
         INNER JOIN roles rl ON rl.id = u.role_id
        WHERE ($1::TEXT IS NULL
               OR (u.first_name || ' ' || u.last_name) ILIKE '%' || $1 || '%'
               OR u.email ILIKE '%' || $1 || '%')
          AND ($2::INTEGER IS NULL OR u.role_id = $2)
          AND ($3::INTEGER IS NULL OR EXISTS (
                SELECT 1
                  FROM user_skills us
                 WHERE us.user_id = u.id
                   AND us.skill_id = $3
              ))
          AND ($4::BOOLEAN = FALSE OR u.is_active = TRUE)
        ORDER BY u.is_active DESC, u.first_name ASC, u.last_name ASC`,
      [search, roleId, skillId, activeOnly]
    ),
    sqlQuery<Skill>(
      `SELECT id, name, color, created_at::TEXT AS created_at FROM skills ORDER BY name ASC`
    ),
    sqlQuery<{ user_id: number; skill_id: number }>(`SELECT user_id, skill_id FROM user_skills`),
  ]);

  const skillMap = new Map(skillsRes.rows.map((s) => [s.id, s]));
  const skillsByUser = new Map<number, Skill[]>();
  for (const row of usRes.rows) {
    const sk = skillMap.get(row.skill_id);
    if (sk) {
      const arr = skillsByUser.get(row.user_id) ?? [];
      arr.push(sk);
      skillsByUser.set(row.user_id, arr);
    }
  }

  return usersRes.rows.map((u) => ({ ...u, skills: skillsByUser.get(u.id) ?? [] }));
}

export async function isUserAssignedToTask(taskId: number, userId: number): Promise<boolean> {
  const res = await sqlQuery<{ assigned: number }>(
    `SELECT 1 AS assigned
       FROM task_assignments
      WHERE task_id = $1 AND user_id = $2
      LIMIT 1`,
    [taskId, userId]
  );
  return res.rows.length > 0;
}

export async function getResourceTaskId(resourceId: number): Promise<number | null> {
  const res = await sqlQuery<{ task_id: number }>(
    `SELECT task_id FROM resources WHERE id = $1`,
    [resourceId]
  );
  return res.rows[0]?.task_id ?? null;
}

export async function createUser(data: {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  password: string;
  role_id: number;
  avatar_url?: string | null;
  is_active?: boolean;
  skill_ids?: number[];
}): Promise<User> {
  if (!data.password || data.password.length < 6) {
    throw new Error("Паролата трябва да съдържа поне 6 символа.");
  }

  const passwordHash = hashPassword(data.password);
  const res = await sqlQuery<{ id: number }>(
    `INSERT INTO users (first_name, last_name, email, phone, password_hash, role_id, avatar_url, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8, TRUE))
     RETURNING id`,
    [
      data.first_name.trim(),
      data.last_name.trim(),
      data.email.trim().toLowerCase(),
      data.phone.trim(),
      passwordHash,
      data.role_id,
      data.avatar_url?.trim() || null,
      data.is_active ?? true,
    ]
  );

  const userId = res.rows[0].id;
  if (Array.isArray(data.skill_ids)) {
    for (const skillId of data.skill_ids) {
      await sqlQuery(
        `INSERT INTO user_skills (user_id, skill_id) VALUES ($1, $2) ON CONFLICT (user_id, skill_id) DO NOTHING`,
        [userId, skillId]
      );
    }
  }

  const all = await listUsers();
  const created = all.find((u) => u.id === userId);
  if (!created) throw new Error("Неуспешно зареждане на новия потребител.");
  return created;
}

export async function updateUser(
  id: number,
  data: {
    first_name?: string;
    last_name?: string;
    email?: string;
    phone?: string;
    password?: string;
    role_id?: number;
    avatar_url?: string | null;
    is_active?: boolean;
    skill_ids?: number[];
  }
): Promise<User> {
  let passwordHash: string | null = null;
  if (data.password && data.password.trim().length > 0) {
    if (data.password.length < 6) {
      throw new Error("Паролата трябва да съдържа поне 6 символа.");
    }
    passwordHash = hashPassword(data.password);
  }

  const res = await sqlQuery<{ id: number }>(
    `UPDATE users
        SET first_name    = COALESCE($2, first_name),
            last_name     = COALESCE($3, last_name),
            email         = COALESCE($4, email),
            phone         = COALESCE($5, phone),
            password_hash = COALESCE($6, password_hash),
            role_id       = COALESCE($7, role_id),
            avatar_url    = CASE WHEN $8::BOOLEAN THEN $9 ELSE avatar_url END,
            is_active     = COALESCE($10, is_active)
      WHERE id = $1
     RETURNING id`,
    [
      id,
      data.first_name !== undefined ? data.first_name.trim() : null,
      data.last_name !== undefined ? data.last_name.trim() : null,
      data.email !== undefined ? data.email.trim().toLowerCase() : null,
      data.phone !== undefined ? data.phone.trim() : null,
      passwordHash,
      data.role_id ?? null,
      data.avatar_url !== undefined,
      data.avatar_url?.trim() || null,
      data.is_active ?? null,
    ]
  );
  if (!res.rows[0]) throw new Error(`Потребител с ID=${id} не е намерен.`);

  if (data.skill_ids !== undefined) {
    await sqlQuery(`DELETE FROM user_skills WHERE user_id = $1`, [id]);
    for (const skillId of data.skill_ids) {
      await sqlQuery(
        `INSERT INTO user_skills (user_id, skill_id) VALUES ($1, $2) ON CONFLICT (user_id, skill_id) DO NOTHING`,
        [id, skillId]
      );
    }
  }

  const all = await listUsers();
  const updated = all.find((u) => u.id === id);
  if (!updated) throw new Error(`Потребител с ID=${id} не е намерен.`);
  return updated;
}

export async function deleteUser(id: number): Promise<void> {
  const res = await sqlQuery(`DELETE FROM users WHERE id = $1 RETURNING id`, [id]);
  if (res.rowCount === 0) throw new Error(`Потребител с ID=${id} не е намерен.`);
}

// ============================================================================
// 4a. CRUD за таблица ROLES (само за роли с can_manage_users)
// ============================================================================
export async function listRoles(): Promise<Role[]> {
  const res = await sqlQuery<Role>(
    `SELECT id, code, name, description,
            can_manage_users, can_manage_projects, can_edit_tasks, can_view_reports,
            created_at::TEXT AS created_at
       FROM roles
      ORDER BY id ASC`
  );
  return res.rows;
}

export async function createRole(data: {
  code: string;
  name: string;
  description?: string | null;
  can_manage_users?: boolean;
  can_manage_projects?: boolean;
  can_edit_tasks?: boolean;
  can_view_reports?: boolean;
}): Promise<Role> {
  const cleanCode = data.code.trim().toLowerCase().replace(/\s+/g, "_");
  const res = await sqlQuery<Role>(
    `INSERT INTO roles (
       code, name, description,
       can_manage_users, can_manage_projects, can_edit_tasks, can_view_reports
     )
     VALUES ($1, $2, $3, COALESCE($4, FALSE), COALESCE($5, FALSE), COALESCE($6, FALSE), COALESCE($7, TRUE))
     RETURNING id, code, name, description,
               can_manage_users, can_manage_projects, can_edit_tasks, can_view_reports,
               created_at::TEXT AS created_at`,
    [
      cleanCode,
      data.name.trim(),
      data.description?.trim() || null,
      data.can_manage_users ?? false,
      data.can_manage_projects ?? false,
      data.can_edit_tasks ?? false,
      data.can_view_reports ?? true,
    ]
  );
  return res.rows[0];
}

export async function updateRole(
  id: number,
  data: {
    code?: string;
    name?: string;
    description?: string | null;
    can_manage_users?: boolean;
    can_manage_projects?: boolean;
    can_edit_tasks?: boolean;
    can_view_reports?: boolean;
  }
): Promise<Role> {
  const existing = await sqlQuery<{ code: string }>(`SELECT code FROM roles WHERE id = $1`, [id]);
  if (!existing.rows[0]) throw new Error(`Роля с ID=${id} не е намерена.`);
  const isAdminRole = existing.rows[0].code === "admin";
  if (isAdminRole && data.code && data.code.trim().toLowerCase() !== "admin") {
    throw new Error("Кодът на системната роля 'admin' не може да бъде променян.");
  }
  if (isAdminRole && data.can_manage_users === false) {
    throw new Error("Правото за управление на потребители и роли не може да бъде премахнато от 'admin'.");
  }

  const cleanCode =
    data.code !== undefined ? data.code.trim().toLowerCase().replace(/\s+/g, "_") : null;

  const res = await sqlQuery<Role>(
    `UPDATE roles
        SET code                = COALESCE($2, code),
            name                = COALESCE($3, name),
            description         = CASE WHEN $4::BOOLEAN THEN $5 ELSE description END,
            can_manage_users    = COALESCE($6, can_manage_users),
            can_manage_projects = COALESCE($7, can_manage_projects),
            can_edit_tasks      = COALESCE($8, can_edit_tasks),
            can_view_reports    = COALESCE($9, can_view_reports)
      WHERE id = $1
     RETURNING id, code, name, description,
               can_manage_users, can_manage_projects, can_edit_tasks, can_view_reports,
               created_at::TEXT AS created_at`,
    [
      id,
      cleanCode,
      data.name !== undefined ? data.name.trim() : null,
      data.description !== undefined,
      data.description?.trim() || null,
      data.can_manage_users ?? null,
      data.can_manage_projects ?? null,
      data.can_edit_tasks ?? null,
      data.can_view_reports ?? null,
    ]
  );
  return res.rows[0];
}

export async function deleteRole(id: number): Promise<void> {
  const existing = await sqlQuery<{ code: string }>(`SELECT code FROM roles WHERE id = $1`, [id]);
  if (!existing.rows[0]) throw new Error(`Роля с ID=${id} не е намерена.`);
  if (existing.rows[0].code === "admin") {
    throw new Error("Системната роля 'admin' не може да бъде изтрита.");
  }
  const res = await sqlQuery(`DELETE FROM roles WHERE id = $1 RETURNING id`, [id]);
  if (res.rowCount === 0) throw new Error(`Роля с ID=${id} не е намерена.`);
}

// ============================================================================
// 4b. CRUD за таблица SKILLS
// ============================================================================
export async function listSkills(): Promise<Skill[]> {
  const res = await sqlQuery<Skill>(
    `SELECT id, name, color, created_at::TEXT AS created_at FROM skills ORDER BY name ASC`
  );
  return res.rows;
}

export async function createSkill(data: { name: string; color: string }): Promise<Skill> {
  const res = await sqlQuery<Skill>(
    `INSERT INTO skills (name, color)
     VALUES ($1, $2)
     RETURNING id, name, color, created_at::TEXT AS created_at`,
    [data.name.trim(), data.color]
  );
  return res.rows[0];
}

export async function updateSkill(
  id: number,
  data: { name?: string; color?: string }
): Promise<Skill> {
  const res = await sqlQuery<Skill>(
    `UPDATE skills
        SET name  = COALESCE($2, name),
            color = COALESCE($3, color)
      WHERE id = $1
     RETURNING id, name, color, created_at::TEXT AS created_at`,
    [id, data.name !== undefined ? data.name.trim() : null, data.color ?? null]
  );
  if (!res.rows[0]) throw new Error(`Умение с ID=${id} не е намерено.`);
  return res.rows[0];
}

export async function deleteSkill(id: number): Promise<void> {
  const res = await sqlQuery(`DELETE FROM skills WHERE id = $1 RETURNING id`, [id]);
  if (res.rowCount === 0) throw new Error(`Умение с ID=${id} не е намерено.`);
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
      display_width_pct: number;
      display_align: ResourceAlign;
      created_at: string;
    }>(
      `SELECT id, task_id, name, resource_type, description, display_width_pct,
              display_align, created_at::TEXT AS created_at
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
              (u.first_name || ' ' || u.last_name) AS user_full_name,
              u.email AS user_email,
              rl.name AS user_role,
              u.avatar_url AS user_avatar_url
         FROM task_assignments ta
         INNER JOIN users u  ON u.id = ta.user_id
         INNER JOIN roles rl ON rl.id = u.role_id
        WHERE ta.task_id = ANY($1::INTEGER[])
        ORDER BY u.first_name ASC, u.last_name ASC`,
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
            (u.first_name || ' ' || u.last_name) AS user_full_name,
            u.email AS user_email,
            rl.name AS user_role,
            t.title AS task_title, p.name AS project_name
       FROM task_assignments ta
       INNER JOIN users u    ON u.id = ta.user_id
       INNER JOIN roles rl   ON rl.id = u.role_id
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
  display_width_pct?: number;
  display_align?: ResourceAlign;
  file_name: string;
  file_url: string;
  file_size_kb?: number;
  mime_type?: string;
}): Promise<ResourceWithFiles> {
  const widthPct = Math.min(100, Math.max(0, Math.round(data.display_width_pct ?? 100)));
  const align: ResourceAlign =
    data.display_align === "center" || data.display_align === "right"
      ? data.display_align
      : "left";
  const cleanName = data.name.trim().length >= 2 ? data.name.trim() : data.file_name.trim() || "Ресурс";

  const resInsert = await sqlQuery<{
    id: number;
    task_id: number;
    name: string;
    resource_type: ResourceType;
    description: string | null;
    display_width_pct: number;
    display_align: ResourceAlign;
    created_at: string;
  }>(
    `INSERT INTO resources (task_id, name, resource_type, description, display_width_pct, display_align)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, task_id, name, resource_type, description, display_width_pct,
               display_align, created_at::TEXT AS created_at`,
    [data.task_id, cleanName, data.resource_type, data.description?.trim() || null, widthPct, align]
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

export async function updateResource(
  resourceId: number,
  data: {
    name?: string;
    description?: string | null;
    display_width_pct?: number;
    display_align?: ResourceAlign;
  }
): Promise<void> {
  const widthPct =
    data.display_width_pct !== undefined
      ? Math.min(100, Math.max(0, Math.round(data.display_width_pct)))
      : null;
  const align =
    data.display_align === "left" ||
    data.display_align === "center" ||
    data.display_align === "right"
      ? data.display_align
      : null;

  await sqlQuery(
    `UPDATE resources
        SET name              = COALESCE($2, name),
            description       = CASE WHEN $3::BOOLEAN THEN $4 ELSE description END,
            display_width_pct = COALESCE($5, display_width_pct),
            display_align     = COALESCE($6, display_align)
      WHERE id = $1`,
    [
      resourceId,
      data.name !== undefined ? data.name.trim() : null,
      data.description !== undefined,
      data.description?.trim() || null,
      widthPct,
      align,
    ]
  );
}

export async function getResourceFileUrls(resourceId: number): Promise<string[]> {
  const res = await sqlQuery<{ file_url: string }>(
    `SELECT file_url FROM files WHERE resource_id = $1`,
    [resourceId]
  );
  return res.rows.map((r) => r.file_url);
}

export async function deleteResource(resourceId: number): Promise<void> {
  await sqlQuery(`DELETE FROM resources WHERE id = $1`, [resourceId]);
}
