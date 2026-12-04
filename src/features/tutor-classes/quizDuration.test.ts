import { describe, expect, it } from "vitest";
import { formatAttemptDuration } from "./quizDuration";

describe("formatAttemptDuration (F06)", () => {
  it("formats short attempts in seconds instead of 0 min", () => {
    expect(formatAttemptDuration("2026-11-01T10:00:00Z", "2026-11-01T10:00:00Z")).toBe("0s");
    expect(formatAttemptDuration("2026-11-01T10:00:00Z", "2026-11-01T10:00:14Z")).toBe("14s");
    expect(formatAttemptDuration("2026-11-01T10:00:00Z", "2026-11-01T10:00:59Z")).toBe("59s");
  });

  it("formats minute and hour durations cleanly", () => {
    expect(formatAttemptDuration("2026-11-01T10:00:00Z", "2026-11-01T10:01:00Z")).toBe("1 min");
    expect(formatAttemptDuration("2026-11-01T10:00:00Z", "2026-11-01T10:01:35Z")).toBe("1m 35s");
    expect(formatAttemptDuration("2026-11-01T10:00:00Z", "2026-11-01T11:00:00Z")).toBe("1h");
    expect(formatAttemptDuration("2026-11-01T10:00:00Z", "2026-11-01T11:05:00Z")).toBe("1h 5m");
  });

  it("handles ongoing and invalid timestamps safely", () => {
    expect(formatAttemptDuration("2026-11-01T10:00:00Z", null)).toBe("In progress");
    expect(formatAttemptDuration(null, "2026-11-01T10:00:10Z")).toBe("—");
    expect(formatAttemptDuration("invalid", "2026-11-01T10:00:10Z")).toBe("—");
    expect(formatAttemptDuration("2026-11-01T10:05:00Z", "2026-11-01T10:00:00Z")).toBe("—");
  });
});
