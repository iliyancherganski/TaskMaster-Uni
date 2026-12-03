// ============================================================================
// TaskMaster-Uni — Клиентски HTTP слой към Next.js API маршрутите (PostgreSQL)
// ============================================================================

import {
  AssignmentRole,
  BoardPayload,
  Project,
  ReportResponse,
  ResourceType,
  ResourceWithFiles,
  Status,
  Tag,
  TaskAssignment,
  TaskTagLink,
  TaskWithDetails,
  User,
  UserRole,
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

  // Users CRUD
  createUser: (body: { full_name: string; email: string; role: UserRole; avatar_url?: string | null; is_active?: boolean }) =>
    apiFetch<User>("/api/users", { method: "POST", body: JSON.stringify(body) }),
  updateUser: (
    id: number,
    body: { full_name?: string; email?: string; role?: UserRole; avatar_url?: string | null; is_active?: boolean }
  ) => apiFetch<User>(`/api/users/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  deleteUser: (id: number) => apiFetch<{ deleted: boolean }>(`/api/users/${id}`, { method: "DELETE" }),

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

  // Resources + Files
  createResource: (body: {
    task_id: number;
    name: string;
    resource_type: ResourceType;
    description?: string | null;
    file_name: string;
    file_url: string;
    file_size_kb?: number;
    mime_type?: string;
  }) => apiFetch<ResourceWithFiles>("/api/resources", { method: "POST", body: JSON.stringify(body) }),
  updateResource: (id: number, description: string | null) =>
    apiFetch<{ updated: boolean }>(`/api/resources/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ description }),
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
