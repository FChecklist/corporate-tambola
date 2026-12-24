// Pay links were part of this site's own checkout, removed in WO-24. The table stays (old rows; the account-erase step deletes them). packFor is used for price texts.
import { PACKS } from "../../../packages/shared/src/pricing";

export const PAYLINK_SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS paylink (hash TEXT PRIMARY KEY, eid TEXT NOT NULL, org TEXT NOT NULL, created_ms INTEGER NOT NULL, exp_ms INTEGER NOT NULL, revoked INTEGER NOT NULL DEFAULT 0, created_by TEXT)`,
  `CREATE INDEX IF NOT EXISTS paylink_eid ON paylink (eid)`,
];

/** The smallest pack that holds the game's limit, or null when the game needs a custom arrangement. */
export const packFor = (cap: number): number | null => PACKS.find((x) => x[0] >= cap)?.[0] ?? null;
