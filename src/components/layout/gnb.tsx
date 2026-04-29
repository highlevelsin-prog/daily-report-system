"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type UserRole = "STAFF" | "PM_MASTER" | "PLANNING_MASTER";

interface GnbUser {
  name: string;
  role: UserRole;
}

interface GnbProps {
  user: GnbUser;
  onLogout?: () => void;
}

const ROLE_LABEL: Record<UserRole, string> = {
  STAFF: "담당자",
  PM_MASTER: "PM 마스터",
  PLANNING_MASTER: "기획 마스터",
};

const NAV_ITEMS: Record<UserRole, { label: string; href: string }[]> = {
  STAFF: [
    { label: "홈", href: "/" },
    { label: "내 보고서", href: "/reports" },
  ],
  PM_MASTER: [
    { label: "홈", href: "/" },
    { label: "전체 보고서", href: "/reports/all" },
  ],
  PLANNING_MASTER: [
    { label: "홈", href: "/" },
    { label: "전체 보고서", href: "/reports/all" },
  ],
};

export default function Gnb({ user, onLogout }: GnbProps) {
  const pathname = usePathname();
  const navItems = NAV_ITEMS[user.role];

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-white">
      <div className="mx-auto flex h-14 max-w-screen-xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/" className="text-sm font-bold text-foreground shrink-0">
            업무 일일 보고 시스템
          </Link>
          <nav className="hidden sm:flex items-center gap-1">
            {navItems.map(({ label, href }) => (
              <Link
                key={href}
                href={href}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  pathname === href
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden sm:block text-sm text-muted-foreground">
            {user.name}
          </span>
          <Badge variant="secondary" className="hidden sm:inline-flex">
            {ROLE_LABEL[user.role]}
          </Badge>
          <Button variant="ghost" size="sm" onClick={onLogout}>
            로그아웃
          </Button>
        </div>
      </div>
    </header>
  );
}
