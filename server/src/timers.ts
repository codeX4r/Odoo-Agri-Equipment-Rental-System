import { db } from "./db.js";
import { sendWaiting } from "./lib/outbox.js";
import { prepareReminders } from "./lib/reminders.js";

const MINUTE = 60_000;
/** Runs `work` now and then every `every` ms, never twice at once, and keeps the server alive when it fails. */
function repeat(name: string, every: number, work: () => Promise<unknown>) {
  let busy = false;
  const run = () => {
    if (busy) return;
    busy = true;
    work().catch((err: unknown) => console.error(`${name} failed`, err)).finally(() => (busy = false));
  };
  run();
  return setInterval(run, every);
}

/** Payment reminders are prepared by themselves every hour, and waiting messages go out every minute when a service is connected. */
export function startTimers() {
  const timers = [
    // The first connection can take longer while the hosted database wakes up.
    repeat("Preparing reminders", 60 * MINUTE, () =>
      db.$transaction((tx) => prepareReminders(tx, true), { maxWait: 15_000 })),
    repeat("Sending messages", MINUTE, sendWaiting),
  ];
  return () => timers.forEach(clearInterval);
}
