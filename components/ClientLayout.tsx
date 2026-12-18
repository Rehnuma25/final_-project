
"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

import Sidebar from "@/components/sidebar/Sidebar";
import Navbar from "@/components/navbar/Navbar";

type UserRole = "admin" | "manager";

export default function ClientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const [role, setRole] = useState<UserRole | null>(null);

  const publicRoutes = [
    "/",
    "/login",
    "/signup",
    "/forgot-password",
  ];

  const isPublicPage =
    publicRoutes.includes(pathname) ||
    pathname.startsWith("/feature");

  useEffect(() => {
    if (isPublicPage) return;

    const savedRole = localStorage.getItem("role");

    if (savedRole === "admin" || savedRole === "manager") {
      setRole(savedRole);
    } else {
      setRole(null);
      router.replace("/login");
    }
  }, [isPublicPage, pathname, router]);

  if (isPublicPage) {
    return <>{children}</>;
  }

  if (!role) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        Loading dashboard...
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-100 transition-colors duration-300 dark:bg-slate-950">
      <Sidebar role={role} />

      <div className="min-w-0 flex-1">
        <Navbar role={role} />

        <main className="min-h-screen bg-[#ccffff] p-8 transition-colors duration-300 dark:bg-slate-900">
          {children}
        </main>
      </div>
    </div>
  );
}
