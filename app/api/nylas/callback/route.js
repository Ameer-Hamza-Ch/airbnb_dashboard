import Nylas from "nylas";
import { NextResponse } from "next/server";
import { ensureSheet } from "../../../lib/sheets";

const nylas = new Nylas({
  apiKey: process.env.NYLAS_API_KEY,
  apiUri: process.env.NYLAS_API_URI || "https://api.us.nylas.com",
});

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";

  if (!code) {
    return NextResponse.redirect(new URL("/signup?error=no_code", baseUrl));
  }

  try {
    const tokenData = await nylas.auth.exchangeCodeForToken({
      clientId: process.env.NYLAS_CLIENT_ID,
      clientSecret: process.env.NYLAS_API_KEY,
      code,
      redirectUri: `${baseUrl}/api/nylas/callback`,
    });

    // Ensure the Google Sheet tab exists for this user
    if (tokenData.email) {
      await ensureSheet(tokenData.email);
    }

    // CHANGE: Redirect to the setup-listings page instead of /messages
    const response = NextResponse.redirect(new URL("/setup-listings", baseUrl));

    // Store the grant ID and email in cookies so the setup page 
    // can associate the iCal URLs with the correct Nylas account.
    response.cookies.set("nylas_grant_id", tokenData.grantId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 30, // 30 days
      path: "/",
    });
    
    response.cookies.set("nylas_email", tokenData.email || "", {
      httpOnly: false,
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 30,
      path: "/",
    });

    return response;
  } catch (err) {
    console.error("Nylas callback error:", err);
    return NextResponse.redirect(new URL("/signup?error=auth_failed", baseUrl));
  }
}