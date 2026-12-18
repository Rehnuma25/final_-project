
"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import ThemeToggle from "@/components/ThemeToggle";

type UserRole = "admin" | "manager";

export default function Navbar({ role }: { role: UserRole }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  const isAdmin = role === "admin";

  const profileImage = isAdmin
    ? "/images/admin-avatar.png"
    : "/images/manager-avatar.png";

  const [search, setSearch] = useState(
    searchParams.get("search") ?? ""
  );

  useEffect(() => {
    setSearch(searchParams.get("search") ?? "");
  }, [searchParams]);

  const pageInfo: Record<string, { title: string; section: string }> = {
    "/dashboard": {
      title: isAdmin ? "Admin Dashboard" : "Manager Dashboard",
      section: "Dashboard",
    },
    "/manager/dashboard": {
      title: "Investigation Dashboard",
      section: "Dashboard",
    },
    "/investigations": {
      title: "Investigation Management",
      section: "Investigations",
    },
    "/documents": {
      title: "Document Management",
      section: "Documents",
    },
    "/evidence": {
      title: "Evidence Center",
      section: "Evidence",
    },
    "/analytics": {
      title: "Analytics",
      section: "Insights",
    },
    "/security": {
      title: "Security Center",
      section: "Trust & Security",
    },
    "/governance": {
      title: "Governance",
      section: "Trust & Security",
    },
    "/knowledge": {
      title: "Knowledge Workspace",
      section: "AI Workspace",
    },
    "/ai-workspace": {
      title: "Chat Workspace",
      section: "AI Workspace",
    },
    "/admin/users": {
      title: "User Management",
      section: "Administration",
    },
    "/admin/permissions": {
      title: "Role & Permissions",
      section: "Administration",
    },
    "/admin/system": {
      title: "System Configuration",
      section: "Administration",
    },
    "/settings": {
      title: "Settings",
      section: isAdmin ? "Administration" : "Workspace",
    },
  };

  const currentPage = pageInfo[pathname] ?? {
    title: isAdmin ? "Admin Workspace" : "Manager Workspace",
    section: "Workspace",
  };

  function handleSearch(value: string) {
    setSearch(value);

    const params = new URLSearchParams(searchParams.toString());

    if (value.trim()) {
      params.set("search", value);
    } else {
      params.delete("search");
    }

    const query = params.toString();

    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }

  function handleLogout() {
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    localStorage.removeItem("user_id");

    window.location.href = "/login";
  }

  return (
    <header className="sticky top-0 z-30 flex min-h-20 flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-5 py-3 dark:border-slate-700 dark:bg-slate-900 md:px-7">
      {/* Page title and breadcrumb */}
      <div className="min-w-0">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          {currentPage.title}
        </h2>

        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {isAdmin ? "Admin" : "Manager"}
          <span className="mx-2">/</span>
          {currentPage.section}
        </p>
      </div>

      {/* Search, profile and actions */}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-4-4" />
            </svg>
          </span>

          <input
            type="search"
            value={search}
            onChange={(event) => handleSearch(event.target.value)}
            placeholder="Search investigations..."
            aria-label="Search investigations"
            className="h-10 w-44 rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:w-56"
          />
        </div>

        <ThemeToggle />

        <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          {isAdmin ? "Admin" : "Manager"}
        </span>

        <img
          src={profileImage}
          alt={isAdmin ? "Admin profile" : "Manager profile"}
          className="h-10 w-10 rounded-full border border-slate-200 object-cover"
        />

        <button
          type="button"
          onClick={handleLogout}
          className="rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50 dark:border-red-800 dark:hover:bg-red-950"
        >
          Logout
        </button>
      </div>
    </header>
  );
}
