// Zolop: Content Flywheel export (Phase 11, Task 11.3).
//
// Invoked on a schedule by pg_cron + pg_net (20260726170000) — never by
// any client, mobile or web. The schedule's own job is only to call this
// function; every claim/decrypt/deliver/record-outcome step happens here.
//
// For each item in a claimed batch: generates short-lived signed media
// URLs (Option C — transport only, never persisted; Content Flywheel is
// responsible for downloading and storing its own durable copy before it
// acknowledges), decrypts that item's author's credential one at a time
// immediately before use, builds the wire payload, and POSTs it to
// Content Flywheel's ingestion endpoint.
//
// Outcome mapping (all four cases below are load-bearing, not
// interchangeable — see 20260726160000's own comment on why an internal
// failure must never be recorded as a destination outcome):
//   2xx                          -> record_content_flywheel_export_outcome(..., 'succeeded')
//   4xx (deterministic rejection) -> record_content_flywheel_export_outcome(..., 'failed')
//   5xx / timeout / network error /
//   expired-signed-URL (also 5xx by the approved media-delivery design) /
//   decrypt or Vault failure      -> no outcome recorded; row stays
//                                    in_progress for the next run's
//                                    stale-reclamation window
//   missing/revoked credential    -> record_content_flywheel_export_outcome(..., 'failed')
//                                    (non-retriable without user action)
//
// Deploy with:
//   supabase functions deploy content-flywheel-export
// and set CONTENT_FLYWHEEL_CRON_SECRET, SUPABASE_SERVICE_ROLE_KEY, and
// CONTENT_FLYWHEEL_INGESTION_URL as function secrets (the service-role
// key is never read from apps/mobile or apps/web — same posture as
// delete-account/index.ts). CONTENT_FLYWHEEL_INGESTION_URL is read
// directly here, not via a database RPC — implementation-review
// correction (20260726200000): this value is used only by this function,
// never by the SQL/cron side, so a Vault round-trip for it was
// unnecessary complexity; unlike CONTENT_FLYWHEEL_CRON_SECRET, which
// genuinely needs to exist both here and in Vault (the cron job builds
// its outbound header from the Vault copy; this function verifies
// against its own), the ingestion URL has no such dual-side need.

import { createClient } from "jsr:@supabase/supabase-js@2";

type SupabaseClient = ReturnType<typeof createClient>;

const SIGNED_URL_TTL_SECONDS = 300; // comfortably exceeds Content Flywheel's own ingestion window
const POST_MEDIA_BUCKET = "post-media";
const DELIVERY_TIMEOUT_MS = 15000;

interface ClaimedRow {
  feed_item_id: string;
  kind: "post" | "poll";
  author_id: string;
  schema_version: number;
  content: Record<string, unknown>;
  source_created_at: string;
}

type Outcome = "succeeded" | "failed" | "ambiguous";

Deno.serve(async (req: Request) => {
  const cronSecret = Deno.env.get("CONTENT_FLYWHEEL_CRON_SECRET");
  const authHeader = req.headers.get("Authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: claimed, error: claimError } = await supabase.rpc("claim_content_flywheel_export_batch");
  if (claimError) {
    return new Response(JSON.stringify({ error: "claim_failed", detail: claimError.message }), { status: 500 });
  }

  const rows = (claimed ?? []) as ClaimedRow[];
  const results = { claimed: rows.length, succeeded: 0, failed: 0, leftInProgress: 0 };

  if (rows.length === 0) {
    return new Response(JSON.stringify(results), { status: 200, headers: { "Content-Type": "application/json" } });
  }

  const ingestionUrl = Deno.env.get("CONTENT_FLYWHEEL_INGESTION_URL");
  if (!ingestionUrl) {
    // Internal/infrastructure condition (secret not yet provisioned) —
    // every claimed row stays in_progress for the next run's
    // stale-reclamation window; nothing is recorded.
    results.leftInProgress = rows.length;
    return new Response(JSON.stringify({ ...results, error: "ingestion_url_unavailable" }), { status: 200 });
  }

  for (const row of rows) {
    const outcome = await deliverOne(supabase, ingestionUrl, row);
    if (outcome === "succeeded") results.succeeded++;
    else if (outcome === "failed") results.failed++;
    else results.leftInProgress++;
  }

  return new Response(JSON.stringify(results), { status: 200, headers: { "Content-Type": "application/json" } });
});

async function deliverOne(supabase: SupabaseClient, ingestionUrl: string, row: ClaimedRow): Promise<Outcome> {
  // Media: sign each item's storagePath fresh, right here, immediately
  // before this one delivery — never reused across items or attempts.
  let content = row.content;
  if (row.kind === "post") {
    const media = (row.content.media as Array<Record<string, unknown>>) ?? [];
    const signedMedia: Array<Record<string, unknown>> = [];
    for (const item of media) {
      const storagePath = item.storagePath as string;
      const { data: signed, error: signError } = await supabase.storage
        .from(POST_MEDIA_BUCKET)
        .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);
      if (signError || !signed) {
        // Storage/infrastructure failure — internal, not a destination
        // outcome. Leave the whole item in_progress rather than deliver
        // a partial media set.
        return "ambiguous";
      }
      const rest: Record<string, unknown> = {};
      for (const key of Object.keys(item)) {
        if (key !== "storagePath") rest[key] = item[key];
      }
      signedMedia.push({ ...rest, signedUrl: signed.signedUrl });
    }
    content = { ...row.content, media: signedMedia };
  }

  // Credential: decrypted one user at a time, immediately before this
  // item's own outbound delivery — never batched, never cached.
  const { data: token, error: decryptError } = await supabase.rpc(
    "decrypt_content_flywheel_credential_for_delivery",
    { p_user_id: row.author_id },
  );
  if (decryptError) {
    if (decryptError.message?.includes("content_flywheel_credential_missing")) {
      await recordOutcome(supabase, row.feed_item_id, "failed");
      return "failed";
    }
    // content_flywheel_encryption_key_unavailable, or any other decrypt
    // failure, is internal/infrastructure — leave in_progress.
    return "ambiguous";
  }

  const payload = {
    schemaVersion: row.schema_version,
    zolopUserId: row.author_id,
    sourceId: row.feed_item_id,
    kind: row.kind,
    createdAt: row.source_created_at,
    content,
  };

  let response: Response;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), DELIVERY_TIMEOUT_MS);
    try {
      response = await fetch(ingestionUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    // Network error or timeout — ambiguous, leave in_progress; Content
    // Flywheel's own (userId, sourceId) uniqueness makes a later retry
    // safe even if this attempt actually landed.
    return "ambiguous";
  }

  if (response.status >= 200 && response.status < 300) {
    await recordOutcome(supabase, row.feed_item_id, "succeeded");
    return "succeeded";
  }

  if (response.status >= 400 && response.status < 500) {
    // Deterministic rejection (auth/validation/unsupported-schema, or
    // Content Flywheel proving the request itself is permanently
    // invalid) — terminal, no auto-retry.
    await recordOutcome(supabase, row.feed_item_id, "failed");
    return "failed";
  }

  // 5xx or any other status — Content Flywheel infrastructure/storage/
  // network failure, or an expired/unusable signed media URL (returned
  // as 5xx by the approved media-delivery design specifically so a
  // reclaimed retry generates a fresh one). Ambiguous, leave in_progress.
  return "ambiguous";
}

async function recordOutcome(supabase: SupabaseClient, feedItemId: string, outcome: "succeeded" | "failed") {
  await supabase.rpc("record_content_flywheel_export_outcome", {
    p_feed_item_id: feedItemId,
    p_outcome: outcome,
  });
}
