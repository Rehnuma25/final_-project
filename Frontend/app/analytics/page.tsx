
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type EvidenceItem = {
  field?: string;
  value?: string | number | null;
  description?: string;
  filename?: string;
  document_id?: number | string;
  excerpt?: string;
};

type RiskRecord = {
  transaction_id?: string | null;
  document_id?: number | string;
  document_name?: string;
  filename?: string;
  vendor?: string | null;
  amount?: number | string | null;
  status?: string | null;
  risk_score?: number | null;
  risk_level?: string | null;
  verification_status?: string | null;
  evidence_confidence?: number | null;
  evidence?: EvidenceItem[];
  reason?: string | null;
  updated_at?: string | null;
  transaction_count?: number;
};

type RiskDashboard = {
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
  records: RiskRecord[];
  documents: RiskRecord[];
  risk_trend: { label: string; risk_score: number }[];
  latest_evidence: RiskRecord[];
};

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

const API_ENDPOINT = "/analytics/risk-dashboard";
const REFRESH_INTERVAL = 5000;

const EMPTY_DASHBOARD: RiskDashboard = {
  documents_analyzed: 0,
  documents_with_findings: 0,
  documents_flagged: 0,
  documents_unassessed: 0,
  transactions_analyzed: 0,
  pending_review_count: 0,
  average_risk_score: 0,
  low_risk_count: 0,
  medium_risk_count: 0,
  high_risk_count: 0,
  critical_risk_count: 0,
  records: [],
  documents: [],
  risk_trend: [],
  latest_evidence: [],
};

function numberValue(value: unknown, fallback = 0): number {
  const result = Number(value);
  return Number.isFinite(result) ? result : fallback;
}

function clamp(value: number): number {
  return Math.min(100, Math.max(0, value));
}

function normalizeRecord(item: any): RiskRecord {
  return {
    ...item,
    document_name:
      item?.document_name ||
      item?.filename ||
      `Document ${item?.document_id ?? ""}`.trim(),
    filename: item?.filename || item?.document_name || "Unknown document",
    risk_score:
      item?.risk_score == null ? null : clamp(numberValue(item.risk_score)),
    evidence_confidence:
      item?.evidence_confidence == null
        ? null
        : clamp(numberValue(item.evidence_confidence)),
    evidence: Array.isArray(item?.evidence) ? item.evidence : [],
  };
}

function normalizeDashboard(raw: any): RiskDashboard {
  const records = Array.isArray(raw?.records)
    ? raw.records.map(normalizeRecord)
    : [];

  const documents = Array.isArray(raw?.documents)
    ? raw.documents.map(normalizeRecord)
    : [];

  const riskTrend = Array.isArray(raw?.risk_trend)
    ? raw.risk_trend.map((item: any) => ({
        label: String(item?.label ?? ""),
        risk_score: clamp(numberValue(item?.risk_score)),
      }))
    : [];

  return {
    ...EMPTY_DASHBOARD,
    ...raw,
    documents_analyzed: numberValue(
      raw?.documents_analyzed,
      documents.length,
    ),
    documents_with_findings: numberValue(raw?.documents_with_findings),
    documents_flagged: numberValue(raw?.documents_flagged),
    documents_unassessed: numberValue(raw?.documents_unassessed),
    transactions_analyzed: numberValue(
      raw?.transactions_analyzed,
      records.length,
    ),
    pending_review_count: numberValue(raw?.pending_review_count),
    average_risk_score: clamp(numberValue(raw?.average_risk_score)),
    low_risk_count: numberValue(raw?.low_risk_count),
    medium_risk_count: numberValue(raw?.medium_risk_count),
    high_risk_count: numberValue(raw?.high_risk_count),
    critical_risk_count: numberValue(raw?.critical_risk_count),
    records,
    documents,
    risk_trend: riskTrend,
    latest_evidence: Array.isArray(raw?.latest_evidence)
      ? raw.latest_evidence.map(normalizeRecord)
      : records.slice(0, 5),
  };
}

function formatDate(value?: string | null): string {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString();
}

function formatAmount(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  const amount = Number(String(value).replace(/[$,\s]/g, ""));

  if (!Number.isFinite(amount)) return String(value);

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(amount);
}

function riskTone(score: number | null | undefined): string {
  if (score == null) return "bg-slate-400";
  if (score >= 85) return "bg-red-500";
  if (score >= 70) return "bg-orange-500";
  if (score >= 40) return "bg-amber-500";
  return "bg-emerald-500";
}

function riskBadge(level?: string | null): string {
  const value = String(level || "UNASSESSED").toUpperCase();

  if (value === "CRITICAL") {
    return "bg-red-100 text-red-800";
  }

  if (value === "HIGH") {
    return "bg-orange-100 text-orange-800";
  }

  if (value === "MEDIUM") {
    return "bg-amber-100 text-amber-800";
  }

  if (value === "LOW") {
    return "bg-emerald-100 text-emerald-800";
  }

  if (value === "UNASSESSED") {
    return "bg-slate-100 text-slate-600";
  }

  return "bg-blue-100 text-blue-800";
}

function StatCard({
  title,
  value,
  description,
  color,
}: {
  title: string;
  value: string | number;
  description: string;
  color: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{title}</p>
        <span className={`h-3 w-3 rounded-full ${color}`} />
      </div>

      <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
        {value}
      </p>

      <p className="mt-2 text-xs text-slate-500">{description}</p>
    </div>
  );
}

function ProgressBar({
  value,
  color,
  label,
}: {
  value: number | null | undefined;
  color: string;
  label: string;
}) {
  if (value == null) {
    return (
      <div className="min-w-28">
        <div className="h-2.5 overflow-hidden rounded-full bg-slate-200" />
        <p className="mt-1 text-xs text-slate-500">Not assessed</p>
      </div>
    );
  }

  const percentage = clamp(value);

  return (
    <div className="min-w-28">
      <div
        className="flex h-2.5 w-full overflow-hidden rounded-full bg-red-200"
        title={`${percentage}% ${label}; remaining portion is not established`}
      >
        <div
          className={`${color} h-full transition-all duration-500`}
          style={{ width: `${percentage}%` }}
        />
      </div>

      <div className="mt-1 flex justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-700">
          {percentage.toFixed(0)}%
        </span>
        <span className="text-slate-400">{label}</span>
      </div>
    </div>
  );
}

export default function AnalyticsPage() {
  const [dashboard, setDashboard] =
    useState<RiskDashboard>(EMPTY_DASHBOARD);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState("");
  const [search, setSearch] = useState("");
  const [riskFilter, setRiskFilter] = useState("ALL");
  const [activeTab, setActiveTab] = useState<"documents" | "transactions">(
    "documents",
  );

  const fetchDashboard = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);

    try {
      const response = await fetch(`${API_BASE}${API_ENDPOINT}`, {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
      });

      if (!response.ok) {
        throw new Error(`Analytics API returned ${response.status}`);
      }

      const data = await response.json();
      const normalized = normalizeDashboard(data);

      setDashboard(normalized);
      setLastUpdated(normalized.generated_at || new Date().toISOString());
      setError("");
    } catch (err) {
      console.error("Analytics dashboard fetch failed:", err);
      setError(
        "Cannot load live analytics. Check that the backend is running.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchDashboard();

    const interval = window.setInterval(() => {
      void fetchDashboard();
    }, REFRESH_INTERVAL);

    return () => window.clearInterval(interval);
  }, [fetchDashboard]);

  const visibleDocuments = useMemo(() => {
    const query = search.trim().toLowerCase();

    return dashboard.documents.filter((item) => {
      const matchesSearch =
        !query ||
        [
          item.document_name,
          item.filename,
          item.document_id,
          item.reason,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(query);

      const level = String(item.risk_level || "UNASSESSED").toUpperCase();

      const matchesRisk =
        riskFilter === "ALL" || level === riskFilter;

      return matchesSearch && matchesRisk;
    });
  }, [dashboard.documents, search, riskFilter]);

  const visibleRecords = useMemo(() => {
    const query = search.trim().toLowerCase();

    return dashboard.records.filter((item) => {
      const matchesSearch =
        !query ||
        [
          item.transaction_id,
          item.document_name,
          item.filename,
          item.vendor,
          item.status,
          item.verification_status,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(query);

      const level = String(item.risk_level || "UNASSESSED").toUpperCase();

      const matchesRisk =
        riskFilter === "ALL" || level === riskFilter;

      return matchesSearch && matchesRisk;
    });
  }, [dashboard.records, search, riskFilter]);

  return (
    <main className="min-h-screen space-y-6 bg-slate-50 p-4 text-slate-900 md:p-7">
      {/* Header */}
      <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-600 text-xl font-bold text-white">
              IA
            </div>

            <div>
              <h1 className="text-2xl font-bold md:text-3xl">
                Risk Analysis Dashboard
              </h1>

              <p className="mt-1 text-sm text-slate-500">
                Live analysis of uploaded financial documents
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                error ? "bg-red-500" : "bg-emerald-500"
              }`}
            />
            {error ? "Connection issue" : loading ? "Connecting..." : "Live"}
          </div>

          <button
            type="button"
            onClick={() => void fetchDashboard(true)}
            disabled={refreshing}
            className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {refreshing ? "Refreshing..." : "Refresh now"}
          </button>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
          <p className="mt-1 text-xs">
            API: {API_BASE}{API_ENDPOINT}
          </p>
        </div>
      )}

      {/* Live summary */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Documents uploaded"
          value={dashboard.documents_analyzed ?? 0}
          description="All documents currently stored in the database"
          color="bg-blue-500"
        />

        <StatCard
          title="Transactions extracted"
          value={dashboard.transactions_analyzed ?? 0}
          description="Transaction records detected in document text"
          color="bg-indigo-500"
        />

        <StatCard
          title="Documents flagged"
          value={dashboard.documents_flagged ?? 0}
          description="Documents with a high or critical risk level"
          color="bg-red-500"
        />

        <StatCard
          title="Pending review"
          value={dashboard.pending_review_count ?? 0}
          description="Transactions requiring review or more evidence"
          color="bg-amber-500"
        />
      </section>

      {/* Risk overview */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">Risk overview</h2>
              <p className="mt-1 text-sm text-slate-500">
                Calculated from extracted transaction records
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 px-4 py-3">
              <p className="text-xs text-slate-500">Average risk score</p>
              <p className="mt-1 text-2xl font-bold">
                {numberValue(dashboard.average_risk_score).toFixed(1)}%
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              {
                label: "Low",
                value: dashboard.low_risk_count ?? 0,
                color: "bg-emerald-500",
                text: "text-emerald-700",
              },
              {
                label: "Medium",
                value: dashboard.medium_risk_count ?? 0,
                color: "bg-amber-500",
                text: "text-amber-700",
              },
              {
                label: "High",
                value: dashboard.high_risk_count ?? 0,
                color: "bg-orange-500",
                text: "text-orange-700",
              },
              {
                label: "Critical",
                value: dashboard.critical_risk_count ?? 0,
                color: "bg-red-500",
                text: "text-red-700",
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-slate-200 p-4"
              >
                <div className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${item.color}`} />
                  <span className="text-sm text-slate-500">{item.label}</span>
                </div>

                <p className={`mt-3 text-2xl font-bold ${item.text}`}>
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-xl bg-slate-50 p-4">
            <div className="mb-3 flex justify-between text-sm">
              <span className="font-medium text-slate-700">
                Average risk score
              </span>
              <span className="font-semibold">
                {numberValue(dashboard.average_risk_score).toFixed(1)}%
              </span>
            </div>

            <div className="h-3 overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full transition-all duration-500 ${riskTone(
                  dashboard.average_risk_score,
                )}`}
                style={{
                  width: `${clamp(
                    numberValue(dashboard.average_risk_score),
                  )}%`,
                }}
              />
            </div>

            <p className="mt-2 text-xs text-slate-500">
              Higher risk scores indicate records that need closer review.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold">Analysis status</h2>

          <div className="mt-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-slate-500">
                Documents with findings
              </span>
              <span className="font-bold">
                {dashboard.documents_with_findings ?? 0}
              </span>
            </div>

            <div className="h-px bg-slate-100" />

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-slate-500">
                Documents unassessed
              </span>
              <span className="font-bold">
                {dashboard.documents_unassessed ?? 0}
              </span>
            </div>

            <div className="h-px bg-slate-100" />

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-slate-500">Last updated</span>
              <span className="max-w-40 text-right text-xs font-medium">
                {formatDate(lastUpdated)}
              </span>
            </div>

            <div className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-blue-800">
              Dashboard data refreshes automatically every 5 seconds.
            </div>
          </div>
        </div>
      </section>

      {/* Search and filters */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-bold">Document analysis</h2>
            <p className="mt-1 text-sm text-slate-500">
              Search, filter, and review every document returned by the API.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search filename, vendor, transaction..."
              className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 sm:w-80"
            />

            <select
              value={riskFilter}
              onChange={(event) => setRiskFilter(event.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-blue-500"
              aria-label="Filter by risk level"
            >
              <option value="ALL">All risk levels</option>
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="CRITICAL">Critical</option>
              <option value="UNASSESSED">Unassessed</option>
            </select>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("documents")}
            className={`rounded-xl px-4 py-2 text-sm font-semibold ${
              activeTab === "documents"
                ? "bg-blue-600 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            Documents ({visibleDocuments.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("transactions")}
            className={`rounded-xl px-4 py-2 text-sm font-semibold ${
              activeTab === "transactions"
                ? "bg-blue-600 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            Transactions ({visibleRecords.length})
          </button>
        </div>

        {/* Documents table */}
        {activeTab === "documents" && (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[850px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3 font-semibold">Document</th>
                  <th className="px-4 py-3 font-semibold">Risk</th>
                  <th className="px-4 py-3 font-semibold">Evidence completeness</th>
                  <th className="px-4 py-3 font-semibold">Transactions</th>
                  <th className="px-4 py-3 font-semibold">Risk level</th>
                  <th className="px-4 py-3 font-semibold">Updated</th>
                </tr>
              </thead>

              <tbody>
                {visibleDocuments.map((item, index) => (
                  <tr
                    key={`${item.document_id ?? item.filename ?? "document"}-${index}`}
                    className="border-b border-slate-100 transition hover:bg-slate-50"
                  >
                    <td className="px-4 py-4">
                      <div className="font-semibold text-slate-800">
                        {item.document_name || item.filename || "Unknown document"}
                      </div>
                      <div className="mt-1 text-xs text-slate-400">
                        Document ID: {item.document_id ?? "—"}
                      </div>
                    </td>

                    <td className="px-4 py-4">
                      <ProgressBar
                        value={item.risk_score}
                        color={riskTone(item.risk_score)}
                        label="risk"
                      />
                    </td>

                    <td className="px-4 py-4">
                      <ProgressBar
                        value={item.evidence_confidence}
                        color="bg-emerald-500"
                        label="found"
                      />
                    </td>

                    <td className="px-4 py-4 font-semibold">
                      {item.transaction_count ?? 0}
                    </td>

                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${riskBadge(
                          item.risk_level,
                        )}`}
                      >
                        {item.risk_level || "UNASSESSED"}
                      </span>
                    </td>

                    <td className="px-4 py-4 text-xs text-slate-500">
                      {formatDate(item.updated_at)}
                    </td>
                  </tr>
                ))}

                {visibleDocuments.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-12 text-center text-slate-500"
                    >
                      {loading
                        ? "Loading documents..."
                        : "No documents match your search or filter."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Transactions table */}
        {activeTab === "transactions" && (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3 font-semibold">Transaction ID</th>
                  <th className="px-4 py-3 font-semibold">Document</th>
                  <th className="px-4 py-3 font-semibold">Vendor</th>
                  <th className="px-4 py-3 font-semibold">Amount</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Risk</th>
                  <th className="px-4 py-3 font-semibold">Evidence</th>
                </tr>
              </thead>

              <tbody>
                {visibleRecords.map((item, index) => (
                  <tr
                    key={`${item.document_id ?? "doc"}-${item.transaction_id ?? index}-${index}`}
                    className="border-b border-slate-100 hover:bg-slate-50"
                  >
                    <td className="px-4 py-4 font-semibold text-slate-800">
                      {item.transaction_id || "—"}
                    </td>

                    <td className="px-4 py-4">
                      <div className="max-w-48 truncate font-medium">
                        {item.document_name || item.filename || "Unknown document"}
                      </div>
                    </td>

                    <td className="px-4 py-4">{item.vendor || "—"}</td>

                    <td className="px-4 py-4">
                      {formatAmount(item.amount)}
                    </td>

                    <td className="px-4 py-4">
                      {item.status || "—"}
                    </td>

                    <td className="px-4 py-4">
                      <ProgressBar
                        value={item.risk_score}
                        color={riskTone(item.risk_score)}
                        label="risk"
                      />
                    </td>

                    <td className="px-4 py-4">
                      <ProgressBar
                        value={item.evidence_confidence}
                        color="bg-emerald-500"
                        label="found"
                      />
                    </td>
                  </tr>
                ))}

                {visibleRecords.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-12 text-center text-slate-500"
                    >
                      {loading
                        ? "Loading transactions..."
                        : "No transactions match your search or filter."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-1 border-t border-slate-100 pt-4 text-xs text-slate-400 sm:flex-row sm:justify-between">
          <span>
            Showing{" "}
            {activeTab === "documents"
              ? visibleDocuments.length
              : visibleRecords.length}{" "}
            matching {activeTab}
          </span>
          <span>Last refresh: {formatDate(lastUpdated)}</span>
        </div>
      </section>

      {/* Recent evidence */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold">Latest evidence</h2>
        <p className="mt-1 text-sm text-slate-500">
          Evidence records returned by the backend.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {(dashboard.latest_evidence || []).slice(0, 6).map((record, index) => (
            <div
              key={`${record.document_id ?? "doc"}-${record.transaction_id ?? index}-${index}`}
              className="rounded-xl border border-slate-200 bg-slate-50 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="font-semibold text-slate-800">
                  {record.transaction_id || record.document_name || "Evidence record"}
                </div>

                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold ${riskBadge(
                    record.risk_level,
                  )}`}
                >
                  {record.risk_level || "UNASSESSED"}
                </span>
              </div>

              <p className="mt-2 text-sm text-slate-600">
                {record.reason || "No additional explanation supplied."}
              </p>

              <p className="mt-2 break-words text-xs text-slate-400">
                Source: {record.document_name || record.filename || "Unknown document"}
              </p>

              {record.evidence && record.evidence.length > 0 && (
                <div className="mt-3 space-y-2">
                  {record.evidence.slice(0, 3).map((evidence, evidenceIndex) => (
                    <div
                      key={`${evidence.field ?? "field"}-${evidenceIndex}`}
                      className="rounded-lg border border-slate-200 bg-white p-3"
                    >
                      <p className="text-xs font-semibold text-slate-700">
                        {evidence.field || "Evidence"}
                      </p>
                      <p className="mt-1 break-words text-sm text-slate-600">
                        {evidence.value ?? evidence.description ?? "—"}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}

          {(!dashboard.latest_evidence ||
            dashboard.latest_evidence.length === 0) && (
            <div className="rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-500 md:col-span-2">
              Evidence will appear when the backend extracts transaction records.
            </div>
          )}
        </div>
      </section>

      <footer className="pb-3 text-center text-xs text-slate-400">
        InvestiAI · Live data from the backend analytics API
      </footer>
    </main>
  );
}
