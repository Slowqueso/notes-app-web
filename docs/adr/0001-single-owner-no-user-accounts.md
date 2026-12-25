# Single owner, no user accounts

This app is a personal notes manager that the Owner fully controls. There is no sign-up, no `users` table and no per-user data isolation. One password from an environment variable protects the whole app. We chose this over a multi-user design to keep the schema and auth minimal. Going multi-user later means adding an owner column to Notes and a migration.
