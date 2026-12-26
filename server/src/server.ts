import { app } from "./app.js";
import { db } from "./db.js";
import { env } from "./env.js";
import { redis } from "./redis.js";
import { startTimers } from "./timers.js";

const server = app.listen(env.PORT, (err) => {
  if (err) throw err;
  console.log(`Dharti server: http://localhost:${env.PORT}`);
});

const stopTimers = startTimers();

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => server.close(() => {
    stopTimers();
    redis.destroy();
    void db.$disconnect().then(() => process.exit(0));
  }));
}
