
"use client";

import { useEffect, useState } from "react";

type Performance = {
  activity_date: string;
  document_count: number;
  chat_count: number;
  daily_score: number;
  rank: number | null;
  is_champion: boolean;
};

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

export default function DailyPerformanceCard() {
  const [data, setData] = useState<Performance | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadPerformance() {
      try {
        const token =
          localStorage.getItem("token") ||
          localStorage.getItem("access_token");

        if (!token) throw new Error("Please log in again.");

        const response = await fetch(
          `${API_BASE}/daily-performance/me`,
          {
            headers: {
              Accept: "application/json",
              Authorization: `Bearer ${token}`,
            },
            cache: "no-store",
          }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.detail || "Could not load ranking.");
        }

        setData(result);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Ranking unavailable."
        );
      } finally {
        setLoading(false);
      }
    }

    loadPerformance();
  }, []);

  const rank = data?.rank;

  return (
    <div className="flex min-w-[230px] items-center gap-4 rounded-2xl border border-amber-200 bg-gradient-to-br from-white to-amber-50 p-4 shadow-lg">
      <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
        <span className="absolute text-[76px] drop-shadow-md">
          👑
        </span>

        <span className="absolute top-[43px] text-2xl font-black text-amber-950 drop-shadow-sm animate-pulse">
          {loading ? "..." : rank ?? "—"}
        </span>
      </div>

      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-wider text-amber-700">
          Your Daily Ranking
        </p>

        {loading ? (
          <p className="mt-2 text-sm text-slate-500">
            Loading ranking...
          </p>
        ) : error ? (
          <p className="mt-2 text-xs text-red-600">{error}</p>
        ) : (
          <>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {rank ? `#${rank}` : "Unranked"}
            </p>

            <p className="text-sm font-semibold text-amber-700">
              {data?.is_champion
                ? "Daily Champion!"
                : "Keep earning points"}
            </p>

            <p className="mt-1 text-xs text-slate-500">
              Score: {data?.daily_score ?? 0}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
