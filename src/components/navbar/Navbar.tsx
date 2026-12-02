"use client";

import React, { useState } from "react";
import Image from "next/image";
import {
  Plus,
  Database as DatabaseIcon,
  Copy,
  Check,
  FolderKanban,
  Pencil,
  Trash2,
  BarChart3,
  Cpu,
  Table2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { User, Project } from "@/types/database.types";
import { getInitials } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

export type AppSection = "board" | "reports" | "procedures" | "admin";

interface NavbarProps {
  connected: boolean;
  dbName?: string;
  pgVersion?: string;
  dbError?: string;
  users: User[];
  projects: Project[];
  selectedProjectId: string;
  onProjectChange: (projectId: string) => void;
  onNewProject: () => void;
  onEditProject: (project: Project) => void;
  onDeleteProject: (project: Project) => void;
  currentSection: AppSection;
  onSectionChange: (section: AppSection) => void;
}

export function Navbar({
  connected,
  dbName,
  pgVersion,
  dbError,
  users,
  projects,
  selectedProjectId,
  onProjectChange,
  onNewProject,
  onEditProject,
  onDeleteProject,
  currentSection,
  onSectionChange,
}: NavbarProps) {
  const currentProject =
    selectedProjectId !== "all"
      ? projects.find((p) => String(p.id) === selectedProjectId) || null
      : null;

  const [isDbModalOpen, setIsDbModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const setupCommands = `psql -U postgres -c "CREATE DATABASE taskmaster_uni;"
psql -U postgres -d taskmaster_uni -f database/01_schema.sql
psql -U postgres -d taskmaster_uni -f database/02_seed_data.sql
psql -U postgres -d taskmaster_uni -f database/03_stored_procedures.sql`;

  const copyCommands = () => {
    navigator.clipboard.writeText(setupCommands);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="flex h-16 items-center justify-between px-4 sm:px-6 gap-3">
          {/* Left: Project Selector & Actions */}
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-40 sm:w-48 shrink-0">
              <Select value={selectedProjectId} onValueChange={onProjectChange}>
                <SelectTrigger className="h-9 text-xs rounded-xl bg-muted/40 hover:bg-muted/70 border-border/80 font-medium">
                  <div className="flex items-center gap-2 truncate">
                    <FolderKanban className="h-3.5 w-3.5 text-primary shrink-0" />
                    <SelectValue placeholder="Всички проекти" />
                  </div>
                </SelectTrigger>
                <SelectContent align="start">
                  <SelectItem value="all" className="text-xs font-semibold">
                    <div className="flex items-center gap-2">
                      <FolderKanban className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span>Всички проекти</span>
                    </div>
                  </SelectItem>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)} className="text-xs">
                      <div className="flex items-center gap-2">
                        <FolderKanban className="h-3.5 w-3.5 text-primary/70 shrink-0" />
                        <span>
                          {p.name}
                          {p.is_archived ? " (архив)" : ""}
                        </span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {currentProject && (
              <div className="hidden lg:flex items-center gap-1.5 pl-2 border-l border-border/60 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-xs gap-1 rounded-lg text-muted-foreground hover:text-foreground"
                  onClick={() => onEditProject(currentProject)}
                  title="Редакция на проекта"
                >
                  <Pencil className="h-3 w-3" />
                  <span className="hidden 2xl:inline text-[11px]">Редакция</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-xs gap-1 rounded-lg text-destructive hover:bg-destructive/10 border-destructive/30"
                  onClick={() => onDeleteProject(currentProject)}
                  title="Изтриване на проекта"
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 px-2.5 text-xs gap-1 rounded-xl border-dashed hover:border-primary/50 text-muted-foreground hover:text-foreground shrink-0 hidden sm:inline-flex"
              onClick={onNewProject}
              title="Създай нов проект"
            >
              <Plus className="h-3.5 w-3.5 text-primary" />
              <span className="hidden xl:inline">Нов проект</span>
            </Button>
          </div>

          {/* Center: Main Navigation Switcher */}
          <nav className="flex items-center p-1 rounded-xl bg-muted/50 border border-border/70 shrink-0 shadow-2xs overflow-x-auto">
            <button
              type="button"
              onClick={() => onSectionChange("board")}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                currentSection === "board"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <FolderKanban className="h-3.5 w-3.5 text-primary" />
              <span>Табло</span>
            </button>
            <button
              type="button"
              onClick={() => onSectionChange("reports")}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                currentSection === "reports"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5 text-emerald-500" />
              <span>Справки</span>
              <span className="text-[10px] px-1.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-mono">
                9
              </span>
            </button>
            <button
              type="button"
              onClick={() => onSectionChange("procedures")}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                currentSection === "procedures"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Cpu className="h-3.5 w-3.5 text-violet-500" />
              <span>Процедури</span>
              <span className="text-[10px] px-1.5 rounded-full bg-violet-500/15 text-violet-600 dark:text-violet-400 font-mono">
                5
              </span>
            </button>
            <button
              type="button"
              onClick={() => onSectionChange("admin")}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                currentSection === "admin"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Table2 className="h-3.5 w-3.5 text-amber-500" />
              <span>CRUD</span>
            </button>
          </nav>

          {/* Right: PostgreSQL status, theme toggle, team avatars, logo */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsDbModalOpen(true)}
              className="relative flex items-center justify-center h-8 w-8 rounded-full border border-border/70 bg-muted/30 hover:bg-muted/70 transition-colors cursor-pointer"
              title={
                connected
                  ? `PostgreSQL свързан (${dbName || "taskmaster_uni"})`
                  : "PostgreSQL не е свързан — кликни за инструкции"
              }
              aria-label="PostgreSQL статус"
            >
              <DatabaseIcon className="h-3.5 w-3.5 text-muted-foreground" />
              <span
                className={`absolute top-1 right-1 h-2.5 w-2.5 rounded-full ring-2 ring-background ${
                  connected
                    ? "bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.8)]"
                    : "bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]"
                }`}
              />
            </button>

            <ThemeToggle />

            <div className="hidden xl:flex items-center -space-x-1.5 overflow-hidden pl-1">
              {users.slice(0, 4).map((user) => (
                <Avatar
                  key={user.id}
                  className="h-8 w-8 ring-2 ring-background"
                  title={`${user.full_name} (${user.role})`}
                >
                  {user.avatar_url && <AvatarImage src={user.avatar_url} />}
                  <AvatarFallback className="text-[10px] bg-slate-200 dark:bg-slate-700">
                    {getInitials(user.full_name)}
                  </AvatarFallback>
                </Avatar>
              ))}
            </div>

            <div className="hidden sm:flex items-center gap-2 pl-2.5 border-l border-border/70 shrink-0">
              <div className="relative flex h-8 w-8 items-center justify-center rounded-xl overflow-hidden shadow-xs bg-background border border-border/60">
                <Image
                  src="/logo.png"
                  alt="TaskMaster Uni Logo"
                  width={32}
                  height={32}
                  className="h-full w-full object-contain p-0.5"
                  priority
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm tracking-tight text-foreground">
                  TaskMaster
                </span>
                <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                  SQL
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* PostgreSQL Setup & Status Modal */}
      <Dialog open={isDbModalOpen} onOpenChange={setIsDbModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <DatabaseIcon className="h-5 w-5 text-primary" />
              PostgreSQL Конфигурация (Чист SQL без ORM)
            </DialogTitle>
            <DialogDescription>
              Директна връзка към PostgreSQL чрез драйвера <code>pg</code>, параметризирани SQL заявки и 5 съхранени процедури.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 text-xs">
            <div className="rounded-lg border bg-muted/30 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">Статус на връзката:</span>
                <span
                  className={`font-semibold px-2 py-0.5 rounded text-[11px] ${
                    connected
                      ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                      : "bg-red-500/20 text-red-600 dark:text-red-400"
                  }`}
                >
                  {connected
                    ? `Свързан: ${dbName || "PostgreSQL"} (${pgVersion || ""})`
                    : "Няма връзка с PostgreSQL"}
                </span>
              </div>
              {dbError && (
                <p className="text-red-500 font-mono text-[11px] break-all">{dbError}</p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">
                  Инициализация на базата данни (psql):
                </span>
                <Button variant="outline" size="sm" className="h-7 text-[11px] gap-1" onClick={copyCommands}>
                  {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  {copied ? "Копирано" : "Копирай команди"}
                </Button>
              </div>
              <pre className="p-3 rounded-lg bg-slate-950 text-slate-100 font-mono text-[11px] overflow-x-auto">
                {setupCommands}
              </pre>
              <p className="text-muted-foreground text-[11px]">
                Задайте <code>DATABASE_URL</code> във файл <code>.env.local</code> (виж <code>.env.example</code>) и презаредете страницата.
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
