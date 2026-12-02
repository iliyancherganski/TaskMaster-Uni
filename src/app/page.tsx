"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { Navbar, AppSection } from "@/components/navbar/Navbar";
import { KanbanFilterBar } from "@/components/filters/KanbanFilterBar";
import { KanbanBoard } from "@/components/kanban/KanbanBoard";
import { FolderExplorerView } from "@/components/explorer/FolderExplorerView";
import { ReportsView } from "@/components/reports/ReportsView";
import { ProceduresView } from "@/components/procedures/ProceduresView";
import { AdminCrudView } from "@/components/admin/AdminCrudView";
import { TaskModal } from "@/components/tasks/TaskModal";
import { ColumnModal } from "@/components/kanban/ColumnModal";
import { ProjectModal } from "@/components/projects/ProjectModal";
import { Button } from "@/components/ui/button";
import {
  Project,
  Status,
  Tag,
  TaskWithDetails,
  User,
} from "@/types/database.types";
import { api } from "@/lib/api-client";
import { Database, Loader2, RefreshCw } from "lucide-react";

export default function TaskMasterUniPage() {
  const [connected, setConnected] = useState(false);
  const [dbName, setDbName] = useState<string | undefined>();
  const [pgVersion, setPgVersion] = useState<string | undefined>();
  const [dbError, setDbError] = useState<string | undefined>();
  const [isLoading, setIsLoading] = useState(true);

  const [projects, setProjects] = useState<Project[]>([]);
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [tasks, setTasks] = useState<TaskWithDetails[]>([]);
  const [allTasks, setAllTasks] = useState<TaskWithDetails[]>([]);
  const [archivedTasks, setArchivedTasks] = useState<TaskWithDetails[]>([]);

  // Navigation
  const [currentSection, setCurrentSection] = useState<AppSection>("board");
  const [viewMode, setViewMode] = useState<"kanban" | "folder">("kanban");

  // Filters
  const [selectedProjectId, setSelectedProjectId] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedAssigneeId, setSelectedAssigneeId] = useState("all");
  const [selectedTagId, setSelectedTagId] = useState("all");
  const [selectedPriority, setSelectedPriority] = useState("all");

  // Modals
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskWithDetails | null>(null);
  const [defaultStatusId, setDefaultStatusId] = useState<number | undefined>();
  const [defaultParentTaskId, setDefaultParentTaskId] = useState<number | null>(null);

  const [isColumnModalOpen, setIsColumnModalOpen] = useState(false);
  const [editingStatus, setEditingStatus] = useState<Status | null>(null);

  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  const loadData = useCallback(async () => {
    try {
      const data = await api.getBoard();
      setConnected(data.connected);
      setDbName(data.dbName);
      setPgVersion(data.pgVersion);
      setDbError(data.error);
      setProjects(data.projects || []);
      setStatuses(data.statuses || []);
      setUsers(data.users || []);
      setTags(data.tags || []);
      setTasks(data.tasks || []);
      setAllTasks(data.allTasks || []);
      setArchivedTasks(data.archivedTasks || []);
    } catch (err: unknown) {
      setConnected(false);
      setDbError(err instanceof Error ? err.message : "Грешка при зареждане");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = task.title.toLowerCase().includes(q);
        const matchDesc = task.description?.toLowerCase().includes(q) ?? false;
        if (!matchTitle && !matchDesc) return false;
      }
      if (selectedProjectId !== "all" && String(task.project_id) !== selectedProjectId) {
        return false;
      }
      if (selectedAssigneeId !== "all") {
        if (!task.assignments.some((a) => String(a.user_id) === selectedAssigneeId)) return false;
      }
      if (selectedTagId !== "all") {
        if (!task.tags.some((t) => String(t.id) === selectedTagId)) return false;
      }
      if (selectedPriority !== "all" && task.priority !== selectedPriority) {
        return false;
      }
      return true;
    });
  }, [tasks, searchQuery, selectedProjectId, selectedAssigneeId, selectedTagId, selectedPriority]);

  const completedCount = useMemo(() => {
    const doneIds = new Set(statuses.filter((s) => s.is_done).map((s) => s.id));
    return filteredTasks.filter((t) => doneIds.has(t.status_id)).length;
  }, [filteredTasks, statuses]);

  // Task handlers
  const handleOpenCreateTask = (statusId?: number, parentTaskId?: number) => {
    setEditingTask(null);
    setDefaultStatusId(statusId ?? statuses[0]?.id);
    setDefaultParentTaskId(parentTaskId ?? null);
    setIsTaskModalOpen(true);
  };

  const handleOpenEditTask = (task: TaskWithDetails) => {
    setEditingTask(task);
    setDefaultStatusId(task.status_id);
    setDefaultParentTaskId(task.parent_task_id);
    setIsTaskModalOpen(true);
  };

  const handleArchiveTask = async (taskId: number) => {
    if (!confirm("Архивиране на задачата (Soft Delete чрез sp_archive_or_delete_task)?")) return;
    await api.deleteOrArchiveTask(taskId, false);
    await loadData();
  };

  const handleDeleteTask = async (taskId: number) => {
    if (!confirm("Окончателно изтриване на задачата и подзадачите й (Hard Delete)?")) return;
    await api.deleteOrArchiveTask(taskId, true);
    await loadData();
  };

  // Column (Status) handlers
  const handleSaveColumn = async (data: {
    name: string;
    color: string;
    description?: string;
    is_done?: boolean;
  }) => {
    if (editingStatus) {
      await api.updateStatus(editingStatus.id, data);
    } else {
      await api.createStatus({ ...data, position: statuses.length });
    }
    await loadData();
  };

  const handleDeleteColumn = async (statusId: number) => {
    if (!confirm("Изтриване на тази статус колона? (Невъзможно, ако има задачи с този статус заради FK ON DELETE RESTRICT)")) {
      return;
    }
    try {
      await api.deleteStatus(statusId);
      await loadData();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Грешка при изтриване на статус");
    }
  };

  // Project handlers
  const handleSaveProject = async (data: {
    name: string;
    description?: string;
    budget: number;
    start_date: string;
  }) => {
    if (editingProject) {
      await api.updateProject(editingProject.id, data);
    } else {
      const created = await api.createProject(data);
      setSelectedProjectId(String(created.id));
    }
    await loadData();
  };

  const handleDeleteProject = async (proj: Project) => {
    if (!confirm(`Изтриване на проект "${proj.name}" и всички негови задачи (ON DELETE CASCADE)?`)) {
      return;
    }
    await api.deleteProject(proj.id);
    setSelectedProjectId("all");
    await loadData();
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-xs font-medium">Свързване с PostgreSQL...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar
        connected={connected}
        dbName={dbName}
        pgVersion={pgVersion}
        dbError={dbError}
        users={users}
        projects={projects}
        selectedProjectId={selectedProjectId}
        onProjectChange={setSelectedProjectId}
        onNewProject={() => {
          setEditingProject(null);
          setIsProjectModalOpen(true);
        }}
        onEditProject={(proj) => {
          setEditingProject(proj);
          setIsProjectModalOpen(true);
        }}
        onDeleteProject={handleDeleteProject}
        currentSection={currentSection}
        onSectionChange={setCurrentSection}
      />

      <main className="flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-6 pb-8">
        {!connected ? (
          <div className="my-10 max-w-2xl mx-auto rounded-2xl border border-amber-500/40 bg-card p-6 space-y-4 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
                <Database className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold">Няма активна връзка към PostgreSQL</h2>
                <p className="text-xs text-muted-foreground">
                  Приложението използва чисти SQL заявки чрез <code>pg</code> без ORM. Стартирайте PostgreSQL и изпълнете SQL скриптовете:
                </p>
              </div>
            </div>

            {dbError && (
              <div className="rounded-lg bg-destructive/10 p-3 text-xs font-mono text-destructive break-all">
                {dbError}
              </div>
            )}

            <pre className="p-3.5 rounded-xl bg-slate-950 text-emerald-300 font-mono text-xs overflow-x-auto leading-relaxed">
{`psql -U postgres -c "CREATE DATABASE taskmaster_uni;"
psql -U postgres -d taskmaster_uni -f database/01_schema.sql
psql -U postgres -d taskmaster_uni -f database/02_seed_data.sql
psql -U postgres -d taskmaster_uni -f database/03_stored_procedures.sql`}
            </pre>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-muted-foreground">
                Конфигурирайте <code>DATABASE_URL</code> в <code>.env.local</code>
              </span>
              <Button size="sm" onClick={loadData} className="gap-1.5 text-xs">
                <RefreshCw className="h-3.5 w-3.5" /> Провери отново
              </Button>
            </div>
          </div>
        ) : (
          <>
            {currentSection === "board" && (
              <>
                <KanbanFilterBar
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  selectedAssigneeId={selectedAssigneeId}
                  onAssigneeChange={setSelectedAssigneeId}
                  selectedTagId={selectedTagId}
                  onTagChange={setSelectedTagId}
                  selectedPriority={selectedPriority}
                  onPriorityChange={setSelectedPriority}
                  tags={tags}
                  users={users}
                  totalTasks={filteredTasks.length}
                  completedTasks={completedCount}
                  onResetFilters={() => {
                    setSearchQuery("");
                    setSelectedAssigneeId("all");
                    setSelectedTagId("all");
                    setSelectedPriority("all");
                  }}
                  onNewTask={() => handleOpenCreateTask()}
                  viewMode={viewMode}
                  onViewModeChange={setViewMode}
                />

                <div className="pt-3">
                  {viewMode === "kanban" ? (
                    <KanbanBoard
                      statuses={statuses}
                      tasks={filteredTasks}
                      onTasksChange={setTasks}
                      onAddTask={(statusId) => handleOpenCreateTask(statusId)}
                      onEditTask={handleOpenEditTask}
                      onArchiveTask={handleArchiveTask}
                      onDeleteTask={handleDeleteTask}
                      onEditColumn={(s) => {
                        setEditingStatus(s);
                        setIsColumnModalOpen(true);
                      }}
                      onDeleteColumn={handleDeleteColumn}
                      onAddColumn={() => {
                        setEditingStatus(null);
                        setIsColumnModalOpen(true);
                      }}
                      onOpenSubtask={handleOpenEditTask}
                    />
                  ) : (
                    <FolderExplorerView
                      tasks={filteredTasks}
                      statuses={statuses}
                      onOpenTask={handleOpenEditTask}
                      onAddTask={handleOpenCreateTask}
                      onDeleteTask={handleDeleteTask}
                    />
                  )}
                </div>
              </>
            )}

            {currentSection === "reports" && (
              <ReportsView
                projects={projects}
                statuses={statuses}
                users={users}
                tags={tags}
              />
            )}

            {currentSection === "procedures" && (
              <ProceduresView
                projects={projects}
                statuses={statuses}
                users={users}
                tags={tags}
                allTasks={allTasks}
                onRefresh={loadData}
              />
            )}

            {currentSection === "admin" && (
              <AdminCrudView
                users={users}
                tags={tags}
                projects={projects}
                statuses={statuses}
                allTasks={allTasks}
                archivedTasks={archivedTasks}
                onRefresh={loadData}
              />
            )}
          </>
        )}
      </main>

      {/* Modals */}
      <TaskModal
        isOpen={isTaskModalOpen}
        onClose={() => setIsTaskModalOpen(false)}
        task={editingTask}
        defaultStatusId={defaultStatusId}
        defaultParentTaskId={defaultParentTaskId}
        defaultProjectId={selectedProjectId !== "all" ? Number(selectedProjectId) : undefined}
        allTasks={allTasks}
        statuses={statuses}
        projects={projects}
        tags={tags}
        users={users}
        onRefresh={loadData}
        onNavigateToTask={(t) => setEditingTask(t)}
      />

      <ColumnModal
        isOpen={isColumnModalOpen}
        onClose={() => setIsColumnModalOpen(false)}
        status={editingStatus}
        onSave={handleSaveColumn}
      />

      <ProjectModal
        isOpen={isProjectModalOpen}
        onClose={() => setIsProjectModalOpen(false)}
        project={editingProject}
        onSave={handleSaveProject}
      />
    </div>
  );
}
