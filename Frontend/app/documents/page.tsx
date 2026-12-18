"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type UserRole = "admin" | "manager" | "employee";

type DocumentStatus = "Processed" | "Processing" | "Failed";

type DocumentType = "PDF" | "DOCX" | "XLSX" | "CSV" | "Image" | "TXT";

interface DocumentItem {
  id: number;
  name: string;
  type: DocumentType;
  size: string;
  status: DocumentStatus;
  uploadedBy: string;
  uploadedAt: string;
  investigation: string;
  pages: number;
  ownerRole: UserRole;
}

const API_CONFIGURED = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

const API_ROOT = API_CONFIGURED.replace(/\/api$/i, "");

const API_BASES = Array.from(new Set([API_CONFIGURED, API_ROOT, `${API_ROOT}/api`]));

const API_BASE = API_CONFIGURED;

const TYPE_OPTIONS: DocumentType[] = ["PDF", "DOCX", "XLSX", "CSV", "Image", "TXT"];

const STATUS_OPTIONS: DocumentStatus[] = ["Processed", "Processing", "Failed"];

function inferType(name: string): DocumentType {
  const ext = name.split(".").pop()?.toLowerCase();
  if (ext === "pdf") return "PDF";
  if (ext === "docx" || ext === "doc") return "DOCX";
  if (ext === "xlsx" || ext === "xls") return "XLSX";
  if (ext === "csv") return "CSV";
  if (["png", "jpg", "jpeg", "webp"].includes(ext || "")) return "Image";
  return "TXT";
}

function inferSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 ** 2)).toFixed(1)} MB`;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "2-digit" });
}

function normalizeStatus(value: unknown): DocumentStatus {
  const s = String(value ?? "").toLowerCase();
  if (
    s === "processed" ||
    s === "complete" ||
    s === "completed" ||
    s === "success" ||
    s === "pending review" ||
    s === "pending_review" ||
    s === "pending-review" ||
    s === "review"
  ) return "Processed";
  if (s === "processing" || s === "in_progress") return "Processing";
  if (s === "failed" || s === "error") return "Failed";
  return "Processed";
}

export default function DocumentsPage() {
  const [role, setRole] = useState<UserRole>("manager");
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<DocumentItem | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const perPage = 8;
  useEffect(() => {
    const savedRole = String(localStorage.getItem("role") || "manager").toLowerCase();
    setRole(
      savedRole === "admin"
        ? "admin"
        : savedRole === "employee" || savedRole === "user"
          ? "employee"
          : "manager"
    );
  }, []);
  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError("");
    const token = localStorage.getItem("token");
    if (!token) {
      setDocuments([]);
      setError("No login token found. Please log in again.");
      setLoading(false);
      return;
    }
    const endpoints = Array.from(
      new Set(
        API_BASES.flatMap((base) => [
          `${base}/documents/`,
          `${base}/documents`,
        ])
      )
    );
    let lastError = "No compatible document-list endpoint was found.";
    for (const url of endpoints) {
      try {
        const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
        if (!res.ok) {
          lastError = `GET ${url} returned HTTP ${res.status}.`;
          continue;
        }
        const body = await res.json();
        const rows = Array.isArray(body) ? body : body?.documents ?? body?.items ?? body?.data;
        if (!Array.isArray(rows)) {
          lastError = "Document API must return an array or { documents: [...] }.";
          continue;
        }
        const mapped: DocumentItem[] = rows.map((item: any, i: number) => {
          const name = String(item.name ?? item.filename ?? item.document_name ?? `Document ${i + 1}`);
          const rawRole = String(item.owner_role ?? item.uploaded_by_role ?? item.role ?? "").toLowerCase().trim();
          return {
            id: Number(item.id ?? item.document_id ?? i + 1),
            name,
            type: inferType(name),
            size: typeof item.file_size === "number" ? inferSize(item.file_size) : String(item.size ?? item.file_size_label ?? "—"),
            status: normalizeStatus(item.status ?? item.processing_status),
            uploadedBy: String(item.uploaded_by ?? item.uploader_email ?? item.email ?? "Current user"),
            uploadedAt: String(item.uploaded_at ?? item.created_at ?? item.uploadedAt ?? ""),
            investigation: String(item.investigation_id ?? item.investigation ?? item.case_id ?? "—"),
            pages: Number(item.pages ?? item.page_count ?? 0),
            ownerRole:
                rawRole === "admin"
                  ? "admin"
                  : rawRole === "employee" || rawRole === "user"
                    ? "employee"
                    : rawRole.startsWith("manager")
                      ? "manager"
                      : role,
          };
        });
        // Role filtering is only reliable when the API returns owner_role/role.
        // The backend must also enforce per-user authorization; frontend filtering is not security.
        setDocuments(mapped);
        setLoading(false);
        return;
      } catch {
        lastError = "Cannot connect to FastAPI. Check the backend and NEXT_PUBLIC_API_URL.";
      }
    }
    setDocuments([]);
    setError(lastError);
    setLoading(false);
  }, [role]);
  useEffect(() => {
    if (typeof window !== "undefined") void loadDocuments();
  }, [loadDocuments, reloadKey]);
  async function uploadFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length) return;
    const token = localStorage.getItem("token");
    if (!token) {
      setError("Please log in again before uploading.");
      return;
    }
    const form = new FormData();
    files.forEach((file) => form.append("files", file));
    setUploading(true);
    setError("");
    setNotice("");
    try {
      // Adjust this endpoint/form field if your FastAPI upload route differs.
      const res = await fetch(`${API_BASE}/documents/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      if (!res.ok) throw new Error(`Upload failed: HTTP ${res.status}. ${ (await res.text()).slice(0, 250) }`);
      setNotice("Upload request succeeded. Refreshing document list…");
      setReloadKey((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed. Check your backend upload endpoint.");
    } finally {
      setUploading(false);
    }
  }
  async function viewDocument(doc: DocumentItem) {
  const token = localStorage.getItem("token");
  if (!token) {
    setError("Please log in again.");
    return;
  }
  // Open a new tab immediately to avoid popup blocking
  const previewWindow = window.open("about:blank", "_blank");
  if (!previewWindow) {
    setError("Please allow popups to view documents.");
    return;
  }
  try {
    const response = await fetch(
      `${API_BASE}/documents/${doc.id}/file`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );
    if (!response.ok) {
      throw new Error(
        `Unable to open document. HTTP ${response.status}`
      );
    }
    const blob = await response.blob();
    const fileUrl = URL.createObjectURL(blob);
    previewWindow.location.href = fileUrl;
    // Release temporary browser memory later
    window.setTimeout(() => {
      URL.revokeObjectURL(fileUrl);
    }, 60000);
  } catch (error) {
    previewWindow.close();
    setError(
      error instanceof Error
        ? error.message
        : "Document preview failed."
    );
  }
}
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) =>
      (d.name.toLowerCase().includes(q) || d.investigation.toLowerCase().includes(q) || d.uploadedBy.toLowerCase().includes(q)) &&
      (typeFilter === "All" || d.type === typeFilter) &&
      (statusFilter === "All" || d.status === statusFilter)
    );
  }, [documents, search, typeFilter, statusFilter]);
  const stats = {
    total: documents.length,
    processed: documents.filter((d) => d.status === "Processed").length,
    failed: documents.filter((d) => d.status === "Failed").length,
  };
  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, pages);
  const visible = filtered.slice((safePage - 1) * perPage, safePage * perPage);
  function resetFilters() {
    setSearch("");
    setTypeFilter("All");
    setStatusFilter("All");
    setPage(1);
  }
  function typeClass(type: DocumentType) {
    return ({ PDF: "bg-red-50 text-red-600", DOCX: "bg-blue-50 text-blue-600", XLSX: "bg-emerald-50 text-emerald-600", CSV: "bg-violet-50 text-violet-600", Image: "bg-orange-50 text-orange-600", TXT: "bg-slate-100 text-slate-600" })[type];
  }
  function statusClass(status: DocumentStatus) {
    return ({ Processed: "border-emerald-200 bg-emerald-50 text-emerald-700", Processing: "border-blue-200 bg-blue-50 text-blue-700", Failed: "border-red-200 bg-red-50 text-red-700" })[status];
  }
  return (
    <div className="min-h-screen bg-[#f5f8fc] p-5 lg:p-8">
      <div className="mb-7 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{role === "admin" ? "Admin Documents" : role === "manager" ? "Manager Documents" : "User Documents"}</h1>
        </div>
        <div className="flex flex-wrap gap-3">
          <label className={`cursor-pointer rounded-xl px-5 py-3 text-sm font-semibold text-white ${uploading ? "bg-blue-400" : "bg-blue-600 hover:bg-blue-700"}`}>
            {uploading ? "Uploading…" : "+ Upload Documents"}
            <input type="file" multiple accept=".pdf,.docx,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.webp" className="hidden" disabled={uploading} onChange={uploadFiles} />
          </label>
        </div>
      </div>
      {error && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"><strong>Document request failed:</strong> <span className="break-words">{error}</span></div>}
      {notice && <div role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">{notice}</div>}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Total Documents" value={stats.total} color="blue" />
        <StatCard label="Processed" value={stats.processed} color="green" />
        <StatCard label="Failed" value={stats.failed} color="red" />
      </div>
      <div className="mb-6 grid grid-cols-1 gap-5 xl:grid-cols-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Document Processing</h2>
          <p className="mt-1 text-sm text-slate-500">Calculated from the loaded document records</p>
          <div className="mt-6 space-y-5">&#x20;
            <ProgressRow label="Processed" value={stats.total ? Math.round(stats.processed / stats.total * 100) : 0} />
            <ProgressRow label="Failed" value={stats.total ? Math.round(stats.failed / stats.total * 100) : 0} />
          </div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Document Types</h2>
          <p className="mt-1 text-sm text-slate-500">Distribution for this account role</p>
          <div className="mt-6 space-y-4">
            {TYPE_OPTIONS.map((type) => {
              const count = documents.filter((d) => d.type === type).length;
              return <TypeRow key={type} type={type} count={count} percentage={stats.total ? Math.round(count / stats.total * 100) : 0} />;
            })}
          </div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Storage Overview</h2>
          <p className="mt-1 text-sm text-slate-500">Based on file sizes provided by the API</p>
          <StorageOverview documents={documents} />
        </section>
      </div>
      <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search documents, investigations, uploader…" aria-label="Search documents" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-blue-400 focus:bg-white xl:max-w-md" />
          <div className="flex flex-wrap gap-3">
            <select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700"><option value="All">All Types</option>{TYPE_OPTIONS.map((x) => <option key={x}>{x}</option>)}</select>
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700"><option value="All">All Statuses</option>{STATUS_OPTIONS.map((x) => <option key={x}>{x}</option>)}</select>
            <button onClick={resetFilters} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium text-slate-600 hover:bg-slate-50">Reset</button>
          </div>
        </div>
      </section>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-2 border-b border-slate-100 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div><h2 className="text-lg font-bold text-slate-900">{role === "admin" ? "Admin Document Library" : role === "manager" ? "Manager Document Library" : "User Document Library"}</h2><p className="mt-1 text-sm text-slate-500">{loading ? "Loading…" : `Showing ${filtered.length} document(s)`}</p></div>
          <span className="text-sm text-slate-400">{filtered.length ? `Page ${safePage} of ${pages}` : "No results"}</span>
        </div>
        {loading ? <div className="px-6 py-16 text-center text-sm text-slate-500">Loading documents from backend…</div> : visible.length === 0 ? <div className="px-6 py-16 text-center"><h3 className="font-semibold text-slate-800">No documents found</h3><p className="mt-2 text-sm text-slate-500">{error ? "Fix the API error above, then refresh." : "Upload a document or adjust the filters."}</p></div> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[900px]"><thead><tr className="border-b border-slate-100 bg-slate-50/70">{["Document", "Type", "Investigation", "Uploaded", "Status", "Action"].map((h) => <th key={h} className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">{h}</th>)}</tr></thead>
            <tbody>{visible.map((doc) => <tr key={doc.id} className="border-b border-slate-100 hover:bg-slate-50/60">
              <td className="px-6 py-5"><div className="flex items-center gap-4"><div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[10px] font-bold ${typeClass(doc.type)}`}>{doc.type === "DOCX" ? "DOC" : doc.type === "XLSX" ? "XLS" : doc.type === "Image" ? "IMG" : doc.type}</div><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{doc.name}</p><p className="mt-1 text-xs text-slate-400">{doc.size}{doc.pages > 0 ? ` • ${doc.pages} pages` : ""}</p></div></div></td>
              <td className="px-6 py-5"><span className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${typeClass(doc.type)}`}>{doc.type}</span></td>
              <td className="px-6 py-5 text-sm font-medium text-blue-600">{doc.investigation}</td>
              <td className="px-6 py-5"><p className="text-sm text-slate-700">{doc.uploadedAt ? formatDate(doc.uploadedAt) : "—"}</p><p className="mt-1 text-xs text-slate-400">{doc.uploadedBy}</p></td>
              <td className="px-6 py-5"><span className={`inline-flex rounded-full border px-3 py-1.5 text-xs font-semibold ${statusClass(doc.status)}`}>{doc.status}</span></td>
              <td className="px-6 py-5 text-right"><button onClick={() => viewDocument(doc)}className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600">
                     View</button></td>
            </tr>)}</tbody></table></div>
        )}
        {!loading && filtered.length > 0 && <div className="flex flex-col gap-4 border-t border-slate-100 px-6 py-5 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-slate-500">Showing {(safePage - 1) * perPage + 1} to {Math.min(safePage * perPage, filtered.length)} of {filtered.length}</p><div className="flex items-center gap-2"><button disabled={safePage === 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:opacity-40">Previous</button>{Array.from({ length: pages }, (_, i) => i + 1).map((n) => <button key={n} onClick={() => setPage(n)} className={`h-9 w-9 rounded-lg text-sm font-semibold ${safePage === n ? "bg-blue-600 text-white" : "border border-slate-200 text-slate-600"}`}>{n}</button>)}<button disabled={safePage === pages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:opacity-40">Next</button></div></div>}
      </section>
      {selected && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-5" role="dialog" aria-modal="true"><div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl"><div className="flex items-start justify-between border-b p-6"><div><h2 className="break-words text-lg font-bold text-slate-900">{selected.name}</h2><p className="mt-1 text-sm text-slate-500">Document #{selected.id}</p></div><button onClick={() => setSelected(null)} className="text-2xl text-slate-400" aria-label="Close">×</button></div><div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2"><Info label="Type" value={selected.type} /><Info label="Size" value={selected.size} /><Info label="Pages" value={selected.pages ? String(selected.pages) : "N/A"} /><Info label="Status" value={selected.status} /><Info label="Investigation" value={selected.investigation} /><Info label="Uploaded by" value={selected.uploadedBy} /><Info label="Owner role" value={selected.ownerRole} /></div><div className="flex justify-end border-t p-6"><button onClick={() => setSelected(null)} className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white">Close</button></div></div></div>}
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: number; color: "blue" | "green" | "sky" | "amber" | "red" }) {
  const colors = { blue: "bg-blue-50 text-blue-700", green: "bg-emerald-50 text-emerald-700", sky: "bg-sky-50 text-sky-700", amber: "bg-amber-50 text-amber-700", red: "bg-red-50 text-red-700" };
  return <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><p className="text-sm font-medium text-slate-500">{label}</p><div className="mt-3"><span className="text-3xl font-bold text-slate-900">{value}</span></div></div>;
}

function ProgressRow({ label, value }: { label: string; value: number }) {
  return <div><div className="mb-2 flex items-center justify-between"><span className="text-sm font-medium text-slate-600">{label}</span><span className="text-sm font-semibold text-slate-800">{value}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600" style={{ width: `${value}%` }} /></div></div>;
}

function TypeRow({ type, count, percentage }: { type: string; count: number; percentage: number }) {
  return <div><div className="mb-2 flex items-center justify-between"><div className="flex gap-3"><span className="text-sm font-semibold text-slate-700">{type}</span><span className="text-xs text-slate-400">{count} files</span></div><span className="text-sm font-semibold text-slate-700">{percentage}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-500" style={{ width: `${percentage}%` }} /></div></div>;
}

function StorageOverview({ documents }: { documents: DocumentItem[] }) {
  const bytes = documents.reduce((sum, doc) => { const m = doc.size.match(/^([\d.]+)\s*(B|KB|MB|GB)$/i); if (!m) return sum; const n = Number(m[1]); const unit = m[2].toUpperCase(); return sum + n * (unit === "GB" ? 1024 ** 3 : unit === "MB" ? 1024 ** 2 : unit === "KB" ? 1024 : 1); }, 0);
  return <div><div className="mt-7 flex items-center justify-center"><div className="flex h-40 w-40 items-center justify-center rounded-full border-[14px] border-blue-100"><div className="text-center"><p className="text-2xl font-bold text-slate-900">{(bytes / 1024 ** 3).toFixed(2)} GB</p><p className="text-xs text-slate-500">Known file sizes</p></div></div></div><p className="mt-6 border-t border-slate-100 pt-5 text-sm text-slate-500">Estimated from the file sizes returned by the API.</p></div>;
}

function Info({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl border border-slate-100 bg-slate-50 p-4"><p className="text-xs font-medium text-slate-400">{label}</p><p className="mt-1 break-words text-sm font-semibold text-slate-800">{value}</p></div>;
}
