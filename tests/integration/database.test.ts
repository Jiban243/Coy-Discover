import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
} from "vitest";

import type { DatabaseSync } from "node:sqlite";

import {
  mkdtempSync,
  rmSync,
} from "node:fs";

import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  openDatabase,
  initializeSchema,
} from "@/server/db/connection";

import {
  SCHEMA_VERSION,
} from "@/server/db/schema";


function insertProfile(
  db: DatabaseSync,
  id: string,
  age = 23,
  city: string | null = "Bengaluru",
  college: string | null = null,
  interests = JSON.stringify([
    "Music",
    "Reading",
  ])
): void {
  db.prepare(`
    INSERT INTO profiles (
      id,
      name,
      age,
      photo_url,
      bio,
      city,
      college,
      interests
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    `Test ${id}`,
    age,
    "/profiles/placeholder.svg",
    "Fictional database test profile.",
    city,
    college,
    interests
  );
}


function insertSwipe(
  db: DatabaseSync,
  swiperId: string,
  targetId: string,
  action: string
): void {
  db.prepare(`
    INSERT INTO swipes (
      swiper_id,
      target_id,
      action
    )
    VALUES (?, ?, ?)
  `).run(
    swiperId,
    targetId,
    action
  );
}


function insertMatch(
  db: DatabaseSync,
  userOneId: string,
  userTwoId: string
): void {
  db.prepare(`
    INSERT INTO matches (
      user_one_id,
      user_two_id
    )
    VALUES (?, ?)
  `).run(
    userOneId,
    userTwoId
  );
}


describe("SQLite database foundation", () => {
  let db: DatabaseSync;

  beforeEach(() => {
    db = openDatabase(":memory:");
  });

  afterEach(() => {
    db.close();
  });


  it("creates all required database tables", () => {
    const rows = db.prepare(`
      SELECT name
      FROM sqlite_master
      WHERE type = 'table'
      ORDER BY name
    `).all();

    expect(rows.map((row) => row.name))
      .toEqual([
        "matches",
        "profiles",
        "swipes",
      ]);
  });


  it("sets the expected schema version", () => {
    const row = db
      .prepare("PRAGMA user_version")
      .get();

    expect(row?.user_version)
      .toBe(SCHEMA_VERSION);
  });


  it("enables foreign key enforcement", () => {
    const row = db
      .prepare("PRAGMA foreign_keys")
      .get();

    expect(row?.foreign_keys).toBe(1);
  });


  it("initializes repeatedly without losing data", () => {
    insertProfile(db, "profile-a");

    initializeSchema(db);
    initializeSchema(db);

    const row = db.prepare(`
      SELECT COUNT(*) AS count
      FROM profiles
    `).get();

    expect(row?.count).toBe(1);
  });


  it("rejects unsupported future schema versions", () => {
    db.exec("PRAGMA user_version = 999");

    expect(() => initializeSchema(db))
      .toThrow(/Unsupported database schema version/);
  });


  it("accepts a valid adult profile", () => {
    insertProfile(db, "profile-a");

    const row = db.prepare(`
      SELECT id, age
      FROM profiles
      WHERE id = ?
    `).get("profile-a");

    expect(row?.id).toBe("profile-a");
    expect(row?.age).toBe(23);
  });


  it("accepts an adult aged exactly 18", () => {
    expect(() => {
      insertProfile(db, "profile-a", 18);
    }).not.toThrow();
  });


  it("rejects profiles younger than 18", () => {
    expect(() => {
      insertProfile(db, "profile-a", 17);
    }).toThrow();
  });


  it("rejects duplicate profile IDs", () => {
    insertProfile(db, "profile-a");

    expect(() => {
      insertProfile(db, "profile-a");
    }).toThrow();
  });


  it("requires a city or college", () => {
    expect(() => {
      insertProfile(
        db,
        "profile-a",
        23,
        null,
        null
      );
    }).toThrow();
  });


  it("accepts a college without a city", () => {
    expect(() => {
      insertProfile(
        db,
        "profile-a",
        23,
        null,
        "Fictional College"
      );
    }).not.toThrow();
  });


  it("rejects invalid interests JSON", () => {
    expect(() => {
      insertProfile(
        db,
        "profile-a",
        23,
        "Delhi",
        null,
        "invalid-json"
      );
    }).toThrow();
  });


  it("rejects interests that are not an array", () => {
    expect(() => {
      insertProfile(
        db,
        "profile-a",
        23,
        "Delhi",
        null,
        '{"interest":"Music"}'
      );
    }).toThrow();
  });


  it("rejects an empty interests array", () => {
    expect(() => {
      insertProfile(
        db,
        "profile-a",
        23,
        "Delhi",
        null,
        "[]"
      );
    }).toThrow();
  });


  it("records valid like and pass actions", () => {
    insertProfile(db, "profile-a");
    insertProfile(db, "profile-b");
    insertProfile(db, "profile-c");

    insertSwipe(
      db,
      "profile-a",
      "profile-b",
      "like"
    );

    insertSwipe(
      db,
      "profile-a",
      "profile-c",
      "pass"
    );

    const rows = db.prepare(`
      SELECT action
      FROM swipes
      ORDER BY id
    `).all();

    expect(rows.map((row) => row.action))
      .toEqual(["like", "pass"]);
  });


  it("rejects invalid swipe actions", () => {
    insertProfile(db, "profile-a");
    insertProfile(db, "profile-b");

    expect(() => {
      insertSwipe(
        db,
        "profile-a",
        "profile-b",
        "unknown"
      );
    }).toThrow();
  });


  it("rejects self-swipes", () => {
    insertProfile(db, "profile-a");

    expect(() => {
      insertSwipe(
        db,
        "profile-a",
        "profile-a",
        "like"
      );
    }).toThrow();
  });


  it("rejects swipes referencing unknown profiles", () => {
    insertProfile(db, "profile-a");

    expect(() => {
      insertSwipe(
        db,
        "profile-a",
        "unknown-profile",
        "like"
      );
    }).toThrow();
  });


  it("rejects duplicate swipe pairs", () => {
    insertProfile(db, "profile-a");
    insertProfile(db, "profile-b");

    insertSwipe(
      db,
      "profile-a",
      "profile-b",
      "like"
    );

    expect(() => {
      insertSwipe(
        db,
        "profile-a",
        "profile-b",
        "like"
      );
    }).toThrow();
  });


  it("prevents existing swipe decisions from changing", () => {
    insertProfile(db, "profile-a");
    insertProfile(db, "profile-b");

    insertSwipe(
      db,
      "profile-a",
      "profile-b",
      "like"
    );

    expect(() => {
      db.exec(`
        UPDATE swipes
        SET action = 'pass'
      `);
    }).toThrow(
      /Swipe decisions cannot be modified/
    );
  });


  it("prevents swipe history deletion", () => {
    insertProfile(db, "profile-a");
    insertProfile(db, "profile-b");

    insertSwipe(
      db,
      "profile-a",
      "profile-b",
      "pass"
    );

    expect(() => {
      db.exec("DELETE FROM swipes");
    }).toThrow(
      /Swipe decisions cannot be deleted/
    );
  });


  it("rejects a match when neither user has liked", () => {
    insertProfile(db, "profile-a");
    insertProfile(db, "profile-b");

    expect(() => {
      insertMatch(
        db,
        "profile-a",
        "profile-b"
      );
    }).toThrow(
      /Match requires reciprocal likes/
    );
  });


  it("rejects a match based on a one-sided like", () => {
    insertProfile(db, "profile-a");
    insertProfile(db, "profile-b");

    insertSwipe(
      db,
      "profile-a",
      "profile-b",
      "like"
    );

    expect(() => {
      insertMatch(
        db,
        "profile-a",
        "profile-b"
      );
    }).toThrow(
      /Match requires reciprocal likes/
    );
  });


  it("rejects a match when one user passed", () => {
    insertProfile(db, "profile-a");
    insertProfile(db, "profile-b");

    insertSwipe(
      db,
      "profile-a",
      "profile-b",
      "like"
    );

    insertSwipe(
      db,
      "profile-b",
      "profile-a",
      "pass"
    );

    expect(() => {
      insertMatch(
        db,
        "profile-a",
        "profile-b"
      );
    }).toThrow(
      /Match requires reciprocal likes/
    );
  });


  it("accepts a match with two reciprocal likes", () => {
    insertProfile(db, "profile-a");
    insertProfile(db, "profile-b");

    insertSwipe(
      db,
      "profile-a",
      "profile-b",
      "like"
    );

    insertSwipe(
      db,
      "profile-b",
      "profile-a",
      "like"
    );

    expect(() => {
      insertMatch(
        db,
        "profile-a",
        "profile-b"
      );
    }).not.toThrow();

    const row = db.prepare(`
      SELECT COUNT(*) AS count
      FROM matches
    `).get();

    expect(row?.count).toBe(1);
  });


  it("rejects duplicate mutual matches", () => {
    insertProfile(db, "profile-a");
    insertProfile(db, "profile-b");

    insertSwipe(
      db,
      "profile-a",
      "profile-b",
      "like"
    );

    insertSwipe(
      db,
      "profile-b",
      "profile-a",
      "like"
    );

    insertMatch(
      db,
      "profile-a",
      "profile-b"
    );

    expect(() => {
      insertMatch(
        db,
        "profile-a",
        "profile-b"
      );
    }).toThrow();
  });


  it("rejects reversed duplicate match pairs", () => {
    insertProfile(db, "profile-a");
    insertProfile(db, "profile-b");

    insertSwipe(
      db,
      "profile-a",
      "profile-b",
      "like"
    );

    insertSwipe(
      db,
      "profile-b",
      "profile-a",
      "like"
    );

    insertMatch(
      db,
      "profile-a",
      "profile-b"
    );

    expect(() => {
      insertMatch(
        db,
        "profile-b",
        "profile-a"
      );
    }).toThrow();
  });


  it("rejects self-matches", () => {
    insertProfile(db, "profile-a");

    expect(() => {
      insertMatch(
        db,
        "profile-a",
        "profile-a"
      );
    }).toThrow();
  });


  it("prevents existing match pairs from changing", () => {
    insertProfile(db, "profile-a");
    insertProfile(db, "profile-b");
    insertProfile(db, "profile-c");

    insertSwipe(
      db,
      "profile-a",
      "profile-b",
      "like"
    );

    insertSwipe(
      db,
      "profile-b",
      "profile-a",
      "like"
    );

    insertMatch(
      db,
      "profile-a",
      "profile-b"
    );

    expect(() => {
      db.exec(`
        UPDATE matches
        SET user_two_id = 'profile-c'
      `);
    }).toThrow(
      /Existing matches cannot be modified/
    );
  });


  it("rolls back a failed database transaction", () => {
    insertProfile(db, "profile-a");
    insertProfile(db, "profile-b");

    db.exec("BEGIN IMMEDIATE");

    try {
      insertSwipe(
        db,
        "profile-a",
        "profile-b",
        "like"
      );

      insertMatch(
        db,
        "profile-a",
        "profile-b"
      );

      db.exec("COMMIT");

      throw new Error(
        "Invalid match unexpectedly accepted"
      );
    } catch (error) {
      db.exec("ROLLBACK");

      expect(String(error))
        .toContain("Match requires reciprocal likes");
    }

    const row = db.prepare(`
      SELECT COUNT(*) AS count
      FROM swipes
    `).get();

    expect(row?.count).toBe(0);
  });


  it("reports no foreign key violations", () => {
    insertProfile(db, "profile-a");
    insertProfile(db, "profile-b");

    insertSwipe(
      db,
      "profile-a",
      "profile-b",
      "like"
    );

    const violations = db.prepare(`
      PRAGMA foreign_key_check
    `).all();

    expect(violations).toEqual([]);
  });
});


describe("Persistent SQLite storage", () => {
  it("preserves swipes and matches after reopening", () => {
    const directory = mkdtempSync(
      join(tmpdir(), "coy-db-test-")
    );

    const databasePath = join(
      directory,
      "test.sqlite"
    );

    try {
      const firstConnection =
        openDatabase(databasePath);

      try {
        insertProfile(
          firstConnection,
          "profile-a"
        );

        insertProfile(
          firstConnection,
          "profile-b"
        );

        insertSwipe(
          firstConnection,
          "profile-a",
          "profile-b",
          "like"
        );

        insertSwipe(
          firstConnection,
          "profile-b",
          "profile-a",
          "like"
        );

        insertMatch(
          firstConnection,
          "profile-a",
          "profile-b"
        );
      } finally {
        firstConnection.close();
      }

      const secondConnection =
        openDatabase(databasePath);

      try {
        const swipes = secondConnection.prepare(`
          SELECT COUNT(*) AS count
          FROM swipes
        `).get();

        const matches = secondConnection.prepare(`
          SELECT COUNT(*) AS count
          FROM matches
        `).get();

        expect(swipes?.count).toBe(2);
        expect(matches?.count).toBe(1);
      } finally {
        secondConnection.close();
      }
    } finally {
      rmSync(directory, {
        recursive: true,
        force: true,
      });
    }
  });
});
