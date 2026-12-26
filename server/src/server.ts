import { app } from "./app.js";
import { db } from "./db.js";
import { env } from "./env.js";
import { redis } from "./redis.js";

const server = app.listen(env.PORT, (err) => {
  if (err) throw err;
  console.log(`Dharti server: http://localhost:${env.PORT}`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => server.close(() => {
    redis.destroy();
    void db.$disconnect().then(() => process.exit(0));
  }));
}
