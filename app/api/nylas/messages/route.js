import { cookies } from "next/headers";
import { fetchMessages } from "@/app/lib/nylas";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const since = searchParams.get("since");

  const cookieStore = await cookies();
  const grantId = cookieStore.get("nylas_grant_id")?.value || process.env.NYLAS_GRANT_ID;
  const email = cookieStore.get("nylas_email")?.value || "";

  if (!grantId) {
    return Response.json({ error: "Not connected" }, { status: 401 });
  }

  try {
    const filtered = await fetchMessages({ grantId, since, limit: 20 });
    return Response.json({ messages: filtered, email });
  } catch (err) {
    console.error("💥 Nylas messages error:", err);
    const status = err.message.includes("Rate Limit") ? 429 : 500;
    return Response.json({ error: err.message }, { status });
  }
}
// import { cookies } from "next/headers";

// const NYLAS_API_URI = process.env.NYLAS_API_URI || "https://api.us.nylas.com";
// const NYLAS_API_KEY = process.env.NYLAS_API_KEY;

// export async function GET() {
//   const cookieStore = await cookies();
//   const grantId =
//     cookieStore.get("nylas_grant_id")?.value || process.env.NYLAS_GRANT_ID;
//   const email = cookieStore.get("nylas_email")?.value || "";

//   if (!grantId) {
//     return Response.json({ error: "Not connected" }, { status: 401 });
//   }

//   try {
//     const allMessages = [];
//     let pageToken = null;
//     const MAX_PAGES = 20; // safety cap — 20 × 200 = 4 000 emails max
//     let page = 0;

//     do {
//       const params = new URLSearchParams({
//         limit: "200",
//         search_query_native: "airbnb OR aircierge",
//       });
//       if (pageToken) params.set("page_token", pageToken);

//       const res = await fetch(
//         `${NYLAS_API_URI}/v3/grants/${grantId}/messages?${params}`,
//         {
//           headers: {
//             Accept: "application/json",
//             Authorization: `Bearer ${NYLAS_API_KEY}`,
//           },
//         }
//       );

//       const data = await res.json();

//       if (!res.ok) {
//         console.error("Nylas error:", data);
//         return Response.json(
//           { error: data?.error?.message || "Nylas request failed" },
//           { status: 500 }
//         );
//       }

//       allMessages.push(...(data.data || []));
//       pageToken = data.next_cursor || null;
//       page++;
//     } while (pageToken && page < MAX_PAGES);

//     const ninetyDaysAgo = Math.floor(Date.now() / 1000) - 90 * 24 * 60 * 60;
//     const filtered = allMessages.filter((m) => (m.date || 0) >= ninetyDaysAgo);

//     return Response.json({ messages: filtered, email });
//   } catch (err) {
//     console.error("Nylas messages error:", err);
//     return Response.json({ error: "Failed to fetch messages" }, { status: 500 });
//   }
// }
