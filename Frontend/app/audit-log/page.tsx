
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock3,
  Download,
  FileSearch,
  Filter,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  XCircle,
} from "lucide-react";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

// Your FastAPI backend must expose this endpoint.
const API_URL = `${API_BASE}/audit-logs/dashboard`;

type AuditEvent = {
  id: string | number;
  timestamp: string;
  user: string;
  action: string;
  resource: string;
  status: string;
  ip_address: string;
  details: string;
};

type HourlyPoint = {
  label: string;
  successful: number;
  failed: number;
};

type AuditData = {
  total_events: number;
  successful_actions: number;
  failed_actions: number;
  unique_users: number;
  events: AuditEvent[];
  hourly_activity: HourlyPoint[];
  generated_at: string | null;
};

const EMPTY_DATA: AuditData = {
  total_events: 0,
  successful_actions: 0,
  failed_actions: 0,
  unique_users: 0,
  events: [],
  hourly_activity: [],
  generated_at: null,
};

function normalizeEvent(item: any, index: number): AuditEvent {
  return {
    id: item?.id ?? item?.event_id ?? `event-${index}`,
    timestamp: String(item?.timestamp ?? item?.created_at ?? ""),
    user: String(item?.user ?? item?.username ?? item?.user_id ?? "Unknown"),
    action: String(item?.action ?? item?.event_type ?? "Unknown action"),
    resource: String(item?.resource ?? item?.resource_name ?? "—"),
    status: String(item?.status ?? "UNKNOWN").toUpperCase(),
    ip_address: String(item?.ip_address ?? item?.ip ?? "—"),
    details: String(item?.details ?? item?.description ?? ""),
  };
}

function normalizeData(raw: any): AuditData {
  const events = Array.isArray(raw?.events)
    ? raw.events.map(normalizeEvent)
    : [];

  const hourlyActivity = Array.isArray(raw?.hourly_activity)
    ? raw.hourly_activity.map((point: any) => ({
        label: String(point?.label ?? ""),
        successful: Number(point?.successful) || 0,
        failed: Number(point?.failed) || 0,
      }))
    : [];

  return {
    total_events: Number(raw?.total_events) || 0,
    successful_actions: Number(raw?.successful_actions) || 0,
    failed_actions: Number(raw?.failed_actions) || 0,
    unique_users: Number(raw?.unique_users) || 0,
    events,
    hourly_activity: hourlyActivity,
    generated_at: raw?.generated_at ?? null,
  };
}

function formatDate(value: string) {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString([], {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function statusStyle(status: string) {
  const normalized = status.toUpperCase();

  if (["SUCCESS", "SUCCESSFUL", "COMPLETED", "ALLOWED"].includes(normalized)) {
    return "bg-emerald-100 text-emerald-700";
  }

  if (
    ["FAILED", "FAILURE", "ERROR", "DENIED", "BLOCKED"].includes(normalized)
  ) {
    return "bg-rose-100 text-rose-700";
  }

  return "bg-amber-100 text-amber-700";
}

function isSuccessful(status: string) {
  return ["SUCCESS", "SUCCESSFUL", "COMPLETED", "ALLOWED"].includes(
    status.toUpperCase()
  );
}

function isFailed(status: string) {
  return ["FAILED", "FAILURE", "ERROR", "DENIED", "BLOCKED"].includes(
    status.toUpperCase()
  );
}

function Card({
  title,
  value,
  description,
  icon,
  tone,
}: {
  title: string;
  value: string | number;
  description: string;
  icon: ReactNode;
  tone: "blue" | "green" | "red" | "purple";
}) {
  const colors = {
    blue: "border-blue-100 from-white to-blue-50",
    green: "border-emerald-100 from-white to-emerald-50",
    red: "border-rose-100 from-white to-rose-50",
    purple: "border-violet-100 from-white to-violet-50",
  };

  const iconColors = {
    blue: "bg-blue-100 text-blue-600",
    green: "bg-emerald-100 text-emerald-600",
    red: "bg-rose-100 text-rose-600",
    purple: "bg-violet-100 text-violet-600",
  };

  return (
    <article
      className={`min-w-0 rounded-2xl border bg-gradient-to-br p-4 shadow-sm sm:p-5 ${colors[tone]}`}
    >
      <div className="flex items-center gap-3">
        <div className={`shrink-0 rounded-xl p-3 ${iconColors[tone]}`}>
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-600">{title}</p>
          <p className="mt-1 break-words text-2xl font-extrabold text-slate-900 sm:text-3xl">
            {value}
          </p>
          <p className="mt-1 text-xs text-slate-500">{description}</p>
        </div>
      </div>
    </article>
  );
}

function Panel({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold text-slate-900">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex min-h-36 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center">
      <FileSearch size={30} className="mb-2 text-slate-400" />
      <p className="text-sm font-semibold text-slate-700">{message}</p>
    </div>
  );
}

function ActivityChart({ data }: { data: HourlyPoint[] }) {
  if (!data.length) {
    return <EmptyState message="No hourly activity data available." />;
  }

  const width = 640;
  const height = 245;
  const left = 40;
  const right = 12;
  const top = 14;
  const bottom = 34;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;

  const maxValue = Math.max(
    5,
    ...data.map((point) => Math.max(point.successful, point.failed))
  );
  const maxY = Math.ceil(maxValue / 5) * 5;

  const x = (index: number) =>
    left +
    (data.length === 1 ? plotWidth / 2 : (index / (data.length - 1)) * plotWidth);

  const y = (value: number) =>
    top + plotHeight - (value / maxY) * plotHeight;

  const makePoints = (key: "successful" | "failed") =>
    data.map((point, index) => `${x(index)},${y(point[key])}`).join(" ");

  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap justify-end gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          Successful actions
        </span>
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
          Failed actions
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label="Hourly successful and failed audit actions"
      >
        {Array.from({ length: 6 }, (_, index) => {
          const value = (maxY / 5) * index;

          return (
            <g key={index}>
              <line
                x1={left}
                y1={y(value)}
                x2={width - right}
                y2={y(value)}
                stroke="#e2e8f0"
                strokeDasharray="4 4"
              />
              <text
                x={left - 8}
                y={y(value) + 4}
                fontSize="11"
                textAnchor="end"
                fill="#64748b"
              >
                {Math.round(value)}
              </text>
            </g>
          );
        })}

        <polyline
          points={makePoints("successful")}
          fill="none"
          stroke="#10b981"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        <polyline
          points={makePoints("failed")}
          fill="none"
          stroke="#f43f5e"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {data.map((point, index) => (
          <g key={`${point.label}-${index}`}>
            <circle cx={x(index)} cy={y(point.successful)} r="2.5" fill="#10b981" />
            <circle cx={x(index)} cy={y(point.failed)} r="2.5" fill="#f43f5e" />
            {(data.length <= 8 ||
              index % Math.ceil(data.length / 6) === 0) && (
              <text
                x={x(index)}
                y={height - 9}
                fontSize="10"
                textAnchor="middle"
                fill="#64748b"
              >
                {point.label}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function AuditLogsPage() {
  const [data, setData] = useState<AuditData>(EMPTY_DATA);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const fetchData = useCallback(async () => {
    try {
      const token =
        typeof window !== "undefined"
          ? localStorage.getItem("token")
          : null;

      const response = await fetch(API_URL, {
        cache: "no-store",
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      });

      if (!response.ok) {
        throw new Error(
          response.status === 404
            ? `HTTP 404: ${API_URL} route is not registered in FastAPI.`
            : `Audit API returned HTTP ${response.status}.`
        );
      }

      const json = await response.json();
      setData(normalizeData(json));
      setError("");
      setLastUpdated(new Date().toISOString());
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load audit records."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();

    const interval = window.setInterval(() => {
      void fetchData();
    }, 10000);

    return () => window.clearInterval(interval);
  }, [fetchData]);

  const filteredEvents = useMemo(() => {
    const query = search.trim().toLowerCase();

    return data.events.filter((event) => {
      const matchesSearch =
        !query ||
        [
          event.user,
          event.action,
          event.resource,
          event.status,
          event.ip_address,
          event.details,
        ].some((value) => value.toLowerCase().includes(query));

      const normalizedStatus = event.status.toUpperCase();
      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "SUCCESS" && isSuccessful(normalizedStatus)) ||
        (statusFilter === "FAILED" && isFailed(normalizedStatus)) ||
        (statusFilter === "OTHER" &&
          !isSuccessful(normalizedStatus) &&
          !isFailed(normalizedStatus));

      const eventDate = event.timestamp
        ? new Date(event.timestamp)
        : null;

      const validDate =
        eventDate !== null && !Number.isNaN(eventDate.getTime());

      const matchesFrom =
        !dateFrom ||
        (validDate && eventDate!.getTime() >= new Date(`${dateFrom}T00:00:00`).getTime());

      const matchesTo =
        !dateTo ||
        (validDate && eventDate!.getTime() <= new Date(`${dateTo}T23:59:59.999`).getTime());

      return matchesSearch && matchesStatus && matchesFrom && matchesTo;
    });
  }, [data.events, search, statusFilter, dateFrom, dateTo]);

  function exportCsv() {
    const rows = [
      [
        "Timestamp",
        "User",
        "Action",
        "Resource",
        "Status",
        "IP Address",
        "Details",
      ],
      ...filteredEvents.map((event) => [
        event.timestamp,
        event.user,
        event.action,
        event.resource,
        event.status,
        event.ip_address,
        event.details,
      ]),
    ];

    const csv = rows
      .map((row) =>
        row
          .map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`)
          .join(",")
      )
      .join("\r\n");

    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" })
    );

    const link = document.createElement("a");
    link.href = url;
    link.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();

    URL.revokeObjectURL(url);
  }

  function clearFilters() {
    setSearch("");
    setStatusFilter("ALL");
    setDateFrom("");
    setDateTo("");
  }

  return (
    <main className="min-h-screen w-full overflow-x-hidden bg-gradient-to-br from-slate-50 via-blue-50 to-cyan-50 p-3 text-slate-900 sm:p-5 lg:p-7">
      <div className="mx-auto w-full max-w-[1800px] min-w-0">
        {/* Header */}
        <header className="mb-6 flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
          <div className="flex min-w-0 items-center gap-3">
            <div className="shrink-0 rounded-2xl bg-blue-600 p-3 text-white shadow-sm">
              <ShieldCheck size={29} />
            </div>

            <div className="min-w-0">
              <h1 className="break-words text-2xl font-extrabold tracking-tight sm:text-3xl lg:text-4xl">
                Audit Log Dashboard
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Track user actions, system activity and audit history.
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span
                  className={`rounded-full px-3 py-1 font-bold ${
                    error
                      ? "bg-rose-100 text-rose-700"
                      : "bg-emerald-100 text-emerald-700"
                  }`}
                >
                  ● {error ? "API unavailable" : "Connected"}
                </span>
                <span>
                  Last updated:{" "}
                  {lastUpdated
                    ? new Date(lastUpdated).toLocaleTimeString()
                    : "waiting for API"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void fetchData()}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold shadow-sm hover:bg-slate-50"
            >
              <RefreshCw size={16} />
              Refresh
            </button>

            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700"
            >
              <Download size={16} />
              Export CSV
            </button>
          </div>
        </header>

        {/* API warning */}
        {error && (
          <div className="mb-5 flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertCircle size={21} className="mt-0.5 shrink-0" />
            <div className="min-w-0">
              <p className="font-bold">Could not load audit records</p>
              <p className="mt-1 break-words">{error}</p>
              <p className="mt-1">
                Check that the backend is running and the audit endpoint exists.
              </p>
            </div>
          </div>
        )}

        {/* KPI cards */}
        <section className="mb-5 grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
          <Card
            title="Total Events"
            value={data.total_events.toLocaleString()}
            description="Recorded audit events"
            icon={<Activity size={24} />}
            tone="blue"
          />
          <Card
            title="Successful Actions"
            value={data.successful_actions.toLocaleString()}
            description="Actions recorded as successful"
            icon={<CheckCircle2 size={24} />}
            tone="green"
          />
          <Card
            title="Failed Actions"
            value={data.failed_actions.toLocaleString()}
            description="Failed or denied actions"
            icon={<XCircle size={24} />}
            tone="red"
          />
          <Card
            title="Unique Users"
            value={data.unique_users.toLocaleString()}
            description="Distinct users in the reporting period"
            icon={<Users size={24} />}
            tone="purple"
          />
        </section>

        {/* Chart and event summary */}
        <section className="mb-5 grid min-w-0 grid-cols-1 gap-4 2xl:grid-cols-5">
          <div className="min-w-0 2xl:col-span-3">
            <Panel title="Audit Activity">
              <ActivityChart data={data.hourly_activity} />
              <p className="mt-2 text-xs text-slate-400">
                Hourly counts supplied by the backend.
              </p>
            </Panel>
          </div>

          <div className="min-w-0 2xl:col-span-2">
            <Panel title="Event Distribution">
              <div className="space-y-5">
                <div>
                  <div className="mb-2 flex justify-between gap-3 text-sm">
                    <span className="font-medium text-slate-600">
                      Successful actions
                    </span>
                    <span className="font-bold">
                      {data.successful_actions}
                    </span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{
                        width: `${
                          data.total_events
                            ? Math.min(
                                100,
                                (data.successful_actions / data.total_events) * 100
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex justify-between gap-3 text-sm">
                    <span className="font-medium text-slate-600">
                      Failed actions
                    </span>
                    <span className="font-bold">{data.failed_actions}</span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-rose-500"
                      style={{
                        width: `${
                          data.total_events
                            ? Math.min(
                                100,
                                (data.failed_actions / data.total_events) * 100
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
                  <div className="flex items-start gap-3">
                    <Clock3 className="mt-0.5 shrink-0 text-blue-600" size={21} />
                    <div>
                      <p className="font-bold text-slate-800">
                        Automatic refresh
                      </p>
                      <p className="mt-1 text-sm leading-5 text-slate-600">
                        The dashboard checks the backend every 10 seconds.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </Panel>
          </div>
        </section>

        {/* Search and filters */}
        <Panel
          title="Audit Records"
          action={
            <span className="text-xs font-semibold text-slate-500">
              {filteredEvents.length} result(s)
            </span>
          }
        >
          <div className="mb-5 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <div className="relative min-w-0 xl:col-span-2">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search user, action, resource..."
                className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-3 text-sm outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              aria-label="Filter by status"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-400"
            >
              <option value="ALL">All statuses</option>
              <option value="SUCCESS">Successful</option>
              <option value="FAILED">Failed / Denied</option>
              <option value="OTHER">Other statuses</option>
            </select>

            <input
              type="date"
              aria-label="Start date"
              value={dateFrom}
              onChange={(event) => setDateFrom(event.target.value)}
              className="min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-400"
            />

            <input
              type="date"
              aria-label="End date"
              value={dateTo}
              onChange={(event) => setDateTo(event.target.value)}
              className="min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-400"
            />
          </div>

          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-xs text-slate-500">
              <Filter size={14} />
              Filters apply to the records currently loaded.
            </span>

            <button
              type="button"
              onClick={clearFilters}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Clear filters
            </button>
          </div>

          {filteredEvents.length === 0 ? (
            <EmptyState
              message={
                loading
                  ? "Loading audit records..."
                  : error
                    ? "Waiting for a working backend connection."
                    : "No audit records match your filters."
              }
            />
          ) : (
            <div className="w-full min-w-0 overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full min-w-[1050px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                    <th className="px-4 py-4 font-bold">Timestamp</th>
                    <th className="px-4 py-4 font-bold">User</th>
                    <th className="px-4 py-4 font-bold">Action</th>
                    <th className="px-4 py-4 font-bold">Resource</th>
                    <th className="px-4 py-4 font-bold">Status</th>
                    <th className="px-4 py-4 font-bold">IP Address</th>
                    <th className="px-4 py-4 font-bold">Details</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredEvents.map((event) => (
                    <tr
                      key={event.id}
                      className="border-b border-slate-100 transition hover:bg-blue-50/50"
                    >
                      <td className="whitespace-nowrap px-4 py-4 text-xs text-slate-600">
                        {formatDate(event.timestamp)}
                      </td>
                      <td className="px-4 py-4 font-semibold">{event.user}</td>
                      <td className="px-4 py-4">{event.action}</td>
                      <td className="px-4 py-4 text-slate-600">{event.resource}</td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${statusStyle(
                            event.status
                          )}`}
                        >
                          {event.status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-xs text-slate-600">
                        {event.ip_address}
                      </td>
                      <td className="max-w-[260px] break-words px-4 py-4 text-xs text-slate-600">
                        {event.details || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <footer className="mt-5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <ShieldCheck size={15} />
          Audit records from the configured backend · No demo events generated
        </footer>
      </div>
    </main>
  );
}
