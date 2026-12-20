"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

const PLAN_LABELS: Record<string, string> = {
  free: "Free",
  go: "Go",
  plus: "Plus",
  premium: "Premium",
};

type UserRole = "admin" | "manager" | "employee";

type MenuItem = {
  name: string;
  path: string;
  roles?: UserRole[];
};

type MenuSection = {
  title: string;
  items: MenuItem[];
};

const menuSections: MenuSection[] = [
  {
    title: "",
    items: [{ name: "Dashboard", path: "/dashboard" }],
  },
  {
    title: "INVESTIGATION",
    items: [
      { name: "Documents", path: "/documents" },
      { name: "Evidence Center", path: "/evidence" },
    ],
  },
  {
    title: "CHAT WORKSPACE",
    items: [
      { name: "Chat Workspace", path: "/ai-workspace" },
      { name: "Knowledge Base", path: "/knowledge" },
    ],
  },
  {
    title: "INSIGHTS",
    items: [{ name: "Analytics", path: "/analytics" }],
  },
  {
    title: "TIME AND LOG",
    items: [{ name: "Audit Log", path: "/audit-log", roles: ["admin"] }],
  },
  {
    title: "SYSTEM",
    items: [
      { name: "Settings", path: "/settings", roles: ["admin"] },
      { name: "Settings", path: "/manager/settings", roles: ["manager"] },
    ],
  },
];

function getDashboardHref(role: UserRole) {
  if (role === "admin") return "/admin/dashboard";
  if (role === "manager") return "/manager/dashboard";
  return "/user/dashboard";
}

export default function Sidebar({ role }: { role: UserRole }) {
  const pathname = usePathname();
  const dashboardHref = getDashboardHref(role);
  const [plan, setPlan] = useState<string>("free");

  // প্ল্যান ও Upgrade শুধু ইউজার (employee) রোলের জন্য
  const showPlan = role === "employee";

  useEffect(() => {
    // Admin / Manager এর জন্য প্ল্যান লোড করার দরকার নেই
    if (!showPlan) return;

    function loadPlan() {
      const token = localStorage.getItem("token");
      if (!token) return;
      fetch(`${API_BASE}/plans/me`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          const p = String(
            d?.plan ?? d?.plan_name ?? d?.name ?? "free"
          ).toLowerCase();
          setPlan(p in PLAN_LABELS ? p : "free");
        })
        .catch(() => {});
    }

    loadPlan();
    window.addEventListener("focus", loadPlan); // পেমেন্টের পর ফিরলে আপডেট হবে
    return () => window.removeEventListener("focus", loadPlan);
  }, [showPlan]);

  const displayName =
    role === "admin" ? "Admin" : role === "employee" ? "User 1" : "Manager 2";

  const roleDescription =
    role === "admin"
      ? "System Administrator"
      : role === "employee"
        ? "Employee Workspace"
        : "Investigation Manager";

  const visibleSections = menuSections
    .map((section) => ({
      ...section,
      items: section.items.filter(
        (item) => !item.roles || item.roles.includes(role)
      ),
    }))
    .filter((section) => section.items.length > 0);

  return (
    <aside className="flex h-screen w-72 shrink-0 flex-col border-r border-blue-100 bg-[#3d73ea] text-white">
      {/* BRAND */}
      <div className="border-b border-white/15 px-6 py-6">
        <Link href={dashboardHref} className="block">
          <h1 className="text-xl font-bold tracking-tight">
            Financial Documents Analysis with NLP And Gen AI
          </h1>
          <p className="mt-1 text-xs text-blue-100">
            System Intelligence Platform
          </p>
        </Link>
      </div>

      {/* NAVIGATION */}
      <nav className="flex-1 overflow-y-auto px-4 py-5">
        <div className="space-y-6">
          {visibleSections.map((section, index) => (
            <div key={`${section.title}-${index}`}>
              {section.title && (
                <p className="mb-2 px-3 text-[10px] font-semibold tracking-[0.16em] text-blue-100/70">
                  {section.title}
                </p>
              )}

              <div className="space-y-1">
                {section.items.map((item) => {
                  const itemPath =
                    item.name === "Dashboard" ? dashboardHref : item.path;

                  const isActive =
                    pathname === itemPath ||
                    pathname.startsWith(`${itemPath}/`);

                  return (
                    <Link
                      key={item.path}
                      href={itemPath}
                      className={`block rounded-xl px-4 py-3 text-sm font-medium transition-all duration-200 ${
                        isActive
                          ? "bg-white text-[#2563eb] shadow-sm"
                          : "text-white/90 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      {item.name}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </nav>

      {/* USER INFO */}
      <div className="border-t border-white/15 p-4">
        <div className="flex items-center gap-3 rounded-xl bg-white/10 px-3 py-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/25 text-xs font-bold">
            {displayName.slice(0, 2).toUpperCase()}
          </div>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{displayName}</p>

            {/* প্ল্যানের নাম: শুধু ইউজারের জন্য */}
            {showPlan && (
              <p className="text-xs font-semibold text-blue-100">
                {PLAN_LABELS[plan] ?? "Free"}
              </p>
            )}
          </div>

          {/* Upgrade বাটন: শুধু ইউজারের জন্য, Premium হলে লুকানো */}
          {showPlan && plan !== "premium" && (
            <Link
              href="/pricing"
              className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-bold text-[#2563eb] hover:bg-blue-50"
            >
              Upgrade
            </Link>
          )}
        </div>

        <p className="mt-2 px-1 text-[10px] text-blue-100/70">
          {roleDescription}
        </p>
      </div>
    </aside>
  );
}