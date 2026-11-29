import "server-only";

import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

import {
  SCHEMA_SQL,
  SCHEMA_VERSION,
} from "./schema";


/**
 * Default persistent database location.
 *
 * The database is deliberately stored outside public/.
 */
export const DEFAULT_DATABASE_PATH = resolve(
  process.cwd(),
  "data",
  "coy.sqlite"
);


/**
 * Initialize the database schema transactionally.
 *
 * Schema initialization is safe to repeat.
 */
export function initializeSchema(
  db: DatabaseSync
): void {
  db.exec("BEGIN IMMEDIATE");

  try {
    const result = db
      .prepare("PRAGMA user_version")
      .get();

    const version = Number(
      result?.user_version ?? 0
    );

    if (version > SCHEMA_VERSION) {
      throw new Error(
        `Unsupported database schema version: ${version}`
      );
    }

    if (version === 0) {
      db.exec(SCHEMA_SQL);

      db.exec(
        `PRAGMA user_version = ${SCHEMA_VERSION}`
      );
    } else if (version !== SCHEMA_VERSION) {
      throw new Error(
        `No migration available for schema version: ${version}`
      );
    }

    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}


/**
 * Open and initialize a SQLite database.
 *
 * Production and local application:
 *   openDatabase()
 *
 * Isolated automated tests:
 *   openDatabase(":memory:")
 */
export function openDatabase(
  databasePath: string = DEFAULT_DATABASE_PATH
): DatabaseSync {
  const isMemoryDatabase =
    databasePath === ":memory:";

  const location = isMemoryDatabase
    ? databasePath
    : resolve(/*turbopackIgnore: true*/ databasePath);

  if (!isMemoryDatabase) {
    mkdirSync(dirname(location), {
      recursive: true,
    });
  }

  const db = new DatabaseSync(location, {
    enableForeignKeyConstraints: true,
    timeout: 5000,
  });

  try {
    db.exec("PRAGMA foreign_keys = ON");
    db.exec("PRAGMA recursive_triggers = ON");

    if (!isMemoryDatabase) {
      db.exec("PRAGMA journal_mode = WAL");
    }

    initializeSchema(db);

    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
