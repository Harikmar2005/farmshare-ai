import { describe, expect, it } from "vitest";

import { parseJsonRecord, parseJsonStringRecord } from "../../shared/formatters.ts";
import {
  addDaysIso,
  formatBookingStatus,
  formatInr,
  formatPhoneHref,
  getErrorMessage,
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

  it("parses JSON string arrays, records, and string dictionaries safely", () => {
    expect(parseJsonStringArray('["Paddy","Sugarcane"]')).toEqual(["Paddy", "Sugarcane"]);
    expect(parseJsonStringArray("invalid json")).toEqual([]);
    expect(parseJsonStringArray('{"a":1}')).toEqual([]);
    expect(parseJsonStringArray('[1, "Banana", null]')).toEqual(["Banana"]);

    expect(parseJsonRecord('{"hp":50,"brand":"Kubota"}')).toEqual({ hp: 50, brand: "Kubota" });
    expect(parseJsonRecord("[1,2,3]")).toEqual({});
    expect(parseJsonRecord("{bad json")).toEqual({});
    expect(parseJsonRecord(null)).toEqual({});

    expect(parseJsonStringRecord('{"power":"50 HP","pto":true,"count":4,"nested":{}}')).toEqual({
      power: "50 HP",
      pto: "true",
      count: "4",
    });
  });

  it("extracts display-safe error messages with fallback", () => {
    expect(getErrorMessage(new Error("Booking failed"), "Fallback")).toBe("Booking failed");
    expect(getErrorMessage(new Error("   "), "Fallback")).toBe("Fallback");
    expect(getErrorMessage("raw string", "Fallback")).toBe("Fallback");
  });

  it("formats booking statuses in English and bilingual Tamil", () => {
    expect(formatBookingStatus("Accepted", "en")).toBe("Accepted");
    expect(formatBookingStatus("Accepted", "ta")).toContain("ஏற்கப்பட்டது");
    expect(formatBookingStatus("Pending", "ta")).toContain("நிலுவையில்");
  });
});
