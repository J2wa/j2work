-- Only aggregate counters. No search terms, documents, account IDs or session IDs.
CREATE TABLE careers_discovery_totals (
  day TEXT NOT NULL,
  device TEXT NOT NULL CHECK(device IN ('mobile','desktop','unknown')),
  metric TEXT NOT NULL CHECK(metric IN ('search','empty_search','shortcut','first_open')),
  hits INTEGER NOT NULL DEFAULT 0,
  elapsed_ms INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(day, device, metric)
);
