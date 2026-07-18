// Feed Forward: account deletion.
//
// Deleting an auth.users row requires the Supabase Admin API, which requires
// the service-role key. That key must never reach a client (mobile or web),
// so this is the only place it is ever used. Deploy with:
//
//   supabase functions deploy delete-account
//
// and ensure SUPABASE_SERVICE_ROLE_KEY is set as a function secret (it is
// NOT read from apps/mobile or apps/web — see their .env.example files).

import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return json({ error: "Missing Authorization header" }, 401);
  }

  let confirm = false;
  try {
    const body = await req.json();
    confirm = body?.confirm === true;
  } catch {
    // no/invalid body — confirm stays false
  }
  if (!confirm) {
    return json({ error: "Deletion must be explicitly confirmed" }, 400);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: "Server misconfiguration" }, 500);
  }

  // Scoped to the caller's own JWT — used only to confirm who is asking.
  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user },
    error: userError,
  } = await callerClient.auth.getUser();

  if (userError || !user) {
    return json({ error: "Not authenticated" }, 401);
  }

  // Service-role client — constructed only here, only for this one call.
  const adminClient = createClient(supabaseUrl, serviceRoleKey);

  const { error: deleteError } = await adminClient.auth.admin.deleteUser(user.id);
  if (deleteError) {
    return json({ error: deleteError.message }, 500);
  }

  // The profiles row is removed automatically via
  // "on delete cascade" from auth.users.
  return json({ success: true }, 200);
});
