
"use client";

import { useEffect, useState } from "react";
import { getMyDailyPerformance } from "@/lib/dailyPerformance";

export default function DailyPerformance() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadData() {
      try {
        const result = await getMyDailyPerformance();

        if (active) {
          setData(result);
          setError("");
        }
      } catch (err) {
        if (active) setError(err.message);
      }
    }

    loadData();

    const interval = setInterval(loadData, 30000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  if (error) return <p>{error}</p>;
  if (!data) return <p>Loading your ranking...</p>;

  return (
    <section className="rounded-2xl border p-6 space-y-5">

      <h2 className="text-2xl font-bold">
        My Daily Performance
      </h2>

      {data.is_champion && (
        <div className="rounded-xl bg-green-100 p-5">
          <h3 className="text-2xl font-bold text-green-800">
            Congratulations!
          </h3>

          <p className="text-green-700">
            You are today's highest-ranked user!
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4">

        <div className="rounded-xl bg-gray-100 p-4">
          <p>Documents Uploaded</p>
          <h3 className="text-3xl font-bold">
            {data.document_count}
          </h3>
        </div>

        <div className="rounded-xl bg-gray-100 p-4">
          <p>AI Chats</p>
          <h3 className="text-3xl font-bold">
            {data.chat_count}
          </h3>
        </div>

        <div className="rounded-xl bg-gray-100 p-4">
          <p>Daily Score</p>
          <h3 className="text-3xl font-bold">
            {data.daily_score}
          </h3>
        </div>

        <div className="rounded-xl bg-gray-100 p-4">
          <p>Today's Rank</p>
          <h3 className="text-3xl font-bold">
            {data.rank ? `#${data.rank}` : "Unranked"}
          </h3>
        </div>

      </div>
    </section>
  );
}
