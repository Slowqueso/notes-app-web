# Postgres only, tests run against real Postgres

We considered SQLite for tests. We chose to support only Postgres and run tests against a real throwaway Postgres instance (Docker Compose or Testcontainers). Full-text search (`tsvector`, GIN) and other Postgres features behave differently in SQLite. Supporting both would need a DB abstraction layer and duplicated search code, and tests would not prove the production behavior.
