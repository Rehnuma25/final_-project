
"use client";

import { useCallback, useEffect, useState } from "react";

type LeaderboardItem = {
  rank: number;
  display_name: string;
  document_count: number;
  chat_count: number;
  daily_score: number;
};

type LeaderboardData = {
  activity_date: string;
  champion: {
    rank: number;
    display_name: string;
    daily_score: number;
  } | null;
  leaderboard: LeaderboardItem[];
};

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

export default function DailyLeaderboard() {
  const [data, setData] = useState<LeaderboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadLeaderboard = useCallback(async () => {
    try {
      setError("");

      const response = await fetch(
        `${API_BASE}/daily-performance/leaderboard`,
        { cache: "no-store" }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.detail || "Leaderboard unavailable.");
      }

      setData(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load leaderboard."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLeaderboard();

    const interval = window.setInterval(() => {
      void loadLeaderboard();
    }, 60000);

    return () => window.clearInterval(interval);
  }, [loadLeaderboard]);

  return (
    <main className="min-h-screen bg-[#b6f2fa] p-5 text-black">
    <section className="mx-auto w-full max-w-6xl rounded-3xl border border-white-300 bg-[#FFFDF2] p-5 text-black shadow-lg sm:p-8">

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-amber-700">
            Daily Competition
          </p>
          <h2 className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Daily Leaderboard
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Combined Document Upload and AI Chat Ranking
          </p>
        </div>

        <button
          onClick={() => void loadLeaderboard()}
          className="rounded-xl border border-amber-300 bg-white px-4 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-100"
        >
          Refresh
        </button>
      </div>

      {loading && (
        <p className="py-8 text-center text-slate-500">
          Loading leaderboard...
        </p>
      )}

      {error && (
        <p className="py-6 text-center text-red-600">
          {error}
        </p>
      )}

      {!loading && !error && data && (
        <>
          {data.champion && (
            <div className="mb-6 flex flex-col items-center justify-center gap-3 rounded-2xl border border-amber-300 bg-white p-6 text-center sm:flex-row sm:text-left">
              <span className="text-6xl">👑</span>

              <div>
                <p className="text-sm font-bold uppercase tracking-wider text-amber-700">
                  Today's Daily Champion
                </p>

                <h3 className="mt-1 text-2xl font-extrabold text-slate-900">
                  {data.champion.display_name}
                </h3>

                <p className="mt-1 text-sm text-slate-600">
                  Rank #{data.champion.rank} · {data.champion.daily_score} Points
                </p>
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[500px] text-left">
              <thead>
                <tr className="border-b border-amber-200 text-sm text-slate-500">
                  <th className="px-3 py-3">Rank</th>
                  <th className="px-3 py-3">User</th>
                  <th className="px-3 py-3">Documents</th>
                  <th className="px-3 py-3">Chats</th>
                  <th className="px-3 py-3 text-right">Score</th>
                </tr>
              </thead>

              <tbody>
                {data.leaderboard.map((item) => (
                  <tr
                    key={item.rank}
                    className="border-b border-amber-100 hover:bg-amber-100/50"
                  >
                    <td className="px-3 py-4 font-bold text-amber-700">
                      #{item.rank}
                      {item.rank === 1 ? " 👑" : ""}
                    </td>

                    <td className="px-3 py-4 font-semibold text-slate-800">
                      {item.display_name}
                    </td>

                    <td className="px-3 py-4 text-slate-600">
                      {item.document_count}
                    </td>

                    <td className="px-3 py-4 text-slate-600">
                      {item.chat_count}
                    </td>

                    <td className="px-3 py-4 text-right font-bold text-slate-900">
                      {item.daily_score}
                    </td>
                  </tr>
                ))}

                {data.leaderboard.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No public ranking available today.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
    </main>
  );
}
