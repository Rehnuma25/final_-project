
"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

type InvestigationDocument = {
  id: number;
  filename: string;
  file_type?: string;
  status?: string;
  created_at?: string | null;
};

type Investigation = {
  id: number;
  title: string;
  status?: string;
  created_at?: string | null;
  document_count?: number;
  documents: InvestigationDocument[];
};

function formatDate(value?: string | null) {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not available"
    : date.toLocaleDateString();
}

export default function InvestigationDetailsPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const investigationId = String(params.id);

  const [investigation, setInvestigation] =
    useState<Investigation | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState("");

  const loadInvestigation = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    else setRefreshing(true);

    try {
      const token = localStorage.getItem("token");

      const response = await fetch(
        `${API_BASE}/investigations/${encodeURIComponent(investigationId)}`,
        {
          cache: "no-store",
          headers: {
            Accept: "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        }
      );

      if (!response.ok) {
        if (response.status === 404) {
          throw new Error("Investigation not found in the database.");
        }
        throw new Error(
          `Failed to load investigation (${response.status}).`
        );
      }

      const result = (await response.json()) as Investigation;

      if (!Array.isArray(result.documents)) {
        result.documents = [];
      }

      setInvestigation(result);
      setError("");
      setLastUpdated(new Date().toLocaleTimeString());
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load investigation."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [investigationId]);

  useEffect(() => {
    if (!localStorage.getItem("token")) {
      router.push("/login");
      return;
    }

    void loadInvestigation();

    const interval = window.setInterval(() => {
      void loadInvestigation(true);
    }, 15000);

    const refreshOnFocus = () => {
      void loadInvestigation(true);
    };

    window.addEventListener("focus", refreshOnFocus);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshOnFocus);
    };
  }, [router, loadInvestigation]);

  const documents = investigation?.documents ?? [];

  if (loading && !investigation) {
    return (
      <main className="min-h-screen bg-slate-50 p-8">
        <div className="mx-auto max-w-6xl rounded-2xl border bg-white p-10 text-center text-slate-500">
          Loading investigation...
        </div>
      </main>
    );
  }

  if (error && !investigation) {
    return (
      <main className="min-h-screen bg-slate-50 px-5 py-8 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <button
            type="button"
            onClick={() => router.push("/investigations")}
            className="mb-5 text-sm font-medium text-blue-600 hover:underline"
          >
            ← Back to Investigations
          </button>
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-800">
            <h1 className="text-xl font-bold">Unable to load investigation</h1>
            <p className="mt-2 text-sm">{error}</p>
            <button
              type="button"
              onClick={() => void loadInvestigation()}
              className="mt-4 rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white"
            >
              Try again
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (!investigation) return null;

  const displayId = `INV-${new Date().getFullYear()}-${String(
    investigation.id
  ).padStart(3, "0")}`;

  const status = investigation.status || "Unspecified";

  return (
    <main className="min-h-screen bg-slate-50 px-5 py-8 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => router.push("/investigations")}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            ← Back to Investigations
          </button>

          <button
            type="button"
            onClick={() => void loadInvestigation(true)}
            disabled={refreshing}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-blue-600 hover:bg-blue-50 disabled:opacity-50"
          >
            {refreshing ? "Refreshing..." : "↻ Refresh"}
          </button>
        </div>

        {error && (
          <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            Refresh failed: {error}. Previously loaded information is still shown.
          </div>
        )}

        <section className="mb-7 flex flex-col justify-between gap-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:flex-row lg:items-start">
          <div>
            <p className="text-sm font-semibold text-blue-600">{displayId}</p>
            <h1 className="mt-2 text-3xl font-bold text-slate-900">
              {investigation.title}
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Database ID: {investigation.id}
              {" · "}Last refreshed: {lastUpdated || "Loading"}
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => router.push("/documents")}
              className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Documents
            </button>
            <button
              type="button"
              onClick={() => router.push("/chat")}
              className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Open AI Workspace
            </button>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          <MetricCard
            title="Investigation ID"
            value={displayId}
            description={`Database ID: ${investigation.id}`}
          />
          <MetricCard
            title="Investigation Status"
            value={status}
            description="Current status returned by backend"
          />
          <MetricCard
            title="Documents"
            value={investigation.document_count ?? documents.length}
            description="Documents linked to this investigation"
          />
        </section>

        <section className="mt-7 grid grid-cols-1 gap-6 xl:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 xl:col-span-2">
            <h2 className="text-lg font-semibold text-slate-900">
              Investigation Overview
            </h2>
            <p className="mt-3 text-sm leading-7 text-slate-600">
              This page reads the investigation metadata and associated documents
              from the backend. New uploads will appear after the next successful
              refresh.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl bg-slate-50 p-5">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Created Date
                </p>
                <p className="mt-2 text-sm font-semibold text-slate-900">
                  {formatDate(investigation.created_at)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-5">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Last Updated
                </p>
                <p className="mt-2 text-sm font-semibold text-slate-900">
                  {lastUpdated || "Not available"}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-semibold text-slate-900">
              Investigation Actions
            </h2>
            <div className="mt-5 space-y-3">
              <button
                type="button"
                onClick={() => router.push("/documents")}
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                View Documents
              </button>
              <button
                type="button"
                onClick={() => router.push("/evidence")}
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Evidence Center
              </button>
              <button
                type="button"
                onClick={() => router.push("/analytics")}
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Risk Analytics
              </button>
              <button
                type="button"
                onClick={() => router.push("/chat")}
                className="w-full rounded-xl bg-blue-600 px-4 py-3 text-left text-sm font-semibold text-white hover:bg-blue-700"
              >
                Open AI Workspace
              </button>
            </div>
          </div>
        </section>

        <section className="mt-7 rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Investigation Documents
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Files stored under this investigation in the backend database.
              </p>
            </div>
            <span className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700">
              {documents.length} documents
            </span>
          </div>

          {documents.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
              <p className="text-sm font-medium text-slate-700">
                No documents have been uploaded to this investigation yet.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Upload files from the New Investigation form or the connected workspace.
              </p>
            </div>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead>
                  <tr className="bg-slate-50 text-slate-500">
                    <th className="px-4 py-3 font-medium">Document ID</th>
                    <th className="px-4 py-3 font-medium">Filename</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Uploaded</th>
                  </tr>
                </thead>
                <tbody>
                  {documents.map((document) => (
                    <tr
                      key={document.id}
                      className="border-b border-slate-100 last:border-0"
                    >
                      <td className="px-4 py-3 text-slate-500">
                        {document.id}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">
                        {document.filename}
                      </td>
                      <td className="px-4 py-3 uppercase text-slate-500">
                        {document.file_type || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                          {document.status || "Unknown"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {formatDate(document.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <p className="mt-5 text-xs text-slate-400">
          Risk level is not inferred from document count. Connect the verification
          and risk-analysis results before displaying a calculated case risk.
        </p>
      </div>
    </main>
  );
}

function MetricCard({
  title,
  value,
  description,
}: {
  title: string;
  value: string | number;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <p className="text-sm text-slate-500">{title}</p>
      <p className="mt-2 break-words text-xl font-bold text-slate-900">
        {value}
      </p>
      <p className="mt-2 text-xs text-slate-400">{description}</p>
    </div>
  );
}
