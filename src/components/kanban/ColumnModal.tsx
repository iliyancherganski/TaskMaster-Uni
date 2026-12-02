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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Status } from "@/types/database.types";
import { Loader2, Palette, Check } from "lucide-react";

interface ColumnModalProps {
  isOpen: boolean;
  onClose: () => void;
  status?: Status | null;
  onSave: (statusData: {
    name: string;
    color: string;
    description?: string;
    is_done?: boolean;
  }) => Promise<void>;
}

const PRESET_COLORS = [
  "#64748b", "#3b82f6", "#0284c7", "#06b6d4", "#14b8a6", "#10b981", "#22c55e", "#84cc16",
  "#f59e0b", "#eab308", "#ea580c", "#f97316", "#dc2626", "#f43f5e", "#ec4899", "#8b5cf6",
];

export function ColumnModal({ isOpen, onClose, status, onSave }: ColumnModalProps) {
  const isEditing = Boolean(status?.id);
  const [name, setName] = useState("");
  const [color, setColor] = useState("#3b82f6");
  const [description, setDescription] = useState("");
  const [isDone, setIsDone] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status) {
      setName(status.name);
      setColor(status.color || "#3b82f6");
      setDescription(status.description || "");
      setIsDone(Boolean(status.is_done));
    } else {
      setName("");
      setColor("#3b82f6");
      setDescription("");
      setIsDone(false);
    }
    setError(null);
  }, [status, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError("Името на колоната трябва да е поне 2 символа.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await onSave({
        name: name.trim(),
        color,
        description: description.trim() || undefined,
        is_done: isDone,
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Грешка при запис на статус");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader className="mb-4">
            <DialogTitle className="flex items-center gap-2 text-lg font-bold">
              <span className="h-3.5 w-3.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
              <span>{isEditing ? `Редакция на статус: ${status?.name}` : "Нова статус колона"}</span>
            </DialogTitle>
            <DialogDescription>
              Таблица <code>statuses</code> в PostgreSQL (с CHECK ограничение за HEX цвят).
            </DialogDescription>
          </DialogHeader>

          {error && (
            <div className="mb-4 rounded-md bg-destructive/10 p-2.5 text-xs text-destructive">
              {error}
            </div>
          )}

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="col-name" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Име на статуса *
              </Label>
              <Input
                id="col-name"
                placeholder="напр. QA Тестване, Блокирана..."
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Palette className="h-3.5 w-3.5" /> Цвят
                </Label>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-muted-foreground uppercase">{color}</span>
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="h-6 w-6 cursor-pointer rounded border border-border bg-transparent p-0"
                  />
                </div>
              </div>
              <div className="grid grid-cols-8 gap-2 p-2 rounded-lg border bg-muted/30">
                {PRESET_COLORS.map((hex) => (
                  <button
                    type="button"
                    key={hex}
                    onClick={() => setColor(hex)}
                    className="flex h-7 w-7 items-center justify-center rounded-full transition-transform hover:scale-110"
                    style={{ backgroundColor: hex }}
                  >
                    {color.toLowerCase() === hex.toLowerCase() && (
                      <Check className="h-3.5 w-3.5 text-white drop-shadow" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="col-desc" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Описание
              </Label>
              <Textarea
                id="col-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                className="text-xs"
              />
            </div>

            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={isDone}
                onChange={(e) => setIsDone(e.target.checked)}
                className="rounded border-border"
              />
              <span>Маркирай като финален статус („Завършена задача“)</span>
            </label>
          </div>

          <DialogFooter className="mt-5 pt-3 border-t">
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
              Отказ
            </Button>
            <Button type="submit" size="sm" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              {isEditing ? "Запази" : "Добави колона"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
