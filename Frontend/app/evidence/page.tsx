"use client";

import { useMemo, useState } from "react";

/* =========================================================
   TYPES
========================================================= */

type EvidenceType =
  | "Financial"
  | "Transaction"
  | "Document"
  | "Entity"
  | "Image"
  | "Communication";

type RiskLevel = "High" | "Medium" | "Low";

type EvidenceStatus =
  | "Verified"
  | "Pending"
  | "In Review";

type EvidenceItem = {
  id: string;
  title: string;
  description: string;
  type: EvidenceType;
  sourceDocument: string;
  riskLevel: RiskLevel;
  status: EvidenceStatus;
  dateFound: string;
  investigation: string;
  confidence: number;
  page?: number;
  details: string;
};


/* =========================================================
   INITIAL EVIDENCE DATA
========================================================= */

const initialEvidence: EvidenceItem[] = [
  {
    id: "EV-2026-001",
    title: "Large cash transaction",
    description: "Cash deposit of $50,000 without clear source",
    type: "Financial",
    sourceDocument: "bank_statement.pdf",
    riskLevel: "High",
    status: "Verified",
    dateFound: "Sep 06, 2026",
    investigation: "INV-2026-001",
    confidence: 96,
    page: 12,
    details:
      "A large cash deposit was identified without sufficient supporting documentation or a clearly documented source of funds.",
  },

  {
    id: "EV-2026-002",
    title: "Offshore payment",
    description: "Payment to Cayman Islands entity",
    type: "Transaction",
    sourceDocument: "transactions.xlsx",
    riskLevel: "High",
    status: "Pending",
    dateFound: "Sep 05, 2026",
    investigation: "INV-2026-001",
    confidence: 93,
    details:
      "A transaction was identified involving an offshore entity and requires additional verification.",
  },

  {
    id: "EV-2026-003",
    title: "Suspicious invoice",
    description: "Invoice with inflated amount",
    type: "Document",
    sourceDocument: "invoice_001.pdf",
    riskLevel: "Medium",
    status: "Verified",
    dateFound: "Sep 05, 2026",
    investigation: "INV-2026-002",
    confidence: 91,
    page: 5,
    details:
      "The invoice amount appears inconsistent with the available transaction records and requires further review.",
  },

  {
    id: "EV-2026-004",
    title: "Related party match",
    description: "Shared address with known entity",
    type: "Entity",
    sourceDocument: "vendor_list.csv",
    riskLevel: "Medium",
    status: "In Review",
    dateFound: "Sep 04, 2026",
    investigation: "INV-2026-003",
    confidence: 89,
    details:
      "Entity information suggests a possible relationship between the vendor and another known organization.",
  },

  {
    id: "EV-2026-005",
    title: "Contract irregularity",
    description: "Missing signature and date",
    type: "Document",
    sourceDocument: "contract.docx",
    riskLevel: "High",
    status: "Pending",
    dateFound: "Sep 03, 2026",
    investigation: "INV-2026-004",
    confidence: 87,
    page: 8,
    details:
      "The contract contains missing execution information that may affect the reliability of the document.",
  },

  {
    id: "EV-2026-006",
    title: "Multiple small transfers",
    description: "Structuring pattern detected",
    type: "Transaction",
    sourceDocument: "payment_history.csv",
    riskLevel: "Medium",
    status: "Verified",
    dateFound: "Sep 02, 2026",
    investigation: "INV-2026-005",
    confidence: 94,
    details:
      "Several small transfers appear to follow a recurring pattern that warrants investigation.",
  },

  {
    id: "EV-2026-007",
    title: "Image with sensitive data",
    description: "ID document found",
    type: "Image",
    sourceDocument: "id_document.jpg",
    riskLevel: "Low",
    status: "Verified",
    dateFound: "Sep 01, 2026",
    investigation: "INV-2026-006",
    confidence: 98,
    details:
      "An image containing identity-related information was identified within the investigation documents.",
  },

  {
    id: "EV-2026-008",
    title: "Email communication",
    description: "Discussion about fund transfer",
    type: "Communication",
    sourceDocument: "email_thread.eml",
    riskLevel: "Medium",
    status: "In Review",
    dateFound: "Aug 30, 2026",
    investigation: "INV-2026-007",
    confidence: 84,
    details:
      "Communication contains references to a financial transfer and requires contextual review.",
  },

  {
    id: "EV-2026-009",
    title: "Unusual vendor payment",
    description: "Payment exceeds historical average",
    type: "Financial",
    sourceDocument: "vendor_payments.xlsx",
    riskLevel: "Medium",
    status: "Pending",
    dateFound: "Aug 29, 2026",
    investigation: "INV-2026-008",
    confidence: 88,
    details:
      "The payment amount significantly differs from the historical transaction pattern.",
  },

  {
    id: "EV-2026-010",
    title: "Duplicate invoice reference",
    description: "Repeated invoice identifier detected",
    type: "Document",
    sourceDocument: "invoice_archive.pdf",
    riskLevel: "Low",
    status: "Verified",
    dateFound: "Aug 28, 2026",
    investigation: "INV-2026-008",
    confidence: 95,
    page: 21,
    details:
      "The same invoice reference appears more than once in the available records.",
  },
];


/* =========================================================
   MAIN PAGE
========================================================= */

export default function EvidenceCenterPage() {

  const [evidence, setEvidence] =
    useState<EvidenceItem[]>(initialEvidence);

  const [selectedEvidence, setSelectedEvidence] =
    useState<EvidenceItem>(initialEvidence[0]);

  const [search, setSearch] = useState("");

  const [typeFilter, setTypeFilter] =
    useState("All");

  const [riskFilter, setRiskFilter] =
    useState("All");

  const [statusFilter, setStatusFilter] =
    useState("All");

  const [dateFilter, setDateFilter] =
    useState("");

  const [currentPage, setCurrentPage] =
    useState(1);

  const [activePreviewTab, setActivePreviewTab] =
    useState("Overview");

  const [activeBottomTab, setActiveBottomTab] =
    useState("Recent Evidence");

  const [showAddModal, setShowAddModal] =
    useState(false);

  const [showDetailsModal, setShowDetailsModal] =
    useState(false);

  const [showReportMessage, setShowReportMessage] =
    useState(false);

  const [newTitle, setNewTitle] =
    useState("");

  const [newDescription, setNewDescription] =
    useState("");

  const [newType, setNewType] =
    useState<EvidenceType>("Financial");

  const [newRisk, setNewRisk] =
    useState<RiskLevel>("Medium");


  /* =========================================================
     KPI CALCULATIONS
  ========================================================= */

  const totalEvidence = evidence.length;

  const documentSources = new Set(
    evidence.map((item) => item.sourceDocument)
  ).size;

  const highRiskEvidence =
    evidence.filter(
      (item) => item.riskLevel === "High"
    ).length;

  const verifiedEvidence =
    evidence.filter(
      (item) => item.status === "Verified"
    ).length;

  const pendingReview =
    evidence.filter(
      (item) =>
        item.status === "Pending" ||
        item.status === "In Review"
    ).length;


  /* =========================================================
     FILTER
  ========================================================= */

  const filteredEvidence = useMemo(() => {

    return evidence.filter((item) => {

      const query = search.toLowerCase();

      const matchesSearch =
        item.id.toLowerCase().includes(query) ||
        item.title.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query) ||
        item.sourceDocument.toLowerCase().includes(query) ||
        item.investigation.toLowerCase().includes(query);

      const matchesType =
        typeFilter === "All" ||
        item.type === typeFilter;

      const matchesRisk =
        riskFilter === "All" ||
        item.riskLevel === riskFilter;

      const matchesStatus =
        statusFilter === "All" ||
        item.status === statusFilter;

      const matchesDate =
        !dateFilter ||
        item.dateFound
          .toLowerCase()
          .includes(dateFilter.toLowerCase());

      return (
        matchesSearch &&
        matchesType &&
        matchesRisk &&
        matchesStatus &&
        matchesDate
      );
    });

  }, [
    evidence,
    search,
    typeFilter,
    riskFilter,
    statusFilter,
    dateFilter,
  ]);


  /* =========================================================
     PAGINATION
  ========================================================= */

  const itemsPerPage = 8;

  const totalPages = Math.max(
    1,
    Math.ceil(
      filteredEvidence.length /
        itemsPerPage
    )
  );

  const safePage = Math.min(
    currentPage,
    totalPages
  );

  const startIndex =
    (safePage - 1) * itemsPerPage;

  const visibleEvidence =
    filteredEvidence.slice(
      startIndex,
      startIndex + itemsPerPage
    );


  /* =========================================================
     RESET FILTERS
  ========================================================= */

  const resetFilters = () => {
    setSearch("");
    setTypeFilter("All");
    setRiskFilter("All");
    setStatusFilter("All");
    setDateFilter("");
    setCurrentPage(1);
  };


  /* =========================================================
     ADD EVIDENCE
  ========================================================= */

  const handleAddEvidence = () => {

    if (!newTitle.trim()) return;

    const newEvidence: EvidenceItem = {
      id: `EV-2026-${String(
        evidence.length + 1
      ).padStart(3, "0")}`,

      title: newTitle,

      description:
        newDescription ||
        "New evidence item added to the investigation.",

      type: newType,

      sourceDocument: "manual_entry",

      riskLevel: newRisk,

      status: "In Review",

      dateFound: "Just now",

      investigation: "INV-2026-001",

      confidence: 0,

      details:
        "This evidence was manually added from the Evidence Center and is waiting for verification.",
    };

    setEvidence((previous) => [
      newEvidence,
      ...previous,
    ]);

    setSelectedEvidence(newEvidence);

    setNewTitle("");
    setNewDescription("");
    setNewType("Financial");
    setNewRisk("Medium");

    setShowAddModal(false);
    setCurrentPage(1);
  };


  /* =========================================================
     EXPORT EVIDENCE
  ========================================================= */

  const handleExport = () => {

    const exportData =
      evidence.map((item) => ({
        id: item.id,
        title: item.title,
        type: item.type,
        source: item.sourceDocument,
        risk: item.riskLevel,
        status: item.status,
        date: item.dateFound,
      }));

    const blob = new Blob(
      [
        JSON.stringify(
          exportData,
          null,
          2
        ),
      ],
      {
        type: "application/json",
      }
    );

    const url =
      URL.createObjectURL(blob);

    const link =
      document.createElement("a");

    link.href = url;
    link.download =
      "evidence-export.json";

    link.click();

    URL.revokeObjectURL(url);
  };


  /* =========================================================
     DOWNLOAD SELECTED
  ========================================================= */

  const handleDownload = () => {

    const content = `
Evidence ID: ${selectedEvidence.id}

Title:
${selectedEvidence.title}

Description:
${selectedEvidence.description}

Type:
${selectedEvidence.type}

Risk:
${selectedEvidence.riskLevel}

Status:
${selectedEvidence.status}

Source Document:
${selectedEvidence.sourceDocument}

Investigation:
${selectedEvidence.investigation}

Confidence:
${selectedEvidence.confidence}%

Details:
${selectedEvidence.details}
`;

    const blob = new Blob(
      [content],
      {
        type: "text/plain",
      }
    );

    const url =
      URL.createObjectURL(blob);

    const link =
      document.createElement("a");

    link.href = url;

    link.download =
      `${selectedEvidence.id}.txt`;

    link.click();

    URL.revokeObjectURL(url);
  };


  return (
    <div className="min-h-screen bg-[#f5f8fc] p-5 lg:p-7">

      {/* =====================================================
          TOP HEADER
      ====================================================== */}

      <div className="mb-6 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">

        <div>

          <div className="mb-2 flex items-center gap-2 text-sm text-slate-500">
            <span className="text-lg">←</span>
            <span>Evidence Center</span>
          </div>

          <div className="flex items-start gap-3">

            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-2xl text-blue-600">
              ◉
            </div>

            <div>

              <h1 className="text-3xl font-bold tracking-tight text-slate-900">
                Evidence Center
              </h1>

              <p className="mt-1 text-sm text-slate-500">
                Manage and analyze extracted evidence from your documents
              </p>

            </div>

          </div>

        </div>


        <div className="flex items-center gap-3">

          <button
            onClick={handleExport}
            className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-600"
          >
            ↓ Export Evidence
          </button>

          <button
            onClick={() =>
              setShowAddModal(true)
            }
            className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
          >
            + Add Evidence
          </button>

        </div>

      </div>


      {/* =====================================================
          KPI CARDS
      ====================================================== */}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-5">

        <MetricCard
          title="Total Evidence"
          value={totalEvidence}
          subtitle="↑ 12% from last month"
          icon="◉"
          iconClass="bg-blue-50 text-blue-600"
          subtitleClass="text-emerald-600"
        />

        <MetricCard
          title="Document Sources"
          value={documentSources}
          subtitle="From 12 investigations"
          icon="▤"
          iconClass="bg-blue-50 text-blue-600"
          subtitleClass="text-slate-500"
        />

        <MetricCard
          title="High Risk Evidence"
          value={highRiskEvidence}
          subtitle="↑ Needs immediate review"
          icon="!"
          iconClass="bg-red-50 text-red-600"
          subtitleClass="text-red-500"
        />

        <MetricCard
          title="Verified Evidence"
          value={verifiedEvidence}
          subtitle="✓ 68% verified"
          icon="✓"
          iconClass="bg-emerald-50 text-emerald-600"
          subtitleClass="text-emerald-600"
        />

        <MetricCard
          title="Pending Review"
          value={pendingReview}
          subtitle="In review queue"
          icon="◷"
          iconClass="bg-amber-50 text-amber-600"
          subtitleClass="text-amber-600"
        />

      </div>


      {/* =====================================================
          FILTER BAR
      ====================================================== */}

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">

        <div className="grid grid-cols-1 gap-3 xl:grid-cols-[1.8fr_0.7fr_0.8fr_0.8fr_1fr_auto]">

          <div className="relative">

            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg text-slate-400">
              ⌕
            </span>

            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search evidence, keywords, entities, content..."
              className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-4 text-sm text-slate-700 outline-none transition focus:border-blue-400"
            />

          </div>


          <select
            value={typeFilter}
            onChange={(event) => {
              setTypeFilter(event.target.value);
              setCurrentPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 outline-none"
          >
            <option value="All">
              All Types
            </option>
            <option value="Financial">
              Financial
            </option>
            <option value="Transaction">
              Transaction
            </option>
            <option value="Document">
              Document
            </option>
            <option value="Entity">
              Entity
            </option>
            <option value="Image">
              Image
            </option>
            <option value="Communication">
              Communication
            </option>
          </select>


          <select
            value={riskFilter}
            onChange={(event) => {
              setRiskFilter(event.target.value);
              setCurrentPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 outline-none"
          >
            <option value="All">
              All Risk Levels
            </option>
            <option value="High">
              High
            </option>
            <option value="Medium">
              Medium
            </option>
            <option value="Low">
              Low
            </option>
          </select>


          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setCurrentPage(1);
            }}
            className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 outline-none"
          >
            <option value="All">
              All Status
            </option>
            <option value="Verified">
              Verified
            </option>
            <option value="Pending">
              Pending
            </option>
            <option value="In Review">
              In Review
            </option>
          </select>


          <input
            value={dateFilter}
            onChange={(event) => {
              setDateFilter(event.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search date..."
            className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 outline-none focus:border-blue-400"
          />


          <button
            onClick={resetFilters}
            className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Reset
          </button>

        </div>

      </div>


      {/* =====================================================
          MAIN CONTENT
      ====================================================== */}

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_390px]">


        {/* ===================================================
            EVIDENCE TABLE
        ==================================================== */}

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

          <div className="overflow-x-auto">

            <table className="w-full min-w-[1000px]">

              <thead>

                <tr className="border-b border-slate-200 bg-slate-50">

                  <th className="w-10 px-4 py-4">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-slate-300"
                    />
                  </th>

                  <th className="px-3 py-4 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Evidence ID
                  </th>

                  <th className="px-3 py-4 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Title / Description
                  </th>

                  <th className="px-3 py-4 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Type
                  </th>

                  <th className="px-3 py-4 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Source Document
                  </th>

                  <th className="px-3 py-4 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Risk Level
                  </th>

                  <th className="px-3 py-4 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Status
                  </th>

                  <th className="px-3 py-4 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Date Found
                  </th>

                  <th className="px-3 py-4 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Actions
                  </th>

                </tr>

              </thead>


              <tbody>

                {visibleEvidence.map(
                  (item) => (

                    <tr
                      key={item.id}
                      onClick={() =>
                        setSelectedEvidence(item)
                      }
                      className={`cursor-pointer border-b border-slate-100 transition hover:bg-blue-50/40 ${
                        selectedEvidence.id ===
                        item.id
                          ? "bg-blue-50/50"
                          : ""
                      }`}
                    >

                      <td className="px-4 py-4">

                        <input
                          type="checkbox"
                          onClick={(event) =>
                            event.stopPropagation()
                          }
                          className="h-4 w-4 rounded border-slate-300"
                        />

                      </td>


                      <td className="px-3 py-4">

                        <span className="text-xs font-semibold text-slate-700">
                          {item.id}
                        </span>

                      </td>


                      <td className="px-3 py-4">

                        <div className="max-w-[220px]">

                          <p className="truncate text-sm font-semibold text-slate-800">
                            {item.title}
                          </p>

                          <p className="mt-1 text-xs leading-4 text-slate-400">
                            {item.description}
                          </p>

                        </div>

                      </td>


                      <td className="px-3 py-4">

                        <TypeBadge
                          type={item.type}
                        />

                      </td>


                      <td className="px-3 py-4">

                        <span className="text-xs font-medium text-slate-600">
                          {item.sourceDocument}
                        </span>

                      </td>


                      <td className="px-3 py-4">

                        <RiskBadge
                          risk={item.riskLevel}
                        />

                      </td>


                      <td className="px-3 py-4">

                        <StatusBadge
                          status={item.status}
                        />

                      </td>


                      <td className="px-3 py-4">

                        <span className="whitespace-nowrap text-xs text-slate-500">
                          {item.dateFound}
                        </span>

                      </td>


                      <td className="px-3 py-4 text-right">

                        <button
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedEvidence(item);
                          }}
                          className="rounded-lg px-2 py-1 text-lg font-bold text-slate-400 hover:bg-slate-100 hover:text-blue-600"
                        >
                          ⋯
                        </button>

                      </td>

                    </tr>

                  )
                )}

              </tbody>

            </table>

          </div>


          {/* EMPTY */}

          {visibleEvidence.length === 0 && (

            <div className="px-6 py-16 text-center">

              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-xl text-slate-400">
                ◉
              </div>

              <h3 className="mt-4 font-semibold text-slate-800">
                No evidence found
              </h3>

              <p className="mt-1 text-sm text-slate-500">
                Try changing your search or filters.
              </p>

            </div>

          )}


          {/* =================================================
              PAGINATION
          ================================================== */}

          <div className="flex flex-col gap-4 border-t border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">

            <p className="text-xs text-slate-500">

              Showing{" "}

              {filteredEvidence.length === 0
                ? 0
                : startIndex + 1}

              {" "}to{" "}

              {Math.min(
                startIndex +
                  itemsPerPage,
                filteredEvidence.length
              )}

              {" "}of{" "}

              {filteredEvidence.length}

              {" "}evidence items

            </p>


            <div className="flex items-center gap-1">

              <button
                disabled={safePage === 1}
                onClick={() =>
                  setCurrentPage(
                    (page) =>
                      Math.max(
                        1,
                        page - 1
                      )
                  )
                }
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-500 disabled:opacity-40"
              >
                ‹
              </button>


              {Array.from(
                {
                  length: Math.min(
                    totalPages,
                    5
                  ),
                },
                (_, index) =>
                  index + 1
              ).map((page) => (

                <button
                  key={page}
                  onClick={() =>
                    setCurrentPage(page)
                  }
                  className={`rounded-lg px-3 py-2 text-sm font-semibold ${
                    safePage === page
                      ? "bg-blue-600 text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {page}
                </button>

              ))}


              {totalPages > 5 && (
                <>
                  <span className="px-2 text-slate-400">
                    ...
                  </span>

                  <button
                    onClick={() =>
                      setCurrentPage(
                        totalPages
                      )
                    }
                    className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    {totalPages}
                  </button>
                </>
              )}


              <button
                disabled={
                  safePage === totalPages
                }
                onClick={() =>
                  setCurrentPage(
                    (page) =>
                      Math.min(
                        totalPages,
                        page + 1
                      )
                  )
                }
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-500 disabled:opacity-40"
              >
                ›
              </button>

            </div>

          </div>

        </div>


        {/* ===================================================
            RIGHT PREVIEW
        ==================================================== */}

        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">

          {/* PREVIEW HEADER */}

          <div className="border-b border-slate-200 px-5 pt-5">

            <div className="flex items-center justify-between">

              <h2 className="font-bold text-slate-900">
                Evidence Preview
              </h2>

              <button className="text-slate-400 hover:text-blue-600">
                ⛶
              </button>

            </div>


            {/* TABS */}

            <div className="mt-5 flex gap-6">

              {[
                "Overview",
                "Content",
                "Source",
                "Analysis",
              ].map((tab) => (

                <button
                  key={tab}
                  onClick={() =>
                    setActivePreviewTab(tab)
                  }
                  className={`border-b-2 pb-3 text-xs font-semibold ${
                    activePreviewTab === tab
                      ? "border-blue-600 text-blue-600"
                      : "border-transparent text-slate-400"
                  }`}
                >
                  {tab}
                </button>

              ))}

            </div>

          </div>


          {/* PREVIEW CONTENT */}

          <div className="p-5">

            <div className="flex items-start justify-between">

              <div className="flex items-center gap-3">

                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  ▤
                </div>

                <div>

                  <p className="text-xs font-semibold text-slate-500">
                    {selectedEvidence.id}
                  </p>

                  <h3 className="mt-1 text-sm font-bold text-slate-900">
                    {selectedEvidence.title}
                  </h3>

                </div>

              </div>


              <RiskBadge
                risk={selectedEvidence.riskLevel}
              />

            </div>


            <p className="mt-4 text-sm leading-6 text-slate-500">
              {selectedEvidence.description}
            </p>


            {/* OVERVIEW */}

            {activePreviewTab ===
              "Overview" && (

              <>

                <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">

                  <PreviewDetail
                    label="Type"
                    value={selectedEvidence.type}
                  />

                  <PreviewDetail
                    label="Status"
                    value={selectedEvidence.status}
                  />

                  <PreviewDetail
                    label="Date Found"
                    value={selectedEvidence.dateFound}
                  />

                  <PreviewDetail
                    label="Source Document"
                    value={selectedEvidence.sourceDocument}
                  />

                  <PreviewDetail
                    label="Investigation"
                    value={selectedEvidence.investigation}
                  />

                  <PreviewDetail
                    label="Confidence"
                    value={`${selectedEvidence.confidence}%`}
                    last
                  />

                </div>


                {/* RISK ANALYSIS */}

                <div className="mt-5">

                  <h3 className="text-sm font-bold text-slate-900">
                    Risk Analysis
                  </h3>

                  <div
                    className={`mt-3 rounded-xl border p-4 ${
                      selectedEvidence.riskLevel ===
                      "High"
                        ? "border-red-100 bg-red-50"
                        : selectedEvidence.riskLevel ===
                          "Medium"
                        ? "border-amber-100 bg-amber-50"
                        : "border-emerald-100 bg-emerald-50"
                    }`}
                  >

                    <div className="flex gap-3">

                      <div className="text-lg">
                        ⚠
                      </div>

                      <div>

                        <p
                          className={`text-sm font-bold ${
                            selectedEvidence.riskLevel ===
                            "High"
                              ? "text-red-600"
                              : selectedEvidence.riskLevel ===
                                "Medium"
                              ? "text-amber-600"
                              : "text-emerald-600"
                          }`}
                        >
                          {selectedEvidence.riskLevel} Risk
                        </p>

                        <p className="mt-1 text-xs leading-5 text-slate-600">
                          {selectedEvidence.details}
                        </p>

                      </div>

                    </div>

                  </div>

                </div>


                {/* QUICK ACTIONS */}

                <div className="mt-5">

                  <h3 className="text-sm font-bold text-slate-900">
                    Quick Actions
                  </h3>

                  <div className="mt-3 grid grid-cols-3 gap-2">

                    <button
                      onClick={() =>
                        setShowDetailsModal(true)
                      }
                      className="rounded-xl border border-blue-200 bg-blue-600 px-2 py-3 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      ◉
                      <span className="mt-1 block">
                        View Details
                      </span>
                    </button>

                    <button
                      onClick={handleDownload}
                      className="rounded-xl border border-slate-200 bg-white px-2 py-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      ↓
                      <span className="mt-1 block">
                        Download
                      </span>
                    </button>

                    <button
                      onClick={() =>
                        setShowReportMessage(
                          true
                        )
                      }
                      className="rounded-xl border border-slate-200 bg-white px-2 py-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      □
                      <span className="mt-1 block">
                        Add to Report
                      </span>
                    </button>

                  </div>

                </div>

              </>
            )}


            {/* CONTENT TAB */}

            {activePreviewTab ===
              "Content" && (

              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">

                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Extracted Content
                </p>

                <p className="mt-3 text-sm leading-7 text-slate-700">
                  {selectedEvidence.details}
                </p>

                <div className="mt-4 rounded-lg bg-white p-3 text-xs text-slate-500">
                  Source:
                  {" "}
                  {selectedEvidence.sourceDocument}

                  {selectedEvidence.page
                    ? ` · Page ${selectedEvidence.page}`
                    : ""}
                </div>

              </div>

            )}


            {/* SOURCE TAB */}

            {activePreviewTab ===
              "Source" && (

              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">

                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Source Information
                </p>

                <div className="mt-4 space-y-4">

                  <PreviewDetail
                    label="Source Document"
                    value={
                      selectedEvidence.sourceDocument
                    }
                  />

                  <PreviewDetail
                    label="Investigation"
                    value={
                      selectedEvidence.investigation
                    }
                  />

                  <PreviewDetail
                    label="Date Found"
                    value={
                      selectedEvidence.dateFound
                    }
                  />

                  <PreviewDetail
                    label="Location"
                    value={
                      selectedEvidence.page
                        ? `Page ${selectedEvidence.page}`
                        : "Document record"
                    }
                    last
                  />

                </div>

              </div>

            )}


            {/* ANALYSIS TAB */}

            {activePreviewTab ===
              "Analysis" && (

              <div className="mt-5">

                <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">

                  <p className="text-sm font-bold text-blue-700">
                    Evidence Confidence
                  </p>

                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-white">

                    <div
                      className="h-full rounded-full bg-blue-600"
                      style={{
                        width: `${selectedEvidence.confidence}%`,
                      }}
                    />

                  </div>

                  <div className="mt-2 flex justify-between">

                    <span className="text-xs text-slate-500">
                      Analysis confidence
                    </span>

                    <span className="text-xs font-bold text-blue-700">
                      {selectedEvidence.confidence}%
                    </span>

                  </div>

                </div>


                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">

                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Analytical Summary
                  </p>

                  <p className="mt-3 text-sm leading-6 text-slate-600">
                    {selectedEvidence.details}
                  </p>

                </div>

              </div>

            )}

          </div>

        </div>

      </div>


      {/* =====================================================
          BOTTOM RECENT EVIDENCE SECTION
      ====================================================== */}

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        {/* TABS */}

        <div className="flex flex-col gap-4 border-b border-slate-200 pb-3 md:flex-row md:items-center md:justify-between">

          <div className="flex gap-6 overflow-x-auto">

            {[
              "Recent Evidence",
              "AI Findings",
              "Unlinked Items",
              "Review Queue",
            ].map((tab) => (

              <button
                key={tab}
                onClick={() =>
                  setActiveBottomTab(tab)
                }
                className={`whitespace-nowrap border-b-2 pb-3 text-sm font-semibold ${
                  activeBottomTab === tab
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-slate-400"
                }`}
              >
                {tab}
              </button>

            ))}

          </div>


          <button className="rounded-lg border border-blue-100 px-3 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-50">
            ⚙ Advanced Filters
          </button>

        </div>


        {/* RECENT EVIDENCE */}

        {activeBottomTab ===
          "Recent Evidence" && (

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">

            {evidence
              .slice(0, 5)
              .map((item) => (

                <button
                  key={item.id}
                  onClick={() =>
                    setSelectedEvidence(item)
                  }
                  className="group rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md"
                >

                  <div className="flex items-start justify-between">

                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-xl text-xs font-bold ${getTypeIconClass(
                        item.type
                      )}`}
                    >
                      {getTypeShortName(
                        item.type
                      )}
                    </div>

                    <RiskBadge
                      risk={item.riskLevel}
                    />

                  </div>


                  <p className="mt-4 truncate text-sm font-bold text-slate-800">
                    {item.sourceDocument}
                  </p>

                  <p className="mt-2 min-h-[40px] text-xs leading-5 text-slate-500">
                    {item.description}
                  </p>


                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">

                    <span className="text-[11px] text-slate-400">
                      {item.confidence
                        ? `${item.confidence}% confidence`
                        : "New"}
                    </span>

                    <span className="text-[11px] text-slate-400">
                      {item.dateFound}
                    </span>

                  </div>

                </button>

              ))}

          </div>

        )}


        {/* AI FINDINGS */}

        {activeBottomTab ===
          "AI Findings" && (

          <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50 p-5">

            <div className="flex items-start gap-4">

              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white">
                ✦
              </div>

              <div>

                <h3 className="font-bold text-slate-900">
                  AI Findings
                </h3>

                <p className="mt-1 text-sm text-slate-600">
                  Potentially important evidence has been
                  identified across the current investigation.
                </p>

                <div className="mt-4 space-y-2">

                  <Finding text="Large cash transaction requires source verification." />

                  <Finding text="Offshore payment is connected to a high-risk entity." />

                  <Finding text="Multiple small transfers show a recurring pattern." />

                </div>

              </div>

            </div>

          </div>

        )}


        {/* UNLINKED */}

        {activeBottomTab ===
          "Unlinked Items" && (

          <div className="mt-5 rounded-xl border border-amber-100 bg-amber-50 p-5">

            <h3 className="font-bold text-slate-900">
              Unlinked Evidence
            </h3>

            <p className="mt-1 text-sm text-slate-600">
              Evidence items that have not yet been connected
              to another investigation entity.
            </p>

            <div className="mt-4 grid gap-3 md:grid-cols-3">

              <UnlinkedItem
                name="invoice_001.pdf"
                type="Document"
              />

              <UnlinkedItem
                name="payment_history.csv"
                type="Transaction"
              />

              <UnlinkedItem
                name="email_thread.eml"
                type="Communication"
              />

            </div>

          </div>

        )}


        {/* REVIEW QUEUE */}

        {activeBottomTab ===
          "Review Queue" && (

          <div className="mt-5 rounded-xl border border-red-100 bg-red-50 p-5">

            <div className="flex items-center justify-between">

              <div>

                <h3 className="font-bold text-slate-900">
                  Evidence Review Queue
                </h3>

                <p className="mt-1 text-sm text-slate-600">
                  Evidence requiring investigator attention.
                </p>

              </div>

              <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-600">
                {pendingReview} items
              </span>

            </div>

          </div>

        )}

      </div>


      {/* =====================================================
          RELATED EVIDENCE
      ====================================================== */}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">

          <div className="flex items-center justify-between">

            <div>

              <h2 className="font-bold text-slate-900">
                Evidence Intelligence
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                Relationship and risk overview
              </p>

            </div>

            <span className="rounded-lg bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-600">
              Live Analysis
            </span>

          </div>


          <div className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-4">

            <InsightBox
              title="High Risk"
              value={String(highRiskEvidence)}
              subtitle="Immediate attention"
              className="bg-red-50"
              valueClass="text-red-600"
            />

            <InsightBox
              title="Verified"
              value={String(verifiedEvidence)}
              subtitle="Trusted evidence"
              className="bg-emerald-50"
              valueClass="text-emerald-600"
            />

            <InsightBox
              title="In Review"
              value={String(
                evidence.filter(
                  (item) =>
                    item.status ===
                    "In Review"
                ).length
              )}
              subtitle="Investigator review"
              className="bg-blue-50"
              valueClass="text-blue-600"
            />

            <InsightBox
              title="Confidence"
              value={
                evidence.length
                  ? `${Math.round(
                      evidence.reduce(
                        (sum, item) =>
                          sum +
                          item.confidence,
                        0
                      ) /
                        evidence.length
                    )}%`
                  : "0%"
              }
              subtitle="Average score"
              className="bg-violet-50"
              valueClass="text-violet-600"
            />

          </div>

        </div>


        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

          <div className="flex items-center justify-between">

            <h2 className="font-bold text-slate-900">
              Related Evidence
            </h2>

            <button className="text-xs font-semibold text-blue-600">
              View All
            </button>

          </div>


          <div className="mt-4 space-y-3">

            {evidence
              .slice(3, 6)
              .map((item) => (

                <button
                  key={item.id}
                  onClick={() =>
                    setSelectedEvidence(item)
                  }
                  className="flex w-full items-center gap-3 rounded-xl border border-slate-100 p-3 text-left hover:bg-slate-50"
                >

                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-xs font-bold text-blue-600">
                    {getTypeShortName(
                      item.type
                    )}
                  </div>

                  <div className="min-w-0 flex-1">

                    <p className="truncate text-xs font-bold text-slate-800">
                      {item.id}
                    </p>

                    <p className="mt-1 truncate text-xs text-slate-400">
                      {item.title}
                    </p>

                  </div>

                  <RiskBadge
                    risk={item.riskLevel}
                  />

                </button>

              ))}

          </div>

        </div>

      </div>


      {/* =====================================================
          ADD EVIDENCE MODAL
      ====================================================== */}

      {showAddModal && (

        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-5">

          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">

            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-5">

              <div>

                <h2 className="text-lg font-bold text-slate-900">
                  Add Evidence
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Add a new evidence item to the workspace.
                </p>

              </div>

              <button
                onClick={() =>
                  setShowAddModal(false)
                }
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200"
              >
                ×
              </button>

            </div>


            <div className="space-y-4 p-6">

              <div>

                <label className="mb-2 block text-xs font-semibold text-slate-600">
                  Evidence Title
                </label>

                <input
                  value={newTitle}
                  onChange={(event) =>
                    setNewTitle(
                      event.target.value
                    )
                  }
                  placeholder="e.g. Unusual payment"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400"
                />

              </div>


              <div>

                <label className="mb-2 block text-xs font-semibold text-slate-600">
                  Description
                </label>

                <textarea
                  value={newDescription}
                  onChange={(event) =>
                    setNewDescription(
                      event.target.value
                    )
                  }
                  rows={4}
                  placeholder="Describe the evidence..."
                  className="w-full resize-none rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-400"
                />

              </div>


              <div className="grid grid-cols-2 gap-4">

                <div>

                  <label className="mb-2 block text-xs font-semibold text-slate-600">
                    Type
                  </label>

                  <select
                    value={newType}
                    onChange={(event) =>
                      setNewType(
                        event.target.value as EvidenceType
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none"
                  >
                    <option value="Financial">
                      Financial
                    </option>
                    <option value="Transaction">
                      Transaction
                    </option>
                    <option value="Document">
                      Document
                    </option>
                    <option value="Entity">
                      Entity
                    </option>
                    <option value="Image">
                      Image
                    </option>
                    <option value="Communication">
                      Communication
                    </option>
                  </select>

                </div>


                <div>

                  <label className="mb-2 block text-xs font-semibold text-slate-600">
                    Risk Level
                  </label>

                  <select
                    value={newRisk}
                    onChange={(event) =>
                      setNewRisk(
                        event.target.value as RiskLevel
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none"
                  >
                    <option value="High">
                      High
                    </option>
                    <option value="Medium">
                      Medium
                    </option>
                    <option value="Low">
                      Low
                    </option>
                  </select>

                </div>

              </div>

            </div>


            <div className="flex justify-end gap-3 border-t border-slate-200 px-6 py-4">

              <button
                onClick={() =>
                  setShowAddModal(false)
                }
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>

              <button
                onClick={handleAddEvidence}
                disabled={!newTitle.trim()}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                Add Evidence
              </button>

            </div>

          </div>

        </div>

      )}


      {/* =====================================================
          DETAILS MODAL
      ====================================================== */}

      {showDetailsModal && (

        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-5">

          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">

            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-5">

              <div>

                <p className="text-xs font-semibold text-blue-600">
                  {selectedEvidence.id}
                </p>

                <h2 className="mt-1 text-xl font-bold text-slate-900">
                  {selectedEvidence.title}
                </h2>

              </div>

              <button
                onClick={() =>
                  setShowDetailsModal(false)
                }
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-500"
              >
                ×
              </button>

            </div>


            <div className="space-y-5 p-6">

              <div className="grid grid-cols-2 gap-4 md:grid-cols-3">

                <DetailBox
                  label="Type"
                  value={selectedEvidence.type}
                />

                <DetailBox
                  label="Risk"
                  value={selectedEvidence.riskLevel}
                />

                <DetailBox
                  label="Status"
                  value={selectedEvidence.status}
                />

                <DetailBox
                  label="Source"
                  value={selectedEvidence.sourceDocument}
                />

                <DetailBox
                  label="Investigation"
                  value={selectedEvidence.investigation}
                />

                <DetailBox
                  label="Confidence"
                  value={`${selectedEvidence.confidence}%`}
                />

              </div>


              <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">

                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Evidence Description
                </p>

                <p className="mt-3 text-sm leading-7 text-slate-700">
                  {selectedEvidence.description}
                </p>

              </div>


              <div className="rounded-xl border border-red-100 bg-red-50 p-5">

                <p className="text-sm font-bold text-red-600">
                  Risk Analysis
                </p>

                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {selectedEvidence.details}
                </p>

              </div>

            </div>


            <div className="flex justify-end border-t border-slate-200 px-6 py-4">

              <button
                onClick={() =>
                  setShowDetailsModal(false)
                }
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
              >
                Close
              </button>

            </div>

          </div>

        </div>

      )}


      {/* =====================================================
          REPORT TOAST
      ====================================================== */}

      {showReportMessage && (

        <div className="fixed bottom-6 right-6 z-[60] rounded-xl border border-emerald-200 bg-white px-5 py-4 shadow-xl">

          <div className="flex items-center gap-3">

            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              ✓
            </div>

            <div>

              <p className="text-sm font-bold text-slate-800">
                Added to report
              </p>

              <p className="mt-1 text-xs text-slate-500">
                Evidence has been added to the report workspace.
              </p>

            </div>

            <button
              onClick={() =>
                setShowReportMessage(false)
              }
              className="ml-3 text-slate-400"
            >
              ×
            </button>

          </div>

        </div>

      )}

    </div>
  );
}


/* =========================================================
   METRIC CARD
========================================================= */

function MetricCard({
  title,
  value,
  subtitle,
  icon,
  iconClass,
  subtitleClass,
}: {
  title: string;
  value: number;
  subtitle: string;
  icon: string;
  iconClass: string;
  subtitleClass: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

      <div
        className={`flex h-11 w-11 items-center justify-center rounded-xl text-xl font-bold ${iconClass}`}
      >
        {icon}
      </div>

      <p className="mt-4 text-xs font-medium text-slate-500">
        {title}
      </p>

      <p className="mt-1 text-3xl font-bold text-slate-900">
        {value}
      </p>

      <p
        className={`mt-1 text-xs font-medium ${subtitleClass}`}
      >
        {subtitle}
      </p>

    </div>
  );
}


/* =========================================================
   TYPE BADGE
========================================================= */

function TypeBadge({
  type,
}: {
  type: EvidenceType;
}) {

  const classes = {
    Financial:
      "bg-sky-50 text-sky-600 border-sky-100",

    Transaction:
      "bg-violet-50 text-violet-600 border-violet-100",

    Document:
      "bg-emerald-50 text-emerald-600 border-emerald-100",

    Entity:
      "bg-blue-50 text-blue-600 border-blue-100",

    Image:
      "bg-pink-50 text-pink-600 border-pink-100",

    Communication:
      "bg-amber-50 text-amber-600 border-amber-100",
  };

  return (
    <span
      className={`inline-flex rounded-full border px-3 py-1 text-[11px] font-semibold ${classes[type]}`}
    >
      {type}
    </span>
  );
}


/* =========================================================
   RISK BADGE
========================================================= */

function RiskBadge({
  risk,
}: {
  risk: RiskLevel;
}) {

  const classes = {
    High:
      "bg-red-50 text-red-600 border-red-100",

    Medium:
      "bg-orange-50 text-orange-600 border-orange-100",

    Low:
      "bg-emerald-50 text-emerald-600 border-emerald-100",
  };

  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-semibold ${classes[risk]}`}
    >
      {risk}
    </span>
  );
}


/* =========================================================
   STATUS BADGE
========================================================= */

function StatusBadge({
  status,
}: {
  status: EvidenceStatus;
}) {

  const classes = {
    Verified:
      "bg-emerald-50 text-emerald-600 border-emerald-100",

    Pending:
      "bg-amber-50 text-amber-600 border-amber-100",

    "In Review":
      "bg-blue-50 text-blue-600 border-blue-100",
  };

  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full border px-3 py-1 text-[11px] font-semibold ${classes[status]}`}
    >
      {status}
    </span>
  );
}


/* =========================================================
   PREVIEW DETAIL
========================================================= */

function PreviewDetail({
  label,
  value,
  last = false,
}: {
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between py-2 ${
        !last
          ? "border-b border-slate-200"
          : ""
      }`}
    >

      <span className="text-xs text-slate-500">
        {label}
      </span>

      <span className="max-w-[190px] truncate text-right text-xs font-semibold text-slate-700">
        {value}
      </span>

    </div>
  );
}


/* =========================================================
   TYPE ICON
========================================================= */

function getTypeIconClass(
  type: EvidenceType
) {

  switch (type) {

    case "Financial":
      return "bg-red-50 text-red-600";

    case "Transaction":
      return "bg-emerald-50 text-emerald-600";

    case "Document":
      return "bg-blue-50 text-blue-600";

    case "Entity":
      return "bg-violet-50 text-violet-600";

    case "Image":
      return "bg-pink-50 text-pink-600";

    case "Communication":
      return "bg-amber-50 text-amber-600";

    default:
      return "bg-slate-100 text-slate-600";
  }
}


/* =========================================================
   TYPE SHORT NAME
========================================================= */

function getTypeShortName(
  type: EvidenceType
) {

  switch (type) {

    case "Financial":
      return "$";

    case "Transaction":
      return "TX";

    case "Document":
      return "DOC";

    case "Entity":
      return "EN";

    case "Image":
      return "IMG";

    case "Communication":
      return "MSG";

    default:
      return "EV";
  }
}


/* =========================================================
   FINDING
========================================================= */

function Finding({
  text,
}: {
  text: string;
}) {
  return (
    <div className="rounded-lg border border-blue-100 bg-white px-4 py-3 text-xs text-slate-600">
      <span className="mr-2 font-bold text-blue-600">
        →
      </span>
      {text}
    </div>
  );
}


/* =========================================================
   UNLINKED ITEM
========================================================= */

function UnlinkedItem({
  name,
  type,
}: {
  name: string;
  type: string;
}) {
  return (
    <div className="rounded-xl border border-amber-100 bg-white p-4">

      <p className="truncate text-xs font-bold text-slate-800">
        {name}
      </p>

      <p className="mt-1 text-xs text-slate-400">
        {type}
      </p>

      <button className="mt-3 text-xs font-semibold text-blue-600">
        Create Link →
      </button>

    </div>
  );
}


/* =========================================================
   INSIGHT BOX
========================================================= */

function InsightBox({
  title,
  value,
  subtitle,
  className,
  valueClass,
}: {
  title: string;
  value: string;
  subtitle: string;
  className: string;
  valueClass: string;
}) {
  return (
    <div
      className={`rounded-xl p-4 ${className}`}
    >

      <p className="text-xs font-semibold text-slate-500">
        {title}
      </p>

      <p
        className={`mt-2 text-2xl font-bold ${valueClass}`}
      >
        {value}
      </p>

      <p className="mt-1 text-[11px] text-slate-500">
        {subtitle}
      </p>

    </div>
  );
}


/* =========================================================
   DETAIL BOX
========================================================= */

function DetailBox({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">

      <p className="text-xs text-slate-400">
        {label}
      </p>

      <p className="mt-1 truncate text-sm font-bold text-slate-700">
        {value}
      </p>

    </div>
  );
}