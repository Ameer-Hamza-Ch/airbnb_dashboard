import { google } from "googleapis";

const SPREADSHEET_ID = "1UxRkytdNZ4JG3wwVY8DOjcBH8GYO1r_X7MbgevbGZ8w";

function getAuth() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  if (!raw) throw new Error("GOOGLE_SERVICE_ACCOUNT_KEY not set");
  return new google.auth.GoogleAuth({
    credentials: JSON.parse(raw),
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  });
}

function formatICalDate(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  return d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const email = searchParams.get("email");
  const propertyName = searchParams.get("propertyName");

  if (!email || !propertyName) {
    return new Response("Email and propertyName required", { status: 400 });
  }

  try {
    const auth = getAuth();
    const sheets = google.sheets({ version: "v4", auth });

    // Fetch data from the user's sheet
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${email}'!A1:AZ`,
    });

    const rows = res.data.values || [];
    if (rows.length < 2) {
      return new Response("No data found", { status: 404 });
    }

    const headers = rows[0];
    const propertyIdx = headers.indexOf("Property Name");
    const checkInIdx = headers.indexOf("Check In");
    const checkOutIdx = headers.indexOf("Check Out");
    const guestNameIdx = headers.indexOf("Guest Name");
    const resIdIdx = headers.indexOf("Reservation ID");

    const events = rows.slice(1).filter(row => row[propertyIdx] === propertyName).map(row => {
      const checkIn = formatICalDate(row[checkInIdx]);
      const checkOut = formatICalDate(row[checkOutIdx]);
      const guestName = row[guestNameIdx] || "Guest";
      const resId = row[resIdIdx] || "N/A";

      if (!checkIn || !checkOut) return null;

      return `BEGIN:VEVENT
UID:${resId}@aircierge.com
DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").split(".")[0]}Z
DTSTART;VALUE=DATE:${checkIn.slice(0, 8)}
DTEND;VALUE=DATE:${checkOut.slice(0, 8)}
SUMMARY:Airbnb - ${guestName} (${propertyName})
DESCRIPTION:Reservation ID: ${resId}\\nProperty: ${propertyName}
END:VEVENT`;
    }).filter(Boolean);

    const icalContent = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//AirCierge//NONSGML v1.0//EN
CALSCALE:GREGORIAN
METHOD:PUBLISH
X-WR-CALNAME:AirCierge - ${propertyName}
${events.join("\n")}
END:VCALENDAR`;

    return new Response(icalContent, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="${propertyName.replace(/\s+/g, "_")}.ics"`,
      },
    });
  } catch (err) {
    console.error("iCal error:", err);
    return new Response("Internal Server Error", { status: 500 });
  }
}
