"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { Sidebar, AppSection } from "@/components/navbar/Sidebar";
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

  const [currentSection, setCurrentSection] = useState<AppSection>("board");
  const [viewMode, setViewMode] = useState<"kanban" | "folder">("kanban");

  // Filters (изпращат се като SQL параметри към GET /api/board)
  const [selectedProjectId, setSelectedProjectId] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedAssigneeId, setSelectedAssigneeId] = useState("all");
  const [selectedTagId, setSelectedTagId] = useState("all");
  const [includeArchived, setIncludeArchived] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery), 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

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
      const data = await api.getBoard({
        projectId: selectedProjectId,
        userId: selectedAssigneeId,
        tagId: selectedTagId,
        search: debouncedSearch,
        includeArchived,
      });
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
  }, [selectedProjectId, selectedAssigneeId, selectedTagId, debouncedSearch, includeArchived]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const currentProject = useMemo(
    () =>
      selectedProjectId !== "all"
        ? projects.find((p) => String(p.id) === selectedProjectId) || null
        : null,
    [projects, selectedProjectId]
  );

  const completedCount = useMemo(() => {
    const doneIds = new Set(statuses.filter((s) => s.is_done).map((s) => s.id));
    return tasks.filter((t) => doneIds.has(t.status_id)).length;
  }, [tasks, statuses]);

  // Task handlers — при "Нова задача" parentTaskId е null; при "Нова подзадача" се задава автоматично!
  const handleOpenCreateTask = (statusId?: number, parentTaskId?: number) => {
    setEditingTask(null);
    setDefaultStatusId(statusId ?? statuses[0]?.id);
    setDefaultParentTaskId(parentTaskId ?? null);
    setIsTaskModalOpen(true);
  };

  const handleCreateSubtask = (parentTask: TaskWithDetails) => {
    setEditingTask(null);
    setDefaultStatusId(parentTask.status_id || statuses[0]?.id);
    setDefaultParentTaskId(parentTask.id);
    setIsTaskModalOpen(true);
  };

  const handleOpenTaskById = async (taskId: number) => {
    try {
      const freshTask = await api.getTask(taskId);
      setEditingTask(freshTask);
      setDefaultStatusId(freshTask.status_id);
      setDefaultParentTaskId(freshTask.parent_task_id);
      setIsTaskModalOpen(true);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Грешка при зареждане на задачата");
    }
  };

  const handleOpenEditTask = (task: TaskWithDetails) => {
    void handleOpenTaskById(task.id);
  };

  const handleArchiveTask = async (taskId: number) => {
    if (!confirm("Архивиране на задачата?")) return;
    await api.deleteOrArchiveTask(taskId, false);
    await loadData();
  };

  const handleDeleteTask = async (taskId: number) => {
    if (!confirm("Окончателно изтриване на задачата и подзадачите ѝ?")) return;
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
    if (!confirm("Изтриване на тази статус колона? (Невъзможно, ако има задачи с този статус.)")) {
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
    if (!confirm(`Изтриване на проект „${proj.name}“ и всички негови задачи?`)) {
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
    <div className="min-h-screen flex bg-background text-foreground">
      <Sidebar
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

      <main className="flex-1 min-w-0 px-4 sm:px-6 pb-8 overflow-x-hidden">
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
                <div className="pt-4 pb-2 border-b border-border/60">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="text-xl font-bold tracking-tight text-foreground">
                      {currentProject ? currentProject.name : "Всички проекти"}
                    </h1>
                    {currentProject?.is_archived && (
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                        Архивиран
                      </span>
                    )}
                    {currentProject?.start_date && (
                      <span className="text-xs text-muted-foreground font-mono">
                        • Начало: {currentProject.start_date.slice(0, 10)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 max-w-3xl">
                    {currentProject
                      ? currentProject.description || "Няма добавено описание за този проект."
                      : "Преглед на всички активни задачи и подзадачи във всички проекти."}
                  </p>
                </div>

                <KanbanFilterBar
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  selectedAssigneeId={selectedAssigneeId}
                  onAssigneeChange={setSelectedAssigneeId}
                  selectedTagId={selectedTagId}
                  onTagChange={setSelectedTagId}
                  includeArchived={includeArchived}
                  onIncludeArchivedChange={setIncludeArchived}
                  tags={tags}
                  users={users}
                  totalTasks={tasks.length}
                  completedTasks={completedCount}
                  onResetFilters={() => {
                    setSearchQuery("");
                    setDebouncedSearch("");
                    setSelectedAssigneeId("all");
                    setSelectedTagId("all");
                    setIncludeArchived(false);
                  }}
                  onNewTask={() => handleOpenCreateTask()}
                  viewMode={viewMode}
                  onViewModeChange={setViewMode}
                />

                <div className="pt-3">
                  {viewMode === "kanban" ? (
                    <KanbanBoard
                      statuses={statuses}
                      tasks={tasks}
                      onTasksChange={setTasks}
                      onAddTask={(statusId) => handleOpenCreateTask(statusId)}
                      onAddSubtask={handleCreateSubtask}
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
                      tasks={tasks}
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
                onOpenTaskById={(taskId) => void handleOpenTaskById(taskId)}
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
        onNavigateToTaskById={(taskId) => void handleOpenTaskById(taskId)}
        onCreateSubtask={handleCreateSubtask}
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
