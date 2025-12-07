import { useLocation, Link } from "react-router-dom";
import { useEffect } from "react";
import { AlertTriangle, Home } from "lucide-react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="text-center">
        <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-6 border border-primary/30">
          <AlertTriangle className="w-10 h-10 text-primary" />
        </div>
        <h1 className="text-6xl font-display font-bold neon-text mb-4">404</h1>
        <p className="text-xl text-muted-foreground mb-8">
          La página que buscas no existe
        </p>
        <Link to="/" className="cyber-btn inline-flex items-center gap-2">
          <Home className="w-5 h-5" />
          Volver al Dashboard
        </Link>
      </div>
    </div>
  );
};

export default NotFound;
