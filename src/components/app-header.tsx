"use client";

import { usePathname } from "next/navigation";
import { PAGE_TITLES } from "@/components/nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserMenu } from "@/components/user-menu";
import { SidebarTrigger } from "@/components/ui/sidebar";
import type { AppUser } from "@/lib/types";

export function AppHeader({ user }: { user: AppUser }) {
  const section = usePathname().split("/")[1] ?? "";
  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur md:px-5">
      <SidebarTrigger />
      <div aria-hidden className="mx-1 h-5 w-px bg-border" />
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{PAGE_TITLES[section] ?? "Log Keeper"}</span>
      <ThemeToggle />
      <UserMenu user={user} />
    </header>
  );
}
