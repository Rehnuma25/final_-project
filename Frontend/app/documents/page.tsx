"use client";

import { useMemo, useState } from "react";

type DocumentStatus =
  | "Processed"
  | "Processing"
  | "Pending Review"
  | "Failed";

type DocumentType =
  | "PDF"
  | "DOCX"
  | "XLSX"
  | "CSV"
  | "Image"
  | "TXT";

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
}

/* ============================================================
   MOCK DOCUMENT DATA
   ============================================================ */

const documents: DocumentItem[] = [
  {
    id: 1,
    name: "Annual Financial Report 2026.pdf",
    type: "PDF",
    size: "8.4 MB",
    status: "Processed",
    uploadedBy: "Sarah Wilson",
    uploadedAt: "Sep 06, 2026",
    investigation: "INV-2026-001",
    pages: 124,
  },
  {
    id: 2,
    name: "Vendor Transactions.xlsx",
    type: "XLSX",
    size: "4.8 MB",
    status: "Processed",
    uploadedBy: "Michael Chen",
    uploadedAt: "Sep 05, 2026",
    investigation: "INV-2026-005",
    pages: 0,
  },
  {
    id: 3,
    name: "Bank Statement August.pdf",
    type: "PDF",
    size: "12.2 MB",
    status: "Processing",
    uploadedBy: "Sarah Wilson",
    uploadedAt: "Sep 05, 2026",
    investigation: "INV-2026-002",
    pages: 86,
  },
  {
    id: 4,
    name: "Procurement Records.csv",
    type: "CSV",
    size: "2.1 MB",
    status: "Processed",
    uploadedBy: "David Miller",
    uploadedAt: "Sep 04, 2026",
    investigation: "INV-2026-006",
    pages: 0,
  },
  {
    id: 5,
    name: "Invoice Evidence Pack.docx",
    type: "DOCX",
    size: "6.7 MB",
    status: "Pending Review",
    uploadedBy: "Sarah Wilson",
    uploadedAt: "Sep 03, 2026",
    investigation: "INV-2026-003",
    pages: 42,
  },
  {
    id: 6,
    name: "Transaction Screenshot.jpg",
    type: "Image",
    size: "1.8 MB",
    status: "Processed",
    uploadedBy: "Michael Chen",
    uploadedAt: "Sep 03, 2026",
    investigation: "INV-2026-005",
    pages: 0,
  },
  {
    id: 7,
    name: "Tax Investigation Notes.txt",
    type: "TXT",
    size: "248 KB",
    status: "Processed",
    uploadedBy: "David Miller",
    uploadedAt: "Sep 02, 2026",
    investigation: "INV-2026-007",
    pages: 0,
  },
  {
    id: 8,
    name: "Related Party Analysis.xlsx",
    type: "XLSX",
    size: "3.6 MB",
    status: "Failed",
    uploadedBy: "Sarah Wilson",
    uploadedAt: "Sep 01, 2026",
    investigation: "INV-2026-008",
    pages: 0,
  },
  {
    id: 9,
    name: "Cross Border Payments.pdf",
    type: "PDF",
    size: "15.6 MB",
    status: "Processed",
    uploadedBy: "Michael Chen",
    uploadedAt: "Aug 30, 2026",
    investigation: "INV-2026-005",
    pages: 174,
  },
  {
    id: 10,
    name: "Internal Audit Memo.docx",
    type: "DOCX",
    size: "2.9 MB",
    status: "Pending Review",
    uploadedBy: "David Miller",
    uploadedAt: "Aug 29, 2026",
    investigation: "INV-2026-004",
    pages: 28,
  },
];

/* ============================================================
   PAGE
   ============================================================ */

export default function DocumentsPage() {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedDocument, setSelectedDocument] =
    useState<DocumentItem | null>(null);

  const itemsPerPage = 6;

  /* ==========================================================
     STATISTICS
     ========================================================== */

  const totalDocuments = documents.length;

  const processedDocuments = documents.filter(
    (document) => document.status === "Processed"
  ).length;

  const processingDocuments = documents.filter(
    (document) => document.status === "Processing"
  ).length;

  const reviewDocuments = documents.filter(
    (document) => document.status === "Pending Review"
  ).length;

  /* ==========================================================
     FILTERING
     ========================================================== */

  const filteredDocuments = useMemo(() => {
    return documents.filter((document) => {
      const searchValue = search.toLowerCase();

      const matchesSearch =
        document.name.toLowerCase().includes(searchValue) ||
        document.investigation
          .toLowerCase()
          .includes(searchValue) ||
        document.uploadedBy
          .toLowerCase()
          .includes(searchValue);

      const matchesType =
        typeFilter === "All" ||
        document.type === typeFilter;

      const matchesStatus =
        statusFilter === "All" ||
        document.status === statusFilter;

      return (
        matchesSearch &&
        matchesType &&
        matchesStatus
      );
    });
  }, [search, typeFilter, statusFilter]);

  /* ==========================================================
     PAGINATION
     ========================================================== */

  const totalPages = Math.max(
    1,
    Math.ceil(
      filteredDocuments.length / itemsPerPage
    )
  );

  const safePage = Math.min(
    currentPage,
    totalPages
  );

  const startIndex =
    (safePage - 1) * itemsPerPage;

  const paginatedDocuments =
    filteredDocuments.slice(
      startIndex,
      startIndex + itemsPerPage
    );

  /* ==========================================================
     HELPERS
     ========================================================== */

  const getStatusClass = (
    status: DocumentStatus
  ) => {
    switch (status) {
      case "Processed":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";

      case "Processing":
        return "bg-blue-50 text-blue-700 border-blue-200";

      case "Pending Review":
        return "bg-amber-50 text-amber-700 border-amber-200";

      case "Failed":
        return "bg-red-50 text-red-700 border-red-200";

      default:
        return "bg-slate-50 text-slate-600 border-slate-200";
    }
  };

  const getTypeClass = (
    type: DocumentType
  ) => {
    switch (type) {
      case "PDF":
        return "bg-red-50 text-red-600";

      case "DOCX":
        return "bg-blue-50 text-blue-600";

      case "XLSX":
        return "bg-emerald-50 text-emerald-600";

      case "CSV":
        return "bg-violet-50 text-violet-600";

      case "Image":
        return "bg-orange-50 text-orange-600";

      case "TXT":
        return "bg-slate-100 text-slate-600";

      default:
        return "bg-slate-100 text-slate-600";
    }
  };

  const getFileIcon = (
    type: DocumentType
  ) => {
    switch (type) {
      case "PDF":
        return "PDF";

      case "DOCX":
        return "DOC";

      case "XLSX":
        return "XLS";

      case "CSV":
        return "CSV";

      case "Image":
        return "IMG";

      case "TXT":
        return "TXT";

      default:
        return "FILE";
    }
  };

  /* ==========================================================
     RESET FILTERS
     ========================================================== */

  const resetFilters = () => {
    setSearch("");
    setTypeFilter("All");
    setStatusFilter("All");
    setCurrentPage(1);
  };

  /* ==========================================================
     RENDER
     ========================================================== */

  return (
    <div className="min-h-screen bg-[#f5f8fc] p-6 lg:p-8">

      {/* ======================================================
          HEADER
      ====================================================== */}

      <div className="mb-7 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">

        <div>
          <p className="text-sm font-medium text-blue-600">
            Investigation Workspace
          </p>

          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
            Documents
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Manage, review and monitor investigation documents.
          </p>
        </div>

        <button
          onClick={() =>
            document
              .getElementById("document-upload")
              ?.click()
          }
          className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
        >
          + Upload Documents
        </button>

        <input
          id="document-upload"
          type="file"
          multiple
          className="hidden"
        />
      </div>

      {/* ======================================================
          STATISTICS
      ====================================================== */}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">

        {/* Total */}

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">

            <div>
              <p className="text-sm font-medium text-slate-500">
                Total Documents
              </p>

              <h2 className="mt-3 text-3xl font-bold text-slate-900">
                {totalDocuments}
              </h2>

              <p className="mt-2 text-xs text-emerald-600">
                ↑ 12.4% from last month
              </p>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-sm font-bold text-blue-600">
              DOC
            </div>

          </div>
        </div>

        {/* Processed */}

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">

            <div>
              <p className="text-sm font-medium text-slate-500">
                Processed
              </p>

              <h2 className="mt-3 text-3xl font-bold text-slate-900">
                {processedDocuments}
              </h2>

              <p className="mt-2 text-xs text-emerald-600">
                {Math.round(
                  (processedDocuments /
                    totalDocuments) *
                    100
                )}
                % processing success
              </p>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-sm font-bold text-emerald-600">
              OK
            </div>

          </div>
        </div>

        {/* Processing */}

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">

            <div>
              <p className="text-sm font-medium text-slate-500">
                Processing
              </p>

              <h2 className="mt-3 text-3xl font-bold text-slate-900">
                {processingDocuments}
              </h2>

              <p className="mt-2 text-xs text-blue-600">
                Currently being analyzed
              </p>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-sm font-bold text-blue-600">
              AI
            </div>

          </div>
        </div>

        {/* Review */}

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">

            <div>
              <p className="text-sm font-medium text-slate-500">
                Pending Review
              </p>

              <h2 className="mt-3 text-3xl font-bold text-slate-900">
                {reviewDocuments}
              </h2>

              <p className="mt-2 text-xs text-amber-600">
                Requires human attention
              </p>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-sm font-bold text-amber-600">
              REV
            </div>

          </div>
        </div>

      </div>

      {/* ======================================================
          MAIN GRID
      ====================================================== */}

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">

        {/* ====================================================
            DOCUMENT PROCESSING OVERVIEW
        ==================================================== */}

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

          <div className="flex items-center justify-between">

            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Document Processing
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Current processing overview
              </p>
            </div>

            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              Healthy
            </span>

          </div>

          <div className="mt-7 space-y-6">

            <ProgressRow
              label="Text Extraction"
              value={96}
            />

            <ProgressRow
              label="OCR Processing"
              value={91}
            />

            <ProgressRow
              label="Document Classification"
              value={94}
            />

            <ProgressRow
              label="Evidence Detection"
              value={88}
            />

          </div>

        </div>

        {/* ====================================================
            DOCUMENT TYPES
        ==================================================== */}

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Document Types
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Distribution by file format
            </p>
          </div>

          <div className="mt-6 space-y-4">

            <TypeRow
              type="PDF"
              count={4}
              percentage={40}
            />

            <TypeRow
              type="DOCX"
              count={2}
              percentage={20}
            />

            <TypeRow
              type="XLSX"
              count={2}
              percentage={20}
            />

            <TypeRow
              type="CSV"
              count={1}
              percentage={10}
            />

            <TypeRow
              type="Other"
              count={1}
              percentage={10}
            />

          </div>

        </div>

        {/* ====================================================
            STORAGE
        ==================================================== */}

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Storage Overview
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Document storage utilization
            </p>
          </div>

          <div className="mt-7 flex items-center justify-center">

            <div className="relative flex h-40 w-40 items-center justify-center rounded-full border-[14px] border-blue-100">

              <div className="absolute inset-[-14px] rounded-full border-[14px] border-transparent border-t-blue-600 border-r-blue-600 rotate-[35deg]" />

              <div className="text-center">
                <p className="text-3xl font-bold text-slate-900">
                  68%
                </p>

                <p className="text-xs text-slate-500">
                  Used
                </p>
              </div>

            </div>

          </div>

          <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-5">

            <div>
              <p className="text-xs text-slate-500">
                Used
              </p>

              <p className="mt-1 font-semibold text-slate-900">
                342 GB
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">
                Available
              </p>

              <p className="mt-1 font-semibold text-slate-900">
                158 GB
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">
                Capacity
              </p>

              <p className="mt-1 font-semibold text-slate-900">
                500 GB
              </p>
            </div>

          </div>

        </div>

      </div>

      {/* ======================================================
          SEARCH / FILTER
      ====================================================== */}

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">

          {/* Search */}

          <div className="relative w-full xl:max-w-md">

            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search documents, investigations..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:bg-white"
            />

          </div>

          {/* Filters */}

          <div className="flex flex-wrap gap-3">

            <select
              value={typeFilter}
              onChange={(event) => {
                setTypeFilter(event.target.value);
                setCurrentPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none focus:border-blue-400"
            >
              <option value="All">
                All Types
              </option>

              <option value="PDF">
                PDF
              </option>

              <option value="DOCX">
                DOCX
              </option>

              <option value="XLSX">
                XLSX
              </option>

              <option value="CSV">
                CSV
              </option>

              <option value="Image">
                Image
              </option>

              <option value="TXT">
                TXT
              </option>
            </select>

            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setCurrentPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none focus:border-blue-400"
            >
              <option value="All">
                All Status
              </option>

              <option value="Processed">
                Processed
              </option>

              <option value="Processing">
                Processing
              </option>

              <option value="Pending Review">
                Pending Review
              </option>

              <option value="Failed">
                Failed
              </option>
            </select>

            <button
              onClick={resetFilters}
              className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
            >
              Reset
            </button>

          </div>

        </div>

      </div>

      {/* ======================================================
          DOCUMENT TABLE
      ====================================================== */}

      <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

        <div className="border-b border-slate-100 px-6 py-5">

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">

            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Recent Documents
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Showing {filteredDocuments.length} documents
              </p>
            </div>

            <span className="text-sm text-slate-400">
              {filteredDocuments.length === 0
                ? "No results"
                : `Page ${safePage} of ${totalPages}`}
            </span>

          </div>

        </div>

        {/* Desktop Table */}

        <div className="hidden overflow-x-auto lg:block">

          <table className="w-full">

            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70">

                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Document
                </th>

                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Type
                </th>

                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Investigation
                </th>

                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Uploaded
                </th>

                <th className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Status
                </th>

                <th className="px-6 py-4 text-right text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Action
                </th>

              </tr>
            </thead>

            <tbody>

              {paginatedDocuments.map(
                (document) => (

                  <tr
                    key={document.id}
                    className="border-b border-slate-100 transition hover:bg-slate-50/60"
                  >

                    {/* Document */}

                    <td className="px-6 py-5">

                      <div className="flex items-center gap-4">

                        <div
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[10px] font-bold ${getTypeClass(
                            document.type
                          )}`}
                        >
                          {getFileIcon(
                            document.type
                          )}
                        </div>

                        <div className="min-w-0">

                          <p className="truncate text-sm font-semibold text-slate-800">
                            {document.name}
                          </p>

                          <p className="mt-1 text-xs text-slate-400">
                            {document.size}
                            {document.pages > 0 &&
                              ` • ${document.pages} pages`}
                          </p>

                        </div>

                      </div>

                    </td>

                    {/* Type */}

                    <td className="px-6 py-5">

                      <span
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${getTypeClass(
                          document.type
                        )}`}
                      >
                        {document.type}
                      </span>

                    </td>

                    {/* Investigation */}

                    <td className="px-6 py-5">

                      <span className="text-sm font-medium text-blue-600">
                        {document.investigation}
                      </span>

                    </td>

                    {/* Uploaded */}

                    <td className="px-6 py-5">

                      <p className="text-sm text-slate-700">
                        {document.uploadedAt}
                      </p>

                      <p className="mt-1 text-xs text-slate-400">
                        {document.uploadedBy}
                      </p>

                    </td>

                    {/* Status */}

                    <td className="px-6 py-5">

                      <span
                        className={`inline-flex rounded-full border px-3 py-1.5 text-xs font-semibold ${getStatusClass(
                          document.status
                        )}`}
                      >
                        {document.status}
                      </span>

                    </td>

                    {/* Action */}

                    <td className="px-6 py-5 text-right">

                      <button
                        onClick={() =>
                          setSelectedDocument(
                            document
                          )
                        }
                        className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600"
                      >
                        View
                      </button>

                    </td>

                  </tr>

                )
              )}

            </tbody>

          </table>

        </div>

        {/* Mobile Cards */}

        <div className="divide-y divide-slate-100 lg:hidden">

          {paginatedDocuments.map(
            (document) => (

              <div
                key={document.id}
                className="p-5"
              >

                <div className="flex items-start gap-4">

                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[10px] font-bold ${getTypeClass(
                      document.type
                    )}`}
                  >
                    {getFileIcon(
                      document.type
                    )}
                  </div>

                  <div className="min-w-0 flex-1">

                    <p className="truncate text-sm font-semibold text-slate-800">
                      {document.name}
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                      {document.size}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-2">

                      <span
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${getTypeClass(
                          document.type
                        )}`}
                      >
                        {document.type}
                      </span>

                      <span
                        className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${getStatusClass(
                          document.status
                        )}`}
                      >
                        {document.status}
                      </span>

                    </div>

                    <p className="mt-3 text-xs text-slate-500">
                      {document.investigation}
                    </p>

                  </div>

                  <button
                    onClick={() =>
                      setSelectedDocument(
                        document
                      )
                    }
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600"
                  >
                    View
                  </button>

                </div>

              </div>

            )
          )}

        </div>

        {/* Empty State */}

        {paginatedDocuments.length === 0 && (

          <div className="px-6 py-16 text-center">

            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-xs font-bold text-slate-400">
              DOC
            </div>

            <h3 className="mt-4 font-semibold text-slate-800">
              No documents found
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              Try changing your search or filters.
            </p>

          </div>

        )}

        {/* ==================================================
            PAGINATION
        ================================================== */}

        {filteredDocuments.length > 0 && (

          <div className="flex flex-col gap-4 border-t border-slate-100 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">

            <p className="text-sm text-slate-500">
              Showing{" "}
              <span className="font-semibold text-slate-700">
                {startIndex + 1}
              </span>{" "}
              to{" "}
              <span className="font-semibold text-slate-700">
                {Math.min(
                  startIndex + itemsPerPage,
                  filteredDocuments.length
                )}
              </span>{" "}
              of{" "}
              <span className="font-semibold text-slate-700">
                {filteredDocuments.length}
              </span>
            </p>

            <div className="flex items-center gap-2">

              <button
                disabled={safePage === 1}
                onClick={() =>
                  setCurrentPage(
                    (page) => page - 1
                  )
                }
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Previous
              </button>

              {Array.from(
                { length: totalPages },
                (_, index) => index + 1
              ).map((page) => (

                <button
                  key={page}
                  onClick={() =>
                    setCurrentPage(page)
                  }
                  className={`h-9 w-9 rounded-lg text-sm font-semibold transition ${
                    safePage === page
                      ? "bg-blue-600 text-white"
                      : "border border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {page}
                </button>

              ))}

              <button
                disabled={
                  safePage === totalPages
                }
                onClick={() =>
                  setCurrentPage(
                    (page) => page + 1
                  )
                }
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
              </button>

            </div>

          </div>

        )}

      </div>

      {/* ======================================================
          VIEW DOCUMENT MODAL
      ====================================================== */}

      {selectedDocument && (

        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-5">

          <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl">

            {/* Modal Header */}

            <div className="flex items-start justify-between border-b border-slate-100 p-6">

              <div className="flex items-center gap-4">

                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-xl text-xs font-bold ${getTypeClass(
                    selectedDocument.type
                  )}`}
                >
                  {getFileIcon(
                    selectedDocument.type
                  )}
                </div>

                <div>

                  <h2 className="max-w-md text-lg font-bold text-slate-900">
                    {selectedDocument.name}
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    Document #{selectedDocument.id}
                  </p>

                </div>

              </div>

              <button
                onClick={() =>
                  setSelectedDocument(null)
                }
                className="text-xl text-slate-400 hover:text-slate-700"
              >
                ×
              </button>

            </div>

            {/* Modal Content */}

            <div className="grid grid-cols-2 gap-4 p-6">

              <InfoBox
                label="File Type"
                value={selectedDocument.type}
              />

              <InfoBox
                label="File Size"
                value={selectedDocument.size}
              />

              <InfoBox
                label="Pages"
                value={
                  selectedDocument.pages
                    ? String(
                        selectedDocument.pages
                      )
                    : "N/A"
                }
              />

              <InfoBox
                label="Status"
                value={selectedDocument.status}
              />

              <InfoBox
                label="Investigation"
                value={
                  selectedDocument.investigation
                }
              />

              <InfoBox
                label="Uploaded By"
                value={
                  selectedDocument.uploadedBy
                }
              />

            </div>

            {/* Modal Footer */}

            <div className="flex justify-end border-t border-slate-100 p-6">

              <button
                onClick={() =>
                  setSelectedDocument(null)
                }
                className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Close
              </button>

            </div>

          </div>

        </div>

      )}

    </div>
  );
}

/* ============================================================
   PROGRESS ROW
   ============================================================ */

function ProgressRow({
  label,
  value,
}: {
  label: string;
  value: number;
}) {
  return (
    <div>

      <div className="mb-2 flex items-center justify-between">

        <span className="text-sm font-medium text-slate-600">
          {label}
        </span>

        <span className="text-sm font-semibold text-slate-800">
          {value}%
        </span>

      </div>

      <div className="h-2 overflow-hidden rounded-full bg-slate-100">

        <div
          className="h-full rounded-full bg-blue-600 transition-all"
          style={{
            width: `${value}%`,
          }}
        />

      </div>

    </div>
  );
}

/* ============================================================
   TYPE ROW
   ============================================================ */

function TypeRow({
  type,
  count,
  percentage,
}: {
  type: string;
  count: number;
  percentage: number;
}) {
  return (
    <div>

      <div className="mb-2 flex items-center justify-between">

        <div className="flex items-center gap-3">

          <span className="text-sm font-semibold text-slate-700">
            {type}
          </span>

          <span className="text-xs text-slate-400">
            {count} files
          </span>

        </div>

        <span className="text-sm font-semibold text-slate-700">
          {percentage}%
        </span>

      </div>

      <div className="h-2 overflow-hidden rounded-full bg-slate-100">

        <div
          className="h-full rounded-full bg-blue-500"
          style={{
            width: `${percentage}%`,
          }}
        />

      </div>

    </div>
  );
}

/* ============================================================
   INFO BOX
   ============================================================ */

function InfoBox({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">

      <p className="text-xs font-medium text-slate-400">
        {label}
      </p>

      <p className="mt-1 text-sm font-semibold text-slate-800">
        {value}
      </p>

    </div>
  );
}