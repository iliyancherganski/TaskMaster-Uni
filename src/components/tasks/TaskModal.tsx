"use client";

import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { UserCard } from "@/components/users/UserCard";
import { TaskResourcesSection } from "@/components/tasks/TaskResourcesSection";
import { getInitials } from "@/lib/utils";

function formatMonthDay(dateStr?: string | null): string | null {
  if (!dateStr) return null;
  const parts = dateStr.slice(0, 10).split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
import {
  AssignmentRole,
  Project,
  ResourceType,
  ResourceWithFiles,
  Role,
  Skill,
  Status,
  Tag,
  TaskWithDetails,
  User,
} from "@/types/database.types";
import { api } from "@/lib/api-client";
import {
  Loader2,
  Plus,
  Trash2,
  Archive,
  ExternalLink,
  Tag as TagIcon,
  Users as UsersIcon,
  GitBranch,
  CornerDownRight,
  ArrowUpLeft,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  FolderKanban,
  Search,
  UploadCloud,
  X,
} from "lucide-react";

interface TaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  task?: TaskWithDetails | null;
  defaultStatusId?: number;
  defaultParentTaskId?: number | null;
  defaultProjectId?: number;
  currentUser: User;
  canEditTasks: boolean;
  allTasks: TaskWithDetails[];
  statuses: Status[];
  projects: Project[];
  roles: Role[];
  skills: Skill[];
  tags: Tag[];
  users: User[];
  onRefresh: () => Promise<void>;
  onNavigateToTaskById: (taskId: number) => void;
  onCreateSubtask: (parentTask: TaskWithDetails) => void;
  onSelectUser?: (userId: number) => void;
}

export function TaskModal({
  isOpen,
  onClose,
  task,
  defaultStatusId,
  defaultParentTaskId,
  defaultProjectId,
  currentUser,
  canEditTasks,
  allTasks,
  statuses,
  projects,
  roles,
  skills,
  tags,
  users,
  onRefresh,
  onNavigateToTaskById,
  onCreateSubtask,
  onSelectUser,
}: TaskModalProps) {
  const isExisting = Boolean(task?.id);
  const isAssignedToCurrentUser = Boolean(
    task?.assignments?.some((a) => a.user_id === currentUser.id)
  );
  const canEditThisTask = !isExisting
    ? canEditTasks
    : canEditTasks || isAssignedToCurrentUser;
  const canHardDelete =
    currentUser.role_code === "admin" || currentUser.role_code === "team_lead";

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState<string>("");
  const [statusId, setStatusId] = useState<string>("");
  const [budgetEur, setBudgetEur] = useState<string>("0");
  const [dueDate, setDueDate] = useState<string>("");

  // Родителската задача се подразбира (null при "Нова задача", parent.id при "Нова подзадача")
  const implicitParentTaskId = isExisting
    ? task?.parent_task_id ?? null
    : defaultParentTaskId ?? null;

  const parentTaskObj = implicitParentTaskId
    ? allTasks.find((t) => t.id === implicitParentTaskId) || null
    : null;

  // Изчисляване на пълния йерархичен път: Проект / Родител / ... / Текуща задача
  const breadcrumbAncestors = React.useMemo<{ id: number; title: string }[]>(() => {
    // При съществуваща задача ползваме breadcrumbs директно от SQL заявката GET /api/tasks/[id]
    if (isExisting && task?.breadcrumbs && task.breadcrumbs.length > 0) {
      return task.breadcrumbs.slice(0, -1);
    }

    const chain: { id: number; title: string }[] = [];
    const visited = new Set<number>();
    let cursorId: number | null = isExisting
      ? task?.parent_task_id ?? null
      : defaultParentTaskId ?? null;

    while (cursorId !== null && !visited.has(cursorId)) {
      visited.add(cursorId);
      const found = allTasks.find((t) => t.id === cursorId);
      if (!found) break;
      chain.unshift({ id: found.id, title: found.title });
      cursorId = found.parent_task_id ?? null;
    }
    return chain;
  }, [allTasks, isExisting, task?.breadcrumbs, task?.parent_task_id, defaultParentTaskId]);

  const currentProjectObj = React.useMemo(() => {
    const targetPid = parentTaskObj?.project_id ?? (projectId ? Number(projectId) : task?.project_id);
    return projects.find((p) => p.id === targetPid) || null;
  }, [projects, parentTaskObj?.project_id, projectId, task?.project_id]);

  const [selectedTagIds, setSelectedTagIds] = useState<number[]>([]);
  const [assignments, setAssignments] = useState<
    { user_id: number; assignment_role: AssignmentRole }[]
  >([]);
  const [resources, setResources] = useState<ResourceWithFiles[]>([]);

  // Quick Add Tag
  const [showNewTag, setShowNewTag] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState("#3b82f6");

  // Upload / Drag-and-drop state for resources
  const [isUploadingResource, setIsUploadingResource] = useState(false);
  const [isModalDragging, setIsModalDragging] = useState(false);
  const dragDepthRef = React.useRef(0);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // SQL User Filter state (по име, роля и умение)
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("all");
  const [userSkillFilter, setUserSkillFilter] = useState("all");
  const [filteredUsers, setFilteredUsers] = useState<User[]>(users);
  const [isFilteringUsers, setIsFilteringUsers] = useState(false);

  const activeProjects = projects.filter((p) => !p.is_archived || p.id === task?.project_id);
  const sortedTags = React.useMemo(
    () => [...tags].sort((a, b) => a.name.localeCompare(b.name, "bg")),
    [tags]
  );

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setFeedback(null);
    setShowNewTag(false);
    setIsModalDragging(false);
    dragDepthRef.current = 0;
    setUserSearch("");
    setUserRoleFilter("all");
    setUserSkillFilter("all");
    setFilteredUsers(users);

    if (task) {
      setTitle(task.title);
      setDescription(task.description || "");
      setProjectId(String(task.project_id));
      setStatusId(String(task.status_id));
      setBudgetEur(String(task.budget_eur ?? 0));
      setDueDate(task.due_date ? task.due_date.slice(0, 10) : "");
      setSelectedTagIds(task.tags.map((t) => t.id));
      setAssignments(
        task.assignments.map((a) => ({
          user_id: a.user_id,
          assignment_role: a.assignment_role,
        }))
      );
      setResources(task.resources || []);
    } else {
      const parentObj = defaultParentTaskId
        ? allTasks.find((t) => t.id === defaultParentTaskId)
        : undefined;
      setTitle("");
      setDescription("");
      setProjectId(
        String(parentObj?.project_id || defaultProjectId || activeProjects[0]?.id || "")
      );
      setStatusId(String(defaultStatusId || statuses[0]?.id || ""));
      setBudgetEur("0");
      setDueDate("");
      setSelectedTagIds([]);
      setAssignments([]);
      setResources([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, task?.id, defaultStatusId, defaultParentTaskId, defaultProjectId]);

  // Филтрация на потребителите през SQL (GET /api/users?search=...&roleId=...&skillId=...)
  useEffect(() => {
    if (!isOpen) return;
    const hasFilter =
      userSearch.trim().length > 0 ||
      userRoleFilter !== "all" ||
      userSkillFilter !== "all";

    if (!hasFilter) {
      setFilteredUsers(users);
      setIsFilteringUsers(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsFilteringUsers(true);
      try {
        const res = await api.listUsers({
          search: userSearch.trim() || undefined,
          roleId: userRoleFilter !== "all" ? userRoleFilter : undefined,
          skillId: userSkillFilter !== "all" ? userSkillFilter : undefined,
        });
        if (!cancelled) setFilteredUsers(res);
      } catch {
        if (!cancelled) setFilteredUsers(users);
      } finally {
        if (!cancelled) setIsFilteringUsers(false);
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, userSearch, userRoleFilter, userSkillFilter, users]);

  const toggleTag = (id: number) => {
    setSelectedTagIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleAssignee = (userId: number) => {
    setAssignments((prev) => {
      if (prev.some((a) => a.user_id === userId)) {
        return prev.filter((a) => a.user_id !== userId);
      }
      return [...prev, { user_id: userId, assignment_role: "assignee" }];
    });
  };

  const updateAssignmentRole = (userId: number, role: AssignmentRole) => {
    setAssignments((prev) =>
      prev.map((a) => (a.user_id === userId ? { ...a, assignment_role: role } : a))
    );
  };

  const handleCreateQuickTag = async () => {
    if (newTagName.trim().length < 2) return;
    try {
      const created = await api.createTag({ name: newTagName.trim(), color: newTagColor });
      setSelectedTagIds((prev) => [...prev, created.id]);
      setNewTagName("");
      setShowNewTag(false);
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Грешка при създаване на таг");
    }
  };

  const handleUploadResourceFiles = async (
    files: File[],
    options?: { category?: ResourceType; name?: string; description?: string }
  ) => {
    dragDepthRef.current = 0;
    setIsModalDragging(false);
    if (!task?.id || files.length === 0) return;
    setIsUploadingResource(true);
    setError(null);
    try {
      const uploadedItems: ResourceWithFiles[] = [];
      for (const file of files) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("task_id", String(task.id));
        if (options?.category && options.category !== "link") {
          fd.append("resource_type", options.category);
        }
        if (options?.name && files.length === 1) {
          fd.append("name", options.name);
        }
        if (options?.description) {
          fd.append("description", options.description);
        }
        const created = await api.uploadResourceFile(fd);
        uploadedItems.push(created);
      }
      if (uploadedItems.length > 0) {
        setResources((prev) => [...uploadedItems.reverse(), ...prev]);
        await onRefresh();
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Грешка при качване на файла");
    } finally {
      setIsUploadingResource(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2) {
      setError("Заглавието трябва да съдържа поне 2 символа.");
      return;
    }
    setIsSubmitting(true);
    setError(null);
    setFeedback(null);

    try {
      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        project_id: parentTaskObj ? parentTaskObj.project_id : Number(projectId),
        status_id: Number(statusId),
        parent_task_id: implicitParentTaskId,
        budget_eur: Number(budgetEur) || 0,
        due_date: dueDate || null,
        tag_ids: selectedTagIds,
        assignments,
      };

      if (isExisting && task) {
        const res = await api.updateTask(task.id, payload);
        setFeedback(res.action_result);
      } else {
        const res = await api.createTask(payload);
        setFeedback(res.action_result);
      }

      await onRefresh();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Грешка при запис на задачата");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleArchiveOrDelete = async (hardDelete: boolean) => {
    if (!task) return;
    const msg = hardDelete
      ? `Окончателно изтриване на задача „${task.title}“ и подзадачите ѝ?`
      : `Архивиране на задача „${task.title}“ и подзадачите ѝ?`;
    if (!confirm(msg)) return;

    setIsSubmitting(true);
    setError(null);
    try {
      await api.deleteOrArchiveTask(task.id, hardDelete);
      await onRefresh();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Грешка при операцията");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Глобален reset при drop / dragend, за да не остава синьото поле активно
  useEffect(() => {
    if (!isModalDragging) return;
    const resetDrag = () => {
      dragDepthRef.current = 0;
      setIsModalDragging(false);
    };
    window.addEventListener("drop", resetDrag);
    window.addEventListener("dragend", resetDrag);
    return () => {
      window.removeEventListener("drop", resetDrag);
      window.removeEventListener("dragend", resetDrag);
    };
  }, [isModalDragging]);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent
        className="w-[95vw] sm:w-[85vw] lg:w-[75vw] max-w-none max-h-[90vh] p-0 overflow-hidden"
        onDragEnter={(e) => {
          if (!isExisting || !task || !canEditThisTask) return;
          if (!e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          dragDepthRef.current += 1;
          setIsModalDragging(true);
        }}
        onDragOver={(e) => {
          if (!isExisting || !task || !canEditThisTask) return;
          if (!e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
        }}
        onDragLeave={(e) => {
          if (!isExisting || !task || !canEditThisTask) return;
          e.preventDefault();
          dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
          if (dragDepthRef.current === 0) setIsModalDragging(false);
        }}
        onDrop={(e) => {
          dragDepthRef.current = 0;
          setIsModalDragging(false);
          if (!isExisting || !task || !canEditThisTask) return;
          if (!e.dataTransfer.files || e.dataTransfer.files.length === 0) return;
          e.preventDefault();
          void handleUploadResourceFiles(Array.from(e.dataTransfer.files));
        }}
      >
        {isModalDragging && (
          <div className="pointer-events-none absolute inset-3 z-50 rounded-2xl border-2 border-dashed border-primary bg-primary/10 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 text-primary">
            <UploadCloud className="h-10 w-10" />
            <span className="text-sm font-bold">
              Пуснете файла тук, за да го качите към задачата
            </span>
          </div>
        )}
        <div className="max-h-[90vh] overflow-y-auto p-6">
        <form onSubmit={handleSave} className="space-y-4">
          {/* Breadcrumb Path Bar: Проект / Родител / ... / Текуща задача */}
          <nav
            aria-label="Път на задачата"
            className="flex flex-wrap items-center gap-1 rounded-xl border border-border/70 bg-muted/40 px-3 py-2 text-xs text-muted-foreground pr-10"
          >
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground/80">
              <FolderKanban className="h-3.5 w-3.5 text-primary shrink-0" />
              <span>{currentProjectObj?.name || "Проект"}</span>
            </span>

            {breadcrumbAncestors.map((ancestor) => (
              <React.Fragment key={ancestor.id}>
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/60 shrink-0" />
                <button
                  type="button"
                  onClick={() => onNavigateToTaskById(ancestor.id)}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-muted hover:text-primary transition-colors cursor-pointer max-w-[200px] truncate"
                  title={`Отвори #${ancestor.id} ${ancestor.title}`}
                >
                  <span className="font-mono text-[10px] opacity-70">#{ancestor.id}</span>
                  <span className="truncate">{ancestor.title}</span>
                </button>
              </React.Fragment>
            ))}

            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/60 shrink-0" />
            <span className="inline-flex items-center gap-1 font-semibold text-foreground px-1.5 py-0.5 rounded-md bg-background/80 border border-border/60 max-w-[260px] truncate">
              {isExisting && task ? (
                <>
                  <span className="font-mono text-[10px] text-primary">#{task.id}</span>
                  <span className="truncate">{title || task.title}</span>
                </>
              ) : (
                <span className="text-primary">
                  {implicitParentTaskId ? "Нова подзадача" : "Нова задача"}
                </span>
              )}
            </span>
          </nav>

          <DialogHeader>
            <DialogTitle className="flex items-center justify-between gap-2 text-lg font-bold">
              <span>
                {isExisting
                  ? `Редакция на задача #${task?.id}`
                  : implicitParentTaskId
                  ? "Нова подзадача"
                  : "Нова задача"}
              </span>
            </DialogTitle>
          </DialogHeader>

          {/* Implicit Parent Task Indicator (read-only when creating subtask or clickable breadcrumb when editing subtask) */}
          {implicitParentTaskId && parentTaskObj && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <CornerDownRight className="h-3.5 w-3.5 text-primary shrink-0" />
                <span className="text-muted-foreground shrink-0">
                  {isExisting ? "Подзадача на:" : "Създаване на подзадача към:"}
                </span>
                <span className="font-semibold text-foreground truncate">
                  #{parentTaskObj.id} {parentTaskObj.title}
                </span>
              </div>
              {isExisting && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-[11px] gap-1 text-primary shrink-0"
                  onClick={() => onNavigateToTaskById(parentTaskObj.id)}
                >
                  <ArrowUpLeft className="h-3 w-3" /> Към родителя
                </Button>
              )}
            </div>
          )}

          {!canEditThisTask && (
            <div className="rounded-xl bg-amber-50 border border-amber-300/80 px-3 py-2 text-xs text-amber-800">
              Режим само за преглед — можете да редактирате само задачи, към които сте назначен.
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-destructive/10 border border-destructive/30 p-3 text-xs text-destructive">
              {error}
            </div>
          )}
          {feedback && (
            <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs text-emerald-600 dark:text-emerald-400">
              {feedback}
            </div>
          )}

          {/* Core Fields: Title & Description */}
          <fieldset disabled={!canEditThisTask} className="space-y-3 disabled:opacity-80">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Заглавие на задачата *</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Въведете заглавие (минимум 2 символа)..."
                autoFocus={!isExisting}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Описание</Label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder="Подробно описание на задачата..."
                className="text-xs"
              />
            </div>
          </fieldset>

          {/* Left: Assignees | Right: 5 stacked fields (Тагове, Проект, Статус, Бюджет, Краен срок) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Assignees (Left) */}
            <div className="lg:col-span-7 rounded-xl border p-3.5 space-y-2.5 bg-muted/20">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <UsersIcon className="h-3.5 w-3.5 text-primary" />
                  Назначени потребители ({assignments.length})
                </Label>
                {(userSearch || userRoleFilter !== "all" || userSkillFilter !== "all") && (
                  <button
                    type="button"
                    onClick={() => {
                      setUserSearch("");
                      setUserRoleFilter("all");
                      setUserSkillFilter("all");
                    }}
                    className="text-[10px] text-primary hover:underline cursor-pointer"
                  >
                    Изчисти филтри
                  </button>
                )}
              </div>

              {/* Филтрация на потребители по име, роля и умение */}
              {canEditThisTask && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                  <div className="relative">
                    <Search className="h-3 w-3 text-muted-foreground absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Търси по име..."
                      className="h-7 pl-6 pr-2 text-[11px] bg-background"
                    />
                  </div>
                  <Select value={userRoleFilter} onValueChange={setUserRoleFilter}>
                    <SelectTrigger className="h-7 text-[11px] bg-background">
                      <SelectValue placeholder="Всички роли" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all" className="text-xs">Всички роли</SelectItem>
                      {roles.map((r) => (
                        <SelectItem key={r.id} value={String(r.id)} className="text-xs">
                          {r.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={userSkillFilter} onValueChange={setUserSkillFilter}>
                    <SelectTrigger className="h-7 text-[11px] bg-background">
                      <SelectValue placeholder="Всички умения" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all" className="text-xs">Всички умения</SelectItem>
                      {skills.map((sk) => (
                        <SelectItem key={sk.id} value={String(sk.id)} className="text-xs">
                          {sk.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {canEditThisTask ? (
                <div className="max-h-[310px] overflow-y-auto pr-0.5">
                  {isFilteringUsers ? (
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground py-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Търсене...
                    </span>
                  ) : filteredUsers.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {filteredUsers.map((u) => {
                        const existing = assignments.find((a) => a.user_id === u.id);
                        return (
                          <UserCard
                            key={u.id}
                            user={u}
                            selected={Boolean(existing)}
                            assignmentRole={existing?.assignment_role}
                            onAssignmentRoleChange={(role) => updateAssignmentRole(u.id, role)}
                            onClick={() => toggleAssignee(u.id)}
                          />
                        );
                      })}
                    </div>
                  ) : (
                    <span className="text-[11px] text-muted-foreground italic py-2 block">
                      Няма потребители по зададените критерии.
                    </span>
                  )}
                </div>
              ) : assignments.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {assignments.map((a) => {
                    const u = users.find((x) => x.id === a.user_id);
                    if (!u) return null;
                    return (
                      <UserCard
                        key={a.user_id}
                        user={u}
                        selected
                        assignmentRole={a.assignment_role}
                        onClick={() => onSelectUser?.(u.id)}
                      />
                    );
                  })}
                </div>
              ) : (
                <span className="text-[11px] text-muted-foreground italic block">
                  Няма назначени потребители.
                </span>
              )}
            </div>

            {/* Right Column: 5 sections (Тагове, Проект, Статус, Бюджет, Краен срок) */}
            <div className="lg:col-span-5 rounded-xl border p-3.5 space-y-3 bg-muted/20">
              {/* 1. Тагове (Dropdown по азбучен ред) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold flex items-center gap-1.5">
                    <TagIcon className="h-3.5 w-3.5 text-primary" />
                    Тагове
                  </Label>
                  {canEditThisTask && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => setShowNewTag(!showNewTag)}
                    >
                      <Plus className="h-3 w-3 mr-1" /> Нов таг
                    </Button>
                  )}
                </div>

                {showNewTag && canEditThisTask && (
                  <div className="flex items-center gap-1.5 pb-1">
                    <Input
                      placeholder="Име на таг..."
                      value={newTagName}
                      onChange={(e) => setNewTagName(e.target.value)}
                      className="h-8 text-xs bg-background"
                    />
                    <input
                      type="color"
                      value={newTagColor}
                      onChange={(e) => setNewTagColor(e.target.value)}
                      className="h-8 w-10 rounded border bg-background"
                    />
                    <Button type="button" size="sm" className="h-8 text-xs shrink-0" onClick={handleCreateQuickTag}>
                      Добави
                    </Button>
                  </div>
                )}

                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      disabled={!canEditThisTask}
                      className="w-full h-9 px-3 rounded-md border border-input bg-background text-xs flex items-center justify-between gap-2 text-left hover:bg-muted/40 transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      <span className="truncate text-foreground">
                        {selectedTagIds.length > 0
                          ? `Избрани тагове (${selectedTagIds.length})`
                          : "Избери тагове..."}
                      </span>
                      <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-72 p-1.5">
                    <div className="max-h-56 overflow-y-auto space-y-0.5">
                      {sortedTags.map((tg) => {
                        const active = selectedTagIds.includes(tg.id);
                        return (
                          <button
                            key={tg.id}
                            type="button"
                            onClick={() => toggleTag(tg.id)}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer ${
                              active ? "bg-primary/10 font-semibold" : "hover:bg-muted/60"
                            }`}
                          >
                            <span className="inline-flex items-center gap-2 min-w-0">
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: tg.color }}
                              />
                              <span className="truncate">{tg.name}</span>
                            </span>
                            {active && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                          </button>
                        );
                      })}
                      {sortedTags.length === 0 && (
                        <div className="px-2.5 py-2 text-xs text-muted-foreground">
                          Няма налични тагове.
                        </div>
                      )}
                    </div>
                  </PopoverContent>
                </Popover>

                {selectedTagIds.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {sortedTags
                      .filter((tg) => selectedTagIds.includes(tg.id))
                      .map((tg) => (
                        <span
                          key={tg.id}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border"
                          style={{
                            backgroundColor: `${tg.color}18`,
                            borderColor: `${tg.color}50`,
                            color: tg.color,
                          }}
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: tg.color }}
                          />
                          {tg.name}
                          {canEditThisTask && (
                            <button
                              type="button"
                              onClick={() => toggleTag(tg.id)}
                              className="ml-0.5 hover:opacity-70 cursor-pointer"
                              title="Премахни таг"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          )}
                        </span>
                      ))}
                  </div>
                )}
              </div>

              {/* 2. Проект */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Проект *</Label>
                <Select
                  value={projectId}
                  onValueChange={setProjectId}
                  disabled={!canEditThisTask || Boolean(parentTaskObj)}
                >
                  <SelectTrigger className="h-9 text-xs bg-background">
                    <SelectValue placeholder="Избери проект" />
                  </SelectTrigger>
                  <SelectContent>
                    {activeProjects.map((p) => (
                      <SelectItem key={p.id} value={String(p.id)}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* 3. Статус */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Статус *</Label>
                <Select value={statusId} onValueChange={setStatusId} disabled={!canEditThisTask}>
                  <SelectTrigger className="h-9 text-xs bg-background">
                    <SelectValue placeholder="Избери статус" />
                  </SelectTrigger>
                  <SelectContent>
                    {statuses.map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>
                        <div className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                          <span>{s.name}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* 4. Бюджет (€) */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Бюджет (€) *</Label>
                <Input
                  type="number"
                  min={0}
                  step="10"
                  value={budgetEur}
                  disabled={!canEditThisTask}
                  onChange={(e) => setBudgetEur(e.target.value)}
                  className="h-9 text-xs font-mono bg-background"
                />
                {parentTaskObj && (
                  <p className="text-[10px] text-muted-foreground">
                    Бюджет на родителя:{" "}
                    <span className="font-mono font-semibold">€{parentTaskObj.budget_eur}</span>
                  </p>
                )}
              </div>

              {/* 5. Краен срок */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Краен срок</Label>
                <Input
                  type="date"
                  value={dueDate}
                  disabled={!canEditThisTask}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="h-9 text-xs bg-background"
                />
              </div>
            </div>
          </div>

          {/* Subtasks (Rich Cards Grid) & Resources (for existing tasks) */}
          {isExisting && task && (
            <div className="space-y-4">
              {/* Subtasks Cards Section */}
              <div className="rounded-xl border p-4 space-y-3 bg-muted/20">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Label className="text-xs font-semibold flex items-center gap-1.5">
                      <GitBranch className="h-3.5 w-3.5 text-primary" />
                      Подзадачи ({task.subtasks?.length || 0})
                    </Label>
                    {task.subtasks && task.subtasks.length > 0 && (
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                        Сума бюджети: €
                        {task.subtasks
                          .reduce((sum, st) => sum + Number(st.budget_eur ?? 0), 0)
                          .toLocaleString("en-US", { maximumFractionDigits: 2 })}{" "}
                        / €
                        {Number(task.budget_eur ?? 0).toLocaleString("en-US", {
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2.5 text-[11px] gap-1 text-primary border-primary/40 hover:bg-primary/10"
                    onClick={() => onCreateSubtask(task)}
                  >
                    <Plus className="h-3.5 w-3.5" /> Нова подзадача
                  </Button>
                </div>

                {task.subtasks && task.subtasks.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {task.subtasks.map((st) => {
                      const stStatus = statuses.find((s) => s.id === st.status_id) || st.status;
                      const stShortDate = formatMonthDay(st.due_date);
                      const stOverdue = Boolean(
                        st.due_date &&
                          !stStatus?.is_done &&
                          new Date(`${st.due_date.slice(0, 10)}T23:59:59`).getTime() < Date.now()
                      );
                      return (
                        <div
                          key={st.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => onNavigateToTaskById(st.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onNavigateToTaskById(st.id);
                            }
                          }}
                          className="group relative rounded-xl border border-border/80 bg-card text-card-foreground shadow-xs hover:shadow-md hover:border-primary/50 transition-all overflow-hidden cursor-pointer flex flex-col"
                        >
                          {stStatus && (
                            <div
                              className="h-1 w-full"
                              style={{ backgroundColor: stStatus.color }}
                            />
                          )}
                          <div className="p-3 space-y-2.5 flex-1 flex flex-col">
                            {/* Top Row: Status badge & Budget */}
                            <div className="flex items-center justify-between gap-2">
                              {stStatus ? (
                                <span
                                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold border truncate"
                                  style={{
                                    backgroundColor: `${stStatus.color}15`,
                                    borderColor: `${stStatus.color}40`,
                                    color: stStatus.color,
                                  }}
                                >
                                  <span
                                    className="h-1.5 w-1.5 rounded-full shrink-0"
                                    style={{ backgroundColor: stStatus.color }}
                                  />
                                  <span className="truncate">{stStatus.name}</span>
                                </span>
                              ) : (
                                <span />
                              )}
                              <span className="inline-flex items-center font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
                                €
                                {Number(st.budget_eur ?? 0).toLocaleString("en-US", {
                                  maximumFractionDigits: 2,
                                })}
                              </span>
                            </div>

                            {/* Title (без описание) */}
                            <div className="flex-1">
                              <h5 className="text-xs font-semibold leading-snug text-foreground group-hover:text-primary transition-colors line-clamp-2 flex items-start justify-between gap-1">
                                <span>
                                  <span className="font-mono text-[10px] text-muted-foreground mr-1">
                                    #{st.id}
                                  </span>
                                  {st.title}
                                </span>
                                <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity mt-0.5" />
                              </h5>
                            </div>

                            {/* Tags */}
                            {st.tags && st.tags.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {st.tags.map((tg) => (
                                  <span
                                    key={tg.id}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold border"
                                    style={{
                                      backgroundColor: `${tg.color}15`,
                                      borderColor: `${tg.color}40`,
                                      color: tg.color,
                                    }}
                                  >
                                    <span
                                      className="h-1 w-1 rounded-full"
                                      style={{ backgroundColor: tg.color }}
                                    />
                                    {tg.name}
                                  </span>
                                ))}
                              </div>
                            )}

                            {/* Footer Row: Left = Due Date (Month & Day), Right = User Icons */}
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/50 text-[10px] text-muted-foreground">
                              {stShortDate ? (
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-medium border ${
                                    stOverdue
                                      ? "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30 font-bold"
                                      : "bg-muted/60 text-muted-foreground border-border/50"
                                  }`}
                                >
                                  <Calendar className="h-3 w-3" />
                                  {stShortDate}
                                </span>
                              ) : (
                                <span className="italic opacity-60">Без срок</span>
                              )}

                              <div className="flex items-center -space-x-1.5">
                                {st.assignments && st.assignments.length > 0 ? (
                                  st.assignments.map((a) => (
                                    <button
                                      key={a.user_id}
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onSelectUser?.(a.user_id);
                                      }}
                                      className="rounded-full hover:scale-110 hover:z-10 transition-transform cursor-pointer"
                                      title={`${a.user_full_name || `User #${a.user_id}`} — кликни за профил`}
                                    >
                                      <Avatar className="h-5 w-5 ring-1 ring-background">
                                        {a.user_avatar_url && <AvatarImage src={a.user_avatar_url} />}
                                        <AvatarFallback className="text-[8px] font-semibold bg-slate-200 text-slate-700">
                                          {getInitials(a.user_full_name || "U")}
                                        </AvatarFallback>
                                      </Avatar>
                                    </button>
                                  ))
                                ) : (
                                  <span className="italic opacity-60">—</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground py-2">
                    Няма подзадачи. Натиснете „Нова подзадача“, за да добавите.
                  </p>
                )}
              </div>

              {/* Resources & Files (Supabase Storage + Drag & Drop + Resizable Media) */}
              <TaskResourcesSection
                taskId={task.id}
                resources={resources}
                canEdit={canEditThisTask}
                isUploadingExternal={isUploadingResource}
                onResourcesChange={setResources}
                onUploadFiles={handleUploadResourceFiles}
                onRefresh={onRefresh}
                onError={setError}
              />
            </div>
          )}

          <DialogFooter className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t">
            {isExisting && task && canEditTasks ? (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-amber-600 border-amber-500/40 hover:bg-amber-500/10 text-xs gap-1"
                  onClick={() => handleArchiveOrDelete(false)}
                  disabled={isSubmitting}
                >
                  <Archive className="h-3.5 w-3.5" />
                  Архивирай
                </Button>
                {canHardDelete && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-destructive border-destructive/40 hover:bg-destructive/10 text-xs gap-1"
                    onClick={() => handleArchiveOrDelete(true)}
                    disabled={isSubmitting}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Изтрий
                  </Button>
                )}
              </div>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
                {canEditThisTask ? "Отказ" : "Затвори"}
              </Button>
              {canEditThisTask && (
                <Button type="submit" size="sm" disabled={isSubmitting}>
                  {isSubmitting && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                  {isExisting
                    ? "Запази промените"
                    : implicitParentTaskId
                    ? "Създай подзадача"
                    : "Създай задача"}
                </Button>
              )}
            </div>
          </DialogFooter>
        </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
