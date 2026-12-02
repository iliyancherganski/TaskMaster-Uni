"use client";

import React from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  MoreVertical,
  CheckSquare,
  Paperclip,
  Calendar,
  Pencil,
  Trash2,
  GripVertical,
  ExternalLink,
  FolderKanban,
  Clock,
  Archive,
} from "lucide-react";
import { TaskWithDetails, Status, TaskPriority } from "@/types/database.types";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getInitials } from "@/lib/utils";
import { formatDeadlineDate, getDeadlineTimeRemaining } from "@/lib/date-utils";

const PRIORITY_STYLES: Record<TaskPriority, { label: string; className: string }> = {
  critical: {
    label: "Критичен",
    className: "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30",
  },
  high: {
    label: "Висок",
    className: "bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30",
  },
  medium: {
    label: "Среден",
    className: "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30",
  },
  low: {
    label: "Нисък",
    className: "bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-500/30",
  },
};

interface KanbanCardProps {
  task: TaskWithDetails;
  status?: Status;
  allStatuses?: Status[];
  isOverlay?: boolean;
  onEdit?: (task: TaskWithDetails) => void;
  onArchive?: (taskId: number) => void;
  onDelete?: (taskId: number) => void;
  onOpenSubtask?: (subtask: TaskWithDetails) => void;
}

export function KanbanCard({
  task,
  status,
  allStatuses,
  isOverlay = false,
  onEdit,
  onArchive,
  onDelete,
  onOpenSubtask,
}: KanbanCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: `task-${task.id}`,
    data: { type: "Task", task },
    disabled: isOverlay,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const isSubtaskCompleted = React.useCallback(
    (st: TaskWithDetails) => {
      if (st.status?.is_done) return true;
      const found = allStatuses?.find((s) => s.id === st.status_id);
      return Boolean(found?.is_done);
    },
    [allStatuses]
  );

  const completedSubtasks = task.subtasks?.filter(isSubtaskCompleted).length || 0;
  const totalSubtasks = task.subtasks?.length || 0;
  const totalAttachments =
    task.resources?.reduce((acc, res) => acc + Math.max(1, res.files?.length || 0), 0) || 0;

  const isOverdue = React.useMemo(() => {
    if (!task.due_date || status?.is_done) return false;
    const due = new Date(`${task.due_date.slice(0, 10)}T23:59:59`);
    return due.getTime() < Date.now();
  }, [task.due_date, status?.is_done]);

  const deadlineRemaining = React.useMemo(
    () => getDeadlineTimeRemaining(task.due_date),
    [task.due_date]
  );

  const priorityMeta = PRIORITY_STYLES[task.priority] || PRIORITY_STYLES.medium;

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={() => onEdit?.(task)}
      className={`group relative rounded-xl border bg-card text-card-foreground border-border/80 shadow-xs transition-all duration-200 select-none overflow-hidden cursor-pointer ${
        isDragging
          ? "opacity-30 border-dashed border-primary"
          : "hover:shadow-md hover:border-slate-400/80 dark:hover:border-border"
      } ${isOverlay ? "rotate-2 shadow-2xl ring-2 ring-primary scale-105 cursor-grabbing" : ""}`}
    >
      {status && <div className="h-1 w-full" style={{ backgroundColor: status.color }} />}

      <div className="p-3.5 space-y-2.5">
        {/* Top Row: Priority + Tags + Drag & Menu */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span
              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${priorityMeta.className}`}
            >
              {priorityMeta.label}
            </span>
            {task.tags?.map((tag) => (
              <span
                key={tag.id}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border"
                style={{
                  backgroundColor: `${tag.color}15`,
                  borderColor: `${tag.color}40`,
                  color: tag.color,
                }}
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: tag.color }} />
                {tag.name}
              </span>
            ))}
          </div>

          <div
            className="flex items-center gap-0.5 shrink-0 opacity-80 group-hover:opacity-100"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              {...attributes}
              {...listeners}
              onClick={(e) => e.stopPropagation()}
              className="p-1 rounded text-muted-foreground hover:text-foreground cursor-grab active:cursor-grabbing hover:bg-muted"
              title="Премести задачата"
            >
              <GripVertical className="h-3.5 w-3.5" />
            </button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-muted"
                  onClick={(e) => e.stopPropagation()}
                >
                  <MoreVertical className="h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={() => onEdit?.(task)} className="cursor-pointer gap-2">
                  <Pencil className="h-3.5 w-3.5" /> Редакция
                </DropdownMenuItem>
                {onArchive && (
                  <DropdownMenuItem
                    onClick={() => onArchive(task.id)}
                    className="cursor-pointer gap-2 text-amber-600 dark:text-amber-400"
                  >
                    <Archive className="h-3.5 w-3.5" /> Архивирай (Soft Delete)
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                {onDelete && (
                  <DropdownMenuItem
                    onClick={() => onDelete(task.id)}
                    className="cursor-pointer text-destructive focus:text-destructive gap-2"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Изтрий окончателно
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Title & Description */}
        <div className="space-y-1">
          <h4 className="text-sm font-semibold leading-snug text-foreground hover:text-primary transition-colors line-clamp-2">
            <span className="text-[11px] font-mono text-muted-foreground mr-1">#{task.id}</span>
            {task.title}
          </h4>
          {task.description && (
            <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
              {task.description}
            </p>
          )}
        </div>

        {/* Project & Estimated Hours */}
        <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
          {task.project && (
            <div className="flex items-center gap-1 min-w-0 font-medium">
              <FolderKanban className="h-3 w-3 text-primary/80 shrink-0" />
              <span className="truncate">{task.project.name}</span>
            </div>
          )}
          <span className="inline-flex items-center gap-1 font-mono text-[10px] px-1.5 py-0.5 rounded bg-muted/70 shrink-0">
            <Clock className="h-3 w-3" />
            {task.estimated_hours} ч.
          </span>
        </div>

        {/* Subtasks Preview */}
        {task.subtasks && task.subtasks.length > 0 && (
          <div className="space-y-1 pt-1.5 border-t border-border/50">
            <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center justify-between">
              <span>Подзадачи ({task.subtasks.length})</span>
              {task.subtasks.length > 3 && (
                <span className="text-[9px] font-normal">+{task.subtasks.length - 3} още</span>
              )}
            </div>
            <div className="space-y-1">
              {task.subtasks.slice(0, 3).map((st) => {
                const isStDone = isSubtaskCompleted(st);
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onOpenSubtask) onOpenSubtask(st);
                      else onEdit?.(st);
                    }}
                    className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md bg-muted/40 hover:bg-muted/80 text-left text-xs transition-colors group/st border border-border/40"
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                        isStDone ? "bg-emerald-500" : "bg-primary/70"
                      }`}
                    />
                    <span
                      className={`truncate flex-1 text-[11px] font-medium ${
                        isStDone
                          ? "line-through text-muted-foreground"
                          : "text-foreground group-hover/st:text-primary"
                      }`}
                    >
                      {st.title}
                    </span>
                    <ExternalLink className="h-3 w-3 opacity-0 group-hover/st:opacity-80 shrink-0 text-muted-foreground" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Deadline Row */}
        {task.due_date && (
          <div className="flex items-center justify-end pt-1.5 border-t border-border/40">
            <span
              className={`inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded-md text-[10px] font-medium border ${
                isOverdue
                  ? "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30 font-bold"
                  : "bg-muted/60 text-muted-foreground border-border/50"
              }`}
            >
              <Calendar className="h-3 w-3" />
              <span>{formatDeadlineDate(task.due_date)}</span>
              {deadlineRemaining && !status?.is_done && (
                <span className={`text-[9px] px-1 rounded border font-semibold ${deadlineRemaining.badgeStyle}`}>
                  {deadlineRemaining.shortLabel}
                </span>
              )}
            </span>
          </div>
        )}

        {/* Footer: Counts + Assignees */}
        <div className="flex items-center justify-between pt-1.5 border-t border-border/40 text-xs text-muted-foreground">
          <div className="flex items-center gap-3">
            {totalSubtasks > 0 && (
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                  completedSubtasks === totalSubtasks ? "text-emerald-500 font-semibold" : ""
                }`}
              >
                <CheckSquare className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {completedSubtasks}/{totalSubtasks}
                </span>
              </span>
            )}
            {totalAttachments > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium">
                <Paperclip className="h-3.5 w-3.5" />
                <span>{totalAttachments}</span>
              </span>
            )}
          </div>

          <div className="flex items-center -space-x-1.5 overflow-hidden">
            {task.assignments && task.assignments.length > 0 ? (
              task.assignments.map((a) => (
                <Avatar
                  key={a.user_id}
                  className="h-6 w-6 ring-2 ring-background"
                  title={`${a.user_full_name || `User #${a.user_id}`} (${a.assignment_role}, ${a.allocated_hours}ч.)`}
                >
                  {a.user_avatar_url && <AvatarImage src={a.user_avatar_url} />}
                  <AvatarFallback className="text-[9px] bg-slate-200 dark:bg-slate-700">
                    {getInitials(a.user_full_name || "U")}
                  </AvatarFallback>
                </Avatar>
              ))
            ) : (
              <span className="text-[10px] text-muted-foreground/60 italic">Неразпределена</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
