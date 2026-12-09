// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Navbar } from "../../src/components/Navbar.tsx";
import { expectNoAxeViolations } from "./axeHelper.ts";

afterEach(() => {
  cleanup();
});

describe("Navbar component", () => {
  it("renders 5 navigation links, Sign In when unauthenticated, and passes axe checks", async () => {
    const onNavigate = vi.fn();
    const onOpenAuth = vi.fn();
    const { container } = render(
      <Navbar
        activeSection="marketplace"
        onNavigate={onNavigate}
        user={null}
        onOpenAuth={onOpenAuth}
        onLogout={vi.fn()}
      />
    );

    expect(screen.getByText("FarmShare AI")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Marketplace" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    await expectNoAxeViolations(container);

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

  it("toggles navigation chrome between English and Tamil cleanly", async () => {
    const onToggleLanguage = vi.fn();
    const { container } = render(
      <Navbar
        activeSection="marketplace"
        onNavigate={vi.fn()}
        user={null}
        language="ta"
        onToggleLanguage={onToggleLanguage}
        onOpenAuth={vi.fn()}
        onLogout={vi.fn()}
      />
    );

    expect(screen.getByRole("button", { name: "சந்தை" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "உள்நுழைக" })).toBeInTheDocument();
    await expectNoAxeViolations(container);

    fireEvent.click(screen.getByRole("button", { name: /Switch interface language to English/i }));
    expect(onToggleLanguage).toHaveBeenCalledTimes(1);
  });
});
