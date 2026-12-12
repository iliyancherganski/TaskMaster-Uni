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
  Crown,
  Eye,
  FolderKanban,
  Pencil,
  Search,
  UploadCloud,
  Wrench,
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
  const canHardDelete = Boolean(currentUser.can_manage_projects);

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
  const [isEditingDesc, setIsEditingDesc] = useState(false);
  const dragDepthRef = React.useRef(0);
  const titleRef = React.useRef<HTMLTextAreaElement | null>(null);
  const descRef = React.useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [title, isOpen]);

  useEffect(() => {
    const el = descRef.current;
    if (!el || !isEditingDesc) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [description, isEditingDesc, isOpen]);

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
      setIsEditingDesc(false);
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
      setIsEditingDesc(true);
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

  const performSave = async (closeAfter: boolean) => {
    if (!canEditThisTask || isSubmitting) return;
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
        await onRefresh();
        if (closeAfter) {
          onClose();
        } else {
          setIsEditingDesc(false);
          setFeedback(res.action_result || "Промените са запазени.");
          setTimeout(() => setFeedback(null), 2500);
        }
      } else {
        const res = await api.createTask(payload);
        await onRefresh();
        if (closeAfter) {
          onClose();
        } else if (res.task_id) {
          setIsEditingDesc(false);
          onNavigateToTaskById(res.task_id);
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Грешка при запис на задачата");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await performSave(true);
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

  const currentStatusObj = React.useMemo(
    () => statuses.find((s) => String(s.id) === statusId) || null,
    [statuses, statusId]
  );

  const isDueDateOverdue = React.useMemo(() => {
    if (!dueDate || currentStatusObj?.is_done) return false;
    return new Date(`${dueDate.slice(0, 10)}T23:59:59`).getTime() < Date.now();
  }, [dueDate, currentStatusObj?.is_done]);

  const selectedTagsList = React.useMemo(
    () => sortedTags.filter((tg) => selectedTagIds.includes(tg.id)),
    [sortedTags, selectedTagIds]
  );

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent
        className="w-[95vw] sm:w-[85vw] lg:w-[75vw] max-w-none max-h-[90vh] p-0 overflow-hidden"
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
            e.preventDefault();
            void performSave(false);
          }
        }}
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
          {/* Breadcrumb Path Bar: Проект (+ Edit бутон за смяна на проект) / Родител / ... / Текуща задача */}
          <nav
            aria-label="Път на задачата"
            className="flex flex-wrap items-center gap-1 rounded-xl border border-border/70 bg-muted/40 px-3 py-2 text-xs text-muted-foreground pr-10"
          >
            <span className="inline-flex items-center gap-1 font-medium text-foreground/85">
              <FolderKanban className="h-3.5 w-3.5 text-primary shrink-0" />
              <span>{currentProjectObj?.name || "Проект"}</span>
              {canEditThisTask && !parentTaskObj && (
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      title="Смени проекта"
                      className="inline-flex h-5 w-5 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-primary transition-colors cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-60 p-1.5">
                    <div className="max-h-56 overflow-y-auto space-y-0.5">
                      {activeProjects.map((p) => {
                        const active = String(p.id) === projectId;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setProjectId(String(p.id))}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer ${
                              active ? "bg-primary/10 font-semibold" : "hover:bg-muted/60"
                            }`}
                          >
                            <span className="truncate">{p.name}</span>
                            {active && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </PopoverContent>
                </Popover>
              )}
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

          {/* Title (wrapping onto new lines, never truncated) + Status Pill right next to it */}
          <DialogHeader className="space-y-2">
            <DialogTitle className="sr-only">
              {isExisting
                ? `Редакция на задача #${task?.id}`
                : implicitParentTaskId
                ? "Нова подзадача"
                : "Нова задача"}
            </DialogTitle>

            <div className="flex items-start gap-2.5">
              <textarea
                ref={titleRef}
                rows={1}
                value={title}
                disabled={!canEditThisTask}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) e.preventDefault();
                }}
                placeholder={
                  implicitParentTaskId
                    ? "Заглавие на подзадачата..."
                    : "Заглавие на задачата..."
                }
                title="Заглавие на задачата"
                autoFocus={!isExisting}
                className="flex-1 min-w-0 resize-none overflow-hidden rounded-md px-2 py-1 -mx-2 text-lg font-bold leading-snug tracking-tight text-foreground border border-transparent bg-transparent hover:border-border/80 focus:outline-none focus:border-primary focus:bg-background transition-colors"
              />

              {/* Статус точно до заглавието */}
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    disabled={!canEditThisTask}
                    title="Статус — кликни за промяна"
                    className="group/chip mt-1 shrink-0 inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-xs font-semibold border transition-all cursor-pointer disabled:cursor-default hover:shadow-2xs"
                    style={
                      currentStatusObj
                        ? {
                            backgroundColor: `${currentStatusObj.color}14`,
                            borderColor: `${currentStatusObj.color}45`,
                            color: currentStatusObj.color,
                          }
                        : undefined
                    }
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: currentStatusObj?.color || "#94a3b8" }}
                    />
                    <span>{currentStatusObj?.name || "Статус"}</span>
                    {canEditThisTask && (
                      <ChevronDown className="h-3 w-3 opacity-60 group-hover/chip:opacity-100" />
                    )}
                  </button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-48 p-1.5">
                  <div className="space-y-0.5">
                    {statuses.map((s) => {
                      const active = String(s.id) === statusId;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setStatusId(String(s.id))}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer ${
                            active ? "bg-primary/10 font-semibold" : "hover:bg-muted/60"
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 truncate">
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: s.color }}
                            />
                            <span className="truncate">{s.name}</span>
                          </span>
                          {active && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            {/* Тагове точно под заглавието */}
            <div className="flex flex-wrap items-center gap-1.5" title="Тагове">
              {selectedTagsList.map((tg) => (
                <span
                  key={tg.id}
                  title={`Таг: ${tg.name}`}
                  className="inline-flex items-center gap-1 h-6 px-2 rounded-full text-[11px] font-semibold border"
                  style={{
                    backgroundColor: `${tg.color}16`,
                    borderColor: `${tg.color}45`,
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

              {canEditThisTask && (
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      title="Тагове — добави или редактирай"
                      className="inline-flex items-center gap-1 h-6 px-2 rounded-full text-[11px] border border-dashed border-border text-muted-foreground hover:text-foreground hover:border-slate-400 hover:bg-muted/40 transition-colors cursor-pointer"
                    >
                      <TagIcon className="h-3 w-3" />
                      {selectedTagsList.length === 0 ? (
                        <span>Тагове</span>
                      ) : (
                        <Plus className="h-3 w-3" />
                      )}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-72 p-2 space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-xs font-semibold">Тагове</span>
                      <button
                        type="button"
                        onClick={() => setShowNewTag(!showNewTag)}
                        className="inline-flex items-center gap-0.5 text-[11px] font-medium text-primary hover:underline cursor-pointer"
                      >
                        <Plus className="h-3 w-3" /> Нов таг
                      </button>
                    </div>

                    {showNewTag && (
                      <div className="flex items-center gap-1.5 pb-1">
                        <Input
                          placeholder="Име на таг..."
                          value={newTagName}
                          onChange={(e) => setNewTagName(e.target.value)}
                          className="h-7 text-xs"
                        />
                        <input
                          type="color"
                          value={newTagColor}
                          onChange={(e) => setNewTagColor(e.target.value)}
                          className="h-7 w-9 rounded border"
                        />
                        <Button
                          type="button"
                          size="sm"
                          className="h-7 px-2 text-xs shrink-0"
                          onClick={handleCreateQuickTag}
                        >
                          +
                        </Button>
                      </div>
                    )}

                    <div className="max-h-56 overflow-y-auto space-y-0.5">
                      {sortedTags.map((tg) => {
                        const active = selectedTagIds.includes(tg.id);
                        return (
                          <button
                            key={tg.id}
                            type="button"
                            onClick={() => toggleTag(tg.id)}
                            className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-xs transition-colors cursor-pointer ${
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
                    </div>
                  </PopoverContent>
                </Popover>
              )}
            </div>
          </DialogHeader>

          {/* Implicit Parent Task Indicator (compact) */}
          {implicitParentTaskId && parentTaskObj && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/25 bg-primary/5 px-2.5 py-1.5 text-xs">
              <div className="flex items-center gap-1.5 min-w-0">
                <CornerDownRight className="h-3.5 w-3.5 text-primary shrink-0" />
                <span className="text-muted-foreground shrink-0">Подзадача на:</span>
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
            <div className="rounded-lg bg-amber-50 border border-amber-300/80 px-3 py-1.5 text-xs text-amber-800">
              Режим само за преглед — можете да редактирате само задачи, към които сте назначен.
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-destructive/10 border border-destructive/30 p-2.5 text-xs text-destructive">
              {error}
            </div>
          )}
          {feedback && (
            <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-2.5 text-xs text-emerald-600">
              {feedback}
            </div>
          )}

          {/* Main 2-column row: Left = Описание | Right = Бюджет + Краен срок (горе) & Служители (отдолу) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left: Описание (просто текст без скрол + Edit бутон за редакция) */}
            <div className="lg:col-span-8">
              {isEditingDesc && canEditThisTask ? (
                <div className="space-y-1.5">
                  <textarea
                    ref={descRef}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Добавете описание на задачата..."
                    title="Описание (Ctrl+Enter за запис)"
                    autoFocus
                    className="w-full min-h-[96px] overflow-hidden resize-none rounded-xl border border-primary/50 bg-background px-3 py-2.5 text-xs leading-relaxed text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground px-0.5">
                    <span>Ctrl + Enter за бърз запис</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => setIsEditingDesc(false)}
                    >
                      Готово
                    </Button>
                  </div>
                </div>
              ) : (
                <div
                  className="group/desc relative rounded-xl border border-transparent hover:border-border/70 hover:bg-muted/15 px-3 py-2 -mx-3 transition-colors"
                  title="Описание на задачата"
                >
                  {canEditThisTask && (
                    <button
                      type="button"
                      onClick={() => setIsEditingDesc(true)}
                      title="Редактирай описанието"
                      className="absolute top-2 right-2 h-7 w-7 inline-flex items-center justify-center rounded-lg border border-border/70 bg-background text-muted-foreground hover:text-primary hover:border-primary/40 opacity-70 group-hover/desc:opacity-100 transition-all cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {description.trim() ? (
                    <p className="text-xs leading-relaxed text-foreground whitespace-pre-wrap break-words pr-9">
                      {description}
                    </p>
                  ) : (
                    <p className="text-xs italic text-muted-foreground pr-9">
                      Няма добавено описание.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Right: Бюджет + Краен срок (отгоре) + Назначени служители (отдолу) */}
            <div className="lg:col-span-4 space-y-2.5">
              {/* Бюджет + Краен срок на един ред */}
              <div className="flex flex-wrap items-center gap-1.5">
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      disabled={!canEditThisTask}
                      title="Бюджет (€) — кликни за редакция"
                      className="group/chip inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-xs font-mono font-semibold border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 transition-colors cursor-pointer disabled:cursor-default"
                    >
                      <span>
                        €
                        {Number(budgetEur || 0).toLocaleString("en-US", {
                          maximumFractionDigits: 2,
                        })}
                      </span>
                      {canEditThisTask && (
                        <Pencil className="h-2.5 w-2.5 opacity-0 group-hover/chip:opacity-80 transition-opacity" />
                      )}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-56 p-3 space-y-2">
                    <Label className="text-xs font-semibold">Бюджет (€)</Label>
                    <Input
                      type="number"
                      min={0}
                      step="10"
                      value={budgetEur}
                      onChange={(e) => setBudgetEur(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                    {parentTaskObj && (
                      <p className="text-[10px] text-muted-foreground">
                        Бюджет на родителя:{" "}
                        <span className="font-mono font-semibold">€{parentTaskObj.budget_eur}</span>
                      </p>
                    )}
                  </PopoverContent>
                </Popover>

                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      disabled={!canEditThisTask}
                      title="Краен срок — кликни за промяна"
                      className={`group/chip inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-xs font-medium border transition-colors cursor-pointer disabled:cursor-default ${
                        isDueDateOverdue
                          ? "bg-red-500/10 border-red-500/35 text-red-600 font-semibold"
                          : dueDate
                          ? "bg-background border-border/80 text-foreground hover:bg-muted/50"
                          : "bg-muted/30 border-dashed border-border text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Calendar className="h-3 w-3 shrink-0" />
                      <span>{formatMonthDay(dueDate) || "Краен срок"}</span>
                      {canEditThisTask && (
                        <Pencil className="h-2.5 w-2.5 opacity-0 group-hover/chip:opacity-70 transition-opacity" />
                      )}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-56 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-semibold">Краен срок</Label>
                      {dueDate && (
                        <button
                          type="button"
                          onClick={() => setDueDate("")}
                          className="text-[10px] text-muted-foreground hover:text-destructive cursor-pointer"
                        >
                          Изчисти
                        </button>
                      )}
                    </div>
                    <Input
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </PopoverContent>
                </Popover>
              </div>

              {/* Списък със служителите към задачата (аватар, име и фамилия, иконка за роля) + Edit бутон */}
              <div
                className="rounded-xl border border-border/70 bg-muted/15 p-2 space-y-1.5"
                title="Назначени служители"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0 space-y-1">
                    {assignments.length > 0 ? (
                      assignments.map((a) => {
                        const u = users.find((x) => x.id === a.user_id);
                        const roleIcon =
                          a.assignment_role === "owner" ? (
                            <span title="Owner (Отговорник)">
                              <Crown className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                            </span>
                          ) : a.assignment_role === "reviewer" ? (
                            <span title="Reviewer (Проверяващ)">
                              <Eye className="h-3.5 w-3.5 text-violet-500 shrink-0" />
                            </span>
                          ) : (
                            <span title="Assignee (Изпълнител)">
                              <Wrench className="h-3.5 w-3.5 text-primary shrink-0" />
                            </span>
                          );
                        return (
                          <div
                            key={a.user_id}
                            className="flex items-center justify-between gap-2 rounded-lg px-1.5 py-1 hover:bg-background/80 transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => onSelectUser?.(a.user_id)}
                              className="flex items-center gap-2 min-w-0 text-left cursor-pointer group/usr"
                              title="Отвори профила на потребителя"
                            >
                              <Avatar className="h-6 w-6 shrink-0 ring-1 ring-border/70">
                                {u?.avatar_url && <AvatarImage src={u.avatar_url} />}
                                <AvatarFallback className="text-[9px] font-semibold bg-slate-200 text-slate-700">
                                  {getInitials(u?.full_name || "U")}
                                </AvatarFallback>
                              </Avatar>
                              <span className="text-xs font-medium text-foreground truncate group-hover/usr:text-primary group-hover/usr:underline">
                                {u?.full_name || `User #${a.user_id}`}
                              </span>
                            </button>
                            {roleIcon}
                          </div>
                        );
                      })
                    ) : (
                      <span className="text-[11px] text-muted-foreground italic px-1.5 py-1 block">
                        Няма назначени служители
                      </span>
                    )}
                  </div>

                  {canEditThisTask && (
                    <Popover>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          title="Редактирай назначените служители"
                          className="h-7 w-7 shrink-0 inline-flex items-center justify-center rounded-lg border border-border/70 bg-background text-muted-foreground hover:text-primary hover:border-primary/40 transition-colors cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent align="end" className="w-[560px] max-w-[92vw] p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold flex items-center gap-1.5">
                            <UsersIcon className="h-3.5 w-3.5 text-primary" />
                            Назначени потребители ({assignments.length})
                          </span>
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

                        <div className="max-h-72 overflow-y-auto pr-0.5">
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
                      </PopoverContent>
                    </Popover>
                  )}
                </div>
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
