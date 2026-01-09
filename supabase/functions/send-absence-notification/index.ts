import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const WEBHOOK_URL = "https://n8n-cloud-n8n.qfos9e.easypanel.host/webhook/notificacion";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ success: false, error: "Method not allowed" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 405,
    });
  }

  try {
    let webhookData: unknown;
    try {
      webhookData = await req.json();
    } catch {
      return new Response(JSON.stringify({ success: false, error: "Invalid JSON body" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      });
    }

    // 1) Try POST (preferred)
    let response = await fetch(WEBHOOK_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/plain, */*",
      },
      body: JSON.stringify(webhookData),
    });

    // Some n8n webhooks are configured as GET-only; if POST isn't registered, fall back to GET
    if (response.status === 404) {
      const postText = await response.text();
      const looksLikeMethodMismatch = postText
        .toLowerCase()
        .includes("not registered for post requests");

      if (looksLikeMethodMismatch) {
        const url = new URL(WEBHOOK_URL);
        url.searchParams.set("payload", JSON.stringify(webhookData));

        response = await fetch(url.toString(), {
          method: "GET",
          headers: {
            Accept: "application/json, text/plain, */*",
          },
        });

        const responseText = await response.text();
        return new Response(
          JSON.stringify({
            success: response.ok,
            status: response.status,
            method: "GET",
            response: responseText,
          }),
          {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: response.ok ? 200 : 502,
          },
        );
      }

      // Not a method mismatch: return original 404 details
      return new Response(
        JSON.stringify({ success: false, status: 404, method: "POST", response: postText }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 502,
        },
      );
    }

    const responseText = await response.text();

    return new Response(
      JSON.stringify({
        success: response.ok,
        status: response.status,
        method: "POST",
        response: responseText,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: response.ok ? 200 : 502,
      },
    );
  } catch (error: unknown) {
    console.error("Error sending webhook:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ success: false, error: errorMessage }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
