
"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

import Sidebar from "@/components/sidebar/Sidebar";
import Navbar from "@/components/navbar/Navbar";

type UserRole = "admin" | "manager" | "employee";

function normalizeRole(value: string | null): UserRole | null {
  if (!value) return null;

  const normalized = value.toLowerCase().trim();

  if (normalized === "admin") return "admin";

  if (
    normalized === "manager" ||
    normalized === "manager1" ||
    normalized === "manager2"
  ) {
    return "manager";
  }

  if (normalized === "employee" || normalized === "user") {
    return "employee";
  }

  return null;
}

function getDashboardPath(role: UserRole) {
  if (role === "admin") return "/admin/dashboard";
  if (role === "manager") return "/manager/dashboard";
  return "/user/dashboard";
}

export default function ClientLayout({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const [role, setRole] = useState<UserRole | null>(null);
  const [isChecking, setIsChecking] = useState(true);

  const normalizedPathname = (pathname || "/").toLowerCase();

  const publicRoutes = [
    "/",
    "/login",
    "/signup",
    "/forgot-password",
  ];

  const isPublicPage =
    publicRoutes.includes(normalizedPathname) ||
    normalizedPathname.startsWith("/feature");

  const isAdminOnlyPage =
    normalizedPathname.startsWith("/admin") ||
    normalizedPathname === "/settings";

  const isManagerPage = normalizedPathname.startsWith("/manager");
  const isUserPage = normalizedPathname.startsWith("/user");

  useEffect(() => {
    if (isPublicPage) {
      setRole(null);
      setIsChecking(false);
      return;
    }

    setIsChecking(true);

    const token = localStorage.getItem("token") ||localStorage.getItem("access_token");
    const savedRole = localStorage.getItem("role");
    const normalizedRole = normalizeRole(savedRole);

    if (!token || !normalizedRole) {
      setRole(null);
      setIsChecking(false);
      router.replace("/login");
      return;
    }

    const dashboardPath = getDashboardPath(normalizedRole);

    if (isAdminOnlyPage && normalizedRole !== "admin") {
      setRole(normalizedRole);
      setIsChecking(false);
      router.replace(dashboardPath);
      return;
    }

    if (isManagerPage && normalizedRole !== "manager") {
      setRole(normalizedRole);
      setIsChecking(false);
      router.replace(dashboardPath);
      return;
    }

    if (isUserPage && normalizedRole !== "employee") {
      setRole(normalizedRole);
      setIsChecking(false);
      router.replace(dashboardPath);
      return;
    }

    setRole(normalizedRole);
    setIsChecking(false);
  }, [
    pathname,
    router,
    isPublicPage,
    isAdminOnlyPage,
    isManagerPage,
    isUserPage,
  ]);

  if (isPublicPage) {
    return <>{children}</>;
  }

  if (isChecking || !role) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white text-slate-700">
        Checking permissions...
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-100">
      <Sidebar role={role} />

      <div className="min-w-0 flex-1">
        <Navbar role={role} />

        <div className="min-h-screen bg-[#ccffff] p-8">
          {children}
        </div>
      </div>
    </div>
  );
}
