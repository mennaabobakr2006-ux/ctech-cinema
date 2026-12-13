// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthPage } from "../../src/pages/AuthPage.tsx";

const loginWithCredentials = vi.fn();
vi.mock("../../src/context/AuthContext.tsx", () => ({
  useAuth: () => ({
    loginWithCredentials,
    registerAccount: vi.fn(),
    loginWithGoogle: vi.fn(),
  }),
}));

afterEach(() => {
  cleanup();
  loginWithCredentials.mockReset();
});

const setup = () => {
  const onToast = vi.fn();
  render(
    <MemoryRouter>
      <AuthPage onToast={onToast} />
    </MemoryRouter>
  );
  return { onToast, user: userEvent.setup() };
};

describe("AuthPage real-time validation", () => {
  it("flags an invalid email as the user types", async () => {
    const { user } = setup();
    await user.type(screen.getByPlaceholderText("user@ctech.com"), "not-an-email");
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
  });

  it("flags a too-short password", async () => {
    const { user } = setup();
    await user.type(screen.getByPlaceholderText("Minimum 6 characters"), "123");
    expect(screen.getByText("Password must be at least 6 characters.")).toBeInTheDocument();
  });

  it("toggles password visibility", async () => {
    const { user } = setup();
    const input = screen.getByPlaceholderText("Minimum 6 characters");
    expect(input).toHaveAttribute("type", "password");
    await user.click(screen.getByRole("button", { name: /show password/i }));
    expect(input).toHaveAttribute("type", "text");
  });

  it("submits valid credentials to the auth context", async () => {
    loginWithCredentials.mockResolvedValue({ fullName: "Demo User", role: "user" });
    const { user, onToast } = setup();
    await user.type(screen.getByPlaceholderText("user@ctech.com"), "user@ctech.com");
    await user.type(screen.getByPlaceholderText("Minimum 6 characters"), "User@123");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));
    await waitFor(() => expect(loginWithCredentials).toHaveBeenCalledWith("user@ctech.com", "User@123"));
    expect(onToast).toHaveBeenCalledWith("Signed in as Demo User");
  });

  it("shows the server error when login fails", async () => {
    loginWithCredentials.mockRejectedValue(new Error("Invalid email or password."));
    const { user } = setup();
    await user.type(screen.getByPlaceholderText("user@ctech.com"), "user@ctech.com");
    await user.type(screen.getByPlaceholderText("Minimum 6 characters"), "wrongpass");
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));
    expect(await screen.findByText("Invalid email or password.")).toBeInTheDocument();
  });
});
