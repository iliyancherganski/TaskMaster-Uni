"use client";

import React, { useState } from "react";
import {
  DndContext,
  DragOverlay,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragStartEvent,
  DragOverEvent,
  DragEndEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates, arrayMove } from "@dnd-kit/sortable";
import { Plus } from "lucide-react";
import { Status, TaskWithDetails } from "@/types/database.types";
import { KanbanColumn } from "./KanbanColumn";
import { KanbanCard } from "./KanbanCard";
import { api } from "@/lib/api-client";
import { Button } from "@/components/ui/button";

interface KanbanBoardProps {
  statuses: Status[];
  tasks: TaskWithDetails[];
  onTasksChange: (tasks: TaskWithDetails[]) => void;
  onAddTask: (statusId: number) => void;
  onAddSubtask: (parentTask: TaskWithDetails) => void;
  onEditTask: (task: TaskWithDetails) => void;
  onArchiveTask: (taskId: number) => void;
  onDeleteTask: (taskId: number) => void;
  onEditColumn: (status: Status) => void;
  onDeleteColumn: (statusId: number) => void;
  onAddColumn: () => void;
  onOpenSubtask: (subtask: TaskWithDetails) => void;
  onSelectUser?: (userId: number) => void;
}

function parseTaskId(dndId: string): number | null {
  if (!dndId.startsWith("task-")) return null;
  const n = Number(dndId.replace("task-", ""));
  return Number.isInteger(n) ? n : null;
}

function parseColId(dndId: string): number | null {
  if (!dndId.startsWith("col-")) return null;
  const n = Number(dndId.replace("col-", ""));
  return Number.isInteger(n) ? n : null;
}

export function KanbanBoard({
  statuses,
  tasks,
  onTasksChange,
  onAddTask,
  onAddSubtask,
  onEditTask,
  onArchiveTask,
  onDeleteTask,
  onEditColumn,
  onDeleteColumn,
  onAddColumn,
  onOpenSubtask,
  onSelectUser,
}: KanbanBoardProps) {
  const [activeTask, setActiveTask] = useState<TaskWithDetails | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragStart = (event: DragStartEvent) => {
    const id = parseTaskId(String(event.active.id));
    if (id !== null) {
      const found = tasks.find((t) => t.id === id);
      if (found) setActiveTask(found);
    }
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!over) return;

    const activeTaskId = parseTaskId(String(active.id));
    if (activeTaskId === null) return;

    const overStr = String(over.id);
    if (String(active.id) === overStr) return;

    const activeIndex = tasks.findIndex((t) => t.id === activeTaskId);
    if (activeIndex === -1) return;

    const overTaskId = parseTaskId(overStr);
    const overColId = parseColId(overStr);

    if (overTaskId !== null) {
      const overIndex = tasks.findIndex((t) => t.id === overTaskId);
      if (overIndex !== -1 && tasks[activeIndex].status_id !== tasks[overIndex].status_id) {
        const updated = [...tasks];
        updated[activeIndex] = {
          ...updated[activeIndex],
          status_id: tasks[overIndex].status_id,
        };
        onTasksChange(arrayMove(updated, activeIndex, overIndex));
      }
    } else if (overColId !== null && tasks[activeIndex].status_id !== overColId) {
      const updated = [...tasks];
      updated[activeIndex] = { ...updated[activeIndex], status_id: overColId };
      onTasksChange(updated);
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveTask(null);
    if (!over) return;

    const activeTaskId = parseTaskId(String(active.id));
    if (activeTaskId === null) return;

    const activeIndex = tasks.findIndex((t) => t.id === activeTaskId);
    if (activeIndex === -1) return;

    const overStr = String(over.id);
    let targetStatusId = tasks[activeIndex].status_id;

    const overColId = parseColId(overStr);
    const overTaskId = parseTaskId(overStr);

    if (overColId !== null) {
      targetStatusId = overColId;
    } else if (overTaskId !== null) {
      const overTask = tasks.find((t) => t.id === overTaskId);
      if (overTask) targetStatusId = overTask.status_id;
    }

    if (overTaskId !== null && activeTaskId !== overTaskId) {
      const overIndex = tasks.findIndex((t) => t.id === overTaskId);
      if (overIndex !== -1) {
        onTasksChange(arrayMove(tasks, activeIndex, overIndex));
      }
    }

    try {
      await api.moveTask(activeTaskId, targetStatusId, activeIndex);
    } catch (err) {
      console.error("Failed to persist task status update:", err);
    }
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
    >
      <div className="flex gap-5 overflow-x-auto pb-6 pt-2 items-start">
        {statuses.map((status) => {
          const columnTasks = tasks.filter((t) => t.status_id === status.id);
          return (
            <KanbanColumn
              key={status.id}
              status={status}
              tasks={columnTasks}
              allStatuses={statuses}
              onAddTask={onAddTask}
              onAddSubtask={onAddSubtask}
              onEditTask={onEditTask}
              onArchiveTask={onArchiveTask}
              onDeleteTask={onDeleteTask}
              onEditColumn={onEditColumn}
              onDeleteColumn={onDeleteColumn}
              onOpenSubtask={onOpenSubtask}
              onSelectUser={onSelectUser}
            />
          );
        })}

        <div className="flex flex-col w-72 shrink-0 rounded-2xl border-2 border-dashed border-border/80 bg-muted/20 p-4 transition-colors hover:border-primary/50 hover:bg-muted/40">
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Button variant="outline" size="sm" className="gap-1.5 text-xs shadow-xs" onClick={onAddColumn}>
              <Plus className="h-4 w-4 text-primary" />
              <span>Нова статус колона</span>
            </Button>
            <p className="mt-2 text-[11px] text-muted-foreground">
              Създайте нов етап за вашето табло
            </p>
          </div>
        </div>
      </div>

      <DragOverlay>
        {activeTask ? (
          <KanbanCard
            task={activeTask}
            status={statuses.find((s) => s.id === activeTask.status_id)}
            allStatuses={statuses}
            isOverlay
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
