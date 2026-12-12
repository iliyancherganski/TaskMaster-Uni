"use client";

import React, { useEffect, useState } from "react";
import {
  Search,
  X,
  User as UserIcon,
  Tag as TagIcon,
  LayoutGrid,
  FolderTree,
  Plus,
  ChevronDown,
  Loader2,
  Users as UsersIcon,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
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
import { UserCard } from "@/components/users/UserCard";
import { Role, Skill, Tag, User } from "@/types/database.types";
import { api } from "@/lib/api-client";

interface KanbanFilterBarProps {
  currentUser: User;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedAssigneeId: string;
  onAssigneeChange: (id: string) => void;
  selectedTagId: string;
  onTagChange: (id: string) => void;
  includeArchived: boolean;
  onIncludeArchivedChange: (val: boolean) => void;
  roles: Role[];
  skills: Skill[];
  tags: Tag[];
  users: User[];
  totalTasks: number;
  completedTasks: number;
  onResetFilters: () => void;
  onNewTask: () => void;
  viewMode: "kanban" | "folder";
  onViewModeChange: (mode: "kanban" | "folder") => void;
}

export function KanbanFilterBar({
  currentUser,
  searchQuery,
  onSearchChange,
  selectedAssigneeId,
  onAssigneeChange,
  selectedTagId,
  onTagChange,
  includeArchived,
  onIncludeArchivedChange,
  roles,
  skills,
  tags,
  users,
  totalTasks,
  completedTasks,
  onResetFilters,
  onNewTask,
  viewMode,
  onViewModeChange,
}: KanbanFilterBarProps) {
  const [userPickerOpen, setUserPickerOpen] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("all");
  const [userSkillFilter, setUserSkillFilter] = useState("all");
  const [filteredUsers, setFilteredUsers] = useState<User[]>(users);
  const [isFilteringUsers, setIsFilteringUsers] = useState(false);

  const isMyTasksActive = selectedAssigneeId === String(currentUser.id);
  const selectedOtherUser =
    selectedAssigneeId !== "all" && !isMyTasksActive
      ? users.find((u) => String(u.id) === selectedAssigneeId) || null
      : null;

  useEffect(() => {
    if (!userPickerOpen) return;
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
  }, [userPickerOpen, userSearch, userRoleFilter, userSkillFilter, users]);

  const hasActiveFilters =
    Boolean(searchQuery) ||
    selectedAssigneeId !== "all" ||
    selectedTagId !== "all" ||
    includeArchived;

  return (
    <div className="shrink-0 flex flex-col gap-2 py-2.5 border-b border-border bg-background/50">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
          <div className="flex items-center rounded-lg border p-0.5 bg-muted/40 border-border">
            <button
              type="button"
              onClick={() => onViewModeChange("kanban")}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                viewMode === "kanban"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5 text-primary" />
              <span>Kanban</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange("folder")}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                viewMode === "folder"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <FolderTree className="h-3.5 w-3.5 text-amber-500" />
              <span>Йерархия</span>
            </button>
          </div>

          <div className="relative w-full max-w-[240px]">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Търси задачи..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="pl-9 h-9 text-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Split Button: "Моите задачи" + Dropdown със списък от потребители като карти */}
          <div className="inline-flex items-center h-9 rounded-md border border-border bg-background overflow-hidden shadow-2xs">
            <button
              type="button"
              onClick={() =>
                onAssigneeChange(isMyTasksActive ? "all" : String(currentUser.id))
              }
              className={`h-full inline-flex items-center gap-1.5 px-3 text-xs font-medium transition-colors cursor-pointer ${
                isMyTasksActive
                  ? "bg-primary text-primary-foreground"
                  : "text-foreground hover:bg-muted/60"
              }`}
              title={
                isMyTasksActive
                  ? "Показва само вашите задачи (кликни за всички)"
                  : "Покажи само моите задачи"
              }
            >
              <UserIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Моите задачи</span>
            </button>

            <Popover open={userPickerOpen} onOpenChange={setUserPickerOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className={`h-full inline-flex items-center gap-1.5 px-2.5 border-l border-border text-xs font-medium transition-colors cursor-pointer ${
                    selectedOtherUser
                      ? "bg-primary/10 text-primary hover:bg-primary/15"
                      : isMyTasksActive
                      ? "bg-primary/90 text-primary-foreground border-primary-foreground/20 hover:bg-primary"
                      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                  }`}
                  title="Избери друг потребител"
                >
                  {selectedOtherUser && (
                    <span className="max-w-[120px] truncate font-semibold">
                      {selectedOtherUser.full_name}
                    </span>
                  )}
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                </button>
              </PopoverTrigger>

              <PopoverContent
                align="start"
                className="w-[540px] max-w-[92vw] p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                    <UsersIcon className="h-3.5 w-3.5 text-primary" />
                    Филтър по потребител
                  </span>
                  <div className="flex items-center gap-2">
                    {(userSearch || userRoleFilter !== "all" || userSkillFilter !== "all") && (
                      <button
                        type="button"
                        onClick={() => {
                          setUserSearch("");
                          setUserRoleFilter("all");
                          setUserSkillFilter("all");
                        }}
                        className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        Изчисти търсенето
                      </button>
                    )}
                    {selectedAssigneeId !== "all" && (
                      <button
                        type="button"
                        onClick={() => {
                          onAssigneeChange("all");
                          setUserPickerOpen(false);
                        }}
                        className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                      >
                        Всички потребители
                      </button>
                    )}
                  </div>
                </div>

                {/* Филтри: Име, Роля, Умение */}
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

                {/* Карти с потребители */}
                <div className="max-h-72 overflow-y-auto pr-0.5">
                  {isFilteringUsers ? (
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground py-3">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Търсене...
                    </span>
                  ) : filteredUsers.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {filteredUsers.map((u) => {
                        const isSelected = selectedAssigneeId === String(u.id);
                        return (
                          <UserCard
                            key={u.id}
                            user={u}
                            selected={isSelected}
                            onClick={() => {
                              onAssigneeChange(isSelected ? "all" : String(u.id));
                              setUserPickerOpen(false);
                            }}
                          />
                        );
                      })}
                    </div>
                  ) : (
                    <span className="text-[11px] text-muted-foreground italic py-3 block text-center">
                      Няма потребители по зададените критерии.
                    </span>
                  )}
                </div>
              </PopoverContent>
            </Popover>
          </div>

          <div className="w-40">
            <Select value={selectedTagId} onValueChange={onTagChange}>
              <SelectTrigger className="h-9 text-xs">
                <div className="flex items-center gap-1.5 truncate">
                  <TagIcon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <SelectValue placeholder="Таг" />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Всички тагове</SelectItem>
                {tags.map((t) => (
                  <SelectItem key={t.id} value={String(t.id)}>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: t.color }}
                      />
                      <span>{t.name}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <label className="flex items-center gap-1.5 h-9 px-2.5 rounded-md border border-border bg-background text-xs font-medium text-foreground cursor-pointer select-none hover:bg-muted/40 transition-colors">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => onIncludeArchivedChange(e.target.checked)}
              className="rounded border-border accent-amber-500 cursor-pointer"
            />
            <span>Архивирани</span>
          </label>

          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onResetFilters}
              className="h-9 px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5 mr-1" /> Изчисти
            </Button>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2.5 text-xs text-muted-foreground">
            <div>
              <span className="font-semibold text-foreground">{totalTasks}</span> задачи
            </div>
            <span>•</span>
            <div>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                {completedTasks}
              </span>{" "}
              завършени
            </div>
          </div>

          <Button
            onClick={onNewTask}
            size="sm"
            className="shadow-sm gap-1.5 h-8 px-3 text-xs font-semibold cursor-pointer shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Нова задача</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
