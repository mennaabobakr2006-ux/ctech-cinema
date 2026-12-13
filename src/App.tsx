import { useCallback, useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext.tsx";
import { Navbar } from "./components/Navbar.tsx";
import { ProtectedRoute } from "./components/ProtectedRoute.tsx";
import { StorefrontPage } from "./pages/StorefrontPage.tsx";
import { AuthPage } from "./pages/AuthPage.tsx";
import { BookingsPage } from "./pages/BookingsPage.tsx";
import { DashboardPage } from "./pages/DashboardPage.tsx";

export default function App() {
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(t);
  }, [toastMessage]);

  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="min-h-screen bg-[#09090B] text-zinc-100">
          <Navbar />

          <Routes>
            <Route path="/" element={<StorefrontPage onToast={showToast} />} />
            <Route path="/login" element={<AuthPage onToast={showToast} />} />
            <Route
              path="/bookings"
              element={
                <ProtectedRoute>
                  <BookingsPage onToast={showToast} />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute allowedRoles={["staff", "super_admin"]}>
                  <DashboardPage onToast={showToast} />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>

          {toastMessage && (
            <div
              role="status"
              aria-live="polite"
              className="fixed bottom-5 right-5 z-50 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm font-medium text-white shadow-xl"
            >
              {toastMessage}
            </div>
          )}
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
}
