import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "You must sign in first." }, 401);

  const callerClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
  const { data: { user }, error: authError } = await callerClient.auth.getUser();
  if (authError || !user) return json({ error: "Your session is invalid or expired. Please sign in again." }, 401);

  const adminClient = createClient(supabaseUrl, serviceRoleKey);
  const { data: caller, error: profileError } = await adminClient.from("profiles")
    .select("id, role, is_active").eq("id", user.id).single();
  if (profileError || !caller || !caller.is_active) return json({ error: "Your account is not authorized to create users." }, 403);

  let body: { email?: string; full_name?: string; role?: string };
  try { body = await req.json(); } catch { return json({ error: "Invalid request body." }, 400); }
  const email = String(body.email || "").trim().toLowerCase();
  const fullName = String(body.full_name || "").trim();
  const requestedRole = String(body.role || "");
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a valid email address." }, 400);
  if (!fullName || fullName.length > 120) return json({ error: "Enter the staff member's complete name (maximum 120 characters)." }, 400);

  const permitted = caller.role === "admin"
    ? ["registrar", "teacher"].includes(requestedRole)
    : caller.role === "registrar" && requestedRole === "teacher";
  if (!permitted) return json({ error: "You do not have permission to create this account role." }, 403);

  const { data: existing } = await adminClient.from("profiles").select("id").eq("email", email).maybeSingle();
  if (existing) return json({ error: "An account with this email address already exists." }, 409);

  const { data, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName },
  });
  if (inviteError || !data.user) return json({ error: inviteError?.message || "Unable to send the invitation." }, 400);

  const { error: updateError } = await adminClient.from("profiles").update({
    full_name: fullName,
    email,
    role: requestedRole,
    is_active: true,
  }).eq("id", data.user.id);

  if (updateError) {
    // Prevent an invited account with an incorrect/default role from remaining active.
    await adminClient.auth.admin.deleteUser(data.user.id);
    return json({ error: "The account invitation could not be configured. No account was retained." }, 500);
  }

  return json({ success: true, user_id: data.user.id, email, role: requestedRole });
});

function json(payload: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
