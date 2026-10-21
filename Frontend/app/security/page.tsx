
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Ban,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Code2,
  Download,
  MessageSquareWarning,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";

type SecurityEvent = {
  id: string | number;
  title: string;
  event_type: string;
  severity: string;
  description: string;
  timestamp: string;
  status: string;
  request_id?: string | null;
  details?: string | null;
};

type ActivityPoint = {
  label: string;
  detected: number;
  blocked: number;
};

type DashboardData = {
  threats_detected: number;
  security_score: number | null;
  active_sessions: number;
  blocked_requests: number;
  events: SecurityEvent[];
  prompt_injection_events: SecurityEvent[];
  blocked_request_events: SecurityEvent[];
  activity: ActivityPoint[];
  generated_at: string | null;
};

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

const ENDPOINT = `${API_BASE}/security/dashboard`;
const POLL_INTERVAL = 5000;

const EMPTY_DATA: DashboardData = {
  threats_detected: 0,
  security_score: null,
  active_sessions: 0,
  blocked_requests: 0,
  events: [],
  prompt_injection_events: [],
  blocked_request_events: [],
  activity: [],
  generated_at: null,
};

function num(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}

function formatTime(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function normalizeEvent(item: any, index: number): SecurityEvent {
  return {
    id: item?.id ?? item?.event_id ?? `event-${index}`,
    title: String(item?.title ?? item?.event_type ?? "Security event"),
    event_type: String(item?.event_type ?? item?.type ?? "UNKNOWN"),
    severity: String(item?.severity ?? "INFO").toUpperCase(),
    description: String(item?.description ?? item?.details ?? ""),
    timestamp: String(item?.timestamp ?? item?.created_at ?? ""),
    status: String(item?.status ?? "DETECTED").toUpperCase(),
    request_id: item?.request_id ?? null,
    details: item?.details ?? item?.description ?? null,
  };
}

function normalizeData(raw: any): DashboardData {
  const events = Array.isArray(raw?.events)
    ? raw.events.map(normalizeEvent)
    : [];

  const promptEvents = Array.isArray(raw?.prompt_injection_events)
    ? raw.prompt_injection_events.map(normalizeEvent)
    : events.filter((event: SecurityEvent) =>
        `${event.event_type} ${event.title}`.toLowerCase().includes("prompt")
      );

  const blockedEvents = Array.isArray(raw?.blocked_request_events)
    ? raw.blocked_request_events.map(normalizeEvent)
    : events.filter(
        (event: SecurityEvent) => event.status === "BLOCKED"
      );

  const activity = Array.isArray(raw?.activity)
    ? raw.activity.map((point: any) => ({
        label: String(point?.label ?? ""),
        detected: num(point?.detected),
        blocked: num(point?.blocked),
      }))
    : [];

  return {
    threats_detected: num(raw?.threats_detected),
    security_score:
      raw?.security_score === null || raw?.security_score === undefined
        ? null
        : Math.min(100, num(raw.security_score)),
    active_sessions: num(raw?.active_sessions),
    blocked_requests: num(raw?.blocked_requests),
    events,
    prompt_injection_events: promptEvents,
    blocked_request_events: blockedEvents,
    activity,
    generated_at: raw?.generated_at ?? null,
  };
}

function severityStyle(value: string) {
  if (["CRITICAL", "HIGH"].includes(value.toUpperCase())) {
    return "bg-rose-100 text-rose-700";
  }
  if (value.toUpperCase() === "MEDIUM") {
    return "bg-amber-100 text-amber-700";
  }
  return "bg-blue-100 text-blue-700";
}

function statusStyle(value: string) {
  if (value.toUpperCase() === "BLOCKED") {
    return "bg-rose-100 text-rose-700";
  }
  if (value.toUpperCase() === "DETECTED") {
    return "bg-amber-100 text-amber-700";
  }
  return "bg-slate-100 text-slate-600";
}

function MetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone,
}: {
  title: string;
  value: string | number;
  subtitle: string;
  icon: React.ElementType;
  tone: "rose" | "green" | "blue" | "purple";
}) {
  const tones = {
    rose: {
      card: "border-rose-100 from-white to-rose-50",
      icon: "bg-rose-100 text-rose-600",
    },
    green: {
      card: "border-emerald-100 from-white to-emerald-50",
      icon: "bg-emerald-100 text-emerald-600",
    },
    blue: {
      card: "border-sky-100 from-white to-sky-50",
      icon: "bg-sky-100 text-sky-600",
    },
    purple: {
      card: "border-violet-100 from-white to-violet-50",
      icon: "bg-violet-100 text-violet-600",
    },
  };

  return (
    <article
      className={`min-w-0 rounded-2xl border bg-gradient-to-br p-4 shadow-sm sm:p-5 ${tones[tone].card}`}
    >
      <div className="flex items-center gap-3 sm:gap-4">
        <div className={`shrink-0 rounded-full p-3 sm:p-4 ${tones[tone].icon}`}>
          <Icon size={24} />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-600">{title}</p>
          <p className="mt-1 break-words text-3xl font-extrabold text-slate-900">
            {value}
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-500">{subtitle}</p>
        </div>
      </div>
    </article>
  );
}

function Panel({
  title,
  children,
  right,
}: {
  title: string;
  children: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-white bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold text-slate-900">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-5 text-center">
      <CheckCircle2 size={30} className="mb-2 text-emerald-500" />
      <p className="text-sm font-semibold text-slate-700">{text}</p>
    </div>
  );
}

function ActivityChart({ data }: { data: ActivityPoint[] }) {
  if (data.length === 0) {
    return <EmptyState text="No activity recorded in the last 24 hours." />;
  }

  const width = 640;
  const height = 240;
  const left = 38;
  const right = 12;
  const top = 16;
  const bottom = 34;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maxData = Math.max(
    5,
    ...data.map((point) => Math.max(point.detected, point.blocked))
  );
  const maxY = Math.ceil(maxData / 5) * 5;

  const x = (i: number) =>
    left + (data.length < 2 ? plotWidth / 2 : (i / (data.length - 1)) * plotWidth);
  const y = (value: number) => top + plotHeight - (value / maxY) * plotHeight;

  const points = (key: "detected" | "blocked") =>
    data.map((point, i) => `${x(i)},${y(point[key])}`).join(" ");

  return (
    <div className="w-full min-w-0">
      <div className="mb-3 flex flex-wrap justify-end gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
          Detected threats
        </span>
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-blue-500" />
          Blocked requests
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="block h-auto w-full"
        role="img"
        aria-label="Threat and blocked request counts from the backend"
      >
        {Array.from({ length: 6 }).map((_, index) => {
          const value = (maxY / 5) * index;
          const yy = y(value);
          return (
            <g key={index}>
              <line
                x1={left}
                y1={yy}
                x2={width - right}
                y2={yy}
                stroke="#e2e8f0"
                strokeDasharray="3 4"
              />
              <text
                x={left - 8}
                y={yy + 4}
                textAnchor="end"
                fontSize="11"
                fill="#64748b"
              >
                {Math.round(value)}
              </text>
            </g>
          );
        })}

        <polyline
          points={points("detected")}
          fill="none"
          stroke="#f43f5e"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <polyline
          points={points("blocked")}
          fill="none"
          stroke="#1685f8"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {data.map((point, index) => (
          <g key={`${point.label}-${index}`}>
            <circle cx={x(index)} cy={y(point.detected)} r="2.5" fill="#f43f5e" />
            <circle cx={x(index)} cy={y(point.blocked)} r="2.5" fill="#1685f8" />
            {(data.length <= 8 || index % Math.ceil(data.length / 6) === 0) && (
              <text
                x={x(index)}
                y={height - 9}
                textAnchor="middle"
                fontSize="10"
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

export default function SecurityPage() {
  const [data, setData] = useState<DashboardData>(EMPTY_DATA);
  const [paused, setPaused] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const fetchDashboard = useCallback(async () => {
    try {
      const token =
        typeof window !== "undefined" ? localStorage.getItem("token") : null;

      const response = await fetch(ENDPOINT, {
        method: "GET",
        cache: "no-store",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (!response.ok) {
        throw new Error(
          response.status === 404
            ? `HTTP 404: ${ENDPOINT} route is not registered in FastAPI.`
            : `Security API returned HTTP ${response.status}.`
        );
      }

      const json = await response.json();
      setData(normalizeData(json));
      setLastUpdated(new Date().toISOString());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach the API.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchDashboard();
    if (paused) return;

    const interval = window.setInterval(() => {
      void fetchDashboard();
    }, POLL_INTERVAL);

    return () => window.clearInterval(interval);
  }, [fetchDashboard, paused]);

  function exportCsv() {
    const rows = [
      ["Timestamp", "Event", "Severity", "Status", "Description", "Request ID"],
      ...data.events.map((event) => [
        event.timestamp,
        event.event_type,
        event.severity,
        event.status,
        event.description,
        event.request_id ?? "",
      ]),
    ];

    const csv = rows
      .map((row) =>
        row.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(",")
      )
      .join("\r\n");

    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8;" })
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `security-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="min-h-screen w-full overflow-x-hidden bg-gradient-to-br from-sky-50 via-cyan-50 to-blue-100 p-3 text-slate-900 sm:p-5 lg:p-7">
      <div className="mx-auto w-full max-w-[1700px] min-w-0">
        <header className="mb-6 flex min-w-0 flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="min-w-0">
            <h1 className="break-words text-2xl font-extrabold tracking-tight sm:text-3xl lg:text-4xl">
              AI Security Center
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-600">
              <span className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 font-semibold text-emerald-700">
                <span
                  className={`h-2 w-2 rounded-full ${
                    error ? "bg-rose-500" : paused ? "bg-amber-500" : "bg-emerald-500"
                  }`}
                />
                {error ? "API unavailable" : paused ? "PAUSED" : "LIVE"}
              </span>
              <span>
                Last updated: {lastUpdated ? formatTime(lastUpdated) : "waiting for API"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setPaused((value) => !value)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold shadow-sm hover:bg-slate-50"
            >
              {paused ? <Play size={16} /> : <Pause size={16} />}
              {paused ? "Resume stream" : "Pause stream"}
            </button>
            <button
              onClick={exportCsv}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              <Download size={16} />
              Export report
            </button>
            <button
              onClick={() => void fetchDashboard()}
              aria-label="Refresh dashboard"
              className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm hover:bg-slate-50"
            >
              <RefreshCw size={17} />
            </button>
          </div>
        </header>

        {error && (
          <div className="mb-5 flex min-w-0 gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 shrink-0" size={20} />
            <div className="min-w-0">
              <p className="font-bold">Could not load live security data</p>
              <p className="mt-1 break-words">{error}</p>
              <p className="mt-1">
                Check the backend route and connection. The dashboard will not invent
                threat records.
              </p>
            </div>
          </div>
        )}

        <section className="mb-5 grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
          <MetricCard
            title="Threats detected"
            value={data.threats_detected}
            subtitle="Recorded by the security backend"
            icon={AlertTriangle}
            tone="rose"
          />
          <MetricCard
            title="Security score"
            value={data.security_score === null ? "N/A" : `${data.security_score}%`}
            subtitle={
              data.security_score === null
                ? "No security check data available"
                : "Calculated from recorded security checks"
            }
            icon={BarChart3}
            tone="green"
          />
          <MetricCard
            title="Active sessions"
            value={data.active_sessions}
            subtitle="Currently tracked sessions"
            icon={Users}
            tone="blue"
          />
          <MetricCard
            title="Blocked requests"
            value={data.blocked_requests}
            subtitle="Requests recorded as blocked"
            icon={Ban}
            tone="purple"
          />
        </section>

        <section className="mb-5 grid min-w-0 grid-cols-1 gap-4 2xl:grid-cols-2">
          <Panel
            title="Live Threat Timeline"
            right={
              <span className="flex items-center gap-2 text-xs text-slate-500">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                {paused ? "Paused" : "Polling backend"}
              </span>
            }
          >
            {data.events.length === 0 ? (
              <EmptyState
                text={
                  error
                    ? "Waiting for a working backend connection."
                    : "No recorded threats."
                }
              />
            ) : (
              <div className="space-y-3">
                {data.events.slice(0, 6).map((event) => (
                  <article
                    key={event.id}
                    className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3"
                  >
                    <div className="w-[76px] shrink-0 text-xs text-slate-500">
                      <p className="font-semibold text-slate-700">
                        {formatTime(event.timestamp)}
                      </p>
                      <p>
                        {event.timestamp
                          ? new Date(event.timestamp).toLocaleDateString()
                          : "—"}
                      </p>
                    </div>
                    <div className="shrink-0 rounded-xl bg-blue-100 p-3 text-blue-700">
                      {event.event_type.toLowerCase().includes("prompt") ? (
                        <MessageSquareWarning size={19} />
                      ) : event.event_type.toLowerCase().includes("api") ? (
                        <Code2 size={19} />
                      ) : (
                        <ShieldCheck size={19} />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-bold">{event.title}</p>
                      <p className="mt-1 break-words text-xs text-slate-500">
                        {event.description || "No additional details"}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-lg px-2 py-1 text-xs font-bold ${severityStyle(
                        event.severity
                      )}`}
                    >
                      {event.severity}
                    </span>
                  </article>
                ))}
              </div>
            )}
          </Panel>

          <Panel
            title="Threat activity (24h)"
            right={
              <span className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600">
                <CalendarDays size={15} />
                Last 24 hours
              </span>
            }
          >
            <ActivityChart data={data.activity} />
            <p className="mt-2 text-xs text-slate-400">
              Graph uses hourly data returned by the backend.
            </p>
          </Panel>
        </section>

        <section className="grid min-w-0 grid-cols-1 gap-4 2xl:grid-cols-2">
          <Panel
            title="Prompt Injection Events"
            right={
              <span className="text-xs text-slate-500">
                {data.prompt_injection_events.length} record(s)
              </span>
            }
          >
            {data.prompt_injection_events.length === 0 ? (
              <EmptyState text="No prompt-injection events recorded." />
            ) : (
              <div className="space-y-3">
                {data.prompt_injection_events.slice(0, 8).map((event) => (
                  <div
                    key={event.id}
                    className="flex min-w-0 items-center gap-3 rounded-xl bg-rose-50/80 p-3"
                  >
                    <div className="shrink-0 rounded-xl bg-rose-100 p-3 text-rose-600">
                      <MessageSquareWarning size={18} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-semibold">
                        {event.description || event.title}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {event.event_type} · {formatTime(event.timestamp)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-lg px-2 py-1 text-xs font-bold ${statusStyle(
                        event.status
                      )}`}
                    >
                      {event.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel
            title="Recent Blocked Requests"
            right={
              <span className="text-xs text-slate-500">
                {data.blocked_request_events.length} record(s)
              </span>
            }
          >
            {data.blocked_request_events.length === 0 ? (
              <EmptyState text="No blocked requests recorded." />
            ) : (
              <div className="w-full min-w-0 overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                      <th className="px-3 py-3">Time</th>
                      <th className="px-3 py-3">Request ID</th>
                      <th className="px-3 py-3">Event type</th>
                      <th className="px-3 py-3">Result</th>
                      <th className="px-3 py-3">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.blocked_request_events.slice(0, 10).map((event) => (
                      <tr
                        key={event.id}
                        className="border-b border-slate-100 last:border-0"
                      >
                        <td className="whitespace-nowrap px-3 py-3">
                          {formatTime(event.timestamp)}
                        </td>
                        <td className="px-3 py-3">{event.request_id || "—"}</td>
                        <td className="px-3 py-3">{event.event_type}</td>
                        <td className="px-3 py-3">
                          <span
                            className={`rounded-lg px-2 py-1 text-xs font-bold ${statusStyle(
                              event.status
                            )}`}
                          >
                            {event.status}
                          </span>
                        </td>
                        <td className="max-w-[220px] break-words px-3 py-3 text-slate-600">
                          {event.details || event.description || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </section>

        <footer className="mt-5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <Activity size={14} />
          Live backend data · No generated demo events
          {loading ? " · Loading…" : ""}
        </footer>
      </div>
    </main>
  );
}
