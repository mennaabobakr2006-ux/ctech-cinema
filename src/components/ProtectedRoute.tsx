import { ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "../context/AuthContext.tsx";
import { UserRole } from "../types.ts";

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: UserRole[];
}

export function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-6xl items-center justify-center px-4 text-sm text-zinc-400">
        Verifying session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500/15 text-red-400">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 font-display text-2xl font-bold text-white">
          Access Restricted
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          Your account role ({user.role}) does not have permission to view this operations workspace. Sign in with a Staff or Super Admin account to continue.
        </p>
        <Link
          to="/"
          className="mt-6 rounded-lg bg-[#E50914] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#c80711]"
        >
          Return to Movies
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}
