// Zolop: AI guidance (Phase 7) — one-shot, no persistence.
//
// Explicitly NOT a chat/assistant with history: this function reads
// nothing it hasn't just been given, writes nothing to the database, and
// returns exactly one response per call. No table backs this feature —
// each request is submitted, processed, returned, and discarded. If a
// future phase needs history, that is a new, separate decision, not an
// extension of this function.
//
// One reusable system prompt (SYSTEM_PROMPT below) for all six guidance
// categories — the category is passed as structured context alongside the
// user's goals/obstacles/intent/memory, not selected via six different
// prompts. GUIDANCE_CATEGORY_SLUGS is duplicated from
// packages/shared/src/ai-guidance.ts rather than imported: Deno edge
// functions don't resolve this pnpm workspace package, so server-side
// validation here is its own independent check — the same
// always-re-validate-server-side posture every RPC in this codebase
// already follows (e.g. create_feed_listing revalidating what the client's
// zod schema already checked).
//
// Reads the caller's own user_goals/user_obstacles/user_intents/
// user_memory through a JWT-scoped client (RLS naturally limits every
// query to auth.uid() = caller) — no service-role key is used or needed
// anywhere in this function, unlike delete-account.
//
// Rate limiting: application-level, via the
// check_and_increment_ai_guidance_usage() RPC (see its own migration,
// 20260721110000_create_ai_guidance_usage.sql) — the primary enforcement
// mechanism. A separate Anthropic Console spend cap on the API key is a
// global backstop only, configured outside this codebase, not represented
// here or in that migration.
//
// Deploy with:
//   supabase functions deploy ai-guidance
// and set ANTHROPIC_API_KEY as a function secret (never read from
// apps/mobile or apps/web — same posture as SUPABASE_SERVICE_ROLE_KEY in
// delete-account/index.ts).

import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const GUIDANCE_CATEGORY_SLUGS = ["goals", "what_to_post", "progress", "opportunities", "help", "using_platform"] as const;
type GuidanceCategory = (typeof GUIDANCE_CATEGORY_SLUGS)[number];

const CATEGORY_LABELS: Record<GuidanceCategory, string> = {
  goals: "Your goals",
  what_to_post: "What to post",
  progress: "Making progress",
  opportunities: "Finding opportunities",
  help: "Asking for help",
  using_platform: "Using Zolop",
};

const MAX_QUESTION_LENGTH = 500;
const MAX_RESPONSE_TOKENS = 400;
const ANTHROPIC_MODEL = "claude-haiku-4-5";

const SYSTEM_PROMPT = `You are the guidance assistant inside Zolop, a goal-oriented app where people share progress, opportunities, and requests for help with others working toward similar goals. A user has asked for guidance in one specific category. Use the structured context you're given — their goal, obstacles, current intent, and background — to give a short, concrete, encouraging answer tailored to the selected category. Keep it to 2-4 short paragraphs or a short list, no more than about 200 words. Do not invent facts about the user beyond what is given. Do not tell the user to take any action outside the guidance itself — you cannot post, message, or change anything on their behalf, and you have no ability to browse the web or look anything up. If the context is sparse, give solid general advice for the category instead of asking the user clarifying questions.`;

function json(body: Record<string, unknown>, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isGuidanceCategory(value: unknown): value is GuidanceCategory {
  return typeof value === "string" && (GUIDANCE_CATEGORY_SLUGS as readonly string[]).includes(value);
}

type UserGoalRow = { goal_type_slug: string | null; custom_label: string | null; current_stage: string | null };
type UserObstacleRow = { tag_slug: string | null; note: string | null };
type UserIntentRow = { intent_slug: string | null; custom_text: string | null };
type UserMemoryRow = { category: string; key: string; value: string };

function humanize(slug: string): string {
  return slug.replace(/_/g, " ");
}

function buildContext(params: {
  category: GuidanceCategory;
  question: string | undefined;
  goal: UserGoalRow | null;
  obstacles: UserObstacleRow[];
  intent: UserIntentRow | null;
  memory: UserMemoryRow[];
}): string {
  const { category, question, goal, obstacles, intent, memory } = params;

  const goalLine = goal
    ? `${goal.custom_label ?? (goal.goal_type_slug ? humanize(goal.goal_type_slug) : "unspecified")}${goal.current_stage ? ` (stage: ${goal.current_stage})` : ""}`
    : "none set";

  const obstaclesLine =
    obstacles.length > 0
      ? obstacles.map((o) => o.note ?? (o.tag_slug ? humanize(o.tag_slug) : null)).filter(Boolean).join(", ")
      : "none noted";

  const intentLine = intent ? (intent.custom_text ?? (intent.intent_slug ? humanize(intent.intent_slug) : "unspecified")) : "none set";

  const memoryLine =
    memory.length > 0 ? memory.slice(0, 15).map((m) => `${humanize(m.category)} — ${m.key}: ${m.value}`).join("; ") : "none";

  const questionLine = question && question.length > 0 ? question : "No specific question — general guidance for this category.";

  return [
    `Category: ${CATEGORY_LABELS[category]}`,
    "",
    `User's goal: ${goalLine}`,
    `Open obstacles: ${obstaclesLine}`,
    `Current intent: ${intentLine}`,
    `Background: ${memoryLine}`,
    "",
    `User's question: ${questionLine}`,
  ].join("\n");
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

  let category: unknown;
  let question: unknown;
  try {
    const body = await req.json();
    category = body?.category;
    question = body?.question;
  } catch {
    return json({ error: "Invalid request body" }, 400);
  }

  if (!isGuidanceCategory(category)) {
    return json({ error: "Unknown guidance category." }, 400);
  }
  if (question !== undefined && typeof question !== "string") {
    return json({ error: "Invalid question." }, 400);
  }
  const trimmedQuestion = typeof question === "string" ? question.trim() : "";
  if (trimmedQuestion.length > MAX_QUESTION_LENGTH) {
    return json({ error: "Keep your question under 500 characters." }, 400);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const anthropicApiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!supabaseUrl || !anonKey || !anthropicApiKey) {
    return json({ error: "Server misconfiguration" }, 500);
  }

  // Scoped to the caller's own JWT — every query below runs under this
  // client, so RLS restricts each table read to auth.uid() = caller. No
  // service-role key is used anywhere in this function.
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

  // Application-level rate limit — the primary enforcement mechanism (a
  // separate Anthropic Console spend cap is a global backstop, configured
  // outside this codebase). check_and_increment_ai_guidance_usage() is a
  // security definer RPC with its own hardcoded limit/window — see its
  // migration comment for why the limit is never a client- or even
  // caller-supplied parameter. Checked before any goal-context queries or
  // the paid provider call, so a caller at their limit never causes either.
  const { data: usageAllowed, error: usageError } = await callerClient.rpc(
    "check_and_increment_ai_guidance_usage"
  );
  if (usageError) {
    return json({ error: "Could not verify usage limit." }, 500);
  }
  if (!usageAllowed) {
    return json({ error: "You've reached your guidance limit for today. Try again tomorrow." }, 429);
  }

  const [goalsResult, obstaclesResult, intentResult, memoryResult] = await Promise.all([
    callerClient
      .from("user_goals")
      .select("goal_type_slug, custom_label, current_stage")
      .eq("status", "active")
      .eq("is_focus", true)
      .maybeSingle(),
    callerClient.from("user_obstacles").select("tag_slug, note").eq("status", "open"),
    callerClient
      .from("user_intents")
      .select("intent_slug, custom_text")
      .order("seq", { ascending: false })
      .limit(1)
      .maybeSingle(),
    callerClient.from("user_memory").select("category, key, value"),
  ]);

  const context = buildContext({
    category,
    question: trimmedQuestion.length > 0 ? trimmedQuestion : undefined,
    goal: (goalsResult.data as UserGoalRow | null) ?? null,
    obstacles: (obstaclesResult.data as UserObstacleRow[] | null) ?? [],
    intent: (intentResult.data as UserIntentRow | null) ?? null,
    memory: (memoryResult.data as UserMemoryRow[] | null) ?? [],
  });

  let anthropicResponse: Response;
  try {
    anthropicResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": anthropicApiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: ANTHROPIC_MODEL,
        max_tokens: MAX_RESPONSE_TOKENS,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: context }],
      }),
    });
  } catch {
    return json({ error: "Could not reach the guidance service." }, 502);
  }

  if (!anthropicResponse.ok) {
    return json({ error: "Could not get guidance right now." }, 502);
  }

  const payload = await anthropicResponse.json();
  const text = payload?.content?.[0]?.text;
  if (typeof text !== "string" || text.length === 0) {
    return json({ error: "Could not get guidance right now." }, 502);
  }

  return json({ response: text }, 200);
});
