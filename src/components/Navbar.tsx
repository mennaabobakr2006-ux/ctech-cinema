import { Film } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.tsx";

export function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const isStaffOrAdmin = user?.role === "staff" || user?.role === "super_admin";

  const linkClass = (path: string) =>
    `text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
      location.pathname === path
        ? "text-white"
        : "text-zinc-400 hover:text-white"
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-[#09090B]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2.5 font-display text-xl font-bold tracking-tight text-white whitespace-nowrap"
        >
          <Film className="h-5 w-5 text-[#E50914]" aria-hidden="true" />
          <span>Ctech</span>
        </Link>

        <nav className="hidden items-center gap-7 md:flex" aria-label="Primary Navigation">
          <Link to="/" className={linkClass("/")}>
            Movies
          </Link>
          <Link to="/bookings" className={linkClass("/bookings")}>
            My Bookings
          </Link>
          {isStaffOrAdmin && (
            <Link to="/dashboard" className={linkClass("/dashboard")}>
              Analytics &amp; Ops
            </Link>
          )}
        </nav>

        <div className="flex shrink-0 items-center gap-3">
          {user ? (
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate("/");
              }}
              title={`Signed in as ${user.email} (${user.role})`}
              className="cursor-pointer rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-medium text-zinc-100 transition-colors hover:border-[#E50914] hover:text-white whitespace-nowrap shrink-0"
            >
              {user.fullName.split(" ")[0]} · Sign Out
            </button>
          ) : (
            <Link
              to="/login"
              className="rounded-lg bg-[#E50914] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#c80711] whitespace-nowrap shrink-0"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>

      <nav
        className="flex items-center justify-center gap-6 border-t border-zinc-800/60 px-4 py-2 text-xs font-medium text-zinc-400 md:hidden"
        aria-label="Mobile Navigation"
      >
        <Link to="/" className="hover:text-white whitespace-nowrap shrink-0">
          Movies
        </Link>
        <Link to="/bookings" className="hover:text-white whitespace-nowrap shrink-0">
          My Bookings
        </Link>
        {isStaffOrAdmin && (
          <Link to="/dashboard" className="hover:text-white whitespace-nowrap shrink-0">
            Analytics &amp; Ops
          </Link>
        )}
      </nav>
    </header>
  );
}
