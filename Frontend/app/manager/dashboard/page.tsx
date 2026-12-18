"use client";



import { useEffect, useMemo, useState } from "react";



type Status = "Verified" | "Cannot verify" | "Human review";

type ReportPeriod = "monthly" | "yearly";



type Claim = {

  id: string;

  document: string;

  claim: string;

  status: Status;

  confidence: number | null;

  evidence: string;

  date: string;

};



const DEMO_CLAIMS: Claim[] = [

  {

    id: "CLM-2026-001",

    document: "September_Financial_Report.pdf",

    claim: "Reported revenue total is BDT 388,500.",

    status: "Verified",

    confidence: 96,

    evidence: "Matched transaction rows TXN-TEST-001, 003, 005, 008 and 009; arithmetic cross-check passed.",

    date: "2026-10-02",

  },

  {

    id: "CLM-2026-002",

    document: "September_Financial_Report.pdf",

    claim: "Reported expenses total is BDT 78,500.",

    status: "Verified",

    confidence: 94,

    evidence: "Matched debit entries TXN-TEST-002, 004, 006, 007 and 010; arithmetic cross-check passed.",

    date: "2026-10-02",

  },

  {

    id: "CLM-2026-003",

    document: "Vendor_Invoice_Review.pdf",

    claim: "TXN-TEST-009 is a duplicate payment.",

    status: "Human review",

    confidence: null,

    evidence: "Description suggests duplicate-invoice review, but matching invoice/payment reference evidence is not available.",

    date: "2026-10-03",

  },

  {

    id: "CLM-2026-004",

    document: "Supplier_Statement.pdf",

    claim: "Supplier balance agrees with the bank statement.",

    status: "Cannot verify",

    confidence: null,

    evidence: "A complete bank statement and supplier reconciliation schedule were not provided.",

    date: "2026-10-04",

  },

];



const AUDIT_EVENTS = [

  { time: "10:42 AM", actor: "AI verification", action: "Evidence matched to claim CLM-2026-002", result: "Verified" as Status },

  { time: "10:36 AM", actor: "AI verification", action: "Claim CLM-2026-004 lacked supporting bank statement", result: "Cannot verify" as Status },

  { time: "10:21 AM", actor: "Manager review queue", action: "Claim CLM-2026-003 flagged for human review", result: "Human review" as Status },

];



function money(value: number) {

  return new Intl.NumberFormat("en-BD", {

    style: "currency",

    currency: "BDT",

    maximumFractionDigits: 0,

  }).format(value);

}



function StatusBadge({ status }: { status: Status }) {

  const styles: Record<Status, string> = {

    Verified: "bg-emerald-50 text-emerald-700 ring-emerald-200",

    "Cannot verify": "bg-slate-100 text-slate-700 ring-slate-200",

    "Human review": "bg-amber-50 text-amber-800 ring-amber-200",

  };



  return (

    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${styles[status]}`}>

      {status}

    </span>

  );

}



function Metric({

  title,

  value,

  detail,

  symbol,

  tone,

}: {

  title: string;

  value: string;

  detail: string;

  symbol: string;

  tone: string;

}) {

  return (

    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

      <div className="flex items-center justify-between">

        <p className="text-sm font-medium text-slate-600">{title}</p>

        <span className={`flex h-9 w-9 items-center justify-center rounded-xl text-lg ${tone}`}>{symbol}</span>

      </div>

      <p className="mt-4 text-3xl font-bold tracking-tight text-slate-900">{value}</p>

      <p className="mt-2 text-xs text-slate-500">{detail}</p>

    </section>

  );

}



function ManagerDashboardContent() {

  const [period, setPeriod] = useState<ReportPeriod>("monthly");

  const [statusFilter, setStatusFilter] = useState<"All" | Status>("All");

  const [selectedClaim, setSelectedClaim] = useState<Claim | null>(null);

  const [reviewNotes, setReviewNotes] = useState("");

  const [reviewedIds, setReviewedIds] = useState<string[]>([]);



  const claims = useMemo(

    () => DEMO_CLAIMS.filter((claim) => statusFilter === "All" || claim.status === statusFilter),

    [statusFilter]

  );



  const pendingReview = DEMO_CLAIMS.filter(

    (claim) => claim.status === "Human review" && !reviewedIds.includes(claim.id)

  ).length;



  const verifiedCount = DEMO_CLAIMS.filter((claim) => claim.status === "Verified").length;

  const cannotVerifyCount = DEMO_CLAIMS.filter((claim) => claim.status === "Cannot verify").length;

  // Demo-only score calculated from the confidence values already present in DEMO_CLAIMS.
  // This is not a live backend score.
  const confidenceValues = DEMO_CLAIMS
    .map((claim) => claim.confidence)
    .filter((value): value is number => value !== null && Number.isFinite(value));
  const evidenceScore = confidenceValues.length
    ? Math.round(confidenceValues.reduce((total, value) => total + value, 0) / confidenceValues.length)
    : null;
  const riskScore = evidenceScore === null ? null : 100 - evidenceScore;
  const riskLevel = riskScore === null
    ? "Not available"
    : riskScore >= 70
      ? "High"
      : riskScore >= 40
        ? "Medium"
        : "Low";



  function reportText() {

    const title = period === "monthly" ? "Monthly Audit & Verification Report" : "Yearly Audit & Verification Report";

    const rows = DEMO_CLAIMS.map((claim) =>

      `${claim.id}\nDocument: ${claim.document}\nClaim: ${claim.claim}\nStatus: ${claim.status}\nEvidence: ${claim.evidence}\nReviewed date: ${claim.date}`

    ).join("\n\n");

    return `${title}\nPeriod: ${period === "monthly" ? "October 2026 (demo period)" : "Year 2026 (demo period)"}\n\nSummary\nVerified claims: ${verifiedCount}\nCannot verify: ${cannotVerifyCount}\nHuman review pending: ${pendingReview}\n\nClaims and findings\n${rows}\n\nImportant: This is sample demonstration data, not a real audit opinion.`;

  }



  function exportDoc() {

    const content = reportText();

    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Audit Report</title></head><body style="font-family:Arial,sans-serif;line-height:1.55;white-space:pre-wrap"><h1>${period === "monthly" ? "Monthly" : "Yearly"} Audit &amp; Verification Report</h1><p>DEMO DATA — not a real audit opinion.</p><pre style="white-space:pre-wrap;font-family:Arial,sans-serif">${content.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</pre></body></html>`;

    const blob = new Blob([html], { type: "application/msword;charset=utf-8" });

    const url = URL.createObjectURL(blob);

    const anchor = document.createElement("a");

    anchor.href = url;

    anchor.download = `${period}-audit-verification-report.doc`;

    anchor.click();

    URL.revokeObjectURL(url);

  }



  function exportCsv() {

    const escapeCsv = (value: string) => `"${value.replace(/"/g, '""')}"`;

    const lines = [

      ["Claim ID", "Document", "Claim", "Status", "Evidence", "Date"].map(escapeCsv).join(","),

      ...DEMO_CLAIMS.map((claim) =>

        [claim.id, claim.document, claim.claim, claim.status, claim.evidence, claim.date]

          .map(escapeCsv)

          .join(",")

      ),

    ];

    const blob = new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8" });

    const url = URL.createObjectURL(blob);

    const anchor = document.createElement("a");

    anchor.href = url;

    anchor.download = `${period}-audit-verification-report.csv`;

    anchor.click();

    URL.revokeObjectURL(url);

  }



  function printReport() {

    window.print();

  }



  function saveReview() {

    if (!selectedClaim || !reviewNotes.trim()) return;

    setReviewedIds((current) => current.includes(selectedClaim.id) ? current : [...current, selectedClaim.id]);

    setSelectedClaim(null);

    setReviewNotes("");

  }



  return (

    <div className="mx-auto max-w-[1600px] space-y-6 text-slate-900">

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">

          <div>



            <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">Manager Dashboard</h1>

            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">

              Review what the system can prove, what it cannot verify, and which claims require human approval.

              It findings must be traceable to evidence; uncertain claims are not treated as facts.

            </p>

          </div>

          <div className="flex flex-wrap items-center gap-2">

            <label className="sr-only" htmlFor="report-period">Report period</label>



          </div>

        </div>

      </div>



      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Metric title="Evidence Score" value={evidenceScore === null ? "N/A" : `${evidenceScore}%`} detail="Average of available claim confidence values (demo data)" symbol="✓" tone="bg-emerald-50 text-emerald-700" />
        <Metric title="Risk Score" value={riskScore === null ? "N/A" : `${riskScore}%`} detail={riskLevel === "Not available" ? "No evidence score available" : `${riskLevel} risk · 100 − Evidence Score (demo data)`} symbol="!" tone="bg-amber-50 text-amber-800" />
        <Metric title="Claims Verified" value={String(verifiedCount)} detail="Supported by cited evidence in this demo" symbol="✓" tone="bg-emerald-50 text-emerald-700" />
        <Metric title="Cannot Verify" value={String(cannotVerifyCount)} detail="Evidence missing or insufficient" symbol="?" tone="bg-slate-100 text-slate-700" />
        <Metric title="Human Review Queue" value={String(pendingReview)} detail="Waiting for manager review" symbol="!" tone="bg-amber-50 text-amber-800" />
        <Metric title="Documents Reviewed" value="3" detail="Sample documents in this demo" symbol="▤" tone="bg-blue-50 text-blue-700" />
      </div>



      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">

          <div className="flex flex-wrap items-center justify-between gap-3">

            <div>

              <h2 className="text-lg font-bold"> Verification Register</h2>

              <p className="mt-1 text-sm text-slate-500">Each finding includes its status and evidence basis.</p>

            </div>

            <label className="text-sm text-slate-600">

              Filter:{" "}

              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as "All" | Status)} className="ml-1 rounded-lg border border-slate-300 bg-white px-2 py-2">

                <option>All</option>

                <option>Verified</option>

                <option>Cannot verify</option>

                <option>Human review</option>

              </select>

            </label>

          </div>



          <div className="mt-5 space-y-3">

            {claims.map((claim) => (

              <article key={claim.id} className="rounded-xl border border-slate-200 p-4">

                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">

                  <div className="min-w-0">

                    <div className="flex flex-wrap items-center gap-2">

                      <span className="font-mono text-xs text-slate-500">{claim.id}</span>

                      <StatusBadge status={claim.status} />

                    </div>

                    <h3 className="mt-2 font-semibold">{claim.claim}</h3>

                    <p className="mt-1 text-xs text-slate-500">{claim.document} · {claim.date}</p>

                    <p className="mt-3 text-sm leading-6 text-slate-700">{claim.evidence}</p>

                    {claim.confidence !== null && (

                      <p className="mt-2 text-xs text-slate-500">Evidence match indicator: {claim.confidence}% (demo only; not a probability of truth)</p>

                    )}

                  </div>

                  {claim.status === "Human review" && (

                    <button onClick={() => { setSelectedClaim(claim); setReviewNotes(""); }} className="shrink-0 rounded-lg border border-amber-300 px-3 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-50">

                      Review claim

                    </button>

                  )}

                </div>

              </article>

            ))}

            {claims.length === 0 && <p className="py-8 text-center text-sm text-slate-500">No claims match this filter.</p>}

          </div>

        </section>



        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

          <h2 className="text-lg font-bold">Audit Trail</h2>

          <p className="mt-1 text-sm text-slate-500"> record of sample system actions.</p>

          <div className="mt-5 space-y-5">

            {AUDIT_EVENTS.map((event, index) => (

              <div key={`${event.time}-${index}`} className="relative border-l-2 border-slate-200 pl-4">

                <span className="absolute -left-[5px] top-1 h-2 w-2 rounded-full bg-blue-600" />

                <p className="text-xs text-slate-500">{event.time} · {event.actor}</p>

                <p className="mt-1 text-sm font-medium leading-5">{event.action}</p>

                <div className="mt-2"><StatusBadge status={event.result} /></div>

              </div>

            ))}

          </div>

          <div className="mt-6 rounded-xl bg-slate-50 p-4">

            <h3 className="text-sm font-semibold">Evidence-first rule</h3>

            <p className="mt-1 text-sm leading-5 text-slate-600">If required evidence is missing or contradictory, the system should return “Cannot verify” and route the claim to a human when a decision is needed.</p>

          </div>

        </section>

      </div>



      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-3">

          <div>

            <h2 className="text-lg font-bold">Audit Report Preview</h2>

            <p className="mt-1 text-sm text-slate-500">{period === "monthly" ? "Monthly" : "Yearly"} summary generated from the demo register.</p>

          </div>

          <span className="text-xs text-slate-500">Export via the buttons above</span>

        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">

          <div className="rounded-xl border border-slate-200 p-4"><p className="text-sm text-slate-500">Verified claims</p><p className="mt-1 text-2xl font-bold">{verifiedCount}</p></div>

          <div className="rounded-xl border border-slate-200 p-4"><p className="text-sm text-slate-500">Cannot verify</p><p className="mt-1 text-2xl font-bold">{cannotVerifyCount}</p></div>

          <div className="rounded-xl border border-slate-200 p-4"><p className="text-sm text-slate-500">Human review pending</p><p className="mt-1 text-2xl font-bold">{pendingReview}</p></div>

        </div>

        <p className="mt-4 text-xs text-slate-500">The report explicitly labels these results as demonstration data. It is not an independent audit opinion.</p>

      </section>



      {selectedClaim && (

        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true" aria-labelledby="review-dialog-title">

          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl">

            <h2 id="review-dialog-title" className="text-xl font-bold">Human Review</h2>

            <p className="mt-2 text-sm text-slate-600">{selectedClaim.id}: {selectedClaim.claim}</p>

            <div className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{selectedClaim.evidence}</div>

            <label htmlFor="review-notes" className="mt-4 block text-sm font-semibold">Review notes (demo only)</label>

            <textarea id="review-notes" value={reviewNotes} onChange={(event) => setReviewNotes(event.target.value)} rows={4} className="mt-2 w-full rounded-lg border border-slate-300 p-3 text-sm outline-none focus:border-blue-500" placeholder="Record what evidence was checked and what remains unresolved..." />

            <div className="mt-5 flex justify-end gap-3">

              <button onClick={() => setSelectedClaim(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button>

              <button onClick={saveReview} disabled={!reviewNotes.trim()} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">Mark reviewed (local demo)</button>

            </div>

          </div>

        </div>

      )}



      <style jsx global>{`

        @media print {

          body { background: white !important; }

          button, select, textarea { display: none !important; }

          main { padding: 0 !important; }

          section, article { break-inside: avoid; box-shadow: none !important; }

        }

      `}</style>

    </div>

  );

}

export default function ManagerDashboardPage() {
  return <ManagerDashboardContent />;
}
