// ============================================================================
// TaskMaster-Uni — TypeScript модели за 9-те нормализирани PostgreSQL таблици
// ============================================================================

export type UserRole = "admin" | "manager" | "developer" | "designer" | "qa";
export type TaskPriority = "low" | "medium" | "high" | "critical";
export type AssignmentRole = "owner" | "assignee" | "reviewer";
export type ResourceType = "document" | "image" | "link" | "archive" | "other";

export interface Project {
  id: number;
  name: string;
  description: string | null;
  budget: number;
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
  full_name: string;
  email: string;
  role: UserRole;
  avatar_url: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Tag {
  id: number;
  name: string;
  color: string;
  description: string | null;
  created_at: string;
}

export interface Task {
  id: number;
  title: string;
  description: string | null;
  project_id: number;
  status_id: number;
  parent_task_id: number | null;
  priority: TaskPriority;
  estimated_hours: number;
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
  allocated_hours: number;
  assigned_at: string;
  // Joined fields for display
  user_full_name?: string;
  user_email?: string;
  user_role?: UserRole;
  user_avatar_url?: string | null;
  task_title?: string;
  project_name?: string;
}

export interface TaskTagLink {
  task_id: number;
  tag_id: number;
  assigned_at: string;
  // Joined fields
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
