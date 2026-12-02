"use client";

import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { FolderKanban, Loader2 } from "lucide-react";
import { Project } from "@/types/database.types";

interface ProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  project?: Project | null;
  onSave: (data: {
    name: string;
    description?: string;
    budget: number;
    start_date: string;
  }) => Promise<void>;
}

export function ProjectModal({
  isOpen,
  onClose,
  project,
  onSave,
}: ProjectModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [budget, setBudget] = useState("5000");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (project) {
      setName(project.name);
      setDescription(project.description || "");
      setBudget(String(project.budget ?? 0));
      setStartDate(project.start_date ? project.start_date.slice(0, 10) : new Date().toISOString().slice(0, 10));
    } else {
      setName("");
      setDescription("");
      setBudget("5000");
      setStartDate(new Date().toISOString().slice(0, 10));
    }
    setError(null);
  }, [project, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError("Името на проекта трябва да е поне 2 символа.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await onSave({
        name: name.trim(),
        description: description.trim() || undefined,
        budget: Math.max(0, Number(budget) || 0),
        start_date: startDate,
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Грешка при запис на проект");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <div className="flex items-center gap-2 mb-1">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <FolderKanban className="h-5 w-5" />
              </div>
              <DialogTitle className="text-lg font-bold">
                {project ? "Редакция на проект" : "Нов проект"}
              </DialogTitle>
            </div>
          </DialogHeader>

          <div className="space-y-4 py-3">
            {error && (
              <div className="rounded-lg bg-destructive/10 p-2.5 text-xs text-destructive">
                {error}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="project-name" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Име на проекта *
              </Label>
              <Input
                id="project-name"
                placeholder="напр. Студентски портал, Спринт 2..."
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
                className="text-sm font-medium"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="project-budget" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Бюджет (лв.)
                </Label>
                <Input
                  id="project-budget"
                  type="number"
                  min={0}
                  step="100"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className="text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="project-start" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Начална дата
                </Label>
                <Input
                  id="project-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="project-desc" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Описание
              </Label>
              <Textarea
                id="project-desc"
                placeholder="Кратко описание и цели на проекта..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                className="text-xs"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
              Отказ
            </Button>
            <Button type="submit" size="sm" disabled={isSubmitting || name.trim().length < 2}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {project ? "Запази промените" : "Създай проект"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
