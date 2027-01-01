"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Database,
  FileSearch,
  Layers,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { BrandMark } from "./brand-mark";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: BarChart3 },
  { href: "/explorer", label: "Explorer", icon: Layers },
  { href: "/studio", label: "Data Studio", icon: Database },
  { href: "/caches", label: "Caches & Celery", icon: Activity },
  { href: "/audit", label: "Audit & API", icon: FileSearch },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { isAuthenticated, user } = useAuth();
  const [dark, setDark] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", next);
    }
  };

  return (
    <div className="min-h-screen bg-background text-ink flex flex-col">
      <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <BrandMark className="h-8 w-8" />
            <div className="flex flex-col leading-none">
              <span className="text-[15px] font-bold tracking-tight text-ink">KRUXOVA</span>
              <span className="text-[9px] font-semibold uppercase tracking-[0.16em] text-ink-muted">
                Crossover Analytics
              </span>
            </div>
          </Link>

          <nav
            aria-label="Main navigation"
            className="hidden md:flex items-center gap-1 rounded-xl bg-surface-muted/80 p-1 border border-border/70"
          >
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={cn(
                    "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap",
                    active
                      ? "bg-surface text-primary shadow-xs border border-border/80"
                      : "text-ink-secondary hover:text-ink hover:bg-surface/60"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden lg:flex items-center gap-2">
              <Badge variant="success" className="font-mono text-[10px]">
                <span className="h-1.5 w-1.5 rounded-full bg-success" />
                CARD v1.2
              </Badge>
              {isAuthenticated && user ? (
                <Badge variant="default" className="font-mono text-[10px]">
                  <ShieldCheck className="h-3 w-3" />
                  {user.username}
                </Badge>
              ) : (
                <Link href="/studio">
                  <Badge variant="neutral" className="text-[10px] hover:border-border-strong">
                    Read-only mode
                  </Badge>
                </Link>
              )}
            </div>

            <Button
              variant="outline"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="h-8 w-8 rounded-lg"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            <Button
              variant="outline"
              size="icon"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle menu"
              className="h-8 w-8 rounded-lg md:hidden"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        {mobileOpen ? (
          <div className="border-t border-border bg-surface px-4 py-3 md:hidden">
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
              {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
                const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium",
                      active ? "bg-primary-soft text-primary" : "text-ink-secondary hover:bg-surface-muted"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        ) : null}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>

      <footer className="border-t border-border bg-surface/60 py-4">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>Kruxova — Multi-Sectoral Data Analytics Tool (CARD Schema v1.2.0)</span>
          <span className="font-mono">
            Django 5.2 LTS · PostgreSQL 17 · Redis 7 · Celery Beat · Next.js 16
          </span>
        </div>
      </footer>
    </div>
  );
}
