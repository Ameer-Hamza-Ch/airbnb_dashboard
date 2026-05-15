const { google } = require('googleapis');
const SPREADSHEET_ID = '1UxRkytdNZ4JG3wwVY8DOjcBH8GYO1r_X7MbgevbGZ8w';

async function check() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  const creds = JSON.parse(raw);
  const auth = new google.auth.GoogleAuth({
    credentials: creds,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  const sheets = google.sheets({ version: 'v4', auth });
  
  try {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: 'hamzachaudry33@gmail.com!A1:Z10',
    });
    console.log(JSON.stringify(res.data, null, 2));
  } catch (err) {
    console.error(err.message);
  }
}
check();
