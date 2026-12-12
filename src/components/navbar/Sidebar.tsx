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
  Table2,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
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

export type AppSection = "board" | "reports" | "admin";

interface SidebarProps {
  currentUser: User;
  onLogout: () => void;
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
  canManageProjects: boolean;
  canAccessAdmin: boolean;
  canViewReports: boolean;
  onSelectUser: (userId: number) => void;
}

export function Sidebar({
  currentUser,
  onLogout,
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
  canManageProjects,
  canAccessAdmin,
  canViewReports,
  onSelectUser,
}: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [isDbModalOpen, setIsDbModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const currentProject =
    selectedProjectId !== "all"
      ? projects.find((p) => String(p.id) === selectedProjectId) || null
      : null;

  const setupCommands = `psql -U postgres -c "CREATE DATABASE taskmaster_uni;"
psql -U postgres -d taskmaster_uni -f database/01_schema.sql
psql -U postgres -d taskmaster_uni -f database/02_seed_data.sql
psql -U postgres -d taskmaster_uni -f database/03_stored_procedures.sql`;

  const copyCommands = () => {
    navigator.clipboard.writeText(setupCommands);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const navItems: {
    id: AppSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    iconColor: string;
    badge?: string;
    badgeClass?: string;
    visible: boolean;
  }[] = [
    {
      id: "board",
      label: "Табло (Kanban)",
      icon: FolderKanban,
      iconColor: "text-primary",
      visible: true,
    },
    {
      id: "reports",
      label: "Справки",
      icon: BarChart3,
      iconColor: "text-emerald-500",
      badge: "9",
      badgeClass: "bg-emerald-500/15 text-emerald-600",
      visible: canViewReports,
    },
    {
      id: "admin",
      label: "Управление",
      icon: Table2,
      iconColor: "text-amber-500",
      visible: canAccessAdmin,
    },
  ];

  return (
    <>
      <aside
        className={`sticky top-0 z-40 h-screen shrink-0 flex flex-col border-r border-border bg-card/95 backdrop-blur transition-all duration-200 select-none ${
          collapsed ? "w-16" : "w-64"
        }`}
      >
        {/* Top: Brand + Collapse Button */}
        <div
          className={`flex h-14 items-center border-b border-border/70 px-3 ${
            collapsed ? "justify-center" : "justify-between"
          }`}
        >
          {!collapsed && (
            <div className="flex items-center gap-2 min-w-0">
              <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl overflow-hidden bg-background border border-border/60 shadow-2xs">
                <Image
                  src="/logo.png"
                  alt="TaskMaster Uni Logo"
                  width={32}
                  height={32}
                  className="h-full w-full object-contain p-0.5"
                  priority
                />
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-bold text-sm tracking-tight text-foreground truncate">
                  TaskMaster
                </span>
                <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary shrink-0">
                  SQL
                </span>
              </div>
            </div>
          )}

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-foreground shrink-0"
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? "Покажи менюто" : "Скрий менюто"}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </Button>
        </div>

        {/* Project Selector Section */}
        <div className={`border-b border-border/60 p-3 space-y-2 ${collapsed ? "flex flex-col items-center" : ""}`}>
          {collapsed ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9 rounded-xl bg-muted/40 hover:bg-muted"
              onClick={() => setCollapsed(false)}
              title={
                currentProject
                  ? `Проект: ${currentProject.name} (кликни за смяна)`
                  : "Всички проекти (кликни за смяна)"
              }
            >
              <FolderKanban className="h-4 w-4 text-primary" />
            </Button>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Проект
                </span>
                {canManageProjects && (
                  <button
                    type="button"
                    onClick={onNewProject}
                    className="inline-flex items-center gap-0.5 text-[11px] font-medium text-primary hover:underline cursor-pointer"
                  >
                    <Plus className="h-3 w-3" /> Нов
                  </button>
                )}
              </div>

              <Select value={selectedProjectId} onValueChange={onProjectChange}>
                <SelectTrigger className="h-9 text-xs rounded-xl bg-muted/40 hover:bg-muted/70 border-border/80 font-medium">
                  <div className="flex items-center gap-2 truncate">
                    <FolderKanban className="h-3.5 w-3.5 text-primary shrink-0" />
                    <SelectValue placeholder="Всички проекти" />
                  </div>
                </SelectTrigger>
                <SelectContent align="start">
                  <SelectItem value="all" className="text-xs font-semibold">
                    Всички проекти
                  </SelectItem>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)} className="text-xs">
                      {p.name}
                      {p.is_archived ? " (архив)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {currentProject && canManageProjects && (
                <div className="flex items-center gap-1.5 pt-0.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 flex-1 text-[11px] gap-1 rounded-lg"
                    onClick={() => onEditProject(currentProject)}
                  >
                    <Pencil className="h-3 w-3" /> Редакция
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-[11px] rounded-lg text-destructive hover:bg-destructive/10 border-destructive/30"
                    onClick={() => onDeleteProject(currentProject)}
                    title="Изтриване на проекта"
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto p-2 space-y-1">
          {!collapsed && (
            <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Навигация
            </div>
          )}
          {navItems
            .filter((item) => item.visible)
            .map((item) => {
              const Icon = item.icon;
              const active = currentSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSectionChange(item.id)}
                  title={collapsed ? item.label : undefined}
                  className={`w-full flex items-center rounded-xl transition-all cursor-pointer ${
                    collapsed ? "justify-center h-10 px-0" : "justify-between px-3 py-2.5"
                  } ${
                    active
                      ? "bg-primary/10 text-foreground font-semibold border border-primary/25 shadow-2xs"
                      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground border border-transparent"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className={`h-4 w-4 shrink-0 ${item.iconColor}`} />
                    {!collapsed && <span className="text-xs truncate">{item.label}</span>}
                  </div>
                  {!collapsed && item.badge && (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-semibold ${item.badgeClass}`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
        </nav>

        {/* Bottom Footer: Current User Profile, Logout, Team Avatars & DB Status */}
        <div className="border-t border-border/70 p-2.5 space-y-2">
          {/* Logged-in User */}
          <div
            className={`flex items-center rounded-xl border border-border/70 bg-muted/30 p-2 ${
              collapsed ? "flex-col gap-2" : "justify-between gap-2"
            }`}
          >
            <button
              type="button"
              onClick={() => onSelectUser(currentUser.id)}
              className="flex items-center gap-2 min-w-0 flex-1 text-left rounded-lg hover:bg-muted/60 p-0.5 -m-0.5 transition-colors cursor-pointer"
              title="Отвори профила си"
            >
              <Avatar
                className="h-7 w-7 shrink-0 ring-1 ring-border"
                title={`${currentUser.full_name} (${currentUser.role_name})`}
              >
                {currentUser.avatar_url && <AvatarImage src={currentUser.avatar_url} />}
                <AvatarFallback className="text-[10px] font-semibold bg-primary/15 text-primary">
                  {getInitials(currentUser.full_name)}
                </AvatarFallback>
              </Avatar>
              {!collapsed && (
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-foreground truncate">
                    {currentUser.full_name}
                  </div>
                  <div className="text-[10px] font-medium text-primary truncate">
                    {currentUser.role_name}
                  </div>
                </div>
              )}
            </button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
              onClick={onLogout}
              title="Изход от акаунта"
            >
              <LogOut className="h-3.5 w-3.5" />
            </Button>
          </div>

          {/* Team Avatars (expanded only) */}
          {!collapsed && users.length > 0 && (
            <div className="flex items-center justify-between px-1.5 py-0.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Екип ({users.length})
              </span>
              <div className="flex items-center -space-x-1.5">
                {users.slice(0, 6).map((user) => (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() => onSelectUser(user.id)}
                    className="rounded-full focus:outline-none focus:ring-2 focus:ring-primary/50 hover:scale-110 hover:z-10 transition-transform cursor-pointer"
                    title={`${user.full_name} (${user.role_name}) — кликни за профил`}
                  >
                    <Avatar className="h-6 w-6 ring-2 ring-card">
                      {user.avatar_url && <AvatarImage src={user.avatar_url} />}
                      <AvatarFallback className="text-[9px] font-semibold bg-slate-200 text-slate-700">
                        {getInitials(user.full_name)}
                      </AvatarFallback>
                    </Avatar>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* DB Status */}
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => setIsDbModalOpen(true)}
              className={`relative flex items-center gap-2 rounded-xl border border-border/70 bg-muted/30 hover:bg-muted/70 transition-colors cursor-pointer ${
                collapsed ? "h-9 w-9 justify-center mx-auto" : "h-9 px-2.5 w-full min-w-0"
              }`}
              title={
                connected
                  ? `PostgreSQL свързан (${dbName || "postgres"})`
                  : "PostgreSQL не е свързан — кликни за инструкции"
              }
            >
              <div className="relative shrink-0">
                <DatabaseIcon className="h-4 w-4 text-muted-foreground" />
                <span
                  className={`absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-card ${
                    connected ? "bg-emerald-500 animate-pulse" : "bg-red-500"
                  }`}
                />
              </div>
              {!collapsed && (
                <div className="flex flex-col text-left min-w-0">
                  <span className="text-[11px] font-semibold text-foreground truncate">
                    {connected ? dbName || "PostgreSQL" : "Няма връзка"}
                  </span>
                  <span className="text-[9px] text-muted-foreground truncate">
                    {connected ? "Свързан (pg)" : "Кликни за настройка"}
                  </span>
                </div>
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* PostgreSQL Setup & Status Modal */}
      <Dialog open={isDbModalOpen} onOpenChange={setIsDbModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <DatabaseIcon className="h-5 w-5 text-primary" />
              PostgreSQL Конфигурация (Чист SQL без ORM)
            </DialogTitle>
            <DialogDescription>
              Директна връзка към PostgreSQL чрез драйвера <code>pg</code>, параметризирани SQL заявки и съхранени процедури.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 text-xs">
            <div className="rounded-lg border bg-muted/30 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">Статус на връзката:</span>
                <span
                  className={`font-semibold px-2 py-0.5 rounded text-[11px] ${
                    connected
                      ? "bg-emerald-500/20 text-emerald-700"
                      : "bg-red-500/20 text-red-700"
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
                  Инициализация на базата данни (psql / Supabase SQL Editor):
                </span>
                <Button variant="outline" size="sm" className="h-7 text-[11px] gap-1" onClick={copyCommands}>
                  {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  {copied ? "Копирано" : "Копирай команди"}
                </Button>
              </div>
              <pre className="p-3 rounded-lg bg-slate-950 text-slate-100 font-mono text-[11px] overflow-x-auto">
                {setupCommands}
              </pre>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
