"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { 
  Plus, 
  Calendar, 
  Copy, 
  Check, 
  ExternalLink, 
  Loader2, 
  Home, 
  Info,
  ChevronRight,
  Sparkles
} from "lucide-react";

export default function SetupListingsPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [listings, setListings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [newListingName, setNewListingName] = useState("");
  const [newListingUrl, setNewListingUrl] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState("");

  useEffect(() => {
    // Get email from cookie
    const getCookie = (name: string) => {
      const value = `; ${document.cookie}`;
      const parts = value.split(`; ${name}=`);
      if (parts.length === 2) return parts.pop()?.split(";").shift();
    };
    
    const userEmail = getCookie("nylas_email");
    if (!userEmail) {
      // Small delay to ensure cookies are processed by the browser
      const timeout = setTimeout(() => {
        const rawEmail = getCookie("nylas_email");
        if (!rawEmail) {
          router.push("/signup");
        } else {
          const decoded = decodeURIComponent(rawEmail);
          setEmail(decoded);
          fetchData(decoded);
        }
      }, 500);
      return () => clearTimeout(timeout);
    }
    
    const decoded = decodeURIComponent(userEmail);
    setEmail(decoded);
    fetchData(decoded);
  }, []);

  async function fetchData(userEmail: string) {
    setLoading(true);
    try {
      // 1. Fetch manual listings
      const resListings = await fetch(`/api/listings?email=${encodeURIComponent(userEmail)}`);
      const dataListings = await resListings.json();
      
      // 2. Fetch detected listings from sheet (grouped by Property Name)
      const resSheet = await fetch(`/api/sheet?email=${encodeURIComponent(userEmail)}`);
      const dataSheet = await resSheet.json();
      
      const detectedPropertyNames = Array.from(new Set(dataSheet.rows?.map((r: any) => r["Property Name"])))
        .filter(Boolean) as string[];

      const manualListings = dataListings.listings || [];
      const manualNames = new Set(manualListings.map((l: any) => l.name));

      // Combine: manual ones first, then detected ones that aren't in manual
      const combined = [
        ...manualListings.map((l: any) => ({ ...l, type: "manual" })),
        ...detectedPropertyNames
          .filter(name => !manualNames.has(name))
          .map(name => ({ name, url: "", type: "detected" }))
      ];

      setListings(combined);
    } catch (err) {
      console.error("Error fetching data:", err);
    } finally {
      setLoading(false);
    }
  }

  async function handleAddListing(e: React.FormEvent) {
    e.preventDefault();
    if (!newListingName || !newListingUrl) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          name: newListingName,
          url: newListingUrl
        })
      });

      if (res.ok) {
        setNewListingName("");
        setNewListingUrl("");
        setShowSuccess(true);
        setTimeout(() => setShowSuccess(false), 3000);
        fetchData(email);
      }
    } catch (err) {
      console.error("Error adding listing:", err);
    } finally {
      setSubmitting(false);
    }
  }

  function copyICalLink(propertyName: string) {
    const baseUrl = window.location.origin;
    const link = `${baseUrl}/api/ical?email=${encodeURIComponent(email)}&propertyName=${encodeURIComponent(propertyName)}`;
    navigator.clipboard.writeText(link);
    setCopiedId(propertyName);
    setTimeout(() => setCopiedId(null), 2000);
  }

  async function handleSync() {
    if (!email || syncing) return;
    setSyncing(true);
    setSyncStatus("Scanning for reservation emails...");

    try {
      const r = await fetch("/api/nylas/messages");
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Failed to fetch messages");

      const msgs = (data.messages || []).map((m: any) => ({
        id: m.id,
        messageId: m.id,
        threadId: m.thread_id || m.threadId || "",
        from: m.from?.[0]?.name || m.from?.[0]?.email || "",
        to: m.to?.[0]?.email || "",
        subject: m.subject || "(no subject)",
        date: new Date(m.date * 1000).toISOString(),
        body: m.body || m.snippet || "",
      })).filter((m: any) => {
        const text = `${m.subject} ${m.from} ${m.body}`.toLowerCase();
        return (
          text.includes("airbnb") || 
          text.includes("aircierge")
        );
      });

      if (msgs.length === 0) {
        setSyncStatus("No reservation emails found in the last 90 days.");
        return;
      }

      setSyncStatus(`Found ${msgs.length} potential bookings. Sending to parser...`);

      const res = await fetch("/api/webhook-proxy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, user: { email }, emails: msgs }),
      });

      if (!res.ok) throw new Error("Parser connection failed");
      const results = await res.json();

      // n8n returns [{ user, data: [...] }]
      let rowsToWrite = [];
      if (Array.isArray(results)) {
        rowsToWrite = results[0]?.data || results;
      } else if (results?.data) {
        rowsToWrite = results.data;
      } else if (results?.rows) {
        rowsToWrite = results.rows;
      }

      if (rowsToWrite.length > 0) {
        setSyncStatus(`Saving ${rowsToWrite.length} entries...`);
        await fetch("/api/sheets/write", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, rows: rowsToWrite }),
        });
      }

      setSyncStatus("Sync complete! Dashboard updating...");
      setTimeout(() => fetchData(email), 2000);
    } catch (err: any) {
      setSyncStatus(`Error: ${err.message}`);
    } finally {
      setSyncing(false);
    }
  }

  if (loading) {
    return (
      <div style={containerStyle}>
        <div style={loadingOverlayStyle}>
          <Loader2 className="animate-spin" size={40} color="#fff" />
          <p style={{ marginTop: 20, color: "#666" }}>Finalizing your setup...</p>
        </div>
      </div>
    );
  }

  return (
    <div style={containerStyle}>
      {/* Header */}
      <header style={headerStyle}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={logoCircleStyle}>
            <Sparkles size={20} color="#fff" />
          </div>
          <h1 style={titleStyle}>AirCierge Setup</h1>
        </div>
        <div style={emailBadgeStyle}>{email}</div>
      </header>

      <main style={mainStyle}>
        {/* Progress Step */}
        <div style={progressCardStyle}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 20 }}>
            <h2 style={sectionTitleStyle}>Sync your listings</h2>
            <div style={statusBadgeStyle}>Step 2 of 2</div>
          </div>
          <p style={descriptionStyle}>
            We've connected your email. Now, tell us about your Airbnb listings so we can generate your unique calendar feeds.
          </p>
        </div>

        {/* Manual Add Form */}
        <section style={cardStyle}>
          <h3 style={cardTitleStyle}>Add a new listing</h3>
          <form onSubmit={handleAddListing} style={formStyle}>
            <div style={inputGroupStyle}>
              <label style={labelStyle}>Listing Name</label>
              <input 
                placeholder="e.g. Cozy Beach House"
                value={newListingName}
                onChange={(e) => setNewListingName(e.target.value)}
                style={inputStyle}
                required
              />
            </div>
            <div style={inputGroupStyle}>
              <label style={labelStyle}>Airbnb Listing URL</label>
              <input 
                placeholder="https://www.airbnb.com/rooms/..."
                value={newListingUrl}
                onChange={(e) => setNewListingUrl(e.target.value)}
                style={inputStyle}
                required
              />
            </div>
            <button 
              type="submit" 
              disabled={submitting}
              style={submitButtonStyle}
            >
              {submitting ? <Loader2 className="animate-spin" size={18} /> : <Plus size={18} />}
              Add Listing
            </button>
          </form>
          {showSuccess && <p style={successMsgStyle}>Listing added successfully!</p>}
        </section>

        {/* Email Sync Section */}
        <section style={{ ...cardStyle, marginTop: 24, border: "1px dashed #333" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <h3 style={{ ...cardTitleStyle, marginBottom: 4 }}>Import from Email</h3>
              <p style={{ color: "#666", fontSize: "0.85rem" }}>Scan your inbox for existing Airbnb reservations.</p>
            </div>
            <button 
              onClick={handleSync}
              disabled={syncing}
              style={{ ...submitButtonStyle, backgroundColor: "#111", color: "#fff", border: "1px solid #333" }}
            >
              {syncing ? <Loader2 className="animate-spin" size={18} /> : <Sparkles size={18} />}
              {syncing ? "Syncing..." : "Sync Now"}
            </button>
          </div>
          {syncStatus && (
            <p style={{ marginTop: 12, fontSize: "0.85rem", color: syncStatus.includes("Error") ? "#ef4444" : "#22c55e" }}>
              {syncStatus}
            </p>
          )}
        </section>

        {/* Listings Display */}
        <section style={{ marginTop: 40 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
            <h3 style={sectionTitleStyle}>Your Listings</h3>
            <span style={countBadgeStyle}>{listings.length}</span>
          </div>

          {listings.length === 0 ? (
            <div style={emptyStateStyle}>
              <Home size={40} color="#222" />
              <p>No listings found yet. Add one above or check back later.</p>
            </div>
          ) : (
            <div style={gridStyle}>
              {listings.map((listing, i) => (
                <div key={i} style={listingCardStyle}>
                  <div style={listingHeaderStyle}>
                    <div style={listingIconContainerStyle}>
                      <Home size={18} color="#fff" />
                    </div>
                    <div style={{ flex: 1 }}>
                      <h4 style={listingNameStyle}>{listing.name}</h4>
                      <p style={listingTypeStyle}>
                        {listing.type === "manual" ? "Manually added" : "Detected from email"}
                      </p>
                    </div>
                    {listing.url && (
                      <a href={listing.url} target="_blank" rel="noopener noreferrer" style={iconButtonStyle}>
                        <ExternalLink size={14} />
                      </a>
                    )}
                  </div>

                  <div style={icalContainerStyle}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                      <Calendar size={14} color="#666" />
                      <span style={icalLabelStyle}>iCal Sync URL</span>
                    </div>
                    <div style={copyGroupStyle}>
                      <input 
                        readOnly 
                        value={`${window.location.origin}/api/ical?email=${email}&propertyName=${listing.name}`}
                        style={copyInputStyle}
                      />
                      <button 
                        onClick={() => copyICalLink(listing.name)}
                        style={copiedId === listing.name ? copiedButtonStyle : copyButtonStyle}
                      >
                        {copiedId === listing.name ? <Check size={14} /> : <Copy size={14} />}
                        {copiedId === listing.name ? "Copied" : "Copy"}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Footer info */}
        <div style={infoBoxStyle}>
          <Info size={16} color="#888" style={{ flexShrink: 0 }} />
          <p>Copy these URLs into Google Calendar or Apple Calendar to sync your bookings automatically.</p>
        </div>

        <button 
          onClick={() => router.push("/demo")}
          style={finishButtonStyle}
        >
          Go to Dashboard
          <ChevronRight size={18} />
        </button>
      </main>

      <style jsx global>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .animate-spin {
          animation: spin 1s linear infinite;
        }
      `}</style>
    </div>
  );
}

// ── Styles ──────────────────────────────────────────────────────────────────

const containerStyle: React.CSSProperties = {
  minHeight: "100vh",
  backgroundColor: "#050505",
  color: "#fff",
  fontFamily: "var(--font-geist-sans), system-ui, sans-serif",
  padding: "40px 20px",
  backgroundImage: "radial-gradient(circle at 50% -20%, #111, transparent)",
};

const loadingOverlayStyle: React.CSSProperties = {
  position: "fixed",
  inset: 0,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  backgroundColor: "#050505",
  zIndex: 100,
};

const headerStyle: React.CSSProperties = {
  maxWidth: "900px",
  margin: "0 auto 40px",
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
};

const logoCircleStyle: React.CSSProperties = {
  width: "36px",
  height: "36px",
  borderRadius: "50%",
  backgroundColor: "#fff",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  boxShadow: "0 0 20px rgba(255,255,255,0.2)",
};

const titleStyle: React.CSSProperties = {
  fontSize: "1.25rem",
  fontWeight: 700,
  letterSpacing: "-0.02em",
};

const emailBadgeStyle: React.CSSProperties = {
  fontSize: "0.8rem",
  color: "#666",
  backgroundColor: "#111",
  padding: "6px 12px",
  borderRadius: "20px",
  border: "1px solid #222",
};

const mainStyle: React.CSSProperties = {
  maxWidth: "900px",
  margin: "0 auto",
};

const progressCardStyle: React.CSSProperties = {
  background: "linear-gradient(135deg, #111, #0a0a0a)",
  border: "1px solid #1a1a1a",
  borderRadius: "16px",
  padding: "24px",
  marginBottom: "24px",
};

const statusBadgeStyle: React.CSSProperties = {
  fontSize: "0.75rem",
  fontWeight: 600,
  color: "#fff",
  backgroundColor: "#333",
  padding: "4px 10px",
  borderRadius: "6px",
};

const sectionTitleStyle: React.CSSProperties = {
  fontSize: "1.5rem",
  fontWeight: 700,
  margin: 0,
};

const descriptionStyle: React.CSSProperties = {
  color: "#888",
  fontSize: "1rem",
  lineHeight: 1.5,
  margin: 0,
};

const cardStyle: React.CSSProperties = {
  backgroundColor: "#0a0a0a",
  border: "1px solid #1a1a1a",
  borderRadius: "16px",
  padding: "24px",
};

const cardTitleStyle: React.CSSProperties = {
  fontSize: "1rem",
  fontWeight: 600,
  marginBottom: "20px",
  color: "#ccc",
};

const formStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "1fr 1.5fr auto",
  gap: "16px",
  alignItems: "flex-end",
};

const inputGroupStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "8px",
};

const labelStyle: React.CSSProperties = {
  fontSize: "0.75rem",
  fontWeight: 600,
  color: "#555",
  textTransform: "uppercase",
  letterSpacing: "0.05em",
};

const inputStyle: React.CSSProperties = {
  backgroundColor: "#111",
  border: "1px solid #222",
  borderRadius: "8px",
  padding: "12px 16px",
  color: "#fff",
  fontSize: "0.9rem",
  outline: "none",
  transition: "border-color 0.2s",
};

const submitButtonStyle: React.CSSProperties = {
  backgroundColor: "#fff",
  color: "#000",
  border: "none",
  borderRadius: "8px",
  padding: "12px 20px",
  fontWeight: 600,
  fontSize: "0.9rem",
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  gap: "8px",
  height: "45px",
};

const gridStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(400px, 1fr))",
  gap: "20px",
};

const listingCardStyle: React.CSSProperties = {
  backgroundColor: "#0a0a0a",
  border: "1px solid #1a1a1a",
  borderRadius: "16px",
  padding: "20px",
  transition: "transform 0.2s, border-color 0.2s",
};

const listingHeaderStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "12px",
  marginBottom: "20px",
};

const listingIconContainerStyle: React.CSSProperties = {
  width: "36px",
  height: "36px",
  borderRadius: "10px",
  backgroundColor: "#1a1a1a",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};

const listingNameStyle: React.CSSProperties = {
  fontSize: "1rem",
  fontWeight: 600,
  margin: 0,
};

const listingTypeStyle: React.CSSProperties = {
  fontSize: "0.75rem",
  color: "#444",
  margin: "2px 0 0",
};

const iconButtonStyle: React.CSSProperties = {
  color: "#444",
  padding: "8px",
  borderRadius: "8px",
  border: "1px solid #1a1a1a",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  transition: "all 0.2s",
};

const icalContainerStyle: React.CSSProperties = {
  backgroundColor: "#0d0d0d",
  borderRadius: "12px",
  padding: "16px",
  border: "1px solid #111",
};

const icalLabelStyle: React.CSSProperties = {
  fontSize: "0.75rem",
  fontWeight: 600,
  color: "#444",
};

const copyGroupStyle: React.CSSProperties = {
  display: "flex",
  gap: "8px",
};

const copyInputStyle: React.CSSProperties = {
  flex: 1,
  backgroundColor: "transparent",
  border: "none",
  color: "#888",
  fontSize: "0.8rem",
  outline: "none",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

const copyButtonStyle: React.CSSProperties = {
  backgroundColor: "#1a1a1a",
  color: "#fff",
  border: "1px solid #222",
  borderRadius: "6px",
  padding: "6px 12px",
  fontSize: "0.75rem",
  fontWeight: 600,
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  gap: "6px",
};

const copiedButtonStyle: React.CSSProperties = {
  ...copyButtonStyle,
  backgroundColor: "#0d1f14",
  color: "#22c55e",
  borderColor: "#1a3a24",
};

const countBadgeStyle: React.CSSProperties = {
  backgroundColor: "#1a1a1a",
  color: "#888",
  fontSize: "0.75rem",
  fontWeight: 700,
  padding: "2px 8px",
  borderRadius: "10px",
};

const emptyStateStyle: React.CSSProperties = {
  textAlign: "center",
  padding: "60px 0",
  color: "#333",
  backgroundColor: "#0a0a0a",
  border: "1px dashed #1a1a1a",
  borderRadius: "16px",
};

const infoBoxStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "flex-start",
  gap: "12px",
  backgroundColor: "#0a0a0a",
  padding: "16px",
  borderRadius: "12px",
  marginTop: "40px",
  fontSize: "0.85rem",
  color: "#666",
  border: "1px solid #111",
};

const finishButtonStyle: React.CSSProperties = {
  marginTop: "32px",
  width: "100%",
  backgroundColor: "#fff",
  color: "#000",
  border: "none",
  borderRadius: "12px",
  padding: "16px",
  fontWeight: 700,
  fontSize: "1rem",
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "8px",
  boxShadow: "0 10px 30px rgba(255,255,255,0.05)",
};

const successMsgStyle: React.CSSProperties = {
  color: "#22c55e",
  fontSize: "0.8rem",
  marginTop: "12px",
  fontWeight: 500,
};
