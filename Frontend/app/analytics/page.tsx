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

  documents_analyzed: number;

  documents_with_findings: number;

  documents_flagged: number;

  documents_unassessed: number;

  transactions_analyzed: number;

  pending_review_count: number;

  average_risk_score: number;

  low_risk_count: number;

  medium_risk_count: number;

  high_risk_count: number;

  critical_risk_count: number;

  records: RiskRecord[];

  documents: RiskRecord[];

  risk_trend: { label: string; risk_score: number }[];

  latest_evidence: RiskRecord[];

};



const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

const API_ENDPOINT = "/analytics/risk-dashboard";

const REFRESH_INTERVAL_MS = 5000;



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



function numeric(value: unknown, fallback = 0): number {

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : fallback;

}



function clamp(value: number): number {

  return Math.max(0, Math.min(100, value));

}



function normalizeRecord(item: any): RiskRecord {

  return {

    ...item,

    document_name: item?.document_name || item?.filename || `Document ${item?.document_id ?? ""}`.trim(),

    filename: item?.filename || item?.document_name || "Unknown document",

    risk_score: item?.risk_score == null ? null : clamp(numeric(item.risk_score)),

    evidence_confidence:

      item?.evidence_confidence == null ? null : clamp(numeric(item.evidence_confidence)),

    evidence: Array.isArray(item?.evidence) ? item.evidence : [],

  };

}



function normalizeDashboard(raw: any): RiskDashboard {

  const records = (Array.isArray(raw?.records) ? raw.records : []).map(normalizeRecord);

  const documents = (Array.isArray(raw?.documents) ? raw.documents : []).map(normalizeRecord);

  const latestEvidence = (

    Array.isArray(raw?.latest_evidence) ? raw.latest_evidence : records.slice(0, 6)

  ).map(normalizeRecord);



  return {

    ...EMPTY_DASHBOARD,

    ...raw,

    documents_analyzed: numeric(raw?.documents_analyzed, documents.length),

    documents_with_findings: numeric(raw?.documents_with_findings),

    documents_flagged: numeric(raw?.documents_flagged),

    documents_unassessed: numeric(raw?.documents_unassessed),

    transactions_analyzed: numeric(raw?.transactions_analyzed, records.length),

    pending_review_count: numeric(raw?.pending_review_count),

    average_risk_score: clamp(numeric(raw?.average_risk_score)),

    low_risk_count: numeric(raw?.low_risk_count),

    medium_risk_count: numeric(raw?.medium_risk_count),

    high_risk_count: numeric(raw?.high_risk_count),

    critical_risk_count: numeric(raw?.critical_risk_count),

    records,

    documents,

    risk_trend: Array.isArray(raw?.risk_trend)

      ? raw.risk_trend.map((item: any) => ({

          label: String(item?.label ?? ""),

          risk_score: clamp(numeric(item?.risk_score)),

        }))

      : [],

    latest_evidence: latestEvidence,

  };

}



function formatDate(value?: string | null): string {

  if (!value) return "Not available";

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();

}



function formatAmount(value: unknown): string {

  if (value === null || value === undefined || value === "") return "—";

  const amount = Number(String(value).replace(/[$,\s]/g, ""));

  if (!Number.isFinite(amount)) return String(value);

  return new Intl.NumberFormat("en-US", {

    style: "currency",

    currency: "USD",

    maximumFractionDigits: 2,

  }).format(amount);

}



function riskBadge(level?: string | null): string {

  switch (String(level || "UNASSESSED").toUpperCase()) {

    case "CRITICAL": return "bg-red-100 text-red-800";

    case "HIGH": return "bg-orange-100 text-orange-800";

    case "MEDIUM": return "bg-amber-100 text-amber-800";

    case "LOW": return "bg-emerald-100 text-emerald-800";

    default: return "bg-slate-100 text-slate-600";

  }

}



function scoreTone(score?: number | null): string {

  if (score == null) return "bg-slate-300";

  if (score >= 85) return "bg-red-500";

  if (score >= 70) return "bg-orange-500";

  if (score >= 40) return "bg-amber-500";

  return "bg-emerald-500";

}



function StatCard({

  title,

  value,

  description,

  dot,

}: {

  title: string;

  value: string | number;

  description: string;

  dot: string;

}) {

  return (

    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

      <div className="flex items-center justify-between gap-3">

        <p className="text-sm font-medium text-slate-500">{title}</p>

        <span className={`h-3 w-3 rounded-full ${dot}`} />

      </div>

      <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">{value}</p>

      <p className="mt-2 text-xs text-slate-500">{description}</p>

    </div>

  );

}



function ScoreBar({

  score,

  label,

  kind,

}: {

  score?: number | null;

  label: string;

  kind: "risk" | "evidence";

}) {

  // No detected risk is intentionally shown as a blank dash, not a green 0% risk bar.

  if (score == null || !Number.isFinite(Number(score))){

    return <span className="text-sm text-slate-300">—</span>;

  }



  const safeScore = clamp(Number(score));

  const barColor = kind === "risk" ? "bg-red-600" : "bg-emerald-500";

  const textColor = kind === "risk" ? "text-red-700" : "text-emerald-700";



  return (

    <div className="min-w-28">

      <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">

        <div

          className={`h-full rounded-full transition-all duration-300 ${barColor}`}

          style={{ width: `${safeScore}%` }}

        />

      </div>

      <div className="mt-1 flex justify-between gap-2 text-xs">

        <span className={`font-semibold ${textColor}`}>{safeScore.toFixed(0)}%</span>

        <span className="text-slate-400">{label}</span>

      </div>

    </div>

  );

}



export default function AnalyticsPage() {

  const [dashboard, setDashboard] = useState<RiskDashboard>(EMPTY_DASHBOARD);

  const [role, setRole] = useState<"admin" | "manager" | "employee">("employee");

  const [loading, setLoading] = useState(true);

  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");

  const [search, setSearch] = useState("");

  const [riskFilter, setRiskFilter] = useState("ALL");

  const [activeTab, setActiveTab] = useState<"documents" | "transactions">("documents");

  const [lastUpdated, setLastUpdated] = useState("");



  useEffect(() => {
    const savedRole = window.localStorage.getItem("role")?.toLowerCase().trim();

    if (savedRole === "admin") {
      setRole("admin");
    } else if (["manager", "manager1", "manager2"].includes(savedRole || "")) {
      setRole("manager");
    } else if (savedRole === "employee" || savedRole === "user") {
      setRole("employee");
    } else {
      setError("Your account role is missing or unsupported. Please log in again.");
    }
  }, []);



  const fetchDashboard = useCallback(async (manual = false) => {

    if (manual) setRefreshing(true);

    try {

      const token = window.localStorage.getItem("token");

      if (!token) {

        throw new Error("Login token not found. Please log in again.");

      }



      const response = await fetch(`${API_BASE}${API_ENDPOINT}`, {

        method: "GET",

        cache: "no-store",

        headers: {

          Accept: "application/json",

          Authorization: `Bearer ${token}`,

        },

      });



      if (response.status === 401) {
        throw new Error("Your session has expired. Please log in again.");
      }

      if (response.status === 403) {
        throw new Error(
          role === "employee"
            ? "The backend analytics API has not enabled employee access yet. It must return analytics only for documents owned by your signed-in user account."
            : "You do not have permission to view these analytics."
        );
      }

      if (!response.ok) {

        throw new Error(`Analytics API returned ${response.status}`);

      }



      const raw = await response.json();

      const normalized = normalizeDashboard(raw);

      setDashboard(normalized);

      setLastUpdated(normalized.generated_at || new Date().toISOString());

      setError("");

    } catch (err) {

      console.error("Analytics dashboard fetch failed:", err);

      setError(err instanceof Error ? err.message : "Cannot load analytics. Check that the backend is running.");

      setDashboard(EMPTY_DASHBOARD);

    } finally {

      setLoading(false);

      setRefreshing(false);

    }

  }, [role]);



  useEffect(() => {

    void fetchDashboard();

    const interval = window.setInterval(() => void fetchDashboard(), REFRESH_INTERVAL_MS);

    return () => window.clearInterval(interval);

  }, [fetchDashboard]);



  const visibleDocuments = useMemo(() => {

    const query = search.trim().toLowerCase();

    return dashboard.documents.filter((item) => {

      const haystack = [

        item.document_name,

        item.filename,

        item.document_id,

        item.reason,

      ].filter(Boolean).join(" ").toLowerCase();

      const level = String(item.risk_level || "UNASSESSED").toUpperCase();

      return (!query || haystack.includes(query)) && (riskFilter === "ALL" || level === riskFilter);

    });

  }, [dashboard.documents, search, riskFilter]);



  const visibleRecords = useMemo(() => {

    const query = search.trim().toLowerCase();

    return dashboard.records.filter((item) => {

      const haystack = [

        item.transaction_id,

        item.document_name,

        item.filename,

        item.vendor,

        item.status,

        item.verification_status,

        item.reason,

      ].filter(Boolean).join(" ").toLowerCase();

      const level = String(item.risk_level || "UNASSESSED").toUpperCase();

      return (!query || haystack.includes(query)) && (riskFilter === "ALL" || level === riskFilter);

    });

  }, [dashboard.records, search, riskFilter]);



  return (

    <main className="min-h-screen space-y-6 bg-slate-50 p-4 text-slate-900 md:p-7">

      <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:flex-row md:items-center md:justify-between">

        <div>

          <div className="flex items-center gap-3">

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-600 text-xl font-bold text-white">upo</div>

            <div>

              <h1 className="text-2xl font-bold md:text-3xl">

                {role === "admin"
                  ? "Admin Analytics Dashboard"
                  : role === "manager"
                    ? "Manager Analytics Dashboard"
                    : "User Analytics Dashboard"}

              </h1>

              <p className="mt-1 text-sm text-slate-500">

                {role === "admin"
                  ? "Analytics for documents and investigations your administrator account is authorized to access."
                  : role === "manager"
                    ? "Analytics based on documents in investigations your manager account is authorized to access."
                    : "Analytics based only on documents you uploaded and investigations you own."}

              </p>

            </div>

          </div>

        </div>



      </header>



      {error && (

        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">

          {error}

          <p className="mt-1 text-xs">API: {API_BASE}{API_ENDPOINT}</p>

        </div>

      )}



      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

        <StatCard title="Documents analyzed" value={dashboard.documents_analyzed} description="Documents returned by the authorized analytics API" dot="bg-blue-500" />

        <StatCard title="Transactions analyzed" value={dashboard.transactions_analyzed} description="Records detected by the backend analysis" dot="bg-indigo-500" />

        <StatCard title="High / critical risk" value={dashboard.high_risk_count + dashboard.critical_risk_count} description="Records assessed as high or critical risk" dot="bg-red-500" />

        <StatCard title="Pending review" value={dashboard.pending_review_count} description="Records marked for further review" dot="bg-amber-500" />

      </section>



      <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">

          <div className="flex flex-wrap items-start justify-between gap-3">

            <div>

              <h2 className="text-lg font-bold">Risk overview</h2>

              <p className="mt-1 text-sm text-slate-500">Based on risk values returned by the backend; unassessed records are not treated as zero-risk findings.</p>

            </div>

            <div className="rounded-xl bg-slate-50 px-4 py-3">

              <p className="text-xs text-slate-500">Average assessed risk</p>

              <p className="mt-1 text-2xl font-bold">{dashboard.average_risk_score.toFixed(1)}%</p>

            </div>

          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">

            {[

              { label: "Low", value: dashboard.low_risk_count, color: "bg-emerald-500", text: "text-emerald-700" },

              { label: "Medium", value: dashboard.medium_risk_count, color: "bg-amber-500", text: "text-amber-700" },

              { label: "High", value: dashboard.high_risk_count, color: "bg-orange-500", text: "text-orange-700" },

              { label: "Critical", value: dashboard.critical_risk_count, color: "bg-red-500", text: "text-red-700" },

            ].map((item) => (

              <div key={item.label} className="rounded-xl border border-slate-200 p-4">

                <div className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${item.color}`} /><span className="text-sm text-slate-500">{item.label}</span></div>

                <p className={`mt-3 text-2xl font-bold ${item.text}`}>{item.value}</p>

              </div>

            ))}

          </div>

          <div className="mt-6">

            <div className="mb-2 flex justify-between text-sm"><span className="text-slate-600">Average assessed risk</span><span className="font-semibold">{dashboard.average_risk_score.toFixed(1)}%</span></div>

            <div className="h-3 overflow-hidden rounded-full bg-slate-100"><div className={`h-full ${scoreTone(dashboard.average_risk_score)}`} style={{ width: `${clamp(dashboard.average_risk_score)}%` }} /></div>

          </div>

        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

          <h2 className="text-lg font-bold">Analysis status</h2>

          <div className="mt-5 space-y-4">

            <div className="flex items-center justify-between gap-3"><span className="text-sm text-slate-500">Documents with findings</span><span className="font-bold">{dashboard.documents_with_findings}</span></div>

            <div className="h-px bg-slate-100" />

            <div className="flex items-center justify-between gap-3"><span className="text-sm text-slate-500">Documents flagged</span><span className="font-bold">{dashboard.documents_flagged}</span></div>

            <div className="h-px bg-slate-100" />

            <div className="flex items-center justify-between gap-3"><span className="text-sm text-slate-500">Documents unassessed</span><span className="font-bold">{dashboard.documents_unassessed}</span></div>

            <div className="h-px bg-slate-100" />

            <div className="flex items-center justify-between gap-3"><span className="text-sm text-slate-500">Last updated</span><span className="max-w-40 text-right text-xs font-medium">{formatDate(lastUpdated)}</span></div>



          </div>

        </div>

      </section>



      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">

          <div><h2 className="text-lg font-bold">Document and transaction analysis</h2><p className="mt-1 text-sm text-slate-500">Search and filter the live records returned for your signed-in account.</p></div>

          <div className="flex flex-col gap-3 sm:flex-row">

            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search document, vendor, transaction..." className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-blue-500 sm:w-80" />

            <select value={riskFilter} onChange={(event) => setRiskFilter(event.target.value)} aria-label="Filter by risk level" className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm">

              <option value="ALL">All risk levels</option><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option><option value="CRITICAL">Critical</option><option value="UNASSESSED">Unassessed</option>

            </select>

          </div>

        </div>



        <div className="mt-5 flex flex-wrap gap-2">

          <button type="button" onClick={() => setActiveTab("documents")} className={`rounded-xl px-4 py-2 text-sm font-semibold ${activeTab === "documents" ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>Documents ({visibleDocuments.length})</button>

          <button type="button" onClick={() => setActiveTab("transactions")} className={`rounded-xl px-4 py-2 text-sm font-semibold ${activeTab === "transactions" ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>Transactions ({visibleRecords.length})</button>

        </div>



        {activeTab === "documents" ? (

          <div className="mt-5 overflow-x-auto">

            <table className="w-full min-w-[780px] border-collapse text-left text-sm">

              <thead><tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><th className="px-4 py-3">Document</th><th className="px-4 py-3">Risk score</th><th className="px-4 py-3">Evidence confidence</th><th className="px-4 py-3">Transactions</th><th className="px-4 py-3">Risk level</th><th className="px-4 py-3">Updated</th></tr></thead>

              <tbody>

                {visibleDocuments.map((item, index) => (

                  <tr key={`${item.document_id ?? item.filename ?? "document"}-${index}`} className="border-b border-slate-100 hover:bg-slate-50">

                    <td className="px-4 py-4"><div className="font-semibold text-slate-800">{item.document_name || item.filename || "Unknown document"}</div><div className="mt-1 text-xs text-slate-400">Document ID: {item.document_id ?? "—"}</div></td>

                    <td className="px-4 py-4"><ScoreBar score={item.risk_score} label="risk" kind="risk" /></td>

                    <td className="px-4 py-4"><ScoreBar score={item.evidence_confidence} label="evidence" kind="evidence" /></td>

                    <td className="px-4 py-4 font-semibold">{item.transaction_count ?? 0}</td>

                    <td className="px-4 py-4"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${riskBadge(item.risk_level)}`}>{item.risk_level || "UNASSESSED"}</span></td>

                    <td className="px-4 py-4 text-xs text-slate-500">{formatDate(item.updated_at)}</td>

                  </tr>

                ))}

                {!visibleDocuments.length && <tr><td colSpan={6} className="px-4 py-12 text-center text-slate-500">{loading ? "Loading documents..." : "No documents match this search/filter."}</td></tr>}

              </tbody>

            </table>

          </div>

        ) : (

          <div className="mt-5 overflow-x-auto">

            <table className="w-full min-w-[850px] border-collapse text-left text-sm">

              <thead><tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><th className="px-4 py-3">Transaction ID</th><th className="px-4 py-3">Document</th><th className="px-4 py-3">Vendor</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Risk</th><th className="px-4 py-3">Evidence</th></tr></thead>

              <tbody>

                {visibleRecords.map((item, index) => (

                  <tr key={`${item.document_id ?? "doc"}-${item.transaction_id ?? index}-${index}`} className="border-b border-slate-100 hover:bg-slate-50">

                    <td className="px-4 py-4 font-semibold">{item.transaction_id || "—"}</td>

                    <td className="px-4 py-4"><div className="max-w-48 truncate font-medium">{item.document_name || item.filename || "Unknown document"}</div></td>

                    <td className="px-4 py-4">{item.vendor || "—"}</td><td className="px-4 py-4">{formatAmount(item.amount)}</td><td className="px-4 py-4">{item.status || item.verification_status || "—"}</td>

                    <td className="px-4 py-4"><ScoreBar score={item.risk_score} label="risk" kind="risk" /></td><td className="px-4 py-4"><ScoreBar score={item.evidence_confidence} label="evidence" kind="evidence" /></td>

                  </tr>

                ))}

                {!visibleRecords.length && <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-500">{loading ? "Loading transactions..." : "No transactions match this search/filter."}</td></tr>}

              </tbody>

            </table>

          </div>

        )}

        <div className="mt-4 flex flex-col gap-1 border-t border-slate-100 pt-4 text-xs text-slate-400 sm:flex-row sm:justify-between"><span>Showing {activeTab === "documents" ? visibleDocuments.length : visibleRecords.length} matching {activeTab}</span><span>Last refresh: {formatDate(lastUpdated)}</span></div>

      </section>



      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        <h2 className="text-lg font-bold">Latest evidence from analyzed documents</h2>

        <p className="mt-1 text-sm text-slate-500">Only evidence records returned by the backend are shown here.</p>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">

          {dashboard.latest_evidence.slice(0, 6).map((record, index) => (

            <div key={`${record.document_id ?? "doc"}-${record.transaction_id ?? index}-${index}`} className="rounded-xl border border-slate-200 bg-slate-50 p-4">

              <div className="flex flex-wrap items-start justify-between gap-2"><div className="font-semibold text-slate-800">{record.transaction_id || record.document_name || "Evidence record"}</div><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${riskBadge(record.risk_level)}`}>{record.risk_level || "UNASSESSED"}</span></div>

              <p className="mt-2 text-sm text-slate-600">{record.reason || "The backend did not provide an explanation for this record."}</p>

              <p className="mt-2 break-words text-xs text-slate-400">Source: {record.document_name || record.filename || "Unknown document"}</p>

              {record.evidence?.length ? <div className="mt-3 space-y-2">{record.evidence.slice(0, 3).map((evidence, evidenceIndex) => <div key={`${evidence.field ?? "field"}-${evidenceIndex}`} className="rounded-lg border border-slate-200 bg-white p-3"><p className="text-xs font-semibold text-slate-700">{evidence.field || "Evidence"}</p><p className="mt-1 break-words text-sm text-slate-600">{evidence.value ?? evidence.description ?? evidence.excerpt ?? "—"}</p></div>)}</div> : null}

            </div>

          ))}

          {!dashboard.latest_evidence.length && <div className="rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-500 md:col-span-2">{loading ? "Loading evidence..." : "No analyzed evidence was returned for this account yet."}</div>}

        </div>

      </section>

    </main>

  );

}
