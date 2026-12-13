
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  auth,
  firebaseEnabled,
  signInWithGooglePopup,
  signOutFirebase,
} from "../lib/firebase.ts";
import { AuthUser } from "../types.ts";

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  loginWithCredentials: (email: string, password: string) => Promise<AuthUser>;
  registerAccount: (
    fullName: string,
    email: string,
    password: string
  ) => Promise<AuthUser>;
  loginWithGoogle: () => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const accessTokenRef = useRef<string | null>(null);
  const authModeRef = useRef<"jwt" | "firebase" | null>(null);

  // Restore session using the JWT refresh cookie or Firebase authentication.
  useEffect(() => {
    let mounted = true;

    async function initAuth(): Promise<(() => void) | undefined> {
      try {
        const refreshRes = await fetch("/api/v1/auth/refresh", {
          method: "POST",
          credentials: "include",
          headers: { "X-Requested-With": "CtechApp" },
        });

        if (refreshRes.ok) {
          const data = await refreshRes.json();

          if (mounted && data.accessToken && data.user) {
            accessTokenRef.current = data.accessToken;
            authModeRef.current = "jwt";
            setUser(data.user);
            setLoading(false);
            return;
          }
        }
      } catch {
        // No refresh cookie yet.
      }

      // Firebase is optional. JWT authentication remains available without it.
      if (!firebaseEnabled || !auth) {
        if (mounted) setLoading(false);
        return;
      }

      const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
        if (!mounted) return;

        if (fbUser && authModeRef.current !== "jwt") {
          try {
            const token = await fbUser.getIdToken();

            const res = await fetch("/api/v1/auth/firebase-sync", {
              method: "POST",
              headers: { Authorization: `Bearer ${token}` },
            });

            if (res.ok) {
              const data = await res.json();
              authModeRef.current = "firebase";
              setUser(data.user);
            }
          } catch {
            // Ignore Firebase sync errors during session restoration.
          }
        }

        if (mounted) setLoading(false);
      });

      return unsubscribe;
    }

    let cleanup: (() => void) | undefined;

    initAuth()
      .then((unsubscribe) => {
        cleanup = unsubscribe;

        if (!mounted && cleanup) {
          cleanup();
        }
      })
      .catch(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
      if (cleanup) cleanup();
    };
  }, []);

  const getActiveToken = useCallback(async (): Promise<string | null> => {
    if (authModeRef.current === "firebase" && auth?.currentUser) {
      return await auth.currentUser.getIdToken();
    }

    if (accessTokenRef.current) {
      return accessTokenRef.current;
    }

    // Attempt silent JWT refresh.
    const res = await fetch("/api/v1/auth/refresh", {
      method: "POST",
      credentials: "include",
      headers: { "X-Requested-With": "CtechApp" },
    });

    if (res.ok) {
      const data = await res.json();
      accessTokenRef.current = data.accessToken;
      authModeRef.current = "jwt";
      setUser(data.user);
      return data.accessToken;
    }

    return null;
  }, []);

  const authFetch = useCallback(
    async (input: string, init: RequestInit = {}): Promise<Response> => {
      const token = await getActiveToken();
      const headers = new Headers(init.headers);

      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }

      if (typeof init.body === "string" && !headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }

      headers.set("X-Requested-With", "CtechApp");

      let res = await fetch(input, {
        ...init,
        headers,
        credentials: "include",
      });

      if (res.status === 401 && authModeRef.current === "jwt") {
        const refreshRes = await fetch("/api/v1/auth/refresh", {
          method: "POST",
          credentials: "include",
          headers: { "X-Requested-With": "CtechApp" },
        });

        if (refreshRes.ok) {
          const data = await refreshRes.json();

          accessTokenRef.current = data.accessToken;
          setUser(data.user);

          headers.set("Authorization", `Bearer ${data.accessToken}`);

          res = await fetch(input, {
            ...init,
            headers,
            credentials: "include",
          });
        }
      }

      return res;
    },
    [getActiveToken]
  );

  const loginWithCredentials = useCallback(
    async (email: string, password: string): Promise<AuthUser> => {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "CtechApp",
        },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.error?.message || "Invalid email or password.");
      }

      accessTokenRef.current = data.accessToken;
      authModeRef.current = "jwt";
      setUser(data.user);

      return data.user as AuthUser;
    },
    []
  );

  const registerAccount = useCallback(
    async (
      fullName: string,
      email: string,
      password: string
    ): Promise<AuthUser> => {
      const res = await fetch("/api/v1/auth/register", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "CtechApp",
        },
        body: JSON.stringify({ fullName, email, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.error?.message || "Registration failed.");
      }

      accessTokenRef.current = data.accessToken;
      authModeRef.current = "jwt";
      setUser(data.user);

      return data.user as AuthUser;
    },
    []
  );

  const loginWithGoogle = useCallback(async (): Promise<AuthUser> => {
    if (!firebaseEnabled || !auth) {
      throw new Error("Google login is not configured yet.");
    }

    const cred = await signInWithGooglePopup();
    const idToken = await cred.user.getIdToken();

    const res = await fetch("/api/v1/auth/firebase-sync", {
      method: "POST",
      headers: { Authorization: `Bearer ${idToken}` },
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data?.error?.message || "Google sign-in sync failed.");
    }

    accessTokenRef.current = null;
    authModeRef.current = "firebase";
    setUser(data.user);

    return data.user as AuthUser;
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    accessTokenRef.current = null;
    authModeRef.current = null;
    setUser(null);

    await fetch("/api/v1/auth/logout", {
      method: "POST",
      credentials: "include",
      headers: { "X-Requested-With": "CtechApp" },
    }).catch(() => undefined);

    await signOutFirebase().catch(() => undefined);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authFetch,
        loginWithCredentials,
        registerAccount,
        loginWithGoogle,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);

  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return ctx;
}
