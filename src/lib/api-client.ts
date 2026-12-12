// ============================================================================
// TaskMaster-Uni — Клиентски HTTP слой към Next.js API маршрутите (PostgreSQL)
// ============================================================================

import {
  AssignmentRole,
  BoardPayload,
  Project,
  ReportResponse,
  ResourceAlign,
  ResourceType,
  ResourceWithFiles,
  Role,
  Skill,
  Status,
  Tag,
  TaskAssignment,
  TaskTagLink,
  TaskWithDetails,
  User,
} from "@/types/database.types";

async function apiFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data as T;
}

export const api = {
  // Auth
  getMe: () => apiFetch<{ user: User | null; skills: Skill[]; error?: string }>("/api/auth/me"),
  login: (email: string, password: string) =>
    apiFetch<{ user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  register: (body: {
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    password: string;
    skill_ids?: number[];
  }) =>
    apiFetch<{ user: User }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  logout: () => apiFetch<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),

  // Board (SQL филтрация на задачите в PostgreSQL)
  getBoard: (filters?: {
    projectId?: string;
    userId?: string;
    tagId?: string;
    search?: string;
    includeArchived?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (filters?.projectId && filters.projectId !== "all") qs.set("projectId", filters.projectId);
    if (filters?.userId && filters.userId !== "all") qs.set("userId", filters.userId);
    if (filters?.tagId && filters.tagId !== "all") qs.set("tagId", filters.tagId);
    if (filters?.search?.trim()) qs.set("search", filters.search.trim());
    if (filters?.includeArchived) qs.set("includeArchived", "true");
    const queryStr = qs.toString();
    return apiFetch<BoardPayload>(queryStr ? `/api/board?${queryStr}` : "/api/board");
  },

  // Projects CRUD
  createProject: (body: { name: string; description?: string; start_date?: string }) =>
    apiFetch<Project>("/api/projects", { method: "POST", body: JSON.stringify(body) }),
  updateProject: (
    id: number,
    body: { name?: string; description?: string | null; start_date?: string; is_archived?: boolean }
  ) => apiFetch<Project>(`/api/projects/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteProject: (id: number) => apiFetch<{ deleted: boolean }>(`/api/projects/${id}`, { method: "DELETE" }),

  // Statuses CRUD
  createStatus: (body: { name: string; color: string; description?: string; position?: number; is_done?: boolean }) =>
    apiFetch<Status>("/api/statuses", { method: "POST", body: JSON.stringify(body) }),
  updateStatus: (
    id: number,
    body: { name?: string; color?: string; description?: string | null; position?: number; is_done?: boolean }
  ) => apiFetch<Status>(`/api/statuses/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteStatus: (id: number) => apiFetch<{ deleted: boolean }>(`/api/statuses/${id}`, { method: "DELETE" }),

  // Users CRUD + SQL филтрация по име, роля и умение
  listUsers: (filters?: {
    search?: string;
    roleId?: string;
    skillId?: string;
    activeOnly?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (filters?.search?.trim()) qs.set("search", filters.search.trim());
    if (filters?.roleId && filters.roleId !== "all") qs.set("roleId", filters.roleId);
    if (filters?.skillId && filters.skillId !== "all") qs.set("skillId", filters.skillId);
    if (filters?.activeOnly) qs.set("activeOnly", "true");
    const queryStr = qs.toString();
    return apiFetch<User[]>(queryStr ? `/api/users?${queryStr}` : "/api/users");
  },
  createUser: (body: {
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    password: string;
    role_id: number;
    avatar_url?: string | null;
    is_active?: boolean;
    skill_ids?: number[];
  }) => apiFetch<User>("/api/users", { method: "POST", body: JSON.stringify(body) }),
  updateUser: (
    id: number,
    body: {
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
  ) => apiFetch<User>(`/api/users/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteUser: (id: number) => apiFetch<{ deleted: boolean }>(`/api/users/${id}`, { method: "DELETE" }),
  uploadUserAvatar: async (id: number, file: File): Promise<User> => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`/api/users/${id}/avatar`, {
      method: "POST",
      body: fd,
      cache: "no-store",
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || `HTTP ${res.status}`);
    }
    return data as User;
  },
  deleteUserAvatar: (id: number) =>
    apiFetch<User>(`/api/users/${id}/avatar`, { method: "DELETE" }),
  getUserMetrics: (id: number, assignmentRole?: string) => {
    const qs =
      assignmentRole && assignmentRole !== "all"
        ? `?assignmentRole=${encodeURIComponent(assignmentRole)}`
        : "";
    return apiFetch<{
      user_full_name: string;
      user_role: string;
      total_tasks: number;
      completed_tasks: number;
      overdue_tasks: number;
      earliest_due: string | null;
    }>(`/api/users/${id}/metrics${qs}`);
  },

  // Roles CRUD (Administrator / can_manage_users)
  createRole: (body: {
    code: string;
    name: string;
    description?: string | null;
    can_manage_users?: boolean;
    can_manage_projects?: boolean;
    can_edit_tasks?: boolean;
    can_view_reports?: boolean;
  }) => apiFetch<Role>("/api/roles", { method: "POST", body: JSON.stringify(body) }),
  updateRole: (
    id: number,
    body: {
      code?: string;
      name?: string;
      description?: string | null;
      can_manage_users?: boolean;
      can_manage_projects?: boolean;
      can_edit_tasks?: boolean;
      can_view_reports?: boolean;
    }
  ) => apiFetch<Role>(`/api/roles/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteRole: (id: number) => apiFetch<{ deleted: boolean }>(`/api/roles/${id}`, { method: "DELETE" }),

  // Skills CRUD
  createSkill: (body: { name: string; color: string }) =>
    apiFetch<Skill>("/api/skills", { method: "POST", body: JSON.stringify(body) }),
  updateSkill: (id: number, body: { name?: string; color?: string }) =>
    apiFetch<Skill>(`/api/skills/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteSkill: (id: number) => apiFetch<{ deleted: boolean }>(`/api/skills/${id}`, { method: "DELETE" }),

  // Tags CRUD
  createTag: (body: { name: string; color: string }) =>
    apiFetch<Tag>("/api/tags", { method: "POST", body: JSON.stringify(body) }),
  updateTag: (id: number, body: { name?: string; color?: string }) =>
    apiFetch<Tag>(`/api/tags/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteTag: (id: number) => apiFetch<{ deleted: boolean }>(`/api/tags/${id}`, { method: "DELETE" }),

  // Tasks CRUD (GET /api/tasks/[id], sp_upsert_task & sp_archive_or_delete_task)
  getTask: (id: number) => apiFetch<TaskWithDetails>(`/api/tasks/${id}`),

  createTask: (body: {
    title: string;
    description?: string | null;
    project_id: number;
    status_id: number;
    parent_task_id?: number | null;
    budget_eur?: number;
    due_date?: string | null;
    tag_ids?: number[];
    assignments?: { user_id: number; assignment_role: AssignmentRole }[];
  }) => apiFetch<{ task_id: number; action_result: string }>("/api/tasks", { method: "POST", body: JSON.stringify(body) }),

  updateTask: (
    id: number,
    body: {
      title: string;
      description?: string | null;
      project_id: number;
      status_id: number;
      parent_task_id?: number | null;
      budget_eur?: number;
      due_date?: string | null;
      tag_ids?: number[];
      assignments?: { user_id: number; assignment_role: AssignmentRole }[];
    }
  ) => apiFetch<{ task_id: number; action_result: string }>(`/api/tasks/${id}`, { method: "PATCH", body: JSON.stringify(body) }),

  moveTask: (id: number, status_id: number, position: number) =>
    apiFetch<{ moved: boolean }>(`/api/tasks/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ mode: "move", status_id, position }),
    }),

  restoreTask: (id: number) =>
    apiFetch<{ restored: boolean }>(`/api/tasks/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ mode: "restore" }),
    }),

  deleteOrArchiveTask: (id: number, hardDelete: boolean) =>
    apiFetch<{ affected_count: number; message: string }>(
      `/api/tasks/${id}?hard=${hardDelete ? "true" : "false"}`,
      { method: "DELETE" }
    ),

  // Junction: TaskAssignments
  listAssignments: () => apiFetch<TaskAssignment[]>("/api/assignments"),
  addAssignment: (body: { task_id: number; user_id: number; assignment_role: AssignmentRole }) =>
    apiFetch<TaskAssignment>("/api/assignments", { method: "POST", body: JSON.stringify(body) }),
  removeAssignment: (taskId: number, userId: number) =>
    apiFetch<{ deleted: boolean }>(`/api/assignments?taskId=${taskId}&userId=${userId}`, { method: "DELETE" }),

  // Junction: TaskTags
  listTaskTags: () => apiFetch<TaskTagLink[]>("/api/task-tags"),
  addTaskTag: (task_id: number, tag_id: number) =>
    apiFetch<TaskTagLink>("/api/task-tags", { method: "POST", body: JSON.stringify({ task_id, tag_id }) }),
  removeTaskTag: (taskId: number, tagId: number) =>
    apiFetch<{ deleted: boolean }>(`/api/task-tags?taskId=${taskId}&tagId=${tagId}`, { method: "DELETE" }),

  // Resources + Files (вкл. Supabase Storage upload и display_width_pct)
  createResource: (body: {
    task_id: number;
    name?: string;
    resource_type: ResourceType;
    description?: string | null;
    display_width_pct?: number;
    file_name?: string;
    file_url: string;
    file_size_kb?: number;
    mime_type?: string;
  }) => apiFetch<ResourceWithFiles>("/api/resources", { method: "POST", body: JSON.stringify(body) }),
  uploadResourceFile: async (formData: FormData): Promise<ResourceWithFiles> => {
    const res = await fetch("/api/resources/upload", {
      method: "POST",
      body: formData,
      cache: "no-store",
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || `HTTP ${res.status}`);
    }
    return data as ResourceWithFiles;
  },
  updateResource: (
    id: number,
    body: {
      name?: string;
      description?: string | null;
      display_width_pct?: number;
      display_align?: ResourceAlign;
    }
  ) =>
    apiFetch<{ updated: boolean }>(`/api/resources/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  deleteResource: (id: number) => apiFetch<{ deleted: boolean }>(`/api/resources/${id}`, { method: "DELETE" }),

  // SQL Reports (9 reports)
  runReport: (reportId: string, query: Record<string, string | number | boolean | undefined>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== "" && v !== "all") {
        qs.set(k, String(v));
      }
    }
    return apiFetch<ReportResponse>(`/api/reports/${reportId}?${qs.toString()}`);
  },

  // Stored Procedures (5 procedures)
  runProcedure: <T = Record<string, unknown>>(procName: string, payload: Record<string, unknown>) =>
    apiFetch<T>(`/api/procedures/${procName}`, { method: "POST", body: JSON.stringify(payload) }),
};
