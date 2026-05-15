import { google } from "googleapis";

const SPREADSHEET_ID = "1UxRkytdNZ4JG3wwVY8DOjcBH8GYO1r_X7MbgevbGZ8w";

function getAuth() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  if (!raw) throw new Error("GOOGLE_SERVICE_ACCOUNT_KEY not set");
  return new google.auth.GoogleAuth({
    credentials: JSON.parse(raw),
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const email = searchParams.get("email");

  if (!email) {
    return Response.json({ error: "Email required" }, { status: 400 });
  }

  try {
    const auth = getAuth();
    const sheets = google.sheets({ version: "v4", auth });

    // Ensure _listings sheet exists or just read it
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `'_listings'!A:C`,
    }).catch(async (err) => {
      // If it doesn't exist, create it (this is a bit complex via append, 
      // usually you'd want to check sheet list first, but for now we assume it exists 
      // or we handle the error)
      return { data: { values: [] } };
    });

    const rows = res.data.values || [];
    // Filter for current user
    const userListings = rows.filter(row => row[0] === email).map(row => ({
      name: row[1],
      url: row[2],
    }));

    return Response.json({ listings: userListings });
  } catch (err) {
    console.error("Listings GET error:", err);
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const { email, name, url } = await request.json();

    if (!email || !name || !url) {
      return Response.json({ error: "email, name, and url required" }, { status: 400 });
    }

    const auth = getAuth();
    const sheets = google.sheets({ version: "v4", auth });

    // 1. Ensure _listings sheet exists
    const meta = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
    const titles = meta.data.sheets.map((s) => s.properties.title);

    if (!titles.includes("_listings")) {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId: SPREADSHEET_ID,
        requestBody: {
          requests: [{ addSheet: { properties: { title: "_listings" } } }]
        },
      });
      
      // Add headers
      await sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: `'_listings'!A1`,
        valueInputOption: "RAW",
        requestBody: { values: [["User Email", "Listing Name", "Listing URL"]] },
      });
    }

    // 2. Append to _listings sheet
    await sheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID,
      range: `'_listings'!A2`,
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: {
        values: [[email, name, url]],
      },
    });

    return Response.json({ success: true });
  } catch (err) {
    console.error("Listings POST error:", err);
    return Response.json({ error: err.message }, { status: 500 });
  }
}
