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

    // Determine role based on GHL user data with improved detection
    let isAdmin = false;

    // A) Check isAgencyAdmin or isAgencyOwner flags
    if (userData.isAgencyAdmin === true || userData.isAgencyOwner === true) {
      console.log("Admin detected via isAgencyAdmin/isAgencyOwner flag");
      isAdmin = true;
    }

    // B) Check agencyRole or role for agency_admin/agency_owner
    if (!isAdmin) {
      const agencyRole = (userData.agencyRole || "").toLowerCase();
      const userRole = (userData.role || "").toLowerCase();
      if (
        agencyRole.includes("agency_admin") || 
        agencyRole.includes("agency_owner") ||
        userRole.includes("agency_admin") || 
        userRole.includes("agency_owner")
      ) {
        console.log("Admin detected via agencyRole/role containing agency_admin/agency_owner");
        isAdmin = true;
      }
    }

    // C) Check isLocationAdmin flag
    if (!isAdmin && userData.isLocationAdmin === true) {
      console.log("Admin detected via isLocationAdmin flag");
      isAdmin = true;
    }

    // D) Check if role is exactly "Admin" (case-insensitive)
    if (!isAdmin) {
      const userRole = (userData.role || "").toLowerCase();
      if (userRole === "admin") {
        console.log("Admin detected via role = Admin");
        isAdmin = true;
      }
    }

    // E) Default to employee
    const role = isAdmin ? "admin" : "employee";
    console.log("Final determined role:", role);

    // Build name from firstName + lastName, fallback to name, then email
    let displayName = "";
    if (userData.firstName || userData.lastName) {
      displayName = [userData.firstName, userData.lastName].filter(Boolean).join(" ").trim();
    } else if (userData.name) {
      displayName = userData.name;
    } else if (userData.email) {
      displayName = userData.email.split("@")[0]; // Use email prefix as fallback
    }
    
    console.log("Display name determined:", displayName);

    return new Response(
      JSON.stringify({
        role,
        ghlRole: userData.role || userData.type,
        name: displayName || "Usuario",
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
