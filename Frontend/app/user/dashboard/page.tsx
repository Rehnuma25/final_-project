"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell, FileText, CheckCircle2, AlertTriangle, Coins,
  MessageCircle, Search, Upload, ArrowRight, BarChart3,
} from "lucide-react";
import DailyPerformanceCard from "@/src/components/dailyPerformanceCard";


type DocumentItem = {
  id: number;
  document_id?: number;
  name?: string;
  filename?: string;
  status?: string;
  risk_score?: number | string | null;
  risk_level?: string | null;
  created_at?: string | null;
  uploaded_at?: string | null;
};

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

function readDocuments(payload: any): DocumentItem[] {
  const rows = Array.isArray(payload)
    ? payload
    : payload?.documents ?? payload?.items ?? payload?.data?.documents ?? payload?.data ?? [];
  if (!Array.isArray(rows)) return [];
  return rows.map((item: any) => ({
    ...item,
    id: Number(item.id ?? item.document_id),
  }));
}

function isProcessed(doc: DocumentItem) {
  return ["processed", "completed", "analyzed", "success"].includes(
    String(doc.status ?? "").toLowerCase()
  );
}

function riskValue(doc: DocumentItem) {
  const value = Number(doc.risk_score ?? 0);
  return Number.isFinite(value) ? value : 0;
}

function hasRisk(doc: DocumentItem) {
  const level = String(doc.risk_level ?? "").toLowerCase();
  return ["high", "medium", "critical", "risk", "detected"].some((x) =>
    level.includes(x)
  ) || riskValue(doc) > 0;
}

function dateLabel(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" });
}

function riskLabel(doc: DocumentItem) {
  if (!hasRisk(doc)) return "0%";
  const value = riskValue(doc);
  return `${Math.round(value <= 1 ? value * 100 : value)}%`;
}

export default function UserDashboardPage() {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDocuments = useCallback(async () => {
    setError("");
    try {
      const token = localStorage.getItem("token") || localStorage.getItem("access_token");
      if (!token) throw new Error("Login session not found. Please log in again.");

      const response = await fetch(`${API_BASE}/documents/?_=${Date.now()}`, {
        headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload?.detail || `Could not load documents (${response.status}).`);
      }
      setDocuments(readDocuments(payload));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load dashboard data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDocuments();
    const refresh = () => {
      if (document.visibilityState === "visible") void loadDocuments();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [loadDocuments]);

  const processedCount = useMemo(() => documents.filter(isProcessed).length, [documents]);
  const riskCount = useMemo(() => documents.filter(hasRisk).length, [documents]);
  const pendingCount = Math.max(0, documents.length - processedCount);
  const processedPercent = documents.length
    ? Math.round((processedCount / documents.length) * 100)
    : 0;

  const monthlyData = useMemo(() => {
    const now = new Date();
    const months = Array.from({ length: 5 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - 4 + index, 1);
      return {
        key: `${date.getFullYear()}-${date.getMonth()}`,
        label: date.toLocaleDateString("en-US", { month: "short" }),
        processed: 0,
        risk: 0,
      };
    });
    documents.forEach((doc) => {
      const rawDate = doc.uploaded_at ?? doc.created_at;
      if (!rawDate) return;
      const date = new Date(rawDate);
      if (Number.isNaN(date.getTime())) return;
      const month = months.find((item) => item.key === `${date.getFullYear()}-${date.getMonth()}`);
      if (!month) return;
      if (isProcessed(doc)) month.processed += 1;
      if (hasRisk(doc)) month.risk += 1;
    });
    return months;
  }, [documents]);

  const maxBar = Math.max(1, ...monthlyData.map((item) => Math.max(item.processed, item.risk)));
  const recentDocuments = useMemo(
    () => [...documents]
      .sort((a, b) => new Date(b.uploaded_at ?? b.created_at ?? 0).getTime() -
                      new Date(a.uploaded_at ?? a.created_at ?? 0).getTime())
      .slice(0, 4),
    [documents]
  );

  return (
    <main className="min-h-screen bg-gradient-to-br from-[#f4f5ff] via-[#edf5ff] to-[#eaf4ff] p-4 text-slate-900 sm:p-6 lg:p-7">
      <div className="mx-auto max-w-[1600px] space-y-5">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">User Dashboard</h1>
            <p className="mt-1 text-sm text-slate-600 sm:text-base">
              Welcome back,Monitor documents, investigations, and insights.
            </p>
          </div>
           <div className="flex justify-end"><DailyPerformanceCard /> </div>
        </header>

        {error && (
          <div className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 sm:flex-row sm:items-center sm:justify-between">
            <span>{error}</span>
            <button type="button" onClick={() => void loadDocuments()} className="font-semibold underline">Retry</button>
          </div>
        )}

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard title="My Documents" value={loading ? "…" : String(documents.length)} subtitle="Documents uploaded to your account" icon={<FileText size={27} />} tone="purple" />
          <MetricCard title="Processed" value={loading ? "…" : String(processedCount)} subtitle={loading ? "Loading..." : `${processedPercent}% completed`} icon={<CheckCircle2 size={28} />} tone="green" />
          <MetricCard title="Risk Detected" value={loading ? "…" : String(riskCount)} subtitle="Documents with risk indicators" icon={<AlertTriangle size={27} />} tone="orange" />
          <div className="rounded-2xl border border-white/80 bg-white/90 p-5 shadow-[0_8px_25px_rgba(99,102,241,0.08)] transition hover:-translate-y-1 hover:shadow-lg">
            <div className="flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-500"><Coins size={27} /></div>
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">Rewards</span>
            </div>
            <p className="mt-4 text-sm font-semibold text-slate-600">Intelligence Credits</p>
            <p className="mt-1 text-3xl font-extrabold text-slate-900">—</p>
            <Link href="/rewards" className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-blue-600">View Rewards <ArrowRight size={16} /></Link>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-5 xl:grid-cols-[1.35fr_1fr]">
          <div className="rounded-2xl border border-white/80 bg-white/90 p-5 shadow-[0_8px_25px_rgba(99,102,241,0.08)]">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-extrabold">Investigation Overview</h2>
              <BarChart3 className="text-blue-500" size={21} />
            </div>
            <div className="flex h-52 gap-3">
              <div className="flex flex-col justify-between pb-7 text-xs text-slate-400">
                {[maxBar, Math.ceil(maxBar * .75), Math.ceil(maxBar * .5), Math.ceil(maxBar * .25), 0].map((n, i) => <span key={i}>{n}</span>)}
              </div>
              <div className="relative flex flex-1 items-end justify-around border-b border-l border-slate-200 px-3">
                <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
                  {[0, 1, 2, 3].map((n) => <div key={n} className="border-t border-dashed border-slate-100" />)}
                </div>
                {monthlyData.map((month) => (
                  <div key={month.key} className="relative z-10 flex h-full flex-1 items-end justify-center gap-1">
                    <div title={`Processed: ${month.processed}`} className="w-3 rounded-t-md bg-gradient-to-t from-blue-500 to-sky-400 sm:w-5" style={{ height: `${Math.max(2, month.processed / maxBar * 82)}%` }} />
                    <div title={`Risk detected: ${month.risk}`} className="w-3 rounded-t-md bg-gradient-to-t from-violet-500 to-purple-400 sm:w-5" style={{ height: `${Math.max(2, month.risk / maxBar * 82)}%` }} />
                    <span className="absolute -bottom-6 text-xs text-slate-500">{month.label}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-9 flex flex-wrap gap-5 text-xs text-slate-600">
              <span className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-sky-400" />Processed Documents</span>
              <span className="flex items-center gap-2"><span className="h-3 w-3 rounded bg-purple-400" />Risk Detected</span>
            </div>
          </div>

          <div className="rounded-2xl border border-white/80 bg-white/90 p-5 shadow-[0_8px_25px_rgba(99,102,241,0.08)]">
            <h2 className="mb-5 text-lg font-extrabold">Documents by Status</h2>
            <div className="flex flex-col items-center justify-center gap-6 sm:flex-row">
              <div className="relative flex h-40 w-40 shrink-0 items-center justify-center rounded-full" style={{
                background: `conic-gradient(#22c98b 0% ${documents.length ? processedPercent : 0}%, #f59e0b ${documents.length ? processedPercent : 0}% ${documents.length ? processedPercent + Math.round(pendingCount / documents.length * 100) : 0}%, #fb5757 ${documents.length ? processedPercent + Math.round(pendingCount / documents.length * 100) : 0}% 100%)`
              }}>
                <div className="flex h-28 w-28 flex-col items-center justify-center rounded-full bg-white">
                  <span className="text-3xl font-extrabold">{loading ? "…" : documents.length}</span>
                  <span className="text-xs text-slate-500">Documents</span>
                </div>
              </div>
              <div className="w-full space-y-4 text-sm">
                <StatusLine color="bg-emerald-400" label={`Processed (${processedCount})`} value={`${processedPercent}%`} />
                <StatusLine color="bg-amber-400" label={`In Progress (${pendingCount})`} value={`${documents.length ? Math.round(pendingCount / documents.length * 100) : 0}%`} />
                <StatusLine color="bg-red-400" label={`Risk Detected (${riskCount})`} value={`${documents.length ? Math.round(riskCount / documents.length * 100) : 0}%`} />
              </div>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-5 xl:grid-cols-[1.35fr_1fr]">
          <div className="overflow-hidden rounded-2xl border border-white/80 bg-white/90 p-5 shadow-[0_8px_25px_rgba(99,102,241,0.08)]">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-extrabold">Recent Documents</h2>
              <Link href="/user/documents" className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600">View All <ArrowRight size={16} /></Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="bg-slate-100 text-xs text-slate-600"><tr>
                  <th className="rounded-l-lg px-3 py-3">Document Name</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Risk Score</th><th className="rounded-r-lg px-3 py-3">Uploaded</th>
                </tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {recentDocuments.map((doc) => (
                    <tr key={doc.id} className="hover:bg-blue-50/50">
                      <td className="max-w-[230px] truncate px-3 py-3 font-medium text-slate-700"><FileText size={17} className="mr-2 inline text-red-500" />{doc.name || doc.filename || `Document ${doc.id}`}</td>
                      <td className="px-3 py-3"><span className={`rounded-full px-3 py-1 text-xs font-semibold ${isProcessed(doc) ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{doc.status || "Uploaded"}</span></td>
                      <td className={`px-3 py-3 font-semibold ${hasRisk(doc) ? "text-red-600" : "text-emerald-600"}`}>{riskLabel(doc)}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-slate-500">{dateLabel(doc.uploaded_at ?? doc.created_at)}</td>
                    </tr>
                  ))}
                  {!loading && recentDocuments.length === 0 && <tr><td colSpan={4} className="px-3 py-8 text-center text-slate-500">No documents uploaded yet.</td></tr>}
                  {loading && <tr><td colSpan={4} className="px-3 py-8 text-center text-slate-500">Loading your documents...</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-white/80 bg-white/90 p-5 shadow-[0_8px_25px_rgba(99,102,241,0.08)]">
            <h2 className="mb-5 text-lg font-extrabold">Quick Actions</h2>
            <div className="grid grid-cols-3 gap-3">
              <QuickAction href="/user/documents" label="Upload Document" icon={<Upload size={29} />} tone="blue" />
              <QuickAction href="/user/chat" label="Ask with AI Chat" icon={<MessageCircle size={29} />} tone="purple" />
              <QuickAction href="/user/investigations" label="Start Investigation" icon={<Search size={29} />} tone="green" />
            </div>
          </div>
        </section>

        <div className="flex justify-end">
          <button type="button" onClick={() => void loadDocuments()} className="text-xs font-semibold text-slate-500 hover:text-blue-600">Refresh dashboard data</button>
        </div>
      </div>
    </main>
  );
}

function MetricCard({ title, value, subtitle, icon, tone }: {
  title: string; value: string; subtitle: string; icon: React.ReactNode;
  tone: "purple" | "green" | "orange";
}) {
  const tones = {
    purple: "bg-purple-100 text-purple-500",
    green: "bg-emerald-100 text-emerald-500",
    orange: "bg-orange-100 text-orange-500",
  };
  return (
    <div className="rounded-2xl border border-white/80 bg-white/90 p-5 shadow-[0_8px_25px_rgba(99,102,241,0.08)] transition duration-300 hover:-translate-y-1 hover:shadow-lg">
      <div className="flex items-center gap-4">
        <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full ${tones[tone]}`}>{icon}</div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-600">{title}</p>
          <p className="mt-1 text-3xl font-extrabold text-slate-900">{value}</p>
          <p className="mt-1 text-xs font-medium text-slate-500">{subtitle}</p>
        </div>
      </div>
    </div>
  );
}

function StatusLine({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="flex min-w-0 items-center gap-2 text-slate-600"><span className={`h-3 w-3 shrink-0 rounded ${color}`} /><span className="truncate">{label}</span></span>
      <span className="font-semibold text-slate-700">{value}</span>
    </div>
  );
}

function QuickAction({ href, label, icon, tone }: {
  href: string; label: string; icon: React.ReactNode; tone: "blue" | "purple" | "green";
}) {
  const tones = {
    blue: "bg-blue-50 text-blue-500 hover:bg-blue-100",
    purple: "bg-purple-50 text-purple-500 hover:bg-purple-100",
    green: "bg-emerald-50 text-emerald-500 hover:bg-emerald-100",
  };
  return (
    <Link href={href} className={`flex min-h-[135px] flex-col items-start justify-between rounded-2xl p-4 transition duration-300 hover:-translate-y-1 ${tones[tone]}`}>
      {icon}<span className="text-sm font-semibold leading-5 text-slate-800">{label}</span>
    </Link>
  );
}
