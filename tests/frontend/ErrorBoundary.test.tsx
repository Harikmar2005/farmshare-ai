// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ErrorBoundary } from "../../src/components/ErrorBoundary.tsx";
import { expectNoAxeViolations } from "./axeHelper.ts";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("ErrorBoundary accessible bilingual recovery", () => {
  it("catches render error, displays English/Tamil fallback with Retry, and recovers cleanly", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    let shouldThrow = true;
    function CrashyChild() {
      if (shouldThrow) {
        throw new Error("Simulated render crash");
      }
      return <p>Healthy view content</p>;
    }

    const { container } = render(
      <ErrorBoundary
        sectionLabel="Marketplace"
        onRetry={() => {
          shouldThrow = false;
        }}
      >
        <CrashyChild />
      </ErrorBoundary>
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Marketplace: Something went wrong");
    expect(alert).toHaveTextContent("இந்தப் பகுதியில் எதிர்பாராத பிழை ஏற்பட்டுள்ளது");
    expect(alert).toHaveTextContent("Simulated render crash");

    await expectNoAxeViolations(container);

    // Clear the underlying failure state and trigger Retry
    shouldThrow = false;
    fireEvent.click(screen.getByRole("button", { name: /Try Again/i }));

    expect(screen.getByText("Healthy view content")).toBeInTheDocument();
  });
});
