import { describe, expect, it } from "vitest";

import {
  addDaysIso,
  formatBookingStatus,
  formatInr,
  formatPhoneHref,
  getTodayIso,
  getTomorrowIso,
  maskPhoneNumber,
  parseJsonStringArray,
} from "../../src/lib/formatters.ts";

describe("shared/lib formatters", () => {
  it("formats INR values with Indian digit grouping", () => {
    expect(formatInr(750)).toBe("₹750");
    expect(formatInr(12500)).toBe("₹12,500");
    expect(formatInr(140000)).toBe("₹1,40,000");
    expect(formatInr(Number.NaN)).toBe("₹0");
  });

  it("sanitizes tel: links and masks phone numbers", () => {
    expect(formatPhoneHref("+91 98421-11001")).toBe("tel:+919842111001");
    expect(maskPhoneNumber("+91 98421 11001")).toBe("+91 ••••01");
    expect(maskPhoneNumber("123")).toBe("••••");
  });

  it("computes ISO calendar dates deterministically", () => {
    const fixed = Date.UTC(2026, 4, 10, 8, 30, 0);
    expect(getTodayIso(fixed)).toBe("2026-05-10");
    expect(getTomorrowIso(fixed)).toBe("2026-05-11");
    expect(addDaysIso("2026-05-10", 3)).toBe("2026-05-13");
    expect(addDaysIso("2026-05-10", -2)).toBe("2026-05-08");
  });

  it("parses JSON string arrays safely", () => {
    expect(parseJsonStringArray('["Paddy","Sugarcane"]')).toEqual(["Paddy", "Sugarcane"]);
    expect(parseJsonStringArray("invalid json")).toEqual([]);
    expect(parseJsonStringArray('{"a":1}')).toEqual([]);
    expect(parseJsonStringArray('[1, "Banana", null]')).toEqual(["Banana"]);
  });

  it("formats booking statuses in English and bilingual Tamil", () => {
    expect(formatBookingStatus("Accepted", "en")).toBe("Accepted");
    expect(formatBookingStatus("Accepted", "ta")).toContain("ஏற்கப்பட்டது");
    expect(formatBookingStatus("Pending", "ta")).toContain("நிலுவையில்");
  });
});
