const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_KEY;
const shortcode = process.env.SHORTCODE;
const runId = process.env.RUN_ID || "manual";
const shard = process.env.SHARD || "0";
const outcome = process.env.WATCH_OUTCOME || "unknown";

async function main() {
  if (!url || !key || !shortcode) {
    console.log("Missing env vars, skipping report.");
    return;
  }

  const viewsSent = Number(process.env.VIEWS_SENT || 0);
  const viewsFailed = Number(process.env.VIEWS_FAILED || 0);
  const status = outcome === "success" ? "done" : "partial_or_failed";

  const endpoint = `${url}/rest/v1/reels?shortcode=eq.${encodeURIComponent(shortcode)}`;
  const res = await fetch(endpoint, {
    method: "PATCH",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify({
      status,
      views_sent: viewsSent,
      views_failed: viewsFailed,
      run_id: `${runId}-shard-${shard}`,
    }),
  });

  const text = await res.text();
  console.log("Supabase report status:", res.status, text);
}

main().catch((err) => {
  console.error("Report error:", err);
  process.exit(1);
});
