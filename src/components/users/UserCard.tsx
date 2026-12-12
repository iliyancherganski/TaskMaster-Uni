"use client";

import React from "react";
import { Check } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AssignmentRole, User } from "@/types/database.types";
import { getInitials } from "@/lib/utils";

interface UserCardProps {
  user: User;
  selected?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  assignmentRole?: AssignmentRole;
  onAssignmentRoleChange?: (role: AssignmentRole) => void;
}

export function UserCard({
  user,
  selected = false,
  onClick,
  disabled = false,
  assignmentRole,
  onAssignmentRoleChange,
}: UserCardProps) {
  const showRoleDropdown = Boolean(selected && assignmentRole && onAssignmentRoleChange);

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      onClick={() => !disabled && onClick?.()}
      onKeyDown={(e) => {
        if (!disabled && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onClick?.();
        }
      }}
      className={`group relative w-full rounded-xl border p-2.5 flex items-start gap-2.5 text-left transition-all select-none ${
        disabled ? "cursor-default opacity-85" : "cursor-pointer"
      } ${
        selected
          ? "border-primary bg-primary/[0.04] shadow-sm ring-1 ring-primary/25"
          : "border-border/80 bg-background hover:border-slate-300 hover:shadow-xs"
      }`}
    >
      {/* Профилна снимка / Аватар */}
      <Avatar className="h-10 w-10 shrink-0 ring-1 ring-border/70">
        {user.avatar_url && <AvatarImage src={user.avatar_url} alt={user.full_name} />}
        <AvatarFallback
          className={`text-xs font-semibold ${
            selected
              ? "bg-primary/15 text-primary"
              : "bg-slate-200 text-slate-700"
          }`}
        >
          {getInitials(user.full_name)}
        </AvatarFallback>
      </Avatar>

      {/* Име, роля (нов ред, по-ситен шрифт) и умения */}
      <div className="min-w-0 flex-1">
        {/* Фиксирана височина h-6, за да не се преоразмерява картата при поява на dropdown */}
        <div className="flex items-center justify-between gap-1.5 h-6">
          <span className="text-xs font-bold text-foreground truncate leading-tight">
            {user.full_name}
            {!user.is_active && (
              <span className="ml-1 text-[10px] font-normal text-muted-foreground">
                (неактивен)
              </span>
            )}
          </span>

          {showRoleDropdown ? (
            <div
              className="shrink-0"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              <Select
                value={assignmentRole}
                disabled={disabled}
                onValueChange={(v) => onAssignmentRoleChange?.(v as AssignmentRole)}
              >
                <SelectTrigger className="h-6 w-[84px] px-2 text-[10px] bg-background border-primary/40 font-medium">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="owner" className="text-xs">owner</SelectItem>
                  <SelectItem value="assignee" className="text-xs">assignee</SelectItem>
                  <SelectItem value="reviewer" className="text-xs">reviewer</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : selected && assignmentRole && !onAssignmentRoleChange ? (
            <span className="shrink-0 px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[10px] font-semibold">
              {assignmentRole}
            </span>
          ) : selected ? (
            <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Check className="h-2.5 w-2.5" />
            </span>
          ) : null}
        </div>

        <div className="text-[11px] text-muted-foreground leading-snug truncate">
          {user.role_name}
        </div>

        {user.skills && user.skills.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1.5">
            {user.skills.map((sk) => (
              <span
                key={sk.id}
                className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium border leading-none"
                style={{
                  backgroundColor: `${sk.color}12`,
                  borderColor: `${sk.color}40`,
                  color: sk.color,
                }}
              >
                {sk.name}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
