
"use client";

import { useEffect, useState } from "react";
import { getDailyLeaderboard } from "@/lib/dailyPerformance";

export default function DailyChampion() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadRanking() {
      try {
        const result = await getDailyLeaderboard();

        if (active) {
          setData(result);
          setError("");
        }
      } catch (err) {
        if (active) setError(err.message);
      }
    }

    loadRanking();

    const interval = setInterval(loadRanking, 30000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  if (error) {
    return <p>{error}</p>;
  }

  if (!data) {
    return <p>Loading Daily Champion...</p>;
  }

  return (
    <section className="py-12 px-6">
      <div className="max-w-5xl mx-auto rounded-2xl border p-8">

        <h2 className="text-3xl font-bold text-center">
          🏆 Today's Champion
        </h2>

        {data.champion ? (
          <div className="text-center my-8">
            <h3 className="text-4xl font-bold">
              {data.champion.display_name}
            </h3>

            <p className="mt-2 text-gray-500">
              Rank #{data.champion.rank}
            </p>

            <p className="text-xl font-semibold mt-3">
              Score: {data.champion.daily_score}
            </p>
          </div>
        ) : (
          <p className="text-center mt-6">
            No ranking activity yet today.
          </p>
        )}

        <h3 className="text-xl font-bold mb-4">
          Daily Top 10
        </h3>

        <div className="space-y-3">
          {data.leaderboard.map((user) => (
            <div
              key={user.rank}
              className="flex justify-between items-center rounded-lg bg-gray-100 p-4"
            >
              <div>
                <span className="font-bold mr-3">
                  #{user.rank}
                </span>

                <span>{user.display_name}</span>
              </div>

              <div className="text-right text-sm">
                <p>{user.daily_score} points</p>
                <p className="text-gray-500">
                  {user.document_count} Documents ·{" "}
                  {user.chat_count} Chats
                </p>
              </div>
            </div>
          ))}
        </div>

      </div>
    </section>
  );
}
