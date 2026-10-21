"use client";

import {
  ChangeEvent,
  useEffect,
  useMemo,
  useState,
} from "react";

import { useRouter } from "next/navigation";

type RiskLevel = "High" | "Medium" | "Low";

type InvestigationStatus =
  | "Active"
  | "Under Review"
  | "Completed";

type Investigation = {
  id: string;
  title: string;
  description?: string;
  riskLevel: RiskLevel;
  status: InvestigationStatus;
  documents: number;
  createdDate: string;
  lastUpdated: string;
  notes?: string;
};

/*
|--------------------------------------------------------------------------
| Original Investigation Data
|--------------------------------------------------------------------------
| Temporary frontend data.
| Later this will come from FastAPI + PostgreSQL.
|--------------------------------------------------------------------------
*/

const baseInvestigations: Investigation[] = [
  {
    id: "INV-2026-001",
    title: "Unusual Wire Transfer Activity",
    riskLevel: "High",
    status: "Active",
    documents: 24,
    createdDate: "Aug 10, 2026",
    lastUpdated: "Sep 05, 2026",
  },

  {
    id: "INV-2026-002",
    title: "Suspicious Vendor Payments",
    riskLevel: "Medium",
    status: "Under Review",
    documents: 17,
    createdDate: "Aug 15, 2026",
    lastUpdated: "Sep 04, 2026",
  },

  {
    id: "INV-2026-003",
    title: "Employee Expense Fraud",
    riskLevel: "High",
    status: "Active",
    documents: 31,
    createdDate: "Jul 28, 2026",
    lastUpdated: "Sep 03, 2026",
  },

  {
    id: "INV-2026-004",
    title: "Shell Company Connections",
    riskLevel: "Medium",
    status: "Under Review",
    documents: 12,
    createdDate: "Aug 02, 2026",
    lastUpdated: "Sep 01, 2026",
  },

  {
    id: "INV-2026-005",
    title: "Cross-Border Transaction Review",
    riskLevel: "High",
    status: "Active",
    documents: 28,
    createdDate: "Aug 18, 2026",
    lastUpdated: "Sep 05, 2026",
  },

  {
    id: "INV-2026-006",
    title: "Procurement Irregularities",
    riskLevel: "Low",
    status: "Completed",
    documents: 9,
    createdDate: "Jul 12, 2026",
    lastUpdated: "Aug 30, 2026",
  },

  {
    id: "INV-2026-007",
    title: "Tax Evasion Indicators",
    riskLevel: "High",
    status: "Under Review",
    documents: 21,
    createdDate: "Aug 20, 2026",
    lastUpdated: "Sep 02, 2026",
  },

  {
    id: "INV-2026-008",
    title: "Related Party Transactions",
    riskLevel: "Medium",
    status: "Completed",
    documents: 14,
    createdDate: "Jul 05, 2026",
    lastUpdated: "Aug 28, 2026",
  },
];

/*
|--------------------------------------------------------------------------
| Generate 48 Existing Investigations
|--------------------------------------------------------------------------
*/

const existingInvestigations: Investigation[] =
  Array.from(
    { length: 48 },
    (_, index) => {
      const template =
        baseInvestigations[
          index %
            baseInvestigations.length
        ];

      const investigationNumber =
        index + 1;

      return {
        ...template,

        id: `INV-2026-${String(
          investigationNumber
        ).padStart(3, "0")}`,

        documents:
          template.documents +
          (index % 7) * 2,
      };
    }
  );

export default function InvestigationsPage() {
  const router = useRouter();

  /*
  |--------------------------------------------------------------------------
  | State
  |--------------------------------------------------------------------------
  */

  const [currentPage, setCurrentPage] =
    useState(1);

  const [search, setSearch] =
    useState("");

  const [riskFilter, setRiskFilter] =
    useState("All");

  const [statusFilter, setStatusFilter] =
    useState("All");

  /*
  |--------------------------------------------------------------------------
  | New Investigations
  |--------------------------------------------------------------------------
  */

  const [newInvestigations, setNewInvestigations] =
    useState<Investigation[]>([]);

  /*
  |--------------------------------------------------------------------------
  | Load Newly Created Investigations
  |--------------------------------------------------------------------------
  */

  useEffect(() => {
    try {
      const stored =
        localStorage.getItem(
          "investigations"
        );

      if (!stored) {
        return;
      }

      const parsed =
        JSON.parse(stored);

      if (!Array.isArray(parsed)) {
        return;
      }

      /*
      |--------------------------------------------------------------------------
      | Reverse order
      |--------------------------------------------------------------------------
      | Newest created investigation appears first.
      |--------------------------------------------------------------------------
      */

      const latestInvestigations =
        [...parsed].reverse();

      setNewInvestigations(
        latestInvestigations
      );
    } catch (error) {
      console.error(
        "Failed to load investigations:",
        error
      );
    }
  }, []);

  /*
  |--------------------------------------------------------------------------
  | Combine New + Existing
  |--------------------------------------------------------------------------
  | NEW INVESTIGATIONS ALWAYS COME FIRST.
  |--------------------------------------------------------------------------
  */

  const allInvestigations =
    useMemo(() => {
      return [
        ...newInvestigations,
        ...existingInvestigations,
      ];
    }, [newInvestigations]);

  /*
  |--------------------------------------------------------------------------
  | Search + Filters
  |--------------------------------------------------------------------------
  */

  const filteredInvestigations =
    useMemo(() => {
      const searchValue =
        search
          .toLowerCase()
          .trim();

      return allInvestigations.filter(
        (item) => {
          const matchesSearch =
            !searchValue ||
            item.id
              .toLowerCase()
              .includes(searchValue) ||
            item.title
              .toLowerCase()
              .includes(searchValue);

          const matchesRisk =
            riskFilter === "All" ||
            item.riskLevel ===
              riskFilter;

          const matchesStatus =
            statusFilter === "All" ||
            item.status ===
              statusFilter;

          return (
            matchesSearch &&
            matchesRisk &&
            matchesStatus
          );
        }
      );
    }, [
      allInvestigations,
      search,
      riskFilter,
      statusFilter,
    ]);

  /*
  |--------------------------------------------------------------------------
  | Pagination
  |--------------------------------------------------------------------------
  */

  const ITEMS_PER_PAGE = 8;

  const totalPages = Math.max(
    1,
    Math.ceil(
      filteredInvestigations.length /
        ITEMS_PER_PAGE
    )
  );

  /*
  |--------------------------------------------------------------------------
  | Make sure current page is valid
  |--------------------------------------------------------------------------
  */

  useEffect(() => {
    if (
      currentPage >
      totalPages
    ) {
      setCurrentPage(totalPages);
    }
  }, [
    currentPage,
    totalPages,
  ]);

  /*
  |--------------------------------------------------------------------------
  | Current Page Data
  |--------------------------------------------------------------------------
  */

  const startIndex =
    (currentPage - 1) *
    ITEMS_PER_PAGE;

  const endIndex =
    startIndex +
    ITEMS_PER_PAGE;

  const currentInvestigations =
    filteredInvestigations.slice(
      startIndex,
      endIndex
    );

  /*
  |--------------------------------------------------------------------------
  | Page Change
  |--------------------------------------------------------------------------
  */

  const changePage = (
    page: number
  ) => {
    if (
      page < 1 ||
      page > totalPages
    ) {
      return;
    }

    setCurrentPage(page);

    router.push(
      `/investigations?page=${page}`
    );
  };

  /*
  |--------------------------------------------------------------------------
  | Search
  |--------------------------------------------------------------------------
  */

  const handleSearchChange = (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    setSearch(
      event.target.value
    );

    setCurrentPage(1);
  };

  /*
  |--------------------------------------------------------------------------
  | Risk Filter
  |--------------------------------------------------------------------------
  */

  const handleRiskChange = (
    event: ChangeEvent<HTMLSelectElement>
  ) => {
    setRiskFilter(
      event.target.value
    );

    setCurrentPage(1);
  };

  /*
  |--------------------------------------------------------------------------
  | Status Filter
  |--------------------------------------------------------------------------
  */

  const handleStatusChange = (
    event: ChangeEvent<HTMLSelectElement>
  ) => {
    setStatusFilter(
      event.target.value
    );

    setCurrentPage(1);
  };

  /*
  |--------------------------------------------------------------------------
  | View Investigation
  |--------------------------------------------------------------------------
  */

  const handleView = (
    id: string
  ) => {
    router.push(
      `/investigations/${id}`
    );
  };

  /*
  |--------------------------------------------------------------------------
  | New Investigation
  |--------------------------------------------------------------------------
  */

  const handleNewInvestigation = () => {
    router.push(
      "/investigations/new"
    );
  };

  /*
  |--------------------------------------------------------------------------
  | Risk Badge
  |--------------------------------------------------------------------------
  */

  const getRiskClass = (
    risk: RiskLevel
  ) => {
    switch (risk) {
      case "High":
        return "bg-red-100 text-red-600";

      case "Medium":
        return "bg-amber-100 text-amber-700";

      case "Low":
        return "bg-emerald-100 text-emerald-700";

      default:
        return "bg-slate-100 text-slate-600";
    }
  };

  /*
  |--------------------------------------------------------------------------
  | Status Badge
  |--------------------------------------------------------------------------
  */

  const getStatusClass = (
    status: InvestigationStatus
  ) => {
    switch (status) {
      case "Active":
        return "bg-emerald-100 text-emerald-700";

      case "Under Review":
        return "bg-blue-100 text-blue-700";

      case "Completed":
        return "bg-violet-100 text-violet-700";

      default:
        return "bg-slate-100 text-slate-600";
    }
  };

  /*
  |--------------------------------------------------------------------------
  | Page
  |--------------------------------------------------------------------------
  */

  return (
    <main className="min-h-screen bg-white px-6 py-8 lg:px-8">

      {/* =========================================================
          HEADER
      ========================================================= */}

      <div className="mb-7 flex flex-col justify-between gap-4 lg:flex-row lg:items-start">

        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            Investigations
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Create, manage, and monitor financial investigations
          </p>
        </div>

        <button
          type="button"
          onClick={
            handleNewInvestigation
          }
          className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
        >
          <span className="mr-2 text-xl leading-none">
            +
          </span>

          New Investigation
        </button>

      </div>

      {/* =========================================================
          SUMMARY CARDS
      ========================================================= */}

      <section className="mb-6 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">

        {/* Total */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

          <p className="text-sm font-medium text-slate-600">
            Total Investigations
          </p>

          <p className="mt-2 text-3xl font-bold text-slate-900">
            {allInvestigations.length}
          </p>

          <p className="mt-1 text-sm font-medium text-emerald-600">
            ↑ 12%
          </p>

          <p className="text-xs text-slate-500">
            vs last month
          </p>

        </div>

        {/* Active */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

          <p className="text-sm font-medium text-slate-600">
            Active Investigations
          </p>

          <p className="mt-2 text-3xl font-bold text-slate-900">
            {
              allInvestigations.filter(
                (item) =>
                  item.status ===
                  "Active"
              ).length
            }
          </p>

          <p className="mt-1 text-sm font-medium text-emerald-600">
            ↑ 25%
          </p>

          <p className="text-xs text-slate-500">
            vs last month
          </p>

        </div>

        {/* Under Review */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

          <p className="text-sm font-medium text-slate-600">
            Under Review
          </p>

          <p className="mt-2 text-3xl font-bold text-slate-900">
            {
              allInvestigations.filter(
                (item) =>
                  item.status ===
                  "Under Review"
              ).length
            }
          </p>

          <p className="mt-1 text-sm font-medium text-emerald-600">
            ↑ 8%
          </p>

          <p className="text-xs text-slate-500">
            vs last month
          </p>

        </div>

        {/* Completed */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

          <p className="text-sm font-medium text-slate-600">
            Completed
          </p>

          <p className="mt-2 text-3xl font-bold text-slate-900">
            {
              allInvestigations.filter(
                (item) =>
                  item.status ===
                  "Completed"
              ).length
            }
          </p>

          <p className="mt-1 text-sm font-medium text-emerald-600">
            ↑ 20%
          </p>

          <p className="text-xs text-slate-500">
            vs last month
          </p>

        </div>

      </section>

      {/* =========================================================
          SEARCH + FILTERS
      ========================================================= */}

      <section className="mb-5">

        <div className="flex flex-col gap-3 xl:flex-row">

          {/* Search */}

          <div className="flex flex-1 items-center rounded-xl border border-slate-200 bg-white px-4">

            <span className="mr-3 text-slate-400">
              ⌕
            </span>

            <input
              type="text"
              value={search}
              onChange={
                handleSearchChange
              }
              placeholder="Search investigations by ID, title, or keyword..."
              className="h-12 w-full bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
            />

          </div>

          {/* Risk */}

          <select
            value={riskFilter}
            onChange={
              handleRiskChange
            }
            className="h-12 rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-700 outline-none focus:border-blue-400"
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

          {/* Status */}

          <select
            value={statusFilter}
            onChange={
              handleStatusChange
            }
            className="h-12 rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-700 outline-none focus:border-blue-400"
          >

            <option value="All">
              All Statuses
            </option>

            <option value="Active">
              Active
            </option>

            <option value="Under Review">
              Under Review
            </option>

            <option value="Completed">
              Completed
            </option>

          </select>

          {/* Date */}

          <input
            type="date"
            className="h-12 rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-500 outline-none focus:border-blue-400"
          />

          {/* Filter */}

          <button
            type="button"
            onClick={() =>
              changePage(1)
            }
            className="h-12 rounded-xl bg-blue-600 px-7 text-sm font-semibold text-white transition hover:bg-blue-700"
          >
            Filter
          </button>

        </div>

      </section>

      {/* =========================================================
          COUNT
      ========================================================= */}

      <div className="mb-3 flex justify-end">

        <p className="text-sm text-slate-500">

          Showing{" "}

          {filteredInvestigations.length ===
          0
            ? 0
            : startIndex + 1}

          {"–"}

          {Math.min(
            endIndex,
            filteredInvestigations.length
          )}

          {" of "}

          {filteredInvestigations.length}

          {" investigations"}

        </p>

      </div>

      {/* =========================================================
          TABLE
      ========================================================= */}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">

        <div className="overflow-x-auto">

          <table className="min-w-full">

            <thead className="bg-slate-50">

              <tr>

                <th className="px-5 py-4 text-left text-xs font-semibold text-slate-700">
                  Investigation ID
                </th>

                <th className="px-5 py-4 text-left text-xs font-semibold text-slate-700">
                  Title
                </th>

                <th className="px-5 py-4 text-left text-xs font-semibold text-slate-700">
                  Risk Level
                </th>

                <th className="px-5 py-4 text-left text-xs font-semibold text-slate-700">
                  Status
                </th>

                <th className="px-5 py-4 text-left text-xs font-semibold text-slate-700">
                  Documents
                </th>

                <th className="px-5 py-4 text-left text-xs font-semibold text-slate-700">
                  Created Date
                </th>

                <th className="px-5 py-4 text-left text-xs font-semibold text-slate-700">
                  Last Updated
                </th>

                <th className="px-5 py-4 text-left text-xs font-semibold text-slate-700">
                  Actions
                </th>

              </tr>

            </thead>

            <tbody>

              {currentInvestigations.map(
                (item) => (

                  <tr
                    key={item.id}
                    className="border-t border-slate-100 transition hover:bg-slate-50/70"
                  >

                    {/* ID */}

                    <td className="whitespace-nowrap px-5 py-4 text-sm font-medium text-slate-800">
                      {item.id}
                    </td>

                    {/* Title */}

                    <td className="min-w-[240px] px-5 py-4 text-sm text-slate-800">
                      {item.title}
                    </td>

                    {/* Risk */}

                    <td className="px-5 py-4">

                      <span
                        className={`rounded-lg px-3 py-1 text-xs font-semibold ${getRiskClass(
                          item.riskLevel
                        )}`}
                      >
                        {item.riskLevel}
                      </span>

                    </td>

                    {/* Status */}

                    <td className="px-5 py-4">

                      <span
                        className={`whitespace-nowrap rounded-lg px-3 py-1 text-xs font-semibold ${getStatusClass(
                          item.status
                        )}`}
                      >
                        {item.status}
                      </span>

                    </td>

                    {/* Documents */}

                    <td className="px-5 py-4 text-sm text-slate-800">
                      {item.documents}
                    </td>

                    {/* Created */}

                    <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-800">
                      {item.createdDate}
                    </td>

                    {/* Updated */}

                    <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-800">
                      {item.lastUpdated}
                    </td>

                    {/* Actions */}

                    <td className="px-5 py-4">

                      <div className="flex items-center gap-4">

                        <button
                          type="button"
                          onClick={() =>
                            handleView(
                              item.id
                            )
                          }
                          className="rounded-lg border border-blue-400 bg-white px-4 py-2 text-xs font-semibold text-blue-600 transition hover:bg-blue-50"
                        >
                          View
                        </button>

                        <button
                          type="button"
                          className="text-xl leading-none text-slate-600 hover:text-slate-900"
                          aria-label={`More options for ${item.id}`}
                        >
                          ⋮
                        </button>

                      </div>

                    </td>

                  </tr>

                )
              )}

              {currentInvestigations.length ===
                0 && (

                <tr>

                  <td
                    colSpan={8}
                    className="px-5 py-14 text-center text-sm text-slate-500"
                  >
                    No investigations found.
                  </td>

                </tr>

              )}

            </tbody>

          </table>

        </div>

      </section>

      {/* =========================================================
          PAGINATION
      ========================================================= */}

      <div className="mt-7 flex justify-end">

        <div className="flex items-center gap-2">

          {/* PREVIOUS */}

          <button
            type="button"
            onClick={() =>
              changePage(
                currentPage - 1
              )
            }
            disabled={
              currentPage === 1
            }
            className={`h-10 w-10 rounded-lg border border-slate-200 bg-white text-slate-500 transition ${
              currentPage === 1
                ? "cursor-not-allowed opacity-40"
                : "hover:bg-slate-50"
            }`}
            aria-label="Previous page"
          >
            ‹
          </button>

          {/* PAGE NUMBERS */}

          {Array.from(
            {
              length: totalPages,
            },
            (_, index) =>
              index + 1
          ).map((page) => (

            <button
              key={page}
              type="button"
              onClick={() =>
                changePage(page)
              }
              aria-current={
                currentPage === page
                  ? "page"
                  : undefined
              }
              className={`h-10 w-10 rounded-lg text-sm transition ${
                currentPage === page
                  ? "bg-blue-600 font-semibold text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {page}
            </button>

          ))}

          {/* NEXT */}

          <button
            type="button"
            onClick={() =>
              changePage(
                currentPage + 1
              )
            }
            disabled={
              currentPage ===
              totalPages
            }
            className={`h-10 w-10 rounded-lg border border-slate-200 bg-white text-blue-600 transition ${
              currentPage ===
              totalPages
                ? "cursor-not-allowed opacity-40"
                : "hover:bg-slate-50"
            }`}
            aria-label="Next page"
          >
            ›
          </button>

        </div>

      </div>

    </main>
  );
}