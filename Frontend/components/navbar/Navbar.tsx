"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";

export default function Navbar() {
  const router = useRouter();

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("role");

    router.push("/login");
  };

  return (
    <header className="h-20 w-full border-b border-slate-200 bg-white px-6 lg:px-8">
      <div className="flex h-full items-center justify-between">

        {/* LEFT SIDE */}
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Corporate Document Intelligence System
          </h2>

          <p className="mt-1 text-xs text-slate-500">
            Financial Investigation & Evidence Intelligence Platform
          </p>
        </div>

        {/* RIGHT SIDE */}
        <div className="flex items-center gap-5">

          {/* Manager */}
          <button
            type="button"
            onClick={() => router.push("/profile")}
            className="text-sm font-medium text-slate-700 transition hover:text-blue-600"
          >
            Manager
          </button>

          {/* Profile Image */}
          <button
            type="button"
            onClick={() => router.push("/profile")}
            className="relative h-10 w-10 overflow-hidden rounded-full border border-slate-200 bg-slate-100 transition hover:ring-2 hover:ring-blue-100"
            aria-label="Open profile"
          >
            <Image
              src="/manager_pp.jpeg"
              alt="Manager Profile"
              fill
              priority
              sizes="40px"
              className="object-cover"
            />
          </button>

          {/* Logout */}
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50"
          >
            Logout
          </button>

        </div>
      </div>
    </header>
  );
}