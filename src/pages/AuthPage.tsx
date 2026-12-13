import { FormEvent, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Film } from "lucide-react";
import { useAuth } from "../context/AuthContext.tsx";

const AUTH_BG_IMAGE = "/assets/aistudio/cinema_f342748d.jpg";

interface AuthPageProps {
  onToast: (msg: string) => void;
}

const DEMO_ROLES = [
  { label: "Super Admin", email: "admin@ctech.com", pass: "Admin@123" },
  { label: "Staff", email: "staff@ctech.com", pass: "Staff@123" },
  { label: "Standard User", email: "user@ctech.com", pass: "User@123" },
] as const;

export function AuthPage({ onToast }: AuthPageProps) {
  const { loginWithCredentials, registerAccount, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget =
    (location.state as { from?: string } | null)?.from || "/";

  const [isSignUp, setIsSignUp] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const nameError =
    isSignUp && fullName.length > 0 && fullName.trim().length < 2
      ? "Name must be at least 2 characters."
      : null;
  const emailError =
    email.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      ? "Enter a valid email address."
      : null;
  const passwordError =
    password.length > 0 && password.length < 6
      ? "Password must be at least 6 characters."
      : null;

  const formValid =
    (!isSignUp || fullName.trim().length >= 2) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) &&
    password.length >= 6;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError(null);
    if (!formValid) {
      setServerError("Please fix the highlighted validation fields.");
      return;
    }

    setSubmitting(true);
    try {
      const signedInUser = isSignUp
        ? await registerAccount(fullName.trim(), email.trim(), password)
        : await loginWithCredentials(email.trim(), password);

      onToast(`Signed in as ${signedInUser.fullName}`);
      if (
        redirectTarget === "/" &&
        (signedInUser.role === "super_admin" || signedInUser.role === "staff")
      ) {
        navigate("/dashboard", { replace: true });
      } else {
        navigate(redirectTarget, { replace: true });
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setServerError(null);
    setSubmitting(true);
    try {
      const signedInUser = await loginWithGoogle();
      onToast(`Signed in with Google as ${signedInUser.fullName}`);
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : "Google Sign-In was cancelled or failed."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-[calc(100vh-65px)] items-center justify-center overflow-hidden px-4 py-12">
      <img
        src={AUTH_BG_IMAGE}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-bottom opacity-65"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#09090B]/75 via-[#09090B]/55 to-[#09090B]/85"
      />

      <div className="relative w-full max-w-md rounded-xl border border-zinc-800/90 bg-[#121216]/90 p-6 shadow-2xl backdrop-blur-md sm:p-8">
        <div className="flex flex-col items-center text-center">
          <Film className="h-7 w-7 text-[#E50914]" aria-hidden="true" />
          <h1 className="mt-3 font-display text-2xl font-bold text-white">
            {isSignUp ? "Create Account" : "Sign In to Ctech"}
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            {isSignUp
              ? "Create an account to reserve seats and save your tickets"
              : "Sign in to manage your tickets and seat bookings"}
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          {isSignUp && (
            <div>
              <label htmlFor="page-fullname" className="block text-xs font-medium text-zinc-400">
                Full Name
              </label>
              <input
                id="page-fullname"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nour Hassan"
                className="mt-1.5 h-11 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#E50914] focus:outline-none"
              />
              {nameError && <p className="mt-1 text-xs text-red-400">{nameError}</p>}
            </div>
          )}

          <div>
            <label htmlFor="page-email" className="block text-xs font-medium text-zinc-400">
              Email Address
            </label>
            <input
              id="page-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="user@ctech.com"
              className="mt-1.5 h-11 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#E50914] focus:outline-none"
            />
            {emailError && <p className="mt-1 text-xs text-red-400">{emailError}</p>}
          </div>

          <div>
            <label htmlFor="page-password" className="block text-xs font-medium text-zinc-400">
              Password
            </label>
            <div className="relative mt-1.5">
              <input
                id="page-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="h-11 w-full rounded-lg border border-zinc-700 bg-zinc-900 pl-3 pr-10 text-sm text-white placeholder:text-zinc-500 focus:border-[#E50914] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-zinc-400 hover:text-white"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {passwordError && <p className="mt-1 text-xs text-red-400">{passwordError}</p>}
          </div>

          {serverError && (
            <p className="rounded-lg border border-red-900/60 bg-red-950/50 px-3 py-2 text-xs text-red-300">
              {serverError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full cursor-pointer rounded-lg bg-[#E50914] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#c80711] disabled:opacity-60"
          >
            {submitting ? "Authenticating..." : isSignUp ? "Create Account" : "Sign In"}
          </button>
        </form>

        <div className="mt-4">
          <button
            type="button"
            disabled={submitting}
            onClick={handleGoogleSignIn}
            className="w-full cursor-pointer rounded-lg border border-zinc-700 bg-zinc-900 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:text-white"
          >
            Continue with Google
          </button>
        </div>

        {!isSignUp && (
          <div className="mt-6 border-t border-zinc-800 pt-5">
            <p className="text-xs font-medium text-zinc-400">
              Quick Demo Sign-In
            </p>
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {DEMO_ROLES.map((d) => (
                <button
                  key={d.email}
                  type="button"
                  onClick={() => {
                    setEmail(d.email);
                    setPassword(d.pass);
                    setServerError(null);
                  }}
                  className="cursor-pointer rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-600 hover:text-white whitespace-nowrap"
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <p className="mt-5 text-center text-xs text-zinc-400">
          {isSignUp ? "Already have an account? " : "Need an account? "}
          <button
            type="button"
            onClick={() => {
              setIsSignUp((prev) => !prev);
              setServerError(null);
            }}
            className="cursor-pointer font-semibold text-[#E50914] hover:underline"
          >
            {isSignUp ? "Sign In" : "Sign Up"}
          </button>
        </p>
      </div>
    </div>
  );
}
