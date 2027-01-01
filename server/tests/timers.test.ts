import { expect, test, vi } from "vitest";
import { db } from "../src/db.js";
import { sendWaiting } from "../src/lib/outbox.js";
import { startTimers } from "../src/timers.js";

vi.mock("../src/lib/outbox.js", () => ({ sendWaiting: vi.fn(async () => {}) }));

test("automatic reminders allow a cold start, skip overlapping runs and recover next hour", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  const hour = 3_600_000;
  const first = Promise.withResolvers<number>();
  const transaction = vi.spyOn(db, "$transaction").mockReturnValueOnce(first.promise).mockResolvedValue(0);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const stop = startTimers();
  try {
    expect(transaction).toHaveBeenCalledWith(expect.any(Function), { maxWait: 15_000 });
    await vi.advanceTimersByTimeAsync(hour);
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(sendWaiting).toHaveBeenCalledTimes(61);
    const error = new Error("Connection unavailable");
    first.reject(error);
    await vi.advanceTimersByTimeAsync(hour);
    expect(log).toHaveBeenCalledWith("Preparing reminders failed", error);
    expect(transaction).toHaveBeenCalledTimes(2);
  } finally {
    stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
  }
});
