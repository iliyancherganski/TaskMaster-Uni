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
  Archive,
  GitBranchPlus,
} from "lucide-react";
import { TaskWithDetails, Status } from "@/types/database.types";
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

function formatMonthDay(dateStr?: string | null): string | null {
  if (!dateStr) return null;
  const parts = dateStr.slice(0, 10).split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

interface KanbanCardProps {
  task: TaskWithDetails;
  status?: Status;
  allStatuses?: Status[];
  isOverlay?: boolean;
  onEdit?: (task: TaskWithDetails) => void;
  onAddSubtask?: (parentTask: TaskWithDetails) => void;
  onArchive?: (taskId: number) => void;
  onDelete?: (taskId: number) => void;
  onOpenSubtask?: (subtask: TaskWithDetails) => void;
  onSelectUser?: (userId: number) => void;
}

export function KanbanCard({
  task,
  status,
  allStatuses,
  isOverlay = false,
  onEdit,
  onAddSubtask,
  onArchive,
  onDelete,
  onOpenSubtask,
  onSelectUser,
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

  const shortDueDate = React.useMemo(() => formatMonthDay(task.due_date), [task.due_date]);

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={() => onEdit?.(task)}
      className={`group relative rounded-xl border text-card-foreground shadow-xs transition-all duration-200 select-none overflow-hidden cursor-pointer ${
        task.is_archived
          ? "bg-amber-50 border-amber-300/90 hover:border-amber-400"
          : "bg-card border-border/80 hover:border-slate-400/80"
      } ${
        isDragging ? "opacity-30 border-dashed border-primary" : "hover:shadow-md"
      } ${isOverlay ? "rotate-2 shadow-2xl ring-2 ring-primary scale-105 cursor-grabbing" : ""}`}
    >
      {status && <div className="h-1 w-full" style={{ backgroundColor: status.color }} />}

      <div className="p-3.5 space-y-2.5">
        {/* Top Row: Tags + Drag & Menu */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {task.is_archived && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-200/80 text-amber-900 border border-amber-400/60">
                Архив
              </span>
            )}
            {task.tags && task.tags.length > 0 ? (
              task.tags.map((tag) => (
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
              ))
            ) : (
              <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                Задача
              </span>
            )}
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
                {onAddSubtask && (
                  <DropdownMenuItem
                    onClick={() => onAddSubtask(task)}
                    className="cursor-pointer gap-2 text-primary"
                  >
                    <GitBranchPlus className="h-3.5 w-3.5" /> Нова подзадача
                  </DropdownMenuItem>
                )}
                {onArchive && (
                  <DropdownMenuItem
                    onClick={() => onArchive(task.id)}
                    className="cursor-pointer gap-2 text-amber-600 dark:text-amber-400"
                  >
                    <Archive className="h-3.5 w-3.5" /> Архивирай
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

        {/* Title */}
        <div>
          <h4 className="text-sm font-semibold leading-snug text-foreground hover:text-primary transition-colors line-clamp-2">
            <span className="text-[11px] font-mono text-muted-foreground mr-1">#{task.id}</span>
            {task.title}
          </h4>
        </div>

        {/* Project, Counters & Budget (€) */}
        <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
          {task.project ? (
            <div className="flex items-center gap-1 min-w-0 font-medium">
              <FolderKanban className="h-3 w-3 text-primary/80 shrink-0" />
              <span className="truncate">{task.project.name}</span>
            </div>
          ) : (
            <div />
          )}
          <div className="flex items-center gap-2 shrink-0">
            {totalSubtasks > 0 && (
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                  completedSubtasks === totalSubtasks ? "text-emerald-500 font-semibold" : ""
                }`}
              >
                <CheckSquare className="h-3 w-3 shrink-0" />
                {completedSubtasks}/{totalSubtasks}
              </span>
            )}
            {totalAttachments > 0 && (
              <span className="inline-flex items-center gap-0.5 text-[10px] font-medium">
                <Paperclip className="h-3 w-3" />
                {totalAttachments}
              </span>
            )}
            <span className="inline-flex items-center font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
              €{Number(task.budget_eur ?? 0).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
            </span>
          </div>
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

        {/* Footer Row: Left = Due Date (Month & Day), Right = User Icons */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/40 text-xs text-muted-foreground">
          <div>
            {shortDueDate ? (
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium border ${
                  isOverdue
                    ? "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30 font-bold"
                    : "bg-muted/60 text-muted-foreground border-border/50"
                }`}
              >
                <Calendar className="h-3 w-3" />
                <span>{shortDueDate}</span>
              </span>
            ) : (
              <span className="text-[10px] text-muted-foreground/50 italic">Без срок</span>
            )}
          </div>

          <div className="flex items-center -space-x-1.5">
            {task.assignments && task.assignments.length > 0 ? (
              task.assignments.map((a) => (
                <button
                  key={a.user_id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectUser?.(a.user_id);
                  }}
                  className="rounded-full focus:outline-none focus:ring-2 focus:ring-primary/50 hover:scale-110 hover:z-10 transition-transform cursor-pointer"
                  title={`${a.user_full_name || `User #${a.user_id}`} (${a.assignment_role}) — кликни за профил`}
                >
                  <Avatar className="h-6 w-6 ring-2 ring-background">
                    {a.user_avatar_url && <AvatarImage src={a.user_avatar_url} />}
                    <AvatarFallback className="text-[9px] font-semibold bg-slate-200 text-slate-700">
                      {getInitials(a.user_full_name || "U")}
                    </AvatarFallback>
                  </Avatar>
                </button>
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
