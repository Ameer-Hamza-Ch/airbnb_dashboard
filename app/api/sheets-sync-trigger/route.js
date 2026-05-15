import { cookies } from "next/headers";
import { fetchMessages } from "@/app/lib/nylas";

const WEBHOOK_URL =
  "https://airciergen8n.app.n8n.cloud/webhook/1b081626-61e0-4342-bbe4-b43c0500408b";

let lastSyncTime = 0;
const SYNC_COOLDOWN = 60000; // 1 minute cooldown for background syncs

export async function POST(request) {
  const now = Date.now();
  if (now - lastSyncTime < SYNC_COOLDOWN) {
    console.log("⏭️ Background sync skipped due to cooldown");
    return Response.json({ ok: true, message: "Sync skipped (cooldown)" });
  }
  lastSyncTime = now;

  try {
    const body = await request.json().catch(() => ({}));
    const cookieStore = await cookies();
    const email = body.email || cookieStore.get("nylas_email")?.value || "";
    const grantId = cookieStore.get("nylas_grant_id")?.value;

    if (!email || !grantId) {
      return Response.json({ error: "Email or GrantID not found" }, { status: 400 });
    }

    // 1. Fetch last 90 days of emails using the lib (lightweight limit for bg sync)
    const messages = await fetchMessages({ grantId, limit: 10 });
    
    const emails = messages.map((m) => ({
      id: m.id,
      messageId: m.id,
      threadId: m.thread_id || m.threadId || "",
      from: m.from?.[0]?.name || m.from?.[0]?.email || "",
      to: m.to?.[0]?.email || "",
      subject: m.subject || "(no subject)",
      date: new Date(m.date * 1000).toISOString(),
      body: m.body || m.snippet || "",
    })).filter((m) => {
      const text = `${m.subject} ${m.from} ${m.body}`.toLowerCase();
      return (
        text.includes("airbnb") || 
        text.includes("aircierge")
      );
    });

    // 2. Send to webhook
    const res = await fetch(WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ 
        email, 
        user: { email },
        emails: emails 
      }),
    });

    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch {}

    // 3. If we got parsed bookings back, write them to the sheet
    const baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";
    let rowsToWrite = [];
    if (Array.isArray(data)) {
      rowsToWrite = data[0]?.data || data;
    } else if (data?.data) {
      rowsToWrite = data.data;
    } else if (data?.rows) {
      rowsToWrite = data.rows;
    }
    if (rowsToWrite.length > 0) {
      console.log(`✍️ Writing ${rowsToWrite.length} background bookings to sheet...`);
      await fetch(`${baseUrl}/api/sheets/write`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, rows: rowsToWrite }),
      });
    }

    return Response.json(data || { ok: true, syncedCount: emails.length, writtenCount: rowsToWrite.length });
  } catch (err) {
    console.error("Sync trigger error:", err);
    const status = err.message.includes("Rate Limit") ? 429 : 500;
    return Response.json({ error: err.message }, { status });
  }
}
