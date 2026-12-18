
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type UserRole = "admin" | "manager";

const adminMenuItems = [
  { name: "Dashboard", path: "/dashboard" },
  { name: "Investigations", path: "/investigations" },
  { name: "Documents", path: "/documents" },
  { name: "Evidence Center", path: "/evidence" },
  { name: "Knowledge Workspace", path: "/knowledge" },
  { name: "Chat Workspace", path: "/ai-workspace" },
  { name: "Analytics", path: "/analytics" },
  { name: "Security Center", path: "/security" },
  { name: "Audit Log", path: "/audit-log" },
  { name: "Governance", path: "/governance" },
  { name: "Settings", path: "/settings" },
];

const managerMenuItems = [
  { name: "Dashboard", path: "/manager/dashboard" },
  { name: "Investigations", path: "/investigations" },
  { name: "Documents", path: "/documents" },
  { name: "Evidence Center", path: "/evidence" },
  { name: "Knowledge Workspace", path: "/knowledge" },
  { name: "Chat Workspace", path: "/ai-workspace" },
  { name: "Analytics", path: "/analytics" },
  { name: "Security Center", path: "/security" },
  { name: "Governance", path: "/governance" },
   { name: "Security Center", path: "/settings" },
];

export default function Sidebar({ role }: { role: UserRole }) {
  const pathname = usePathname();

  const menuItems =
    role === "admin" ? adminMenuItems : managerMenuItems;

  return (
    <aside className="flex min-h-screen w-72 shrink-0 flex-col bg-[#3d73ea] p-6 text-white">
      <h1 className="mb-2 text-xl font-bold">
        Financial Investigation
      </h1>

      <p className="mb-8 text-xs text-blue-100">
        {role === "admin"
          ? "Administration Platform"
          : "Investigation Workspace"}
      </p>

      <nav className="space-y-2">
        {menuItems.map((item) => {
          const active =
            pathname === item.path ||
            pathname.startsWith(`${item.path}/`);

          return (
            <Link
              key={item.path}
              href={item.path}
              className={`block rounded-lg px-4 py-3 text-sm transition ${
                active
                  ? "bg-white font-semibold text-[#2563eb]"
                  : "text-white/90 hover:bg-white/10"
              }`}
            >
              {item.name}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto border-t border-white/20 pt-5">
        <p className="font-semibold">
          {role === "admin" ? "Admin" : "Manager"}
        </p>
        <p className="mt-1 text-xs text-blue-100">
          {role === "admin"
            ? "System Administrator"
            : " Manager"}
        </p>
      </div>
    </aside>
  );
}
