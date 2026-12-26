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
    repeat("Preparing reminders", 60 * MINUTE, () => db.$transaction((tx) => prepareReminders(tx, true))),
    repeat("Sending messages", MINUTE, sendWaiting),
  ];
  return () => timers.forEach(clearInterval);
}
