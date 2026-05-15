import { google } from "googleapis";

const SPREADSHEET_ID = "1UxRkytdNZ4JG3wwVY8DOjcBH8GYO1r_X7MbgevbGZ8w";

const HEADERS = [
  "Reservation ID",
  "Check In",
  "Check Out",
  "Booking Status",
  "Total Paid",
  "subject",
  "Email From",
  "Name",
  "ThreadID",
  "MessageID",
  "Email To",
  "Date",
  "Event Type",
  "Platform",
  "Guest Name",
  "Number of Guests",
  "Adults",
  "Children",
  "Infants",
  "Pets",
  "Property Name",
  "Listing ID",
  "Nights",
  "Check In Time",
  "Check Out Time",
  "Host Payout",
  "Cleaning Fee",
  "Service Fee",
  "Currency",
  "Guest Message",
  "Message Type",
  "Last Message Sent",
  "Response Deadline Hours",
  "Early Check In Requested",
  "Late Checkout Requested",
  "Extension Requested",
  "Special Requests",
  "Email Subject Type",
  "Reservation Confirmed",
  "Reservation Updated",
  "Canceled Reservation",
  "Reservation Conversation (RE:)",
  "Inquiry",
  "Same Day Inquiry",
  "Pending Reservation Request",
  "Change Request",
  "Issue Resolution",
  "Email from",
  "Booking Confirmation",
  "platform",
];

function getAuth() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  if (!raw) throw new Error("GOOGLE_SERVICE_ACCOUNT_KEY not set");
  return new google.auth.GoogleAuth({
    credentials: JSON.parse(raw),
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
}

export async function ensureSheet(email) {
  if (!email) return;

  const auth = getAuth();
  const sheets = google.sheets({ version: "v4", auth });

  const meta = await sheets.spreadsheets.get({
    spreadsheetId: SPREADSHEET_ID,
  });

  const titles = meta.data.sheets.map((s) => s.properties.title);
  const requests = [];
  let userTabCreated = false;

  if (!titles.includes(email)) {
    requests.push({ addSheet: { properties: { title: email } } });
    userTabCreated = true;
  }

  if (!titles.includes("_sync")) {
    requests.push({ addSheet: { properties: { title: "_sync" } } });
  }

  if (requests.length > 0) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: SPREADSHEET_ID,
      requestBody: { requests },
    });
  }

  if (userTabCreated) {
    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${email}'!A1`,
      valueInputOption: "RAW",
      requestBody: { values: [HEADERS] },
    });
  }

  if (!titles.includes("_sync")) {
    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `'_sync'!A1`,
      valueInputOption: "RAW",
      requestBody: { values: [["Email", "Last Sync"]] },
    });
  }

  return { created: userTabCreated };
}
