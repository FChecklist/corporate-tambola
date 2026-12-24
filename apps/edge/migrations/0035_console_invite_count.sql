-- Housie 1.17.22 (WO-29, D-23): console bridge build 3 (console-bridge/schema.ts) adds the role-invitation allowances. One row per counter:
-- k = "g/<game>" (for the life of the game; deleted with the game by eraseRoles), "o/<day>/<account>" or "r/<day>/<mailbox hash>" (daily, swept the next day). No address is kept here.
-- The bridge also creates this table itself the first time it is used (the live database token cannot run CREATE TABLE), so applying this file is optional and harmless.
CREATE TABLE IF NOT EXISTS console_invite_count (k TEXT PRIMARY KEY, n INTEGER NOT NULL, day TEXT);
