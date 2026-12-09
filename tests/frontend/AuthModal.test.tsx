// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AuthModal } from "../../src/components/AuthModal.tsx";
import { expectNoAxeViolations } from "./axeHelper.ts";
import { jsonResponse } from "./fetchHelper.ts";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("AuthModal accessibility and strong password validation", () => {
  it("renders accessible dialog, loads demo accounts, enforces strong registration password, and passes axe", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockReturnValue(
      jsonResponse({
        accounts: [
          {
            id: 1,
            full_name: "Muthukumar Selvam",
            email: "muthu.demo@farmshare.in",
            role: "farmer",
            farmer_district: "Thanjavur",
            farm_size_acres: 3.5,
            primary_crops: "Paddy",
          },
        ],
      })
    );

    const onClose = vi.fn();
    const { container } = render(
      <AuthModal isOpen={true} onClose={onClose} onAuthenticated={vi.fn()} />
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(await screen.findByText("Muthukumar Selvam")).toBeInTheDocument();
    await expectNoAxeViolations(container);

    // Switch to Create Account tab and validate weak password rejection client-side
    fireEvent.click(screen.getByRole("tab", { name: "Create Account" }));
    fireEvent.change(screen.getByLabelText("Full Name"), { target: { value: "Karthik" } });
    fireEvent.change(screen.getByLabelText("Phone Number"), { target: { value: "9840012345" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "karthik@example.com" } });
    fireEvent.change(screen.getByLabelText(/Password/), { target: { value: "weakonly" } });
    fireEvent.submit(screen.getByRole("button", { name: "Create Account" }).closest("form")!);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /at least 8 characters and include both letters and numbers/i
    );

    // Pressing Escape closes the modal
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });
});
