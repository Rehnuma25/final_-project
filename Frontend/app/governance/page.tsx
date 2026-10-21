
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  RefreshCw,
  Scale,
  ShieldCheck,
  Target,
  Users,
} from "lucide-react";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

const API_URL = `${API_BASE}/governance/dashboard`;

type Rule = {
  id: string | number;
  name: string;
  category: string;
  status: string;
  severity: string;
  compliance_status: string;
};

type Violation = {
  id: string | number;
  timestamp: string;
  rule_name: string;
  user_id: string;
  severity: string;
  status: string;
  details: string;
};

type Goal = {
  id: string | number;
  name: string;
  progress: number | null;
  value: number | null;
  target: number | null;
  unit: string;
  owner: string;
  status: string;
};

type Initiative = {
  id: string | number;
  name: string;
  status: string;
  owner?: string;
};

type PerformancePoint = {
  month: string;
  governance: number;
  fairness: number;
  transparency: number;
};

type HeatmapCell = {
  x: number;
  y: number;
  value: number;
};

type GovernanceData = {
  compliance_score: number | null;
  bias_detection_rate: number | null;
  bias_mitigation_success_rate: number | null;
  active_rules: number;
  total_rules: number;
  policy_violations: number;
  pending_reviews: number;
  rules: Rule[];
  violations: Violation[];
  goals: Goal[];
  initiatives: Initiative[];
  performance: PerformancePoint[];
  risk_heatmap: HeatmapCell[];
  generated_at: string | null;
};

const EMPTY: GovernanceData = {
  compliance_score: null,
  bias_detection_rate: null,
  bias_mitigation_success_rate: null,
  active_rules: 0,
  total_rules: 0,
  policy_violations: 0,
  pending_reviews: 0,
  rules: [],
  violations: [],
  goals: [],
  initiatives: [],
  performance: [],
  risk_heatmap: [],
  generated_at: null,
};

function toNumber(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, number) : 0;
}

function toPercent(value: number | null) {
  return value === null ? "N/A" : `${Math.min(100, value).toFixed(1)}%`;
}

function normalize(raw: any): GovernanceData {
  const validArray = (value: unknown) => (Array.isArray(value) ? value : []);

  return {
    compliance_score:
      raw?.compliance_score == null
        ? null
        : Math.min(100, toNumber(raw.compliance_score)),
    bias_detection_rate:
      raw?.bias_detection_rate == null
        ? null
        : Math.min(100, toNumber(raw.bias_detection_rate)),
    bias_mitigation_success_rate:
      raw?.bias_mitigation_success_rate == null
        ? null
        : Math.min(100, toNumber(raw.bias_mitigation_success_rate)),
    active_rules: toNumber(raw?.active_rules),
    total_rules: toNumber(raw?.total_rules),
    policy_violations: toNumber(raw?.policy_violations),
    pending_reviews: toNumber(raw?.pending_reviews),
    rules: validArray(raw?.rules),
    violations: validArray(raw?.violations),
    goals: validArray(raw?.goals),
    initiatives: validArray(raw?.initiatives),
    performance: validArray(raw?.performance),
    risk_heatmap: validArray(raw?.risk_heatmap),
    generated_at: raw?.generated_at ?? null,
  };
}

function badgeClass(status: string) {
  const value = status.toLowerCase();

  if (
    value.includes("active") ||
    value.includes("compliant") ||
    value.includes("complete") ||
    value.includes("approved")
  ) {
    return "bg-emerald-100 text-emerald-700";
  }

  if (
    value.includes("violation") ||
    value.includes("non-compliant") ||
    value.includes("blocked") ||
    value.includes("high")
  ) {
    return "bg-rose-100 text-rose-700";
  }

  if (
    value.includes("pending") ||
    value.includes("review") ||
    value.includes("analysis")
  ) {
    return "bg-amber-100 text-amber-700";
  }

  return "bg-slate-100 text-slate-600";
}

function Panel({
  title,
  children,
  action,
}: {
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-white bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold text-slate-900">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Metric({
  title,
  value,
  subtitle,
  icon: Icon,
  tone,
}: {
  title: string;
  value: string | number;
  subtitle: string;
  icon: React.ElementType;
  tone: "green" | "blue" | "rose" | "purple";
}) {
  const styles = {
    green: "border-emerald-100 from-white to-emerald-50",
    blue: "border-blue-100 from-white to-blue-50",
    rose: "border-rose-100 from-white to-rose-50",
    purple: "border-violet-100 from-white to-violet-50",
  };

  const iconStyles = {
    green: "bg-emerald-100 text-emerald-600",
    blue: "bg-blue-100 text-blue-600",
    rose: "bg-rose-100 text-rose-600",
    purple: "bg-violet-100 text-violet-600",
  };

  return (
    <article className={`min-w-0 rounded-2xl border bg-gradient-to-br p-4 shadow-sm sm:p-5 ${styles[tone]}`}>
      <div className="flex items-center gap-3">
        <div className={`shrink-0 rounded-full p-3 sm:p-4 ${iconStyles[tone]}`}>
          <Icon size={24} />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-600">{title}</p>
          <p className="mt-1 break-words text-2xl font-extrabold sm:text-3xl">
            {value}
          </p>
          <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
        </div>
      </div>
    </article>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="flex min-h-32 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center">
      <FileText size={26} className="mb-2 text-slate-400" />
      <p className="text-sm text-slate-500">{text}</p>
    </div>
  );
}

function BiasGauge({ value }: { value: number | null }) {
  if (value === null) {
    return (
      <div className="flex h-40 items-center justify-center text-center text-sm text-slate-500">
        No bias evaluation data available
      </div>
    );
  }

  const percent = Math.max(0, Math.min(100, value));
  const angle = -90 + (percent / 100) * 180;

  return (
    <div className="mx-auto w-full max-w-[330px]">
      <svg viewBox="0 0 320 190" className="w-full" role="img" aria-label={`Bias detection rate ${percent}%`}>
        <path d="M 35 145 A 125 125 0 0 1 285 145" fill="none" stroke="#e2e8f0" strokeWidth="28" strokeLinecap="round" />
        <path d="M 35 145 A 125 125 0 0 1 285 145" fill="none" stroke="#10b981" strokeWidth="28" strokeLinecap="round" pathLength="100" strokeDasharray={`${percent} 100`} />
        <line
          x1="160"
          y1="145"
          x2={160 + 100 * Math.cos((angle * Math.PI) / 180)}
          y2={145 + 100 * Math.sin((angle * Math.PI) / 180)}
          stroke="#0f172a"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <circle cx="160" cy="145" r="8" fill="#0f172a" />
        <text x="160" y="118" textAnchor="middle" fontSize="27" fontWeight="700" fill="#0f172a">
          {percent.toFixed(1)}%
        </text>
        <text x="30" y="174" fontSize="12" fill="#64748b">0</text>
        <text x="279" y="174" fontSize="12" fill="#64748b">100</text>
      </svg>
      <p className="text-center text-xs text-slate-500">
        Backend-reported bias detection metric
      </p>
    </div>
  );
}

function PerformanceChart({ data }: { data: PerformancePoint[] }) {
  if (!data.length) return <Empty text="No historical governance metrics available." />;

  const width = 620;
  const height = 235;
  const left = 36;
  const right = 12;
  const top = 14;
  const bottom = 35;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;

  const x = (i: number) =>
    left + (data.length === 1 ? plotWidth / 2 : (i / (data.length - 1)) * plotWidth);
  const y = (v: number) => top + plotHeight - (Math.min(100, v) / 100) * plotHeight;

  const line = (key: "governance" | "fairness" | "transparency") =>
    data.map((point, i) => `${x(i)},${y(toNumber(point[key]))}`).join(" ");

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Governance performance history">
      {[0, 20, 40, 60, 80, 100].map((tick) => (
        <g key={tick}>
          <line x1={left} y1={y(tick)} x2={width - right} y2={y(tick)} stroke="#e2e8f0" strokeDasharray="3 4" />
          <text x={left - 7} y={y(tick) + 4} fontSize="10" textAnchor="end" fill="#64748b">{tick}</text>
        </g>
      ))}
      <polyline points={line("governance")} fill="none" stroke="#10b981" strokeWidth="2.5" />
      <polyline points={line("fairness")} fill="none" stroke="#3b82f6" strokeWidth="2.5" />
      <polyline points={line("transparency")} fill="none" stroke="#f97316" strokeWidth="2.5" />
      {data.map((point, i) => (
        <text key={`${point.month}-${i}`} x={x(i)} y={height - 10} textAnchor="middle" fontSize="10" fill="#64748b">
          {point.month}
        </text>
      ))}
    </svg>
  );
}

function RiskHeatmap({ cells }: { cells: HeatmapCell[] }) {
  if (!cells.length) {
    return <Empty text="No assessed risk matrix available." />;
  }

  const color = (value: number) => {
    if (value >= 75) return "bg-rose-400";
    if (value >= 50) return "bg-orange-300";
    if (value >= 25) return "bg-yellow-200";
    return "bg-emerald-300";
  };

  const byPosition = new Map(cells.map((cell) => [`${cell.x}-${cell.y}`, cell]));

  return (
    <div>
      <div className="grid grid-cols-5 gap-1">
        {Array.from({ length: 25 }, (_, index) => {
          const x = index % 5;
          const y = Math.floor(index / 5);
          const cell = byPosition.get(`${x}-${y}`);

          return (
            <div
              key={index}
              title={cell ? `Risk value: ${cell.value}` : "Not assessed"}
              className={`flex aspect-square items-center justify-center rounded-sm text-xs font-semibold ${
                cell ? color(cell.value) : "bg-slate-100"
              }`}
            >
              {cell ? cell.value : "—"}
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
        <span>Low</span>
        <span className="text-emerald-600">■</span>
        <span className="text-yellow-600">■</span>
        <span className="text-orange-500">■</span>
        <span className="text-rose-500">■</span>
        <span>High</span>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Risk values must come from assessed governance risks.
      </p>
    </div>
  );
}

export default function GovernancePage() {
  const [data, setData] = useState<GovernanceData>(EMPTY);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const token =
        typeof window !== "undefined" ? localStorage.getItem("token") : null;

      const response = await fetch(API_URL, {
        cache: "no-store",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (!response.ok) {
        throw new Error(
          response.status === 404
            ? `HTTP 404: ${API_URL} route is not registered in FastAPI.`
            : `Governance API returned HTTP ${response.status}.`
        );
      }

      setData(normalize(await response.json()));
      setError("");
      setLastUpdated(new Date().toISOString());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load governance data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();
    const interval = window.setInterval(() => void fetchData(), 10000);
    return () => window.clearInterval(interval);
  }, [fetchData]);

  function exportReport() {
    const rows = [
      ["Rule", "Category", "Status", "Severity", "Compliance"],
      ...data.rules.map((rule) => [
        rule.name,
        rule.category,
        rule.status,
        rule.severity,
        rule.compliance_status,
      ]),
    ];

    const csv = rows
      .map((row) => row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\r\n");

    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `governance-report-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="min-h-screen w-full overflow-x-hidden bg-gradient-to-br from-sky-50 via-cyan-50 to-blue-100 p-3 text-slate-900 sm:p-5 lg:p-7">
      <div className="mx-auto w-full max-w-[1800px] min-w-0">
        <header className="mb-6 flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
          <div className="flex min-w-0 items-center gap-3">
            <div className="shrink-0 rounded-2xl bg-blue-600 p-3 text-white shadow-sm">
              <Scale size={30} />
            </div>
            <div className="min-w-0">
              <h1 className="break-words text-2xl font-extrabold sm:text-3xl">
                AI Governance Center
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Policy · Compliance · Audit · Access Control · Responsible AI
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-3 py-2 text-xs font-bold ${error ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"}`}>
              ● {error ? "API unavailable" : "LIVE"}
            </span>
            <span className="text-xs text-slate-500">
              Updated: {lastUpdated ? new Date(lastUpdated).toLocaleTimeString() : "waiting"}
            </span>
            <button onClick={() => void fetchData()} className="rounded-xl border bg-white p-2.5 hover:bg-slate-50" aria-label="Refresh">
              <RefreshCw size={17} />
            </button>
            <button onClick={exportReport} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
              <Download size={16} />
              Export report
            </button>
          </div>
        </header>

        {error && (
          <div className="mb-5 flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <AlertTriangle size={20} className="shrink-0" />
            <div className="min-w-0">
              <p className="font-bold">Could not load real governance data</p>
              <p className="mt-1 break-words">{error}</p>
              <p className="mt-1">Check that the backend route exists and reads from your database.</p>
            </div>
          </div>
        )}

        <section className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
          <Metric title="Compliance score" value={toPercent(data.compliance_score)} subtitle="Based on assessed governance checks" icon={ShieldCheck} tone="green" />
          <Metric title="Policy rules" value={`${data.active_rules} / ${data.total_rules}`} subtitle="Active / Total rules" icon={FileText} tone="blue" />
          <Metric title="Policy violations" value={data.policy_violations} subtitle="Recorded violations" icon={AlertTriangle} tone="rose" />
          <Metric title="Pending reviews" value={data.pending_reviews} subtitle="Waiting for review" icon={Users} tone="purple" />
        </section>

        <section className="mb-5 grid min-w-0 grid-cols-1 gap-4 2xl:grid-cols-5">
          <div className="min-w-0 2xl:col-span-3">
            <Panel
              title={`Governance Rules (${data.rules.length})`}
              action={<span className="text-xs text-slate-500">Live records</span>}
            >
              {data.rules.length === 0 ? (
                <Empty text="No governance rules found in the backend." />
              ) : (
                <div className="w-full overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead>
                      <tr className="border-b bg-slate-50 text-xs text-slate-600">
                        <th className="px-3 py-3">Rule name</th>
                        <th className="px-3 py-3">Category</th>
                        <th className="px-3 py-3">Status</th>
                        <th className="px-3 py-3">Severity</th>
                        <th className="px-3 py-3">Compliance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.rules.map((rule) => (
                        <tr key={rule.id} className="border-b border-slate-100">
                          <td className="px-3 py-3 font-medium">{rule.name}</td>
                          <td className="px-3 py-3">{rule.category}</td>
                          <td className="px-3 py-3">
                            <span className={`rounded-full px-2 py-1 text-xs font-semibold ${badgeClass(rule.status)}`}>{rule.status}</span>
                          </td>
                          <td className="px-3 py-3">
                            <span className={`rounded-full px-2 py-1 text-xs font-semibold ${badgeClass(rule.severity)}`}>{rule.severity}</span>
                          </td>
                          <td className="px-3 py-3">
                            <span className={`rounded-full px-2 py-1 text-xs font-semibold ${badgeClass(rule.compliance_status)}`}>{rule.compliance_status}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </div>

          <div className="min-w-0 space-y-4 2xl:col-span-2">
            <Panel title="Bias Detection Rate">
              <BiasGauge value={data.bias_detection_rate} />
              <div className="mt-4 rounded-xl bg-slate-50 p-3">
                <p className="text-sm font-semibold">Bias mitigation success</p>
                <p className="mt-1 text-2xl font-extrabold">
                  {toPercent(data.bias_mitigation_success_rate)}
                </p>
                <p className="text-xs text-slate-500">
                  Requires measured before/after fairness evaluations.
                </p>
              </div>
            </Panel>
            <Panel title="Governance Risk Heatmap">
              <RiskHeatmap cells={data.risk_heatmap} />
            </Panel>
          </div>
        </section>

        <section className="mb-5 grid min-w-0 grid-cols-1 gap-4 2xl:grid-cols-2">
          <Panel title="Governance Performance">
            <div className="mb-3 flex flex-wrap gap-4 text-xs text-slate-600">
              <span className="flex items-center gap-2"><span className="h-2 w-3 rounded bg-emerald-500" /> Governance</span>
              <span className="flex items-center gap-2"><span className="h-2 w-3 rounded bg-blue-500" /> Fairness</span>
              <span className="flex items-center gap-2"><span className="h-2 w-3 rounded bg-orange-500" /> Transparency</span>
            </div>
            <PerformanceChart data={data.performance} />
          </Panel>

          <Panel title="Goals & Indicators">
            {data.goals.length === 0 ? (
              <Empty text="No governance goals have been configured." />
            ) : (
              <div className="space-y-4">
                {data.goals.map((goal) => {
                  const progress = goal.progress === null ? null : Math.min(100, toNumber(goal.progress));
                  return (
                    <div key={goal.id}>
                      <div className="mb-1 flex flex-wrap justify-between gap-2 text-sm">
                        <span className="font-semibold">{goal.name}</span>
                        <span className="text-slate-500">
                          {progress === null ? "N/A" : `${progress}%`}
                          {goal.target !== null ? ` / target ${goal.target}${goal.unit}` : ""}
                        </span>
                      </div>
                      <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${progress ?? 0}%` }} />
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Owner: {goal.owner || "Unassigned"} · {goal.status}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>
        </section>

        <section className="mb-5 grid min-w-0 grid-cols-1 gap-4 2xl:grid-cols-2">
          <Panel title="Recent Policy Violations">
            {data.violations.length === 0 ? (
              <Empty text="No policy violations recorded." />
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full min-w-[650px] text-left text-sm">
                  <thead>
                    <tr className="border-b bg-slate-50 text-xs text-slate-600">
                      <th className="px-3 py-3">Time</th>
                      <th className="px-3 py-3">Rule</th>
                      <th className="px-3 py-3">User</th>
                      <th className="px-3 py-3">Severity</th>
                      <th className="px-3 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.violations.map((violation) => (
                      <tr key={violation.id} className="border-b border-slate-100">
                        <td className="whitespace-nowrap px-3 py-3">{violation.timestamp ? new Date(violation.timestamp).toLocaleString() : "—"}</td>
                        <td className="px-3 py-3">{violation.rule_name}</td>
                        <td className="px-3 py-3">{violation.user_id || "—"}</td>
                        <td className="px-3 py-3"><span className={`rounded-full px-2 py-1 text-xs ${badgeClass(violation.severity)}`}>{violation.severity}</span></td>
                        <td className="px-3 py-3"><span className={`rounded-full px-2 py-1 text-xs ${badgeClass(violation.status)}`}>{violation.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel title="Governance Initiatives">
            {data.initiatives.length === 0 ? (
              <Empty text="No governance initiatives found." />
            ) : (
              <div className="space-y-3">
                {data.initiatives.map((initiative) => (
                  <div key={initiative.id} className="flex min-w-0 items-start gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3">
                    <Target size={19} className="mt-0.5 shrink-0 text-blue-600" />
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-semibold">{initiative.name}</p>
                      <p className="mt-1 text-xs text-slate-500">Owner: {initiative.owner || "Unassigned"}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-1 text-xs font-semibold ${badgeClass(initiative.status)}`}>{initiative.status}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </section>

        <footer className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <Activity size={14} />
          Governance metrics from the configured backend
          {loading ? " · Loading…" : ""}
        </footer>
      </div>
    </main>
  );
}
