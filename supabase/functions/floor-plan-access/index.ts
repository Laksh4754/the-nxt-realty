import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};
const reply = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers: cors });
const validUuid = (value: unknown) => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const safePath = (value: unknown) => typeof value === "string" && /^floor-plans\/[A-Za-z0-9._/-]{1,180}\.pdf$/i.test(value) && !value.includes("..") && !value.includes("\\");
const clean = (value: unknown, max: number) => typeof value === "string" ? value.trim().replace(/[<>\u0000-\u001f]/g, "").slice(0, max) : "";

async function keyedHash(secret: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return reply(405, { error: "Method not allowed." });
  const declaredSize = Number(request.headers.get("content-length") || 0);
  if (declaredSize > 8192) return reply(413, { error: "Request is too large." });

  let body: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (raw.length > 8192) return reply(413, { error: "Request is too large." });
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return reply(400, { error: "Invalid request." });
    body = parsed;
  } catch {
    return reply(400, { error: "Invalid request." });
  }

  try {
    const propertyId = body.property_id;
    const planPath = body.plan_path;
    const configuration = clean(body.configuration, 120);
    const name = clean(body.name, 120);
    const phone = clean(body.phone, 18);
    const consent = body.consent === true;
    const idempotencyKey = body.idempotency_key;
    const normalizedPhone = phone.replace(/[^+0-9]/g, "");
    if (!validUuid(propertyId) || !validUuid(idempotencyKey) || !safePath(planPath) || !configuration || !name || name.length < 2 || !/^\+?[0-9]{8,15}$/.test(normalizedPhone) || !consent) return reply(400, { error: "Please check the required details and consent." });

    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return reply(503, { error: "Service temporarily unavailable." });
    const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: property, error: propertyError } = await supabase.from("properties").select("id,project_name,title,locality,location,configurations").eq("id", propertyId).eq("status", "published").maybeSingle();
    if (propertyError || !property) return reply(404, { error: "This floor plan is unavailable." });
    const configs = Array.isArray(property.configurations) ? property.configurations : [];
    const matchingConfig = configs.find((item: any) => item && clean(item.label, 120) === configuration && Array.isArray(item.floor_plans) && item.floor_plans.some((plan: any) => plan && plan.type === "application/pdf" && plan.path === planPath && plan.visible !== false));
    if (!matchingConfig) return reply(404, { error: "This floor plan is unavailable." });
    const preferredLocation = property.locality || property.location || null;
    const leadMessage = `Requested ${clean(planPath.split("/").pop()?.replace(/\.pdf$/i, ""), 120)} for ${configuration} at listing ${propertyId}.`;

    // Rate-limit every signing request, including idempotent replays.
    const forwarded = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const ipHash = await keyedHash(serviceKey, `ip:${forwarded}`);
    const phoneHash = await keyedHash(serviceKey, `phone:${normalizedPhone}`);
    const { data: allowed, error: rateError } = await supabase.rpc("consume_floor_plan_rate_limit", { p_ip_hash: ipHash, p_phone_hash: phoneHash });
    if (rateError || allowed !== true) return reply(rateError ? 503 : 429, { error: rateError ? "Service temporarily unavailable." : "Too many requests. Please try again later." });

    // A repeated client key may only replay the same lead request.
    const { data: prior, error: priorError } = await supabase.from("leads").select("id,name,phone,message,preferred_location").eq("idempotency_key", idempotencyKey).maybeSingle();
    if (priorError) return reply(503, { error: "Service temporarily unavailable." });
    if (prior) {
      if (prior.name !== name || prior.phone !== normalizedPhone || prior.message !== leadMessage || prior.preferred_location !== preferredLocation) return reply(409, { error: "This request key was already used." });
    } else {
      const { error: insertError } = await supabase.from("leads").insert({ idempotency_key: idempotencyKey, name, phone: normalizedPhone, requirement: "Floor plan request", preferred_location: preferredLocation, message: leadMessage, source: "floor_plan_download", consent: true, status: "new" });
      if (insertError) {
        if (insertError.code !== "23505") return reply(503, { error: "Your request could not be saved. Please try again." });
        const { data: replay, error: replayError } = await supabase.from("leads").select("id,name,phone,message,preferred_location").eq("idempotency_key", idempotencyKey).maybeSingle();
        if (replayError || !replay || replay.name !== name || replay.phone !== normalizedPhone || replay.message !== leadMessage || replay.preferred_location !== preferredLocation) return reply(409, { error: "This request key was already used." });
      }
    }

    const rawDownloadName = clean(planPath.split("/").pop()?.replace(/\\.pdf$/i, ""), 120);
    const downloadBase = rawDownloadName.replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "floor-plan";
    const { data: signed, error: signError } = await supabase.storage.from("floor-plan-private").createSignedUrl(planPath, 300, { download: `${downloadBase}.pdf` });
    if (signError || !signed?.signedUrl) return reply(503, { error: "The download is temporarily unavailable. Your request has been saved; try the backup button shortly." });
    return reply(200, { signed_url: signed.signedUrl, expires_in: 300 });
  } catch {
    return reply(503, { error: "Service temporarily unavailable." });
  }
});
