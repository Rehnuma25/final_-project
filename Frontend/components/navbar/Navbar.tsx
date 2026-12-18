"use client";

import { useEffect, useState } from "react";
import {
  usePathname,
  useRouter,
  useSearchParams,
} from "next/navigation";

type UserRole = "admin" | "manager" | "employee";

type PageInfo = {
  title: string;
  section: string;
};

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

export default function Navbar({ role }: { role: UserRole }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  const isAdmin = role === "admin";
  const isEmployee = role === "employee";

  const displayName = isAdmin
    ? "Admin"
    : isEmployee
      ? "User 1"
      : "Manager 2";

  const profileImage = isAdmin
    ? "/images/upoma.jpg"
    : isEmployee
      ? "/images/user1.jpg"
      : "/images/nadia.jpg";

  const [search, setSearch] = useState(searchParams.get("search") ?? "");
  const [imageError, setImageError] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setSearch(searchParams.get("search") ?? "");
  }, [searchParams]);

  useEffect(() => {
    setImageError(false);
  }, [profileImage]);

  const pageInfo: Record<string, PageInfo> = {
    "/dashboard": {
      title: isAdmin
        ? "Admin Dashboard"
        : isEmployee
          ? "User Dashboard"
          : "Manager Dashboard",
      section: "Dashboard",
    },
    "/admin/dashboard": {
      title: "Admin Dashboard",
      section: "Dashboard",
    },
    "/manager/dashboard": {
      title: "Manager Dashboard",
      section: "Dashboard",
    },
    "/user/dashboard": {
      title: "User Dashboard",
      section: "Dashboard",
    },
    "/investigations": {
      title: "Investigation Management",
      section: "Investigations",
    },
    "/manager/investigations": {
      title: "My Investigations",
      section: "Investigations",
    },
    "/manager/investigations/new": {
      title: "New Investigation",
      section: "Investigations",
    },
    "/admin/investigations": {
      title: "All Investigations",
      section: "Investigations",
    },
    "/admin/investigations/new": {
      title: "New Investigation",
      section: "Investigations",
    },
    "/documents": {
      title: isEmployee ? "My Documents" : "Document Management",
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
    "/audit-log": {
      title: "Audit Log",
      section: "Audit Page",
    },
    "/admin/audit-log": {
      title: "Audit Log",
      section: "Administration",
    },
    "/knowledge": {
      title: "Knowledge Workspace",
      section: "Knowledge",
    },
    "/ai-workspace": {
      title: "Chat Workspace",
      section: "Chat",
    },
    "/settings": {
      title: "Settings",
      section: isAdmin ? "Administration" : "Workspace",
    },
  };

  let currentPage = pageInfo[pathname];

  if (!currentPage && pathname.startsWith("/manager/investigations/")) {
    currentPage = {
      title: "Investigation Details",
      section: "Investigations",
    };
  }

  if (!currentPage && pathname.startsWith("/admin/investigations/")) {
    currentPage = {
      title: "Investigation Details",
      section: "Investigations",
    };
  }

  if (!currentPage && pathname.startsWith("/user/")) {
    currentPage = {
      title: "User Workspace",
      section: "Workspace",
    };
  }

  currentPage ??= {
    title: isAdmin
      ? "Admin Workspace"
      : isEmployee
        ? "User Workspace"
        : "Manager Workspace",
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

  async function handleLogout() {
    if (loggingOut) return;

    setLoggingOut(true);

    const token =
      localStorage.getItem("token") ||
      localStorage.getItem("access_token");

    try {
      if (token) {
        const response = await fetch(`${API_BASE}/auth/logout`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (!response.ok) {
          console.error(
            "Logout API failed:",
            response.status,
            await response.text()
          );
        }
      }
    } catch (error) {
      console.error("Logout audit request failed:", error);
    } finally {
      localStorage.removeItem("token");
      localStorage.removeItem("access_token");
      localStorage.removeItem("role");
      localStorage.removeItem("user_id");
      localStorage.removeItem("email");
      localStorage.removeItem("full_name");
      localStorage.removeItem("user");

      router.replace("/login");
      router.refresh();
    }
  }

  return (
    <header className="sticky top-0 z-30 flex min-h-20 flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-5 py-3 md:px-7">
      {/* PAGE TITLE */}
      <div className="min-w-0">
        <h2 className="text-lg font-bold text-slate-900">
          {currentPage.title}
        </h2>

        <p className="mt-1 text-xs text-slate-500">
          {displayName}
          <span className="mx-2">/</span>
          {currentPage.section}
        </p>
      </div>

      {/* USER PROFILE AND LOGOUT */}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <span className="whitespace-nowrap text-sm font-semibold text-slate-700">
          {displayName}
        </span>

        {imageError ? (
          <div
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-blue-100 font-bold text-blue-700"
            aria-label={`${displayName} profile`}
          >
            {isAdmin ? "A" : isEmployee ? "U" : "M"}
          </div>
        ) : (
          <img
            src={profileImage}
            alt={`${displayName} profile`}
            onError={() => setImageError(true)}
            className="h-10 w-10 rounded-full border border-slate-200 object-cover"
          />
        )}

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loggingOut ? "Logging out..." : "Logout"}
        </button>
      </div>
    </header>
  );
}
