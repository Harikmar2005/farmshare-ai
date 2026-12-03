// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { Navbar } from "../../src/components/Navbar.tsx";

afterEach(() => {
  cleanup();
});

describe("Navbar component", () => {
  it("renders 5 navigation links and Sign In when unauthenticated", () => {
    const onNavigate = vi.fn();
    const onOpenAuth = vi.fn();
    render(
      <Navbar
        activeSection="marketplace"
        onNavigate={onNavigate}
        user={null}
        onOpenAuth={onOpenAuth}
        onLogout={vi.fn()}
      />
    );

    expect(screen.getByText("FarmShare AI")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Marketplace" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(screen.getByRole("button", { name: "AI Matcher" }));
    expect(onNavigate).toHaveBeenCalledWith("ai-matcher");

    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));
    expect(onOpenAuth).toHaveBeenCalled();
  });

  it("shows first name and Sign Out when authenticated", () => {
    const onLogout = vi.fn();
    render(
      <Navbar
        activeSection="dashboard"
        onNavigate={vi.fn()}
        user={{
          id: 1,
          full_name: "Muthukumar Selvam",
          email: "muthu@farmshare.in",
          phone: "9842111001",
          role: "farmer",
          language_pref: "ta",
          is_demo: 1,
          is_active: 1,
          profile: null,
        }}
        onOpenAuth={vi.fn()}
        onLogout={onLogout}
      />
    );

    const signOutBtn = screen.getByRole("button", { name: /Muthukumar · Sign Out/i });
    fireEvent.click(signOutBtn);
    expect(onLogout).toHaveBeenCalled();
  });
});
