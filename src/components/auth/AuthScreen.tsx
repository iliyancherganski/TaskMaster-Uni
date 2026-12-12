"use client";

import React, { useState } from "react";
import Image from "next/image";
import { api } from "@/lib/api-client";
import { Skill, User } from "@/types/database.types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, LogIn, UserPlus, ShieldCheck } from "lucide-react";

interface AuthScreenProps {
  availableSkills: Skill[];
  onAuthenticated: (user: User) => void;
}

const DEMO_ACCOUNTS = [
  { label: "Administrator", email: "admin@taskmaster.uni", badge: "Пълни права" },
  { label: "Team Lead", email: "lead@taskmaster.uni", badge: "Проекти & Задачи" },
  { label: "Developer", email: "dev@taskmaster.uni", badge: "Задачи & Справки" },
  { label: "QA Engineer", email: "qa@taskmaster.uni", badge: "Задачи & Справки" },
  { label: "Viewer", email: "viewer@taskmaster.uni", badge: "Само преглед" },
];

export function AuthScreen({ availableSkills, onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("admin@taskmaster.uni");
  const [password, setPassword] = useState("123456");

  // Register fields
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("+359 888 ");
  const [selectedSkillIds, setSelectedSkillIds] = useState<number[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleSkill = (id: number) => {
    setSelectedSkillIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      if (mode === "login") {
        const res = await api.login(email, password);
        onAuthenticated(res.user);
      } else {
        const res = await api.register({
          first_name: firstName,
          last_name: lastName,
          email,
          phone,
          password,
          skill_ids: selectedSkillIds,
        });
        onAuthenticated(res.user);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Грешка при автентикация");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card shadow-lg p-6 space-y-5">
        {/* Brand */}
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-background border border-border/70 shadow-xs overflow-hidden">
            <Image src="/logo.png" alt="TaskMaster" width={40} height={40} className="object-contain p-1" priority />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">TaskMaster</h1>
            <p className="text-xs text-muted-foreground">
              {mode === "login"
                ? "Влезте в своя акаунт, за да продължите"
                : "Създайте нов акаунт в екипа"}
            </p>
          </div>
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-2 p-1 rounded-xl bg-muted/60 border border-border/60">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              mode === "login" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <LogIn className="h-3.5 w-3.5" /> Вход
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setEmail("");
              setPassword("");
              setError(null);
            }}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              mode === "register" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" /> Регистрация
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-destructive/10 border border-destructive/30 p-3 text-xs text-destructive">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === "register" && (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Име *</Label>
                  <Input
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Иван"
                    required
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-semibold">Фамилия *</Label>
                  <Input
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Петров"
                    required
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Телефон *</Label>
                <Input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+359 888 123 456"
                  required
                  className="h-9 text-xs"
                />
              </div>
            </>
          )}

          <div className="space-y-1">
            <Label className="text-xs font-semibold">Имейл *</Label>
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@taskmaster.uni"
              required
              className="h-9 text-xs"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs font-semibold">Парола *</Label>
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              minLength={6}
              className="h-9 text-xs"
            />
          </div>

          {mode === "register" && availableSkills.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <Label className="text-xs font-semibold">Умения (Skills)</Label>
              <div className="flex flex-wrap gap-1.5">
                {availableSkills.map((sk) => {
                  const active = selectedSkillIds.includes(sk.id);
                  return (
                    <button
                      type="button"
                      key={sk.id}
                      onClick={() => toggleSkill(sk.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                        active ? "ring-2 ring-primary/40 shadow-xs" : "opacity-65 hover:opacity-100"
                      }`}
                      style={{
                        backgroundColor: active ? `${sk.color}20` : "transparent",
                        borderColor: `${sk.color}55`,
                        color: sk.color,
                      }}
                    >
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: sk.color }} />
                      {sk.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <Button type="submit" className="w-full h-9 text-xs font-semibold gap-1.5" disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {mode === "login" ? "Вход в системата" : "Създай акаунт"}
          </Button>
        </form>

        {/* Quick Demo Role Switcher */}
        {mode === "login" && (
          <div className="pt-3 border-t border-border/70 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
              <span>Бърз избор на тестов акаунт (парола: 123456):</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword("123456");
                    setError(null);
                  }}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-left text-[11px] transition-colors cursor-pointer ${
                    email === acc.email
                      ? "bg-primary/10 border-primary/40 text-foreground font-semibold"
                      : "bg-muted/30 border-border/60 text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                  }`}
                >
                  <span>{acc.label}</span>
                  <span className="text-[10px] font-mono opacity-80">{acc.badge}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
