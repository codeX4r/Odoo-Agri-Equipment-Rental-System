-- A tractor with its operator, without a tool of ours. Sample prices until the owner confirms them.
INSERT INTO "service_rates" ("service", "basis", "rate", "confirmed", "updated_at") VALUES ('TRACTOR', 'HOUR', 700, false, now());
INSERT INTO "other_rates" ("service", "basis", "rate", "updated_at") VALUES
  ('TRACTOR', 'ACRE', 700, now()), ('TRACTOR', 'WEEK', 28000, now()), ('TRACTOR', 'MONTH', 98000, now());
