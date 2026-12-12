// ============================================================================
// TaskMaster-Uni — TypeScript модели за нормализираните PostgreSQL таблици
// ============================================================================

export type RoleCode = "admin" | "team_lead" | "developer" | "qa_engineer" | "viewer" | string;
export type RolePermission =
  | "can_manage_users"
  | "can_manage_projects"
  | "can_edit_tasks"
  | "can_view_reports";
export type AssignmentRole = "owner" | "assignee" | "reviewer";
export type ResourceType = "image" | "video" | "file" | "link";
export type ResourceAlign = "left" | "center" | "right";

export interface Role {
  id: number;
  code: RoleCode;
  name: string;
  description: string | null;
  can_manage_users: boolean;
  can_manage_projects: boolean;
  can_edit_tasks: boolean;
  can_view_reports: boolean;
  created_at: string;
}

export interface Skill {
  id: number;
  name: string;
  color: string;
  created_at: string;
}

export interface Project {
  id: number;
  name: string;
  description: string | null;
  start_date: string;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface Status {
  id: number;
  name: string;
  description: string | null;
  color: string;
  position: number;
  is_done: boolean;
  created_at: string;
}

export interface User {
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
  skills: Skill[];
}

export interface Tag {
  id: number;
  name: string;
  color: string;
  created_at: string;
}

export interface Task {
  id: number;
  title: string;
  description: string | null;
  project_id: number;
  status_id: number;
  parent_task_id: number | null;
  budget_eur: number;
  due_date: string | null;
  position: number;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface TaskAssignment {
  task_id: number;
  user_id: number;
  assignment_role: AssignmentRole;
  assigned_at: string;
  user_full_name?: string;
  user_email?: string;
  user_role?: string;
  user_avatar_url?: string | null;
  task_title?: string;
  project_name?: string;
}

export interface TaskTagLink {
  task_id: number;
  tag_id: number;
  assigned_at: string;
  tag_name?: string;
  tag_color?: string;
  task_title?: string;
  project_name?: string;
}

export interface FileAttachment {
  id: number;
  resource_id: number;
  file_name: string;
  file_url: string;
  file_size_kb: number;
  mime_type: string;
  uploaded_at: string;
}

export interface ResourceWithFiles {
  id: number;
  task_id: number;
  name: string;
  resource_type: ResourceType;
  description: string | null;
  display_width_pct: number;
  display_align: ResourceAlign;
  created_at: string;
  files: FileAttachment[];
}

export interface TaskWithDetails extends Task {
  project: Project | null;
  status: Status | null;
  tags: Tag[];
  assignments: TaskAssignment[];
  resources: ResourceWithFiles[];
  subtasks: TaskWithDetails[];
  breadcrumbs?: { id: number; title: string }[];
}

export interface BoardPayload {
  connected: boolean;
  dbName?: string;
  pgVersion?: string;
  error?: string;
  projects: Project[];
  statuses: Status[];
  roles: Role[];
  skills: Skill[];
  users: User[];
  tags: Tag[];
  tasks: TaskWithDetails[];
  allTasks: TaskWithDetails[];
  archivedTasks: TaskWithDetails[];
}

export interface ReportResponse {
  reportId: string;
  title: string;
  requirement: string;
  sql: string;
  params: unknown[];
  rowCount: number;
  rows: Record<string, unknown>[];
}
