
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Search,
  Download,
  FileText,
  ShieldCheck,
  Users,
  RefreshCw,
  CheckCircle2,
  Clock,
} from "lucide-react";

type AuditEvent = {
  id: number;
  timestamp: string | null;
  username: string;
  role: string;
  module: string;
  action: string;
  details: string | null;
  status: string;
};

type AuditResponse = {
  viewer_role: string;
  total_events: number;
  successful_actions: number;
  failed_actions: number;
  unique_users: number;
  events: AuditEvent[];
};

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

function formatDate(value: string | null) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function StatCard({
  title,
  value,
  icon: Icon,
  color,
}: {
  title: string;
  value: number;
  icon: React.ElementType;
  color: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-4">
        <div className={`rounded-xl p-3 ${color}`}>
          <Icon size={24} />
        </div>

        <div>
          <p className="text-sm font-semibold text-slate-500">
            {title}
          </p>

          <h2 className="mt-1 text-3xl font-extrabold text-slate-900">
            {value}
          </h2>
        </div>
      </div>
    </div>
  );
}

export default function AuditLogsPage() {
  const [data, setData] = useState<AuditResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [module, setModule] = useState("");
  const [action, setAction] = useState("");

  const [page, setPage] = useState(1);
  const pageSize = 10;

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const token = localStorage.getItem("token");

      if (!token) {
        throw new Error("Login session not found. Please login again.");
      }

      const params = new URLSearchParams({
        limit: String(pageSize),
        offset: String((page - 1) * pageSize),
      });

      if (search.trim()) params.set("search", search.trim());
      if (module) params.set("module", module);
      if (action) params.set("action", action);

      const response = await fetch(
        `${API_BASE}/audit-logs/dashboard?${params.toString()}`,
        {
          method: "GET",
          cache: "no-store",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error("Session expired. Please login again.");
        }

        if (response.status === 403) {
          throw new Error("You are not allowed to access these audit logs.");
        }

        throw new Error(`Audit Log API Error: ${response.status}`);
      }

      const result: AuditResponse = await response.json();
      setData(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load audit logs."
      );
    } finally {
      setLoading(false);
    }
  }, [search, module, action, page]);

  useEffect(() => {
    void fetchLogs();
  }, [fetchLogs]);

  function exportCSV() {
    const events = data?.events ?? [];

    if (!events.length) return;

    const headers = [
      "Time",
      "User",
      "Role",
      "Module",
      "Action",
      "Details",
      "Status",
    ];

    const rows = events.map((event) => [
      formatDate(event.timestamp),
      event.username,
      event.role,
      event.module,
      event.action,
      event.details ?? "",
      event.status,
    ]);

    const csv = [headers, ...rows]
      .map((row) =>
        row
          .map(
            (value) =>
              `"${String(value ?? "").replace(/"/g, '""')}"`
          )
          .join(",")
      )
      .join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "audit-logs.csv";
    link.click();

    URL.revokeObjectURL(url);
  }

  const events = data?.events ?? [];
  const totalPages = Math.max(
    1,
    Math.ceil((data?.total_events ?? 0) / pageSize)
  );

  return (
    <main className="min-h-screen bg-gradient-to-br from-sky-50 via-white to-blue-50 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-[1600px]">

        {/* HEADER */}
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">

              <h1 className="text-3xl font-extrabold text-slate-900"> Audit Log </h1>
            </div>

            <p className="mt-2 text-sm text-slate-500"> Time activities.
            </p>

          </div>
        </header>

        {/* SUMMARY */}
        <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Activities"
            value={data?.total_events ?? 0}
            icon={Activity}
            color="bg-blue-100 text-blue-600"
          />

          <StatCard
            title="Successful Actions"
            value={data?.successful_actions ?? 0}
            icon={ShieldCheck}
            color="bg-emerald-100 text-emerald-600"
          />

          <StatCard
            title="Failed Actions"
            value={data?.failed_actions ?? 0}
            icon={FileText}
            color="bg-rose-100 text-rose-600"
          />

          <StatCard
            title="Unique Users"
            value={data?.unique_users ?? 0}
            icon={Users}
            color="bg-violet-100 text-violet-600"
          />
        </section>

        {/* FILTERS */}
        <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">

            <div className="relative">
              <Search
                size={17}
                className="absolute left-3 top-3 text-slate-400"
              />

              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search user."
                className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <select
              value={module}
              onChange={(e) => {
                setModule(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
            >
              <option value="">All Modules</option>
              <option value=""> Authentic</option>
               <option value=""> risk</option>
            </select>

          </div>
        </section>

        {/* ERROR */}
        {error && (
          <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            {error}
          </div>
        )}

        {/* TABLE */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Activity History
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                {data?.total_events ?? 0} database records found
              </p>
            </div>

            <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
              Newest First
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-4">Time</th>
                  <th className="px-5 py-4">User</th>
                  <th className="px-5 py-4">Module</th>
                  <th className="px-5 py-4">Action</th>
                  <th className="px-5 py-4">Details</th>
                  <th className="px-5 py-4">Status</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center text-slate-500">
                      Loading audit logs...
                    </td>
                  </tr>
                ) : events.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center">
                      <div className="flex flex-col items-center">
                        <CheckCircle2 size={35} className="mb-3 text-slate-300" />
                        <p className="font-semibold text-slate-700">
                          No audit records found
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          Records will appear when system activities are logged.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  events.map((event) => (
                    <tr key={event.id} className="transition hover:bg-slate-50">
                      <td className="whitespace-nowrap px-5 py-4 font-medium text-slate-600">
                        {formatDate(event.timestamp)}
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-800">
                          {event.username}
                        </p>
                        <p className="text-xs capitalize text-slate-400">
                          {event.role}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <span className="rounded-lg bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700">
                          {event.module}
                        </span>
                      </td>

                      <td className="px-5 py-4 font-semibold text-slate-700">
                        {event.action}
                      </td>

                      <td className="max-w-xs px-5 py-4 text-slate-500">
                        {event.details || "—"}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                            event.status === "SUCCESS"
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-rose-100 text-rose-700"
                          }`}
                        >
                          {event.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* PAGINATION */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4">
            <p className="text-xs text-slate-500">
              Page {page} of {totalPages}
            </p>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm disabled:opacity-40"
              >
                Previous
              </button>

              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>

        </section>

      </div>
    </main>
  );
}
