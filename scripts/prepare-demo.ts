import { resolve } from "node:path";

import {
  openDatabase,
} from "../src/server/db/connection";

import {
  seedDatabase,
} from "../src/server/seed/seed";

const databasePath = resolve(
  "data",
  "gesture-demo.sqlite"
);

const db = openDatabase(databasePath);

try {
  const result = seedDatabase(db);

  console.log("========== DEMO DATABASE ==========");
  console.log("Database:", databasePath);
  console.log("Status:", result.status);
  console.log("Discoverable dataset:", result.discoverableProfiles);
  console.log("Private incoming likes:", result.incomingLikes);

  const remaining = db.prepare(`
    SELECT COUNT(*) AS count
    FROM profiles AS p
    WHERE p.id <> 'demo-user'
      AND NOT EXISTS (
        SELECT 1 FROM swipes AS s
        WHERE s.swiper_id = 'demo-user'
          AND s.target_id = p.id
      )
  `).get();

  console.log("Remaining profiles:", remaining?.count);
  console.log("Original coy.sqlite preserved.");
  console.log("DEMO DATABASE: READY");
} finally {
  db.close();
}
