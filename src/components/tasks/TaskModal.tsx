"use client";

import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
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
import {
  AssignmentRole,
  Project,
  ResourceType,
  ResourceWithFiles,
  Status,
  Tag,
  TaskPriority,
  TaskWithDetails,
  User,
} from "@/types/database.types";
import { api } from "@/lib/api-client";
import {
  Loader2,
  Plus,
  Trash2,
  Archive,
  Paperclip,
  ExternalLink,
  Tag as TagIcon,
  Users as UsersIcon,
  GitBranch,
  X,
} from "lucide-react";

interface TaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  task?: TaskWithDetails | null;
  defaultStatusId?: number;
  defaultParentTaskId?: number | null;
  defaultProjectId?: number;
  allTasks: TaskWithDetails[];
  statuses: Status[];
  projects: Project[];
  tags: Tag[];
  users: User[];
  onRefresh: () => Promise<void>;
  onNavigateToTask: (task: TaskWithDetails) => void;
}

export function TaskModal({
  isOpen,
  onClose,
  task,
  defaultStatusId,
  defaultParentTaskId,
  defaultProjectId,
  allTasks,
  statuses,
  projects,
  tags,
  users,
  onRefresh,
  onNavigateToTask,
}: TaskModalProps) {
  const isExisting = Boolean(task?.id);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState<string>("");
  const [statusId, setStatusId] = useState<string>("");
  const [parentTaskId, setParentTaskId] = useState<string>("none");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [estimatedHours, setEstimatedHours] = useState<string>("4");
  const [dueDate, setDueDate] = useState<string>("");

  const [selectedTagIds, setSelectedTagIds] = useState<number[]>([]);
  const [assignments, setAssignments] = useState<
    { user_id: number; assignment_role: AssignmentRole; allocated_hours: number }[]
  >([]);
  const [resources, setResources] = useState<ResourceWithFiles[]>([]);

  // Quick Add Tag
  const [showNewTag, setShowNewTag] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState("#3b82f6");

  // Quick Add Resource + File
  const [showAddResource, setShowAddResource] = useState(false);
  const [resName, setResName] = useState("");
  const [resType, setResType] = useState<ResourceType>("document");
  const [resDesc, setResDesc] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [fileSizeKb, setFileSizeKb] = useState("120");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeProjects = projects.filter((p) => !p.is_archived || p.id === task?.project_id);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setFeedback(null);
    setShowAddResource(false);
    setShowNewTag(false);

    if (task) {
      setTitle(task.title);
      setDescription(task.description || "");
      setProjectId(String(task.project_id));
      setStatusId(String(task.status_id));
      setParentTaskId(task.parent_task_id ? String(task.parent_task_id) : "none");
      setPriority(task.priority);
      setEstimatedHours(String(task.estimated_hours));
      setDueDate(task.due_date ? task.due_date.slice(0, 10) : "");
      setSelectedTagIds(task.tags.map((t) => t.id));
      setAssignments(
        task.assignments.map((a) => ({
          user_id: a.user_id,
          assignment_role: a.assignment_role,
          allocated_hours: a.allocated_hours,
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
      setParentTaskId(defaultParentTaskId ? String(defaultParentTaskId) : "none");
      setPriority("medium");
      setEstimatedHours("4");
      setDueDate("");
      setSelectedTagIds([]);
      setAssignments([]);
      setResources([]);
    }
  }, [isOpen, task, defaultStatusId, defaultParentTaskId, defaultProjectId]);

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
      return [...prev, { user_id: userId, assignment_role: "assignee", allocated_hours: 2 }];
    });
  };

  const updateAssignmentField = (
    userId: number,
    field: "assignment_role" | "allocated_hours",
    value: string | number
  ) => {
    setAssignments((prev) =>
      prev.map((a) => (a.user_id === userId ? { ...a, [field]: value } : a))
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

  const handleAddResource = async () => {
    if (!task?.id) return;
    if (resName.trim().length < 2 || !fileUrl.trim()) {
      setError("Въведете име на ресурса и валиден URL (http://, https:// или /).");
      return;
    }
    setError(null);
    try {
      const created = await api.createResource({
        task_id: task.id,
        name: resName.trim(),
        resource_type: resType,
        description: resDesc.trim() || null,
        file_name: fileName.trim() || resName.trim(),
        file_url: fileUrl.trim(),
        file_size_kb: Number(fileSizeKb) || 0,
      });
      setResources((prev) => [created, ...prev]);
      setResName("");
      setResDesc("");
      setFileName("");
      setFileUrl("");
      setShowAddResource(false);
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Грешка при добавяне на ресурс");
    }
  };

  const handleDeleteResource = async (resourceId: number) => {
    try {
      await api.deleteResource(resourceId);
      setResources((prev) => prev.filter((r) => r.id !== resourceId));
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Грешка при изтриване на ресурс");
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
        project_id: Number(projectId),
        status_id: Number(statusId),
        parent_task_id: parentTaskId !== "none" ? Number(parentTaskId) : null,
        priority,
        estimated_hours: Number(estimatedHours),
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
      ? `Окончателно изтриване (HARD DELETE) на задача "${task.title}" и подзадачите й?`
      : `Архивиране (SOFT DELETE) на задача "${task.title}" и подзадачите й?`;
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

  const eligibleParents = allTasks.filter(
    (t) => t.id !== task?.id && String(t.project_id) === projectId
  );

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <form onSubmit={handleSave} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between gap-2 text-lg font-bold">
              <span>
                {isExisting ? `Редакция на задача #${task?.id}` : "Нова задача (чрез sp_upsert_task)"}
              </span>
            </DialogTitle>
            <DialogDescription>
              Записът минава през съхранена процедура <code>sp_upsert_task</code> с пълни SQL валидации и синхронизира междинните таблици <code>task_tags</code> и <code>task_assignments</code>.
            </DialogDescription>
          </DialogHeader>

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

          {/* Core Fields */}
          <div className="space-y-3">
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Проект *</Label>
                <Select value={projectId} onValueChange={setProjectId}>
                  <SelectTrigger className="h-9 text-xs">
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

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Статус *</Label>
                <Select value={statusId} onValueChange={setStatusId}>
                  <SelectTrigger className="h-9 text-xs">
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

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Родителска задача</Label>
                <Select value={parentTaskId} onValueChange={setParentTaskId}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Основна задача" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">— Няма (основна задача) —</SelectItem>
                    {eligibleParents.map((pt) => (
                      <SelectItem key={pt.id} value={String(pt.id)}>
                        #{pt.id} {pt.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Приоритет *</Label>
                <Select value={priority} onValueChange={(v) => setPriority(v as TaskPriority)}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Нисък (low)</SelectItem>
                    <SelectItem value="medium">Среден (medium)</SelectItem>
                    <SelectItem value="high">Висок (high)</SelectItem>
                    <SelectItem value="critical">Критичен (critical)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Прогнозни часове *</Label>
                <Input
                  type="number"
                  min={0.5}
                  max={1000}
                  step="0.5"
                  value={estimatedHours}
                  onChange={(e) => setEstimatedHours(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Краен срок</Label>
                <Input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Tags (M:N task_tags) */}
          <div className="rounded-xl border p-3 space-y-2 bg-muted/20">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold flex items-center gap-1.5">
                <TagIcon className="h-3.5 w-3.5 text-primary" />
                Тагове (междинна таблица <code>task_tags</code>)
              </Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 text-[11px]"
                onClick={() => setShowNewTag(!showNewTag)}
              >
                <Plus className="h-3 w-3 mr-1" /> Нов таг
              </Button>
            </div>

            {showNewTag && (
              <div className="flex items-center gap-2 pt-1">
                <Input
                  placeholder="Име на таг..."
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  className="h-8 text-xs"
                />
                <input
                  type="color"
                  value={newTagColor}
                  onChange={(e) => setNewTagColor(e.target.value)}
                  className="h-8 w-10 rounded border"
                />
                <Button type="button" size="sm" className="h-8 text-xs" onClick={handleCreateQuickTag}>
                  Добави
                </Button>
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {tags.map((tg) => {
                const active = selectedTagIds.includes(tg.id);
                return (
                  <button
                    type="button"
                    key={tg.id}
                    onClick={() => toggleTag(tg.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                      active ? "ring-2 ring-primary/40 shadow-xs" : "opacity-60 hover:opacity-100"
                    }`}
                    style={{
                      backgroundColor: active ? `${tg.color}25` : "transparent",
                      borderColor: `${tg.color}60`,
                      color: tg.color,
                    }}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: tg.color }} />
                    {tg.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Assignees (M:N task_assignments) */}
          <div className="rounded-xl border p-3 space-y-2.5 bg-muted/20">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <UsersIcon className="h-3.5 w-3.5 text-primary" />
              Назначени потребители (междинна таблица <code>task_assignments</code>)
            </Label>

            <div className="flex flex-wrap gap-1.5">
              {users.map((u) => {
                const assigned = assignments.some((a) => a.user_id === u.id);
                return (
                  <button
                    type="button"
                    key={u.id}
                    onClick={() => toggleAssignee(u.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs border transition-all cursor-pointer ${
                      assigned
                        ? "bg-primary text-primary-foreground border-primary font-semibold"
                        : "bg-background hover:bg-muted text-foreground border-border"
                    }`}
                  >
                    {u.full_name} {!u.is_active && "(неактивен)"}
                  </button>
                );
              })}
            </div>

            {assignments.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {assignments.map((a) => {
                  const u = users.find((x) => x.id === a.user_id);
                  return (
                    <div
                      key={a.user_id}
                      className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-background border text-xs"
                    >
                      <span className="font-medium">{u?.full_name || `User #${a.user_id}`}</span>
                      <div className="flex items-center gap-2">
                        <Select
                          value={a.assignment_role}
                          onValueChange={(v) =>
                            updateAssignmentField(a.user_id, "assignment_role", v as AssignmentRole)
                          }
                        >
                          <SelectTrigger className="h-7 w-28 text-[11px]">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="owner">owner</SelectItem>
                            <SelectItem value="assignee">assignee</SelectItem>
                            <SelectItem value="reviewer">reviewer</SelectItem>
                          </SelectContent>
                        </Select>
                        <Input
                          type="number"
                          min={0.5}
                          max={500}
                          step="0.5"
                          value={a.allocated_hours}
                          onChange={(e) =>
                            updateAssignmentField(a.user_id, "allocated_hours", Number(e.target.value))
                          }
                          className="h-7 w-20 text-[11px]"
                          title="Разпределени часове"
                        />
                        <span className="text-[11px] text-muted-foreground">ч.</span>
                        <button
                          type="button"
                          onClick={() => toggleAssignee(a.user_id)}
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Subtasks & Resources (for existing tasks) */}
          {isExisting && task && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Subtasks */}
              <div className="rounded-xl border p-3 space-y-2 bg-muted/20">
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <GitBranch className="h-3.5 w-3.5 text-primary" />
                  Подзадачи ({task.subtasks?.length || 0})
                </Label>
                {task.subtasks && task.subtasks.length > 0 ? (
                  <div className="space-y-1">
                    {task.subtasks.map((st) => (
                      <button
                        type="button"
                        key={st.id}
                        onClick={() => onNavigateToTask(st)}
                        className="w-full flex items-center justify-between p-2 rounded-lg bg-background border hover:border-primary/50 text-xs text-left"
                      >
                        <span className="truncate font-medium">
                          #{st.id} {st.title}
                        </span>
                        <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground" />
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-muted-foreground">Няма подзадачи.</p>
                )}
              </div>

              {/* Resources & Files (3NF) */}
              <div className="rounded-xl border p-3 space-y-2 bg-muted/20">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold flex items-center gap-1.5">
                    <Paperclip className="h-3.5 w-3.5 text-primary" />
                    Ресурси и файлове ({resources.length})
                  </Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 text-[11px]"
                    onClick={() => setShowAddResource(!showAddResource)}
                  >
                    <Plus className="h-3 w-3 mr-1" /> Прикачи
                  </Button>
                </div>

                {showAddResource && (
                  <div className="p-2.5 rounded-lg bg-background border space-y-2 text-xs">
                    <Input
                      placeholder="Име на ресурс (напр. ER диаграма)"
                      value={resName}
                      onChange={(e) => setResName(e.target.value)}
                      className="h-7 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <Select value={resType} onValueChange={(v) => setResType(v as ResourceType)}>
                        <SelectTrigger className="h-7 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="document">document</SelectItem>
                          <SelectItem value="image">image</SelectItem>
                          <SelectItem value="link">link</SelectItem>
                          <SelectItem value="archive">archive</SelectItem>
                          <SelectItem value="other">other</SelectItem>
                        </SelectContent>
                      </Select>
                      <Input
                        type="number"
                        min={0}
                        placeholder="Размер (KB)"
                        value={fileSizeKb}
                        onChange={(e) => setFileSizeKb(e.target.value)}
                        className="h-7 text-xs"
                      />
                    </div>
                    <Input
                      placeholder="Име на файл (напр. spec.pdf)"
                      value={fileName}
                      onChange={(e) => setFileName(e.target.value)}
                      className="h-7 text-xs"
                    />
                    <Input
                      placeholder="URL (https://... или /docs/...)"
                      value={fileUrl}
                      onChange={(e) => setFileUrl(e.target.value)}
                      className="h-7 text-xs"
                    />
                    <Button type="button" size="sm" className="h-7 text-xs w-full" onClick={handleAddResource}>
                      Запази в resources + files
                    </Button>
                  </div>
                )}

                {resources.length > 0 ? (
                  <div className="space-y-1.5">
                    {resources.map((r) => (
                      <div key={r.id} className="p-2 rounded-lg bg-background border text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold truncate">{r.name}</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted font-mono">
                              {r.resource_type}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteResource(r.id)}
                              className="text-muted-foreground hover:text-destructive"
                              title="Изтрий ресурс"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                        {r.files.map((f) => (
                          <a
                            key={f.id}
                            href={f.file_url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center justify-between text-[11px] text-primary hover:underline"
                          >
                            <span className="truncate">{f.file_name}</span>
                            <span className="font-mono text-muted-foreground ml-2 shrink-0">
                              {f.file_size_kb} KB
                            </span>
                          </a>
                        ))}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-muted-foreground">Няма прикачени ресурси.</p>
                )}
              </div>
            </div>
          )}

          <DialogFooter className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t">
            {isExisting && task ? (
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
              </div>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
                Отказ
              </Button>
              <Button type="submit" size="sm" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                {isExisting ? "Запази промените" : "Създай задача"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
