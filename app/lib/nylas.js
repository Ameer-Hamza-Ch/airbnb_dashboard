import Nylas from "nylas";

const NYLAS_API_URI = process.env.NYLAS_API_URI || "https://api.us.nylas.com";
const NYLAS_API_KEY = process.env.NYLAS_API_KEY;

export async function fetchMessages({ grantId, since, limit = 10 }) {
  if (!grantId) throw new Error("grantId required");

  const params = new URLSearchParams({ limit: String(limit) });

  if (since) {
    const receivedAfter = Math.floor(new Date(since).getTime() / 1000);
    params.set("received_after", String(receivedAfter));
  } else {
    params.set("search_query_native", "airbnb OR aircierge");
  }

  const url = `${NYLAS_API_URI}/v3/grants/${grantId}/messages?${params}`;
  
  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${NYLAS_API_KEY}`,
    },
  });

  const data = await res.json();

  if (!res.ok) {
    if (res.status === 429) {
      throw new Error("Nylas Rate Limit: Please wait a moment.");
    }
    throw new Error(data?.error?.message || "Nylas request failed");
  }

  const allMessages = data.data || [];
  
  // Default filter to 90 days if no 'since' is provided
  if (!since) {
    const ninetyDaysAgo = Math.floor(Date.now() / 1000) - 90 * 24 * 60 * 60;
    return allMessages.filter((m) => (m.date || 0) >= ninetyDaysAgo);
  }

  return allMessages;
}
