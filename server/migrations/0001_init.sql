-- Placeholder so the migration runner has something to apply.
-- Domain tables (notes, etc.) arrive in later issues.
CREATE TABLE app_info (
  key   text PRIMARY KEY,
  value text NOT NULL
);
