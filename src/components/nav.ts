import {
  Building2,
  ChartColumn,
  ClipboardList,
  LayoutDashboard,
  ScrollText,
  ShieldCheck,
  UserRoundCheck,
  UserRoundPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/lib/types";

export type NavItem = { href: string; label: string; icon: LucideIcon };
export type NavGroup = { label: string; items: NavItem[] };

const dashboard = { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard };
const checkIn = { href: "/check-in", label: "Check-in desk", icon: UserRoundPlus };
const visitors = { href: "/visitors", label: "Visitors", icon: Users };
const reports = { href: "/reports", label: "Reports", icon: ChartColumn };
const forms = { href: "/forms", label: "Forms", icon: ClipboardList };

export function navigation(role: Role): NavGroup[] {
  if (role === "receptionist") {
    return [
      { label: "Front desk", items: [dashboard, checkIn, visitors, reports] },
      { label: "Setup", items: [forms] },
    ];
  }
  return [
    { label: "Overview", items: [dashboard, reports] },
    { label: "Front desk", items: [checkIn, visitors] },
    {
      label: "Administration",
      items: [
        { href: "/offices", label: "Offices", icon: Building2 },
        forms,
        { href: "/receptionists", label: "Receptionists", icon: UserRoundCheck },
        { href: "/admins", label: "Administrators", icon: ShieldCheck },
        { href: "/logs", label: "Activity log", icon: ScrollText },
      ],
    },
  ];
}

export const PAGE_TITLES: Record<string, string> = {
  dashboard: "Dashboard",
  "check-in": "Check-in desk",
  visitors: "Visitors",
  reports: "Reports",
  forms: "Forms",
  offices: "Offices",
  receptionists: "Receptionists",
  admins: "Administrators",
  logs: "Activity log",
  profile: "Profile",
  settings: "Settings",
};
