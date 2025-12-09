import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { userId, accessToken } = await req.json();

    if (!userId || !accessToken) {
      return new Response(
        JSON.stringify({ error: "userId and accessToken are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Call GHL API to get user data
    const ghlResponse = await fetch(
      `https://services.leadconnectorhq.com/users/${userId}`,
      {
        method: "GET",
        headers: {
          "Authorization": `Bearer ${accessToken}`,
          "Version": "2021-07-28",
          "Accept": "application/json",
        },
      }
    );

    if (!ghlResponse.ok) {
      const errorText = await ghlResponse.text();
      console.error("GHL API error:", ghlResponse.status, errorText);
      return new Response(
        JSON.stringify({ error: "Failed to fetch user from GHL", details: errorText }),
        { status: ghlResponse.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const userData = await ghlResponse.json();
    console.log("GHL user data:", JSON.stringify(userData));

    // Determine role based on GHL user data
    // Admin roles in GHL: "admin", "agency-admin", "agency-owner", "account-owner"
    const ghlRole = userData.role?.toLowerCase() || userData.type?.toLowerCase() || "";
    const adminRoles = ["admin", "agency admin", "agency-admin", "agency owner", "agency-owner", "account owner", "account-owner"];
    
    const isAdmin = adminRoles.some(adminRole => ghlRole.includes(adminRole.replace(" ", ""))) || 
                   adminRoles.some(adminRole => ghlRole.includes(adminRole));

    const role = isAdmin ? "admin" : "employee";

    return new Response(
      JSON.stringify({
        role,
        ghlRole: userData.role || userData.type,
        name: userData.name || userData.firstName + " " + userData.lastName,
        email: userData.email,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error in get-ghl-user-role:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
