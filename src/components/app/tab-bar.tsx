import { Link } from "@tanstack/react-router";
import { Home, Plus, User, Wallet } from "lucide-react";

import { cn } from "@/lib/utils";
import { useApp } from "@/state/app-store";

export const TAB_PATHS = ["/home", "/today", "/trips", "/account"];

export function TabBar() {
  const { tripIndex } = useApp();
  const tabs = [
    { to: "/home", label: "الرئيسية", Icon: Home },
    { to: tripIndex === null ? "/new" : "/today", label: "دبّر مشوار", Icon: Plus },
    { to: "/trips", label: "رحلاتك", Icon: Wallet },
    { to: "/account", label: "حسابي", Icon: User },
  ] as const;

  return (
    <nav
      aria-label="التنقل الرئيسي"
      className="fixed inset-x-0 bottom-0 z-30 mx-auto grid w-full max-w-[440px] grid-cols-4 border-t border-card-border bg-card px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2"
    >
      {tabs.map(({ to, label, Icon }) => (
        <Link
          key={label}
          to={to}
          className="group flex min-h-12 flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground"
          activeProps={{ className: "is-active text-foreground font-bold" }}
        >
          <span className={cn("grid h-8 w-14 place-items-center rounded-full transition-colors group-[.is-active]:bg-lime")}>
            <Icon className="size-5" aria-hidden />
          </span>
          {label}
        </Link>
      ))}
    </nav>
  );
}
