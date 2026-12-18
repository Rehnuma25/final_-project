
const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ||
  "http://127.0.0.1:8000";

export async function getDailyLeaderboard() {
  const response = await fetch(
    `${API_BASE}/daily-performance/leaderboard`,
    { cache: "no-store" }
  );

  if (!response.ok) {
    throw new Error("Failed to load leaderboard");
  }

  return response.json();
}

export async function getMyDailyPerformance() {
  const token = localStorage.getItem("token");

  if (!token) {
    throw new Error("Please login first");
  }

  const response = await fetch(
    `${API_BASE}/daily-performance/me`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    }
  );

  if (!response.ok) {
    throw new Error("Failed to load your performance");
  }

  return response.json();
}

export async function updateRankingVisibility(
  isPublic,
  displayName
) {
  const token = localStorage.getItem("token");

  const response = await fetch(
    `${API_BASE}/daily-performance/visibility`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        ranking_public: isPublic,
        ranking_display_name: displayName,
      }),
    }
  );

  if (!response.ok) {
    throw new Error("Failed to update ranking visibility");
  }

  return response.json();
}
