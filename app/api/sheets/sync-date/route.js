import { google } from "googleapis";

const SPREADSHEET_ID = "1UxRkytdNZ4JG3wwVY8DOjcBH8GYO1r_X7MbgevbGZ8w";

function getAuth() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  if (!raw) throw new Error("GOOGLE_SERVICE_ACCOUNT_KEY not set");
  const credentials = JSON.parse(raw);
  return new google.auth.GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const email = searchParams.get("email");

  if (!email) {
    return Response.json({ error: "email required" }, { status: 400 });
  }

  try {
    const auth = getAuth();
    const sheets = google.sheets({ version: "v4", auth });

    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: "_sync!A2:B",
    });

    const rows = res.data.values || [];
    const match = rows.find((row) => row[0]?.toLowerCase() === email.toLowerCase());

    return Response.json({ lastSync: match?.[1] || null });
  } catch (err) {
    console.error("sync-date error:", err);
    return Response.json({ error: err.message }, { status: 500 });
  }
}
