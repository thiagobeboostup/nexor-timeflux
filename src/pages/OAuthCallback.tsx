import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

const OAuthCallback = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    // Extract all URL parameters
    const params: Record<string, string> = {};
    searchParams.forEach((value, key) => {
      params[key] = value;
    });

    // Store parameters in sessionStorage if needed
    if (Object.keys(params).length > 0) {
      sessionStorage.setItem("oauth_params", JSON.stringify(params));
    }

    // Redirect to dashboard with any locationId/userId params preserved
    const locationId = params.locationId || params.location_id;
    const userId = params.userId || params.user_id;
    
    const redirectUrl = locationId && userId 
      ? `/?locationId=${locationId}&userId=${userId}`
      : "/";
    
    navigate(redirectUrl, { replace: true });
  }, [navigate, searchParams]);

  return null;
};

export default OAuthCallback;
