// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProtectedRoute } from "../../src/components/ProtectedRoute.tsx";

const authState = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock("../../src/context/AuthContext.tsx", () => ({
  useAuth: () => authState.value,
}));

function renderGuard(allowedRoles?: ("super_admin" | "staff" | "user")[]) {
  return render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <Routes>
        <Route path="/login" element={<div>Login page</div>} />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute allowedRoles={allowedRoles}>
              <div>Secret dashboard</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

afterEach(cleanup);

describe("ProtectedRoute guard", () => {
  it("shows a loading state while the session is verified", () => {
    authState.value = { user: null, loading: true };
    renderGuard();
    expect(screen.getByText(/verifying session/i)).toBeInTheDocument();
  });

  it("redirects anonymous visitors to /login", () => {
    authState.value = { user: null, loading: false };
    renderGuard(["staff", "super_admin"]);
    expect(screen.getByText("Login page")).toBeInTheDocument();
    expect(screen.queryByText("Secret dashboard")).not.toBeInTheDocument();
  });

  it("blocks standard users from staff-only routes", () => {
    authState.value = { user: { role: "user", email: "u@x.com" }, loading: false };
    renderGuard(["staff", "super_admin"]);
    expect(screen.getByText(/access restricted/i)).toBeInTheDocument();
    expect(screen.queryByText("Secret dashboard")).not.toBeInTheDocument();
  });

  it("lets staff through", () => {
    authState.value = { user: { role: "staff", email: "s@x.com" }, loading: false };
    renderGuard(["staff", "super_admin"]);
    expect(screen.getByText("Secret dashboard")).toBeInTheDocument();
  });
});
