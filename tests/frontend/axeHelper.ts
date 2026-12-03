import { expect } from "vitest";
import { axe } from "vitest-axe";

export async function expectNoAxeViolations(container: Element): Promise<void> {
  const results = await axe(container, {
    rules: {
      // jsdom does not implement canvas/getComputedTextLength for full CSS color-contrast
      "color-contrast": { enabled: false },
    },
  });
  const violations = results.violations.map(
    (v) =>
      `${v.id} (${v.impact ?? "unknown"}): ${v.help} [${v.nodes.map((n) => n.target.join(" ")).join("; ")}]`
  );
  expect(violations).toEqual([]);
}
