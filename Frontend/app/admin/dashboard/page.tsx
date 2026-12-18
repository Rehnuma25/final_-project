"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { useRouter } from "next/navigation";

type Evidence = {

  field?: string;

  value?: string | number | null;

  description?: string;

  filename?: string;

  document_id?: number;

};

type RiskRecord = {

  transaction_id?: string;

  document_id?: number;

  document_name?: string;

  filename?: string;

  vendor?: string | null;

  amount?: number | null;

  status?: string | null;

  risk_score?: number;

  risk_level?: string;

  verification_status?: string;

  evidence_confidence?: number;

  reason?: string;

  evidence?: Evidence[];

  updated_at?: string | null;

};

type DocumentRecord = {

  document_id: number;

  document_name?: string;

  filename?: string;

  risk_score?: number | null;

  risk_level?: string;

  evidence_confidence?: number;

  transaction_count?: number;

  evidence?: Evidence[];

  reason?: string;

  updated_at?: string | null;

};

type DashboardData = {

  generated_at?: string;

  documents_analyzed?: number;

  documents_with_findings?: number;

  documents_flagged?: number;

  documents_unassessed?: number;

  transactions_analyzed?: number;

  pending_review_count?: number;

  average_risk_score?: number;

  low_risk_count?: number;

  medium_risk_count?: number;

  high_risk_count?: number;

  critical_risk_count?: number;

  records?: RiskRecord[];

  documents?: DocumentRecord[];

  risk_trend?: { label: string; risk_score: number }[];

  latest_evidence?: RiskRecord[];

};

type DashboardStats = {

  investigations: number | null;

  documents: number;

  evidenceVerified: number;

  processed: number;

  highRisk: number;

  anomalies: number;

  underReview: number;

};

const API_BASE = (

  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"

).replace(/\/$/, "");

function numberValue(value: unknown): number {

  const n = Number(value);

  return Number.isFinite(n) ? n : 0;

}

function formatDate(value?: string | null): string {

  if (!value) return "Date unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return date.toLocaleDateString(undefined, {

    year: "numeric",

    month: "short",

    day: "2-digit",

  });

}

function formatTime(value?: string | null): string {

  if (!value) return "Time unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Time unavailable";

  const seconds = Math.max(0, Date.now() - date.getTime()) / 1000;

  if (seconds < 60) return "Just now";

  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;

  if (seconds < 86400) return `${Math.floor(seconds / 3600)} hr ago`;

  if (seconds < 604800) return `${Math.floor(seconds / 86400)} days ago`;

  return formatDate(value);

}

function riskLevel(score?: number | null, level?: string): string {

  if (level && level.toUpperCase() !== "UNASSESSED") {

    return level.toUpperCase();

  }

  if (score == null) return "UNASSESSED";

  if (score >= 85) return "CRITICAL";

  if (score >= 70) return "HIGH";

  if (score >= 40) return "MEDIUM";

  return "LOW";

}

function riskClass(level: string): string {

  switch (level.toUpperCase()) {

    case "CRITICAL":

      return "bg-red-100 text-red-800";

    case "HIGH":

      return "bg-red-50 text-red-700";

    case "MEDIUM":

      return "bg-amber-50 text-amber-700";

    case "LOW":

      return "bg-emerald-50 text-emerald-700";

    case "UNASSESSED":

      return "bg-slate-100 text-slate-600";

    default:

      return "bg-slate-100 text-slate-700";

  }

}

function statusFromRisk(level: string): string {

  if (level === "CRITICAL" || level === "HIGH") return "Review Required";

  if (level === "MEDIUM") return "Under Review";

  if (level === "LOW") return "Low Risk";

  return "Unassessed";

}

export default function DashboardPage() {

  const router = useRouter();

  const [data, setData] = useState<DashboardData | null>(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const fetchDashboard = useCallback(async (quiet = false) => {

    if (!quiet) setLoading(true);

    try {

      const token =

        typeof window !== "undefined"

          ? localStorage.getItem("token")

          : null;

      const response = await fetch(`${API_BASE}/analytics/risk-dashboard`, {

        method: "GET",

        cache: "no-store",

        headers: {

          Accept: "application/json",

          ...(token ? { Authorization: `Bearer ${token}` } : {}),

        },

      });

      if (!response.ok) {

        throw new Error(

          `Dashboard API returned ${response.status}. Check backend route and server logs.`

        );

      }

      const result = (await response.json()) as DashboardData;

      if (!Array.isArray(result.documents) || !Array.isArray(result.records)) {

        throw new Error(

          "Dashboard API returned an unexpected response. Expected documents and records arrays."

        );

      }

      setData(result);

      setError("");

    } catch (err) {

      const message =

        err instanceof Error ? err.message : "Unable to load dashboard data.";

      setError(message);

    } finally {

      setLoading(false);

    }

  }, []);

  useEffect(() => {

    const token = localStorage.getItem("token");

    if (!token) {

      router.push("/login");

      return;

    }

    void fetchDashboard();

    // Refresh data automatically after uploads and completed analyses.

    const interval = window.setInterval(() => {

      void fetchDashboard(true);

    }, 15000);

    const refreshOnFocus = () => {

      void fetchDashboard(true);

    };

    window.addEventListener("focus", refreshOnFocus);

    return () => {

      window.clearInterval(interval);

      window.removeEventListener("focus", refreshOnFocus);

    };

  }, [router, fetchDashboard]);

  const records = data?.records ?? [];

  const documents = data?.documents ?? [];

  const stats: DashboardStats = useMemo(() => {
    const verifiedRecords = records.filter(
      (record) => (record.verification_status || "").toUpperCase() === "VERIFIED"
    );

    // Count the actual evidence items attached to verified records.
    // If the API does not include nested evidence arrays, fall back to verified record count.
    const nestedVerifiedEvidence = verifiedRecords.reduce(
      (total, record) => total + (Array.isArray(record.evidence) ? record.evidence.length : 0),
      0
    );

    const evidenceVerified =
      nestedVerifiedEvidence > 0 ? nestedVerifiedEvidence : verifiedRecords.length;

    return {
      // The current analytics endpoint does not expose investigation count.
      investigations: null,
      documents: numberValue(data?.documents_analyzed),
      evidenceVerified,
      processed: numberValue(data?.documents_analyzed),
      highRisk: documents.filter((document) =>
        ["HIGH", "CRITICAL"].includes(
          riskLevel(document.risk_score, document.risk_level)
        )
      ).length,
      anomalies: records.filter(
        (record) => (record.verification_status || "").toUpperCase() === "CONFLICT"
      ).length,
      underReview: records.filter((record) =>
        ["REVIEW_REQUIRED", "INSUFFICIENT_EVIDENCE", "CONFLICT"].includes(
          (record.verification_status || "").toUpperCase()
        )
      ).length,
    };
  }, [data, documents, records]);

  const evidenceCounts = useMemo(() => {

    const verified = records.filter(

      (r) => (r.verification_status || "").toUpperCase() === "VERIFIED"

    ).length;

    const processed = records.filter((record) =>
      ["VERIFIED", "REVIEW_REQUIRED", "INSUFFICIENT_EVIDENCE", "CONFLICT"].includes(
        (record.verification_status || "").toUpperCase()
      )
    ).length;

    const conflicting = records.filter(

      (r) => (r.verification_status || "").toUpperCase() === "CONFLICT"

    ).length;

    const insufficient = records.filter(

      (r) =>

        (r.verification_status || "").toUpperCase() ===

        "INSUFFICIENT_EVIDENCE"

    ).length;

    const total = records.length || 0;

    const pct = (count: number) =>

      total ? Math.round((count / total) * 100) : 0;

    return [

      { label: "Verified", count: verified, percentage: pct(verified), color: "bg-emerald-500" },

      { label: "Processed", count: processed, percentage: pct(processed), color: "bg-blue-500" },

      { label: "Conflicting", count: conflicting, percentage: pct(conflicting), color: "bg-red-500" },

      { label: "Insufficient Evidence", count: insufficient, percentage: pct(insufficient), color: "bg-slate-400" },

    ];

  }, [records]);

  const riskDistribution = useMemo(() => {

    const counts = [

      { label: "Low Risk", count: numberValue(data?.low_risk_count), color: "bg-emerald-500" },

      { label: "Medium Risk", count: numberValue(data?.medium_risk_count), color: "bg-amber-400" },

      { label: "High Risk", count: numberValue(data?.high_risk_count), color: "bg-red-500" },

      { label: "Critical Risk", count: numberValue(data?.critical_risk_count), color: "bg-violet-600" },

    ];

    const total = counts.reduce((sum, item) => sum + item.count, 0);

    return counts.map((item) => ({

      ...item,

      percentage: total ? Math.round((item.count / total) * 100) : 0,

    }));

  }, [data]);

  const recentDocuments = useMemo(

    () =>

      [...documents].sort((a, b) => {

        const dateA = a.updated_at ? new Date(a.updated_at).getTime() : 0;

        const dateB = b.updated_at ? new Date(b.updated_at).getTime() : 0;

        return dateB - dateA || b.document_id - a.document_id;

      }).slice(0, 6),

    [documents]

  );

  const activities = useMemo(() => {

    return [...documents]

      .sort((a, b) => {

        const dateA = a.updated_at ? new Date(a.updated_at).getTime() : 0;

        const dateB = b.updated_at ? new Date(b.updated_at).getTime() : 0;

        return dateB - dateA || b.document_id - a.document_id;

      })

      .slice(0, 6)

      .map((doc) => {

        const level = riskLevel(doc.risk_score, doc.risk_level);

        return {

          title: level === "UNASSESSED" ? "Document needs assessment" : "Document risk analysis available",

          description: doc.document_name || doc.filename || `Document ${doc.document_id}`,

          time: formatTime(doc.updated_at),

          dotClass:

            level === "CRITICAL" || level === "HIGH"

              ? "bg-red-500"

              : level === "MEDIUM"

                ? "bg-amber-400"

                : level === "LOW"

                  ? "bg-emerald-500"

                  : "bg-slate-400",

        };

      });

  }, [documents]);

  const totalRiskRecords = riskDistribution.reduce(

    (sum, item) => sum + item.count,

    0

  );

  const unassessedCount = numberValue(data?.documents_unassessed);

  const avgRisk = data?.average_risk_score;

  return (

    <main className="w-full px-5 py-6 lg:px-8 xl:px-10">

      <div className="mx-auto max-w-[1600px] space-y-5">

        <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">

          <div>

            <h1 className="text-2xl font-bold text-slate-900">Admin Dashboard</h1>

          </div>

        </section>

        {error && (

          <section className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">

            <p className="font-semibold">Live dashboard could not refresh.</p>

            <p className="mt-1 break-words">{error}</p>

            <p className="mt-2">

              Confirm the backend is running and

              {" "}<code>{API_BASE}/analytics/risk-dashboard</code>

              {" "}returns JSON.

            </p>

            {data && (

              <p className="mt-1 text-xs">

                Previously loaded data is still displayed; it may be out of date.

              </p>

            )}

          </section>

        )}

        {loading && !data ? (

          <section className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-slate-500">

            Loading live dashboard data...

          </section>

        ) : (

          <>

            {/* KPI CARDS */}

            <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">

              <KpiCard

                icon="▤"

                title="Documents"

                value={stats.documents}

                iconClass="bg-emerald-50 text-emerald-600"

                description="Documents stored in the API database"

              />

              <KpiCard

                icon="⬡"

                title="Evidence Verified"

                value={stats.evidenceVerified}

                iconClass="bg-violet-50 text-violet-600"

                description="Evidence items attached to verified records"

              />

              <KpiCard

                icon="◷"

                title="Processed"

                value={stats.processed}

                iconClass="bg-orange-50 text-orange-600"

                description="Documents analyzed and processed by the system"

              />

            </section>

            {/* RISK + EVIDENCE */}

            <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">

              <Card>

                <CardHeader

                  icon="▥"

                  title="Risk Overview"

                  subtitle="Calculated from current extracted records"

                />

                <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">

                  <RiskMetric

                    title="High / Critical Documents"

                    value={stats.highRisk}

                    cardClass="bg-red-50"

                    valueClass="text-red-600"

                    titleClass="text-red-600"

                  />

                  <RiskMetric

                    title="Conflicting Records"

                    value={stats.anomalies}

                    cardClass="bg-orange-50"

                    valueClass="text-orange-600"

                    titleClass="text-orange-600"

                  />

                  <RiskMetric

                    title="Review Required"

                    value={stats.underReview}

                    cardClass="bg-blue-50"

                    valueClass="text-blue-600"

                    titleClass="text-blue-600"

                  />

                </div>

                <div className="mt-5 rounded-xl border border-slate-200 p-4">

                  <div className="flex items-center justify-between gap-3">

                    <span className="text-sm text-slate-600">Average record risk score</span>

                    <strong className="text-xl text-slate-900">

                      {avgRisk == null ? "—" : `${numberValue(avgRisk).toFixed(1)}%`}

                    </strong>

                  </div>

                  <p className="mt-1 text-xs leading-5 text-slate-500">

                    This is a triage score, not a probability of fraud or proof of wrongdoing.

                  </p>

                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">

                    <div

                      className="h-full rounded-full bg-red-500"

                      style={{ width: `${Math.max(0, Math.min(100, numberValue(avgRisk)))}%` }}

                    />

                  </div>

                </div>

                <p className="mt-3 text-xs text-slate-500">

                  Unassessed documents: {unassessedCount}

                </p>

              </Card>

              <Card>

                <CardHeader

                  icon="▤"

                  title="Evidence Status"

                  subtitle={`Status distribution across ${records.length} extracted records`}

                />

                <div className="mt-6 space-y-5">

                  {evidenceCounts.map((item) => (

                    <ProgressRow

                      key={item.label}

                      label={`${item.label} (${item.count})`}

                      percentage={item.percentage}

                      barClass={item.color}

                    />

                  ))}

                </div>

                {!records.length && (

                  <p className="mt-4 text-sm text-slate-500">

                    No transaction records have been extracted yet.

                  </p>

                )}

              </Card>

            </section>

            {/* RISK DISTRIBUTION + RECENT DOCUMENTS */}

            <section className="grid grid-cols-1 gap-5 xl:grid-cols-[0.85fr_1.15fr]">

              <Card>

                <CardHeader

                  icon="⌁"

                  title="Evidence & Risk Distribution"

                  subtitle="Risk levels across the analyzed financial records"

                />

                <div className="mt-7 flex flex-col items-center gap-8 md:flex-row md:justify-around">

                  <DonutChart items={riskDistribution} total={totalRiskRecords} />

                  <div className="w-full max-w-xs space-y-4">

                    {riskDistribution.map((item) => (

                      <LegendRow

                        key={item.label}

                        colorClass={item.color}

                        label={item.label}

                        percentage={`${item.percentage}% · ${item.count}`}

                      />

                    ))}

                  </div>

                </div>

                <p className="mt-4 text-xs text-slate-500">

                  These categories represent risk levels, not fraud or money-laundering classifications.

                </p>

              </Card>

              <Card>

                <CardHeader

                  icon="▤"

                  title="Recent Document Reviews"

                  subtitle="Latest documents analyzed by the backend"

                />

                <div className="mt-5 overflow-x-auto">

                  <table className="w-full min-w-[650px] text-left text-sm">

                    <thead>

                      <tr className="bg-slate-50 text-slate-500">

                        <th className="px-4 py-3 font-medium">ID</th>

                        <th className="px-4 py-3 font-medium">Document</th>

                        <th className="px-4 py-3 font-medium">Status</th>

                        <th className="px-4 py-3 font-medium">Risk</th>

                        <th className="px-4 py-3 font-medium">Updated</th>

                      </tr>

                    </thead>

                    <tbody>

                      {recentDocuments.map((item) => {

                        const level = riskLevel(item.risk_score, item.risk_level);

                        return (

                          <tr

                            key={item.document_id}

                            className="border-b border-slate-100 last:border-0 hover:bg-slate-50"

                          >

                            <td className="px-4 py-3 text-slate-500">

                              {item.document_id}

                            </td>

                            <td className="max-w-[240px] px-4 py-3 font-medium text-slate-800">

                              <span className="block truncate" title={item.document_name || item.filename}>

                                {item.document_name || item.filename || `Document ${item.document_id}`}

                              </span>

                              <span className="mt-1 block text-xs font-normal text-slate-400">

                                {numberValue(item.transaction_count)} extracted records

                              </span>

                            </td>

                            <td className="px-4 py-3">

                              <StatusBadge status={statusFromRisk(level)} />

                            </td>

                            <td className="px-4 py-3">

                              <RiskBadge risk={level} score={item.risk_score} />

                            </td>

                            <td className="px-4 py-3 text-slate-500">

                              {formatDate(item.updated_at)}

                            </td>

                          </tr>

                        );

                      })}

                    </tbody>

                  </table>

                  {!recentDocuments.length && (

                    <EmptyState text="No documents are available from the analytics API yet." />

                  )}

                </div>

              </Card>

            </section>

          </>

        )}

      </div>

    </main>

  );

}

/* ----------------------------- UI COMPONENTS ----------------------------- */

function Card({ children }: { children: React.ReactNode }) {

  return (

    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:p-6">

      {children}

    </div>

  );

}

function CardHeader({

  icon,

  title,

  subtitle,

}: {

  icon: string;

  title: string;

  subtitle: string;

}) {

  return (

    <div className="flex items-start justify-between gap-4">

      <div className="flex items-start gap-3">

        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 font-bold text-blue-600">

          {icon}

        </div>

        <div>

          <h2 className="text-lg font-bold text-slate-900">{title}</h2>

          <p className="mt-1 text-sm text-slate-500">{subtitle}</p>

        </div>

      </div>

    </div>

  );

}

function KpiCard({

  icon,

  title,

  value,

  iconClass,

  description,

}: {

  icon: string;

  title: string;

  value: number | string;

  iconClass: string;

  description: string;

}) {

  return (

    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

      <div className="flex items-start gap-4">

        <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-xl font-bold ${iconClass}`}>

          {icon}

        </div>

        <div className="min-w-0 flex-1">

          <p className="text-sm font-semibold text-slate-800">{title}</p>

          <p className="mt-2 text-3xl font-bold text-slate-950">

            {value}

          </p>

          <p className="mt-3 text-xs text-slate-400">{description}</p>

        </div>

      </div>

    </div>

  );

}

function RiskMetric({

  title,

  value,

  cardClass,

  valueClass,

  titleClass,

}: {

  title: string;

  value: number;

  cardClass: string;

  valueClass: string;

  titleClass: string;

}) {

  return (

    <div className={`rounded-xl p-5 ${cardClass}`}>

      <p className={`text-sm font-medium ${titleClass}`}>{title}</p>

      <p className={`mt-3 text-3xl font-bold ${valueClass}`}>{value}</p>

    </div>

  );

}

function ProgressRow({

  label,

  percentage,

  barClass,

}: {

  label: string;

  percentage: number;

  barClass: string;

}) {

  const safePercentage = Math.max(0, Math.min(100, percentage));

  return (

    <div>

      <div className="mb-2 flex justify-between gap-3 text-sm">

        <span className="text-slate-700">{label}</span>

        <span className="font-semibold text-slate-800">{safePercentage}%</span>

      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">

        <div

          className={`h-full rounded-full ${barClass}`}

          style={{ width: `${safePercentage}%` }}

        />

      </div>

    </div>

  );

}

function DonutChart({

  items,

  total,

}: {

  items: { label: string; count: number; color: string }[];

  total: number;

}) {

  const colors: Record<string, string> = {

    "Low Risk": "#10b981",

    "Medium Risk": "#fbbf24",

    "High Risk": "#ef4444",

    "Critical Risk": "#7c3aed",

  };

  let cursor = 0;

  const segments = items.map((item) => {

    const start = cursor;

    const share = total ? (item.count / total) * 100 : 0;

    cursor += share;

    return `${colors[item.label] || "#94a3b8"} ${start}% ${cursor}%`;

  });

  const background = total

    ? `conic-gradient(${segments.join(", ")})`

    : "#e2e8f0";

  return (

    <div

      className="relative h-44 w-44 shrink-0 rounded-full"

      style={{ background }}

      aria-label={`Risk distribution across ${total} extracted records`}

    >

      <div className="absolute inset-8 flex flex-col items-center justify-center rounded-full bg-white">

        <p className="text-3xl font-bold text-slate-950">{total}</p>

        <p className="mt-1 text-xs text-slate-500">Risk records</p>

      </div>

    </div>

  );

}

function LegendRow({

  colorClass,

  label,

  percentage,

}: {

  colorClass: string;

  label: string;

  percentage: string;

}) {

  return (

    <div className="flex items-center gap-3">

      <span className={`h-3 w-3 shrink-0 rounded-full ${colorClass}`} />

      <span className="flex-1 text-sm text-slate-700">{label}</span>

      <span className="text-sm font-semibold text-slate-800">{percentage}</span>

    </div>

  );

}

function StatusBadge({ status }: { status: string }) {

  const classes =

    status === "Review Required"

      ? "bg-red-50 text-red-700"

      : status === "Under Review"

        ? "bg-amber-50 text-amber-700"

        : status === "Low Risk"

          ? "bg-emerald-50 text-emerald-700"

          : "bg-slate-100 text-slate-600";

  return (

    <span className={`rounded-md px-2.5 py-1 text-xs font-medium ${classes}`}>

      {status}

    </span>

  );

}

function RiskBadge({

  risk,

  score,

}: {

  risk: string;

  score?: number | null;

}) {

  return (

    <span className={`rounded-md px-2.5 py-1 text-xs font-medium ${riskClass(risk)}`}>

      {score == null ? risk : `${risk} · ${numberValue(score).toFixed(0)}%`}

    </span>

  );

}

function ActivityRow({

  title,

  description,

  time,

  dotClass,

}: {

  title: string;

  description: string;

  time: string;

  dotClass: string;

}) {

  return (

    <div className="relative flex gap-4">

      <div className={`relative z-10 mt-1.5 h-3 w-3 shrink-0 rounded-full ${dotClass}`} />

      <div className="flex min-w-0 flex-1 items-start justify-between gap-4">

        <div className="min-w-0">

          <p className="font-semibold text-slate-800">{title}</p>

          <p className="mt-1 break-words text-sm text-slate-500">{description}</p>

        </div>

        <span className="shrink-0 text-xs text-slate-400">{time}</span>

      </div>

    </div>

  );

}

function EmptyState({ text }: { text: string }) {

  return (

    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm text-slate-500">

      {text}

    </div>

  );

}
